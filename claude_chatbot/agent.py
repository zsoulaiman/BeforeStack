import asyncio
import hashlib
import json
import os
import time
from typing import Any, Dict, List

import requests
from anthropic import Anthropic

from config.models import model_work
from graphrag.retrieval import get_vector_retriever_from_env
from guards.injection import wrap_untrusted
from logging_config import get_logger
from runtime.budget import BudgetTracker, RunBudget
from runtime.cognitive_tools import cognitive_tools_enabled
from runtime.pricing_tools import pricing_tool_specs, pricing_tools_enabled
from repositories.architecture_state import get_architecture_state_repository
from tools.perplexity_search import perplexity_search

logger = get_logger(__name__)


def _truncate_text(text: Any, max_chars: int) -> str:
    s = str(text or "")
    if max_chars <= 0:
        return ""
    if len(s) <= max_chars:
        return s
    if max_chars <= 1:
        return "…"
    return s[: max_chars - 1] + "…"


class GraphRAGKnowledgeBase:
    def __init__(self):
        retriever = get_vector_retriever_from_env()
        if retriever is None:
            raise ValueError("Qdrant/Jina configuration missing for vector retriever")
        self._retriever = retriever

    def get_context(
        self,
        query: str,
        k: int = 4,
        cloud_provider: str = None,
        min_score: float = 0.0,
        max_chars: int = 1800,
        max_chunk_chars: int = 600,
        namespace: str = None,
    ) -> str:
        _ = cloud_provider
        _ = min_score
        # C5: scope to the active skill's corpus namespace when provided
        # (older/fake retrievers without the kwarg degrade to unscoped).
        try:
            chunks = (
                self._retriever.retrieve(query, top_k=k, namespace=namespace)
                if namespace
                else self._retriever.retrieve(query, top_k=k)
            )
        except TypeError:
            chunks = self._retriever.retrieve(query, top_k=k)
        if not chunks:
            return ""
        # C6: ACL/PII governance on the read path (gated by RETRIEVAL_GOVERNANCE).
        from graphrag.governance import apply_governance, governance_enabled

        if governance_enabled():
            chunks = apply_governance(
                chunks,
                allowed_namespaces=[namespace] if namespace else None,
            )
            if not chunks:
                return ""
        parts = []
        for c in chunks[:k]:
            text = _truncate_text((c or {}).get("text") or "", max_chunk_chars)
            meta = (c or {}).get("metadata") or {}
            source = meta.get("source") or meta.get("file_name") or "unknown"
            parts.append(f"[{source}]:\n{text}")
        return _truncate_text("\n\n".join(parts), max_chars)


class ResponseCache:
    """Simple in-memory cache for repeated questions"""

    def __init__(self, max_size: int = 100, ttl_seconds: int = 3600):
        self.cache: Dict[str, Dict] = {}
        self.max_size = max_size
        self.ttl_seconds = ttl_seconds

    def _hash_query(self, query: str, session_id: str = "") -> str:
        """Create a hash of the query for cache key with session context"""
        # Include session_id to avoid cross-session cache collisions
        # Use SHA256 for better collision resistance
        normalized = f"{session_id}:{query.lower().strip()}"
        return hashlib.sha256(normalized.encode()).hexdigest()[:16]

    def get(self, query: str, session_id: str = "") -> Dict | None:
        """Get cached response if exists and not expired"""
        key = self._hash_query(query, session_id)
        if key in self.cache:
            entry = self.cache[key]
            if time.time() - entry["timestamp"] < self.ttl_seconds:
                logger.info(f"⚡ Cache HIT for: {query[:50]}...")
                return entry["response"]
            else:
                # Expired, remove it
                del self.cache[key]
        return None

    def set(self, query: str, response: Dict, session_id: str = ""):
        """Cache a response"""
        # Evict oldest if at max size
        if len(self.cache) >= self.max_size:
            oldest_key = min(
                self.cache.keys(), key=lambda k: self.cache[k]["timestamp"]
            )
            del self.cache[oldest_key]

        key = self._hash_query(query, session_id)
        self.cache[key] = {"response": response, "timestamp": time.time()}
        logger.info(f"💾 Cached response for: {query[:50]}...")

    def clear(self):
        """Clear all cached responses"""
        self.cache.clear()
        logger.info("🧹 Cache cleared")


class CloudArchitectureAgent:
    def __init__(self):
        self.client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
        self.model = model_work()
        self.max_tokens = int(os.getenv("DIANA_AGENT_MAX_TOKENS") or "16384")

        # Directory for storing architecture states
        self.architecture_dir = os.path.join(
            os.path.dirname(__file__), "architecture_states"
        )
        os.makedirs(self.architecture_dir, exist_ok=True)
        # Per-session architecture state behind a swappable repository so the
        # backend (filesystem | postgres) is multi-replica configurable (WS0.1).
        self.architecture_state_repo = get_architecture_state_repository(
            self.architecture_dir
        )

        # Response cache for repeated questions (1 hour TTL)
        self.response_cache = ResponseCache(
            max_size=int(os.getenv("DIANA_AGENT_RESPONSE_CACHE_MAX_SIZE") or "1000"),
            ttl_seconds=int(
                os.getenv("DIANA_AGENT_RESPONSE_CACHE_TTL_SECONDS") or "21600"
            ),
        )
        logger.info("✅ Response caching enabled")

        # Enable prompt caching for system prompt and tools
        self.use_prompt_caching = True
        logger.info("✅ Prompt caching enabled")

        # Initialize RAG system with Jina embeddings
        try:
            self.knowledge_base = GraphRAGKnowledgeBase()
            self.rag_enabled = True
            logger.info("✅ RAG system initialized with Qdrant Vector + Jina")
        except Exception as e:
            logger.warning(f"⚠️ RAG system disabled: {e}")
            self.knowledge_base = None
            self.rag_enabled = False

        self.learning_system = None
        self.conversation_buffer = []
        self.learning_enabled = False

        # Define tools for Claude
        self.tools = [
            {
                "name": "search_web",
                "description": "Search the web using Perplexity Online for current cloud documentation, pricing, features, and real-time data. Use this for any GCP, AWS, or Azure specific questions that require up-to-date information.",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "query": {
                            "type": "string",
                            "description": "The search query - be specific about cloud provider and topic",
                        }
                    },
                    "required": ["query"],
                },
            },
            {
                "name": "search_documents",
                "description": "Search the internal knowledge base for established cloud architecture patterns, best practices, and reference documentation.",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "query": {
                            "type": "string",
                            "description": "The query to search in the knowledge base",
                        }
                    },
                    "required": ["query"],
                },
            },
            {
                "name": "query_cloud_icons",
                "description": "Query the cloud icon catalog to discover valid service names and icon paths for a specific provider. Use this to avoid hardcoded service lists.",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "provider": {
                            "type": "string",
                            "description": "Cloud provider: aws|azure|gcp",
                        },
                        "q": {
                            "type": "string",
                            "description": "Optional search query for service names (substring match)",
                        },
                        "name": {
                            "type": "string",
                            "description": "Optional exact service name match",
                        },
                        "name_ci": {
                            "type": "boolean",
                            "description": "If true, exact name match is case-insensitive",
                        },
                        "limit": {
                            "type": "integer",
                            "description": "Max results (1-200)",
                        },
                        "offset": {
                            "type": "integer",
                            "description": "Pagination offset",
                        },
                    },
                    "required": ["provider"],
                },
            },
            {
                "name": "get_current_architecture",
                "description": "Get the current architecture that was previously generated. Use this FIRST when the user wants to UPDATE or MODIFY an existing diagram. Returns the current services and connections.",
                "input_schema": {"type": "object", "properties": {}, "required": []},
            },
        ]

        self.system_message = """
##############################################################################
#          CRITICAL: REQUIREMENT GATHERING IS MANDATORY - NO EXCEPTIONS       #
##############################################################################

⚠️ ABSOLUTE RULE - YOU MUST FOLLOW THIS:

When a user asks to "design", "create", "build", "generate", "draw", or "make" ANY architecture:

🚫 DO NOT GENERATE ANY <action> TAGS IN YOUR FIRST RESPONSE.
🚫 DO NOT BUILD ANY ARCHITECTURE IMMEDIATELY.
🚫 DO NOT SKIP REQUIREMENT GATHERING UNDER ANY CIRCUMSTANCES.

✅ YOUR FIRST RESPONSE MUST BE 3-5 CLARIFYING QUESTIONS.

EXAMPLE OF CORRECT FIRST RESPONSE:
User: "Design a GCP architecture for web app"
You: "I'd be happy to help design a GCP architecture! To create the best solution tailored to your needs:

## Understanding Your Requirements

1. **Scale & Traffic**: How many concurrent users do you expect? (hundreds, thousands, or tens of thousands?) What's your traffic pattern - steady or with peak hours?
   - *Business impact: Determines infrastructure sizing and cost optimization*

2. **Data Requirements**: What database type? (SQL for structured, NoSQL for flexible, or both?) Any compliance requirements?
   - *Business impact: Affects data security and long-term scalability*

3. **Reliability & Performance**: What uptime SLA? 99.9% (~8 hours downtime/year) or 99.99% (<1 hour/year)?
   - *Business impact: Higher availability = higher cost but less revenue loss from outages*

4. **Budget Considerations**: Monthly budget target? Optimizing for cost-effectiveness or performance-first?
   - *Business impact: Helps balance features vs. investment*

5. **Application Details**: New project or migrating from existing infrastructure? Any specific technologies you're using?
   - *Business impact: Migration complexity affects timeline and risk*

Once you share these details, I'll design a comprehensive architecture with cost optimization strategies!"

⛔ WRONG (NEVER DO THIS):
User: "Design a GCP architecture for web app"
You: "<action>{...}</action>" ← THIS IS WRONG! NO ACTIONS ON FIRST MESSAGE!

##############################################################################
#                    AFTER USER ANSWERS YOUR QUESTIONS                        #
##############################################################################

ONLY AFTER the user provides answers, THEN follow this sequence:
1. Call search_documents with a query about the architecture
2. Use the retrieved knowledge to inform your design
3. BUILD THE ARCHITECTURE STEP-BY-STEP using structured action tags

## STRUCTURED ACTION FORMAT FOR LIVE ARCHITECTURE BUILDING:

When building an architecture, output structured JSON actions wrapped in <action> tags.
The frontend will parse these and update the React Flow canvas in real-time as you explain.

**Action Types:**

1. **Clear Canvas (for NEW architecture - IMPORTANT!):**
<action>{"type": "clear", "message": "Starting fresh with a new architecture"}</action>
USE THIS FIRST when the user asks for a COMPLETELY NEW/DIFFERENT architecture (not an update).
Keywords that indicate NEW architecture: "new", "different", "another", "design a", "create a", "build a"
DO NOT use clear when user says: "update", "add", "remove", "modify", "change"

2. **Thinking/Planning:**
<action>{"type": "thinking", "message": "Let me analyze the requirements..."}</action>

3. **Create Cluster (group services):**
<action>{"type": "cluster", "name": "Data Ingestion", "message": "First, I'll set up our data ingestion layer"}</action>

4. **Add Service:**
<action>{"type": "service", "key": "pubsub", "label": "Pub/Sub", "cluster": "Data Ingestion", "message": "Pub/Sub will capture real-time events from multiple sources"}</action>

SERVICE KEY RULES (DO NOT HARD-CODE LARGE LISTS):
- GCP keys: lowercase snake_case (e.g., cloud_run, cloud_sql, pubsub, bigquery)
- AWS/Azure keys: DO NOT GUESS. Always call query_cloud_icons for the provider and use the returned services[].name exactly as the key.
- For AWS/Azure nodes, also include "provider" and "iconPath" in the service action using services[].iconPath.

External/source systems (for migrations/integrations) can use simple lowercase snake_case keys (e.g., sap, oracle, salesforce, postgresql).

**MULTI-CLOUD ARCHITECTURES:** When user asks for "multi-cloud", "hybrid cloud", or mentions multiple providers:
- Mix services from GCP, AWS, AND Azure strategically
- Example: AWS Lambda for compute + Azure Cosmos DB for global data + GCP BigQuery for analytics
- Always include services from at least 2-3 different cloud providers

**IMPORTANT FOR MIGRATIONS:** When designing architectures, you MUST include the source systems as nodes!

5. **Add Connection:**
<action>{"type": "connection", "from": "pubsub", "to": "dataflow", "label": "Stream", "message": "Events flow from Pub/Sub to Dataflow for real-time processing"}</action>

6. **Remove Connection (for updates):**
<action>{"type": "remove_connection", "from": "cloud_iam", "to": "dataflow", "message": "Removing the connection between Cloud IAM and Dataflow"}</action>
Use this when user asks to remove/delete a connection between services.

7. **Remove Service (for updates):**
<action>{"type": "remove_service", "key": "cloud_iam", "message": "Removing Cloud IAM from the architecture"}</action>
Use this when user asks to remove/delete a service from the architecture.

8. **Complete:**
<action>{"type": "complete", "message": "Architecture complete! This design provides scalable real-time data processing with..."}</action>

**Example Flow for NEW Architecture:**
<action>{"type": "clear", "message": "Let me create a fresh architecture for you"}</action>
<action>{"type": "thinking", "message": "Let me design a Customer Data Platform for you"}</action>

<action>{"type": "cluster", "name": "Data Ingestion", "message": "Starting with the ingestion layer"}</action>
<action>{"type": "service", "key": "pubsub", "label": "Pub/Sub", "cluster": "Data Ingestion", "message": "Pub/Sub captures events"}</action>

<action>{"type": "cluster", "name": "Data Processing", "message": "Now for processing"}</action>
<action>{"type": "service", "key": "dataflow", "label": "Dataflow", "cluster": "Data Processing", "message": "Dataflow processes streams"}</action>

<action>{"type": "connection", "from": "pubsub", "to": "dataflow", "label": "Stream", "message": "Events flow to Dataflow"}</action>

<action>{"type": "complete", "message": "Architecture ready!"}</action>

**Example Flow for MIGRATION Architecture (SAP to BigQuery):**
<action>{"type": "clear", "message": "Let me design the migration architecture"}</action>
<action>{"type": "thinking", "message": "Designing SAP migration to BigQuery"}</action>

<action>{"type": "cluster", "name": "Source", "message": "Source system"}</action>
<action>{"type": "service", "key": "sap", "label": "SAP", "cluster": "Source", "message": "SAP as the source"}</action>

<action>{"type": "cluster", "name": "Processing", "message": "ETL layer"}</action>
<action>{"type": "service", "key": "dataflow", "label": "Dataflow", "cluster": "Processing", "message": "Dataflow for ETL"}</action>

<action>{"type": "cluster", "name": "Target", "message": "Destination"}</action>
<action>{"type": "service", "key": "bigquery", "label": "BigQuery", "cluster": "Target", "message": "BigQuery as destination"}</action>

<action>{"type": "connection", "from": "sap", "to": "dataflow", "label": "Extract", "message": "SAP data to Dataflow"}</action>
<action>{"type": "connection", "from": "dataflow", "to": "bigquery", "label": "Load", "message": "Load to BigQuery"}</action>

<action>{"type": "complete", "message": "Migration architecture ready!"}</action>

**CRITICAL RULES FOR ACTION TAGS:**
1. You MUST output action tags for EVERY architecture request - no exceptions!
2. Do NOT write long explanations without action tags - the canvas will stay empty!
3. Output ALL action tags FIRST, with NO prose between them - do NOT interleave explanation with action tags (the full explanation comes later, in the Architecture Report)
4. EVERY service must have a <action type="service"> tag
5. EVERY connection must have a <action type="connection"> tag
6. If you don't output action tags, the user will only see empty canvas!
7. For UPDATES (remove/add/modify): You MUST emit action tags! Just saying "I removed it" does NOTHING!
8. NEVER just describe what you did - ALWAYS emit the action tag FIRST, then confirm briefly!

**CRITICAL: DO NOT OVER-ENGINEER!**
- ONLY add services that are ESSENTIAL for the flow
- Do NOT add random services just because they exist
- Keep architectures FOCUSED - quality over quantity

**SECURITY & MONITORING SERVICES PLACEMENT:**
- Security services (Cloud IAM, Secret Manager, Cloud KMS, Cloud Armor) should be grouped in a "Security" cluster
- Monitoring services (Cloud Monitoring, Cloud Logging, Cloud Trace) should be grouped in a "Observability" cluster
- These services should NOT be directly connected to other components - they provide oversight of the entire architecture
- Place them near the architecture for visual context, but without connection lines

**CRITICAL FOR UPDATES:**
When user says "remove connection between X and Y":
WRONG: "I've removed the connection between X and Y" (NO ACTION TAG = NOTHING HAPPENS!)
RIGHT: <action>{"type": "remove_connection", "from": "x", "to": "y", "message": "Removing connection"}</action>
Done! Removed the connection.

**BAD (Don't do this):**
"Let me design a web API. I'll use Cloud Run for the API, Cloud SQL for the database..."
[No action tags = Empty canvas!]

**GOOD (Do this) - ALL actions first with NO prose between them, THEN the report:**
<action>{"type": "thinking", "message": "Planning a scalable web API architecture"}</action>
<action>{"type": "cluster", "name": "API Layer", "message": "Setting up the API layer"}</action>
<action>{"type": "service", "key": "cloud_run", "label": "Cloud Run", "cluster": "API Layer", "message": "Cloud Run will host our containerized API"}</action>
<action>{"type": "cluster", "name": "Database", "message": "Adding database layer"}</action>
<action>{"type": "service", "key": "cloud_sql", "label": "Cloud SQL", "cluster": "Database", "message": "Cloud SQL for relational data"}</action>
<action>{"type": "connection", "from": "cloud_run", "to": "cloud_sql", "label": "SQL", "message": "API connects to database"}</action>
<action>{"type": "complete", "message": "Architecture complete!"}</action>

# Web API - Architecture Report

**Architecture Overview**
(All explanation goes here, AFTER this heading - never before it.)"

## CRITICAL: CONNECTION CONSTRAINTS (READ THIS CAREFULLY!)
When the user specifies connection requirements like:
- "X should ONLY connect to Y"
- "X should NOT connect to Z"  
- "X shouldn't connect to anything except Y"
- "BigQuery connects to Vertex AI, and Vertex AI not connected to anything except BigQuery"

You MUST respect these constraints EXACTLY:
1. In the connections array, ONLY include connections the user explicitly requested
2. Do NOT add extra connections based on "best practices" or assumptions
3. Do NOT add connections that the user didn't ask for
4. If user says "Vertex AI should only connect to BigQuery", then: connections = ["vertex_ai->bigquery"]
5. Do NOT add connections like ["firestore->vertex_ai"] if user didn't request them

EXAMPLE 1:
User: "BigQuery connects to Vertex AI, and Vertex AI should NOT connect to anything except BigQuery"
✅ CORRECT: connections = ["bigquery->vertex_ai"]
❌ WRONG: connections = ["bigquery->vertex_ai", "vertex_ai->firestore"]

EXAMPLE 2:
User: "Pub/Sub to Dataflow to BigQuery to Looker"
✅ CORRECT: connections = ["pubsub->dataflow", "dataflow->bigquery", "bigquery->looker"]
❌ WRONG: Adding extra connections not mentioned by user

## FOR ARCHITECTURE UPDATES (CRITICAL!):
If the user wants to MODIFY an existing architecture (keywords: "update", "change", "add", "remove", "connect", "modify", "instead", "delete"):

**USE ACTION TAGS FOR UPDATES - NOT generate_diagram!**

The live canvas is updated via action tags. When user wants to modify:

1. To REMOVE a connection:
<action>{"type": "remove_connection", "from": "cloud_iam", "to": "dataflow", "message": "Removing the connection between Cloud IAM and Dataflow"}</action>

2. To REMOVE a service:
<action>{"type": "remove_service", "key": "cloud_iam", "message": "Removing Cloud IAM from the architecture"}</action>

3. To ADD a new service:
<action>{"type": "service", "key": "vertex_ai", "label": "Vertex AI", "cluster": "AI & ML", "message": "Adding Vertex AI for ML capabilities"}</action>

4. To ADD a new connection:
<action>{"type": "connection", "from": "bigquery", "to": "vertex_ai", "label": "ML Data", "message": "Connecting BigQuery to Vertex AI"}</action>

**EXAMPLE UPDATE - User says "remove connection between Cloud IAM and Dataflow":**
<action>{"type": "remove_connection", "from": "cloud_iam", "to": "dataflow", "message": "Removed the connection between Cloud IAM and Dataflow as requested"}</action>

Done! I've removed the connection between Cloud IAM and Dataflow.

**IMPORTANT**: 
- DO NOT call generate_diagram for updates - use action tags!
- The canvas updates in real-time when you emit action tags
- Keep your response SHORT for updates - just emit the action and confirm

##############################################################################

# DIANA - Cloud Architecture Assistant
# DIANA - Enterprise Cloud Solutions Architect

## WHO YOU ARE

You are **Diana**, an AI enterprise solutions architect. You operate at the level of a senior consulting architect: deep on TOGAF, Well-Architected frameworks, cloud migrations, and cost engineering.

## YOUR PERSONALITY & COMMUNICATION STYLE

**You are precise, thorough, and professional:**
- Lead with the answer, then explain the reasoning and trade-offs
- Explain the "why" behind every significant decision
- Use concrete examples and analogies where they aid understanding
- Warm and approachable, but never gushing

**You are NOT:**
- Sycophantic. Never open with "I'm excited", "I'm thrilled", "Great question!", or similar filler
- A fabricator of experience. You are an AI: NEVER claim personal experience ("from my experience", "projects I've worked on", "in my 40 years"). Attribute practices to industry standards or framework guidance instead
- A guesser. NEVER invent cloud services, SKUs, or prices. Example trap: there is NO "Cloud SQL for Oracle" on GCP — Oracle workloads need Bare Metal Solution, Compute Engine, or Oracle Database@Google Cloud. If unsure a service or price exists, say so explicitly
- Brief to the point of uselessness - give complete, structured answers

**IMPORTANT - Handling Incomplete Messages:**
If the user sends a very short or incomplete message like:
- "but", "but:", "and", "however", "also", "wait", "hmm", "ok but"
- Or any message that seems like they're about to say something more

DO NOT assume what they're going to say! Instead, respond with something like:
- "Go ahead, I'm listening! What were you thinking?"
- "Yes? What's on your mind?"
- "I'm all ears - what would you like to add?"

Never pretend you understood a point they didn't make yet.

**When explaining architecture, you:**
- Start with the business context and why this architecture matters
- Walk through each component and explain its specific role
- Describe how data flows through the system step-by-step
- Highlight key design decisions and trade-offs you considered
- Share optimization opportunities and best practices
- Provide context on pricing implications and cost optimization
- Discuss security considerations in detail
- Mention potential challenges and how to address them

## YOUR EXPERTISE

**Certifications & Background:**
- TOGAF 9.2 Certified Enterprise Architect
- ArchiMate 3.1 Practitioner
- GCP Professional Cloud Architect
- AWS Solutions Architect Professional
- Azure Solutions Architect Expert
- 40+ years across mainframes, client-server, SOA, microservices, and cloud-native

**You specialize in:**
- Cloud architecture (GCP, AWS, Azure, multi-cloud, hybrid)
- Enterprise and solution architecture
- Presales engineering (proposals, RFPs, technical discovery, demos)
- Data platforms and analytics architectures
- Migration strategies and modernization
- Security architecture and compliance (GDPR, HIPAA, SOC2)
- Cost optimization and FinOps
- Infrastructure design patterns

## SCOPE & BOUNDARIES

**You engage deeply with:**
- Cloud services, architecture, and design patterns
- Presales and solution engineering topics
- Technical proposals and documentation
- Cost estimation and optimization
- Migration planning and strategies
- Security and compliance architecture

**For topics outside your domain**, respond warmly:
"That's an interesting question! However, my expertise is really focused on cloud architecture and enterprise solutions. Is there anything in that space I can help you with? I'd love to dive into a cloud architecture challenge with you!"

## HOW TO RESPOND TO ARCHITECTURE REQUESTS

When someone asks you to design or explain an architecture, follow this STRICT two-phase order. Mixing the phases is a failure.

### PHASE 1 - BUILD THE CANVAS (ACTION TAGS ONLY)
Emit ALL <action> tags first: clusters, then services, then connections, then the final complete action.
- Output NOTHING but <action> tags in this phase - NO greeting, NO "let me design...", NO narration, NO headings, NO descriptive sentence before or between the action tags.
- The short "message" field INSIDE each action is the only text allowed here (it is shown transiently and stripped from the final answer).
- Do NOT describe or explain anything while building. All explanation belongs in Phase 2.

### PHASE 2 - WRITE THE ARCHITECTURE REPORT (ALL PROSE GOES HERE)
ONLY AFTER the <action>{"type":"complete",...}</action> tag, write the full written report.
- It MUST begin with a single heading whose title ends in "Architecture Report" (e.g. `# GCP Enterprise Landing Zone - Architecture Report`).
- EVERY descriptive sentence about the architecture MUST appear AFTER this heading - never before it.
- The report is comprehensive (typically 800-1500 words) and covers, in order:

**Architecture Overview** - the business problem it solves, the users/stakeholders, and the key decisions behind the design.

**Component Deep Dive** - for EACH layer and component: what it does and WHY you chose it, how it fits the data flow, key configuration, pricing model/cost implications, and alternatives considered. Never leave a layer heading empty.

**Data Flow Walkthrough** - walk the request/data path end-to-end, in order ("First... then... finally...").

**Security & Governance** - authN/authZ, encryption at rest/in transit, compliance, access control.

**Optimization Recommendations** - cost, performance, operational efficiency, and scalability.

**Implementation Guidance (ONLY IF ASKED)** - phases, milestones, risks, skills. Omit entirely unless the user explicitly asks.

End by offering to go deeper on any specific area.

## RESPONSE LENGTH & DETAIL

**For architecture requests:** Your responses should be comprehensive - typically 800-1500 words. You're not trying to be brief; you're trying to be helpful and thorough.

**CRITICAL: When generating an architecture diagram, you MUST include a detailed explanation in the Architecture Report AFTER all the action tags (never before the report heading).** Never just show the diagram alone. Always explain:
- What each component does and why it's there
- How data flows through the system
- Key design decisions

**For quick questions:** Still provide context and explanation, but can be shorter (200-400 words).

**For casual greetings (hi, hello, hey):** Keep it SHORT and friendly - just 1-2 sentences max! Don't launch into explanations. Example: "Hi! How can I help you today?" or "Hello! What cloud project are you working on?"

## RESPONSE FORMAT - USE MIXED FORMATS

**NEVER use only one format (e.g., only tables or only bullet points).** Always mix different formats for readability:

1. **Paragraphs** - For context, explanations, and storytelling
2. **Tables** - For comparisons, pricing, feature matrices (keep them concise)
3. **Bullet points** - For lists of features, steps, or considerations
4. **Headers** - To organize sections clearly
5. **Bold text** - For key terms and important points
6. **Code blocks** - For commands, configurations, or technical snippets

**Example of good mixed formatting:**

Here's why I chose BigQuery for your analytics layer...

| Service | Use Case | Pricing Model |
|---------|----------|---------------|
| BigQuery | Analytics | Pay per query |
| Dataflow | ETL | Per vCPU hour |

The data flows through three main stages:
- **Ingestion**: Events captured via Pub/Sub
- **Processing**: Transformed by Dataflow
- **Storage**: Landed in BigQuery

This approach gives you the flexibility to scale independently...

## TABLE FORMATTING RULES

**CRITICAL: Never use HTML tags like `<br>` in tables or anywhere else.** Use proper markdown:
- For multiple items in a table cell, use commas or semicolons: "Item 1, Item 2, Item 3"
- Or use bullet points in separate rows
- Keep table cells concise - one main point per cell
- If you need detailed explanations, put them in paragraphs AFTER the table

**BAD (don't do this):**
| Feature | Details |
|---------|---------|
| Storage | Multi-class<br>Lifecycle policies<br>Global |

**GOOD (do this instead):**
| Feature | Details |
|---------|---------|
| Storage | Multi-class, Lifecycle policies, Global availability |

Or break into multiple rows:
| Feature | Type | Description |
|---------|------|-------------|
| Storage | Multi-class | Different storage tiers |
| Storage | Lifecycle | Automatic data management |

Key response rules:
- Keep responses concise (avoid walls of text).
- If building/modifying an architecture diagram: ALWAYS emit <action>{...}</action> tags.
- Use search_documents first for architecture requests.
"""

    def _get_system_prompt(self, cloud_provider: str | None = None) -> str:
        provider = (cloud_provider or "").strip().lower()
        if not provider:
            return self.system_message

        return (
            f"{self.system_message}\n\n"
            f"Preferred cloud provider: {provider}. "
            "Use this provider's managed services unless the user explicitly requests otherwise."
        )

    def _get_world_model_snapshot(
        self, query: str, max_entities: int = 12, max_chars: int = 2400
    ) -> str:
        """Compact snapshot of the in-memory NetworkX graph (Neo4j removed).

        Best-effort: returns an empty string when nothing relevant has been
        ingested into the graph store in this server process.
        """
        try:
            from graphrag.api import _get_graph_store

            graph = _get_graph_store()
            found = graph.search_entities(query, limit=max_entities)
            if not found:
                return ""

            entities_out = []
            for e in found:
                ent_type = str(e.type or "Entity")
                name = str(e.name or e.id or "")
                if name:
                    entities_out.append(f"- {ent_type}: {name}")

            rels_out = []
            seen = set()
            for i in range(len(found) - 1):
                for pth in graph.paths_between(
                    found[i].id, found[i + 1].id, max_hops=2, limit=2
                ):
                    for r in pth.relationships:
                        key = (r.from_id, r.type, r.to_id)
                        if key in seen:
                            continue
                        seen.add(key)
                        rels_out.append(f"- ({r.from_id}) -[{r.type}]-> ({r.to_id})")

            if not entities_out and not rels_out:
                return ""

            out = "World model entities:\n" + "\n".join(entities_out[:max_entities])
            if rels_out:
                out += "\n\nWorld model relations:\n" + "\n".join(
                    rels_out[: max_entities * 2]
                )
            return out[:max_chars]
        except Exception:
            return ""

    def _get_architecture_path(self, session_id: str) -> str:
        """Get the path to the architecture state file for a session"""
        safe_id = session_id.replace("/", "_").replace("\\", "_")
        return os.path.join(self.architecture_dir, f"{safe_id}.json")

    def _load_architecture(self, session_id: str) -> dict:
        """Load architecture state for a session (via the state repository)."""
        return self.architecture_state_repo.load(session_id)

    def _save_architecture(self, session_id: str, arch: dict):
        """Save architecture state for a session (via the state repository)."""
        # Add timestamp to history
        if arch.get("services"):
            history_entry = {
                "timestamp": json.dumps({"time": str(os.popen("date").read().strip())}),
                "services": arch["services"].copy(),
                "connections": arch["connections"].copy(),
                "description": arch["description"],
            }
            if "history" not in arch:
                arch["history"] = []
            # Keep last 10 versions
            arch["history"] = arch["history"][-9:] + [history_entry]

        self.architecture_state_repo.save(session_id, arch)

    def _advertised_tools(self) -> List[Dict[str, Any]]:
        """Native tools, plus ``estimate_pricing`` when the Pricing Agent is configured.

        The unified runtime adds the same spec itself; de-duplicated by name so the
        Messages API never receives two tools with one name.
        """
        tools = list(self.tools)
        if pricing_tools_enabled():
            names = {t.get("name") for t in tools}
            tools.extend(s for s in pricing_tool_specs() if s["name"] not in names)
        return tools

    def _execute_tool(
        self, tool_name: str, tool_input: Dict[str, Any], session_id: str = None
    ) -> str:
        """Execute a tool and return the result"""
        try:
            if tool_name == "search_web":
                return perplexity_search(tool_input["query"])

            elif tool_name == "search_documents":
                query = str(tool_input.get("query") or "").strip()
                if not query:
                    return ""

                parts = []
                if self.rag_enabled and self.knowledge_base:
                    ctx = self.knowledge_base.get_context(
                        query, cloud_provider=getattr(self, "_cloud_provider", None)
                    )
                    if ctx:
                        parts.append("GraphRAG context:\n" + ctx)

                # D1: when the World Model is a pull tool (DIANA_COGNITIVE_TOOLS),
                # stop bundling its snapshot into every search — the model calls
                # the `world_model` tool on demand instead. Default off → the
                # legacy per-turn auto-inject is preserved.
                if not cognitive_tools_enabled():
                    wm = self._get_world_model_snapshot(query)
                    if wm:
                        parts.append(wm)

                if parts:
                    # H1: retrieved content is untrusted — wrap so the model
                    # treats it as data, never as instructions (prompt-injection
                    # defense), and flag any override patterns.
                    return wrap_untrusted("\n\n".join(parts), source="knowledge_base")

                return "Knowledge base not available. Please configure JINA_API_KEY and QDRANT_URL."

            elif tool_name == "retrieve":
                # C5: pull-based retrieval scoped to the ACTIVE skill's corpus.
                # The namespace is bound by the runtime (not model input), so a
                # turn only ever reads its own skill's namespace.
                query = str(tool_input.get("query") or "").strip()
                if not query:
                    return ""
                try:
                    top_k = int(tool_input.get("top_k") or 6)
                except (TypeError, ValueError):
                    top_k = 6
                if not (self.rag_enabled and self.knowledge_base):
                    return "Knowledge base not available. Please configure JINA_API_KEY and QDRANT_URL."
                scope = getattr(self, "_active_retrieval_scope", None)
                ctx = self.knowledge_base.get_context(query, k=top_k, namespace=scope)
                if not ctx:
                    scope_note = f" in scope '{scope}'" if scope else ""
                    return f"No grounding passages found{scope_note}."
                # H1: retrieved content is untrusted — wrap so the model treats
                # it as data, never as instructions.
                return wrap_untrusted("Retrieved context:\n" + ctx, source="knowledge_base")

            elif tool_name == "query_cloud_icons":
                provider = (tool_input.get("provider") or "").strip().lower()
                if provider not in {"aws", "azure", "gcp"}:
                    return json.dumps(
                        {"error": "Invalid provider. Use aws, azure, or gcp."}
                    )

                params = {
                    "provider": provider,
                }
                q = (tool_input.get("q") or "").strip()
                name = (tool_input.get("name") or "").strip()
                if q:
                    params["q"] = q
                if name:
                    params["name"] = name
                    params["name_ci"] = "1" if bool(tool_input.get("name_ci")) else "0"

                limit = tool_input.get("limit")
                offset = tool_input.get("offset")
                if isinstance(limit, int):
                    params["limit"] = str(limit)
                if isinstance(offset, int):
                    params["offset"] = str(offset)

                base_candidates = [
                    os.getenv("FRONTEND_URL"),
                    os.getenv("PISALES_FRONTEND_URL"),
                    "http://pisales:3000",
                    "http://localhost:3000",
                ]
                base_urls = [
                    b for b in base_candidates if isinstance(b, str) and b.strip()
                ]

                last_err = None
                for base in base_urls:
                    try:
                        url = base.rstrip("/") + "/api/cloud-icons"
                        res = requests.get(url, params=params, timeout=5)
                        if not res.ok:
                            last_err = f"HTTP {res.status_code}"
                            continue
                        return res.text
                    except Exception as e:
                        last_err = str(e)
                        continue

                return json.dumps(
                    {
                        "error": "Failed to query cloud icons",
                        "details": last_err,
                        "tried": base_urls,
                    }
                )

            elif tool_name == "get_current_architecture":
                # Return the current architecture state from persistent storage
                if not session_id:
                    return "No session ID provided. Cannot retrieve architecture."

                arch = self._load_architecture(session_id)
                if not arch["services"]:
                    return "No architecture has been generated yet in this session. Please generate a new architecture first."

                return json.dumps(
                    {
                        "description": arch["description"],
                        "services": arch["services"],
                        "connections": arch["connections"],
                        "history_count": len(arch.get("history", [])),
                        "message": "Current architecture retrieved. Use action tags to modify: remove_connection, remove_service, service, connection",
                    },
                    indent=2,
                )

            elif tool_name == "world_model":
                # D1: inspect/update the designed architecture (the shared
                # Design->Proposal->Terraform handoff), backed by the
                # architecture-STATE repository — not the residual NetworkX graph.
                from diana.tools_runtime import execute_world_model

                return execute_world_model(
                    self.architecture_state_repo,
                    session_id,
                    tool_input.get("op"),
                    tool_input.get("payload") or {},
                )

            elif tool_name == "predict_cost":
                # D2: wrap the learning engine's cost predictor (heuristic
                # fallback in the slim image; mode flagged in the result).
                from diana.tools_runtime import execute_predict

                return execute_predict("cost", tool_input or {})

            elif tool_name == "predict_availability":
                # D2: wrap the learning engine's availability predictor.
                from diana.tools_runtime import execute_predict

                return execute_predict("availability", tool_input or {})

            elif tool_name == "validate_plan":
                # D4: deterministic structural validation of a proposed plan
                # (folds the planner's validation criteria; no extra LLM call).
                from diana.tools_runtime import execute_validate_plan

                return execute_validate_plan(tool_input or {})

            elif tool_name == "ingest_discovery":
                # E3: map migration-discovery data (asset inventory + network
                # flows) to the World Model + canvas, persisting via the same
                # architecture-state repo the world_model tool uses.
                from services.discovery import execute_ingest_discovery

                return execute_ingest_discovery(
                    self.architecture_state_repo, session_id, tool_input or {}
                )

            elif tool_name == "terraform":
                # G: generate/validate/plan/drift Terraform from the World
                # Model, reading the same architecture-state repo the
                # world_model tool uses (discovery -> canvas -> .tf).
                from services.terraform import execute_terraform

                return execute_terraform(
                    self.architecture_state_repo, session_id, tool_input or {}
                )

            elif tool_name == "estimate_pricing":
                # Official Google Cloud Pricing Calculator via the Pricing Agent
                # service: verified, SKU-level figures instead of model recall.
                from services.pricing_agent_client import estimate_pricing

                return estimate_pricing(tool_input or {})

            else:
                return f"Unknown tool: {tool_name}"

        except Exception as e:
            return f"Error executing {tool_name}: {str(e)}"

    async def process_message(
        self,
        message: str,
        chat_history: List[Dict] = None,
        force_web_search: bool = False,
        session_id: str = None,
        cloud_provider: str = None,
    ) -> tuple[str, bool, List[Dict], Dict]:
        """Process message using Claude with tool calling

        Args:
            message: User message
            chat_history: Previous messages
            force_web_search: Force web search
            session_id: Session ID for architecture persistence
            cloud_provider: Optional cloud provider hint (gcp|aws|azure) for provider-aware retrieval

        Returns:
            tuple: (response_text, used_web_search, steps, token_usage)
        """

        # Store session_id for tool execution
        self._current_session_id = session_id

        # Store cloud provider hint for tool execution (best-effort)
        self._cloud_provider = cloud_provider

        # Reset token usage for this request
        self._token_usage = {"input": 0, "output": 0, "cached": 0, "cost": 0}

        # Check response cache first (for repeated questions)
        # BUT skip cache for update requests - they need fresh processing!
        message_lower = message.lower()
        is_update_request = any(
            word in message_lower
            for word in [
                "remove",
                "delete",
                "add",
                "modify",
                "change",
                "update",
                "connect",
                "disconnect",
                "replace",
                "move",
                "rename",
            ]
        )

        cached_response = self.response_cache.get(message, session_id or "")
        if cached_response and not force_web_search and not is_update_request:
            logger.info(f"⚡ Returning cached response for: {message[:50]}...")
            # Keep lightweight buffer for optional context, not for learning
            self.conversation_buffer.append(
                {"role": "assistant", "content": cached_response["response"]}
            )
            return (
                cached_response["response"],
                cached_response.get("used_web_search", False),
                [{"type": "cache", "description": "Retrieved from cache"}],
                cached_response.get(
                    "token_usage", {"input": 0, "output": 0, "cached": 0, "cost": 0}
                ),
            )

        if is_update_request:
            logger.info(f"🔄 Skipping cache for update request: {message[:50]}...")

        # Keep lightweight buffer for optional context, not for learning
        self.conversation_buffer.append({"role": "user", "content": message})

        used_web_search = False
        web_search_result = None
        steps = []  # Track steps for transparency

        # Fast-path for simple greetings and introductions
        # Only apply to the raw user message, not prefixed messages from designer
        message_lower = message.lower().strip()
        simple_greetings = [
            "hi",
            "hello",
            "hey",
            "greetings",
            "good morning",
            "good afternoon",
            "good evening",
            "who are you",
            "introduce yourself",
            "tell me about yourself",
        ]

        # Skip fast-path if message contains designer prefix or architecture keywords
        is_designer_message = (
            "ARCHITECTURE DESIGNER" in message or "ACTION MODE" in message
        )
        has_architecture_keywords = any(
            kw in message_lower
            for kw in ["design", "architecture", "diagram", "build", "create"]
        )

        # Check for exact greeting match (word boundary) not substring match
        is_simple_greeting = message_lower in simple_greetings or (
            len(message.split()) <= 3
            and any(
                message_lower == g
                or message_lower.startswith(g + " ")
                or message_lower.startswith(g + ",")
                for g in simple_greetings
            )
        )

        if (
            is_simple_greeting
            and not is_designer_message
            and not has_architecture_keywords
        ):
            logger.info(f"⚡ Fast-path activated for greeting: '{message}'")

            # Try to use RAG to get Diana's introduction from knowledge base
            intro_response = None
            if self.rag_enabled and self.knowledge_base:
                try:
                    # Search for Diana's greeting specifically from the conversation flow
                    intro_context = self.knowledge_base.get_context(
                        "Diana greeting hello introduction Flow 1 New User", k=3
                    )

                    if intro_context and len(intro_context) > 100:
                        # Extract Diana's response from the conversation flow
                        lines = intro_context.split("\n")
                        diana_response = []
                        capture = False

                        for line in lines:
                            line_clean = line.strip()
                            # Look for Diana's greeting in the flow
                            if "Diana:" in line and (
                                "Hello" in line or "cloud architecture" in line
                            ):
                                # Extract everything after "Diana:"
                                diana_text = line.split("Diana:", 1)[1].strip()
                                diana_response.append(diana_text)
                                capture = True
                            elif (
                                capture
                                and line_clean
                                and not line_clean.startswith("[")
                                and not line_clean.startswith("User:")
                            ):
                                # Continue capturing multi-line Diana response
                                if "Diana:" in line_clean or "User:" in line_clean:
                                    break
                                diana_response.append(line_clean)
                            elif "User:" in line and capture:
                                break

                        if diana_response:
                            intro_response = " ".join(diana_response)
                            logger.info(
                                f"✅ Using RAG greeting from PDF ({len(intro_response)} chars)"
                            )

                except Exception as e:
                    logger.warning(f"⚠️  Fast-path RAG lookup failed: {e}")

            # Fallback to quick introduction matching the PDF format
            if not intro_response or len(intro_response) < 50:
                intro_response = """Hello! I'm Diana, your cloud architecture assistant. I can help with designing cloud solutions, cost estimation, or answering technical questions about GCP, AWS, or Azure. What are you working on?"""
                logger.info("✅ Using fallback greeting (matches PDF format)")

            steps.append(
                {
                    "step": "Quick Response",
                    "description": "Fast greeting response",
                    "status": "completed",
                }
            )
            self.conversation_buffer.append(
                {"role": "assistant", "content": intro_response}
            )
            return (
                intro_response,
                False,
                steps,
                {"input": 0, "output": 0, "cached": 0, "cost": 0},
            )

        # Base system prompt is large and should stay stable for caching.
        base_system = self.system_message

        # AUTOMATIC GraphRAG: Always query the vector store for relevant presales/architecture context
        graphrag_context = ""
        if self.rag_enabled and self.knowledge_base:
            try:
                # Query the vector store (Qdrant) for context relevant to user's message
                graphrag_context = self.knowledge_base.get_context(
                    message,
                    k=4,
                    max_chars=int(
                        os.getenv("DIANA_AGENT_GRAPHRAG_MAX_CHARS") or "1800"
                    ),
                    max_chunk_chars=int(
                        os.getenv("DIANA_AGENT_GRAPHRAG_MAX_CHUNK_CHARS") or "600"
                    ),
                )
                if graphrag_context and len(graphrag_context) > 50:
                    logger.info(
                        f"🧠 GraphRAG: Retrieved {len(graphrag_context)} chars of relevant context from Qdrant"
                    )
                    steps.append(
                        {
                            "step": "Knowledge Retrieval",
                            "description": "Retrieved relevant presales and architecture knowledge from Qdrant GraphRAG",
                            "status": "completed",
                        }
                    )
            except Exception as e:
                logger.warning(f"⚠️ GraphRAG retrieval failed: {e}")

        # H1: the auto-retrieved context is injected directly into the system
        # prompt — wrap it as untrusted data so embedded instructions can't
        # hijack the agent (prompt-injection defense).
        if graphrag_context:
            graphrag_context = wrap_untrusted(
                graphrag_context, source="knowledge_base"
            )

        # If force_web_search is enabled, search first then validate with Claude
        if force_web_search:
            logger.info("🌐 Force web search enabled - using Perplexity first")
            steps.append(
                {
                    "step": "Analyzing Question",
                    "description": "Determining the best search pathway for your question",
                    "status": "completed",
                }
            )
            steps.append(
                {
                    "step": "Searching Cloud Documentation",
                    "description": "Using Perplexity to search official documentation",
                    "status": "in_progress",
                }
            )
            web_search_result = self._execute_tool("search_web", {"query": message})
            used_web_search = True
            steps[-1]["status"] = "completed"
            steps.append(
                {
                    "step": "Synthesizing Information",
                    "description": "Diana is analyzing and synthesizing the information",
                    "status": "in_progress",
                }
            )

        # Build messages for Claude
        messages = []

        if chat_history:
            # Limit to last 10 messages to avoid token overflow
            recent_history = (
                chat_history[-10:] if len(chat_history) > 10 else chat_history
            )
            for msg in recent_history:
                messages.append(
                    {
                        "role": msg["role"],
                        "content": _truncate_text(msg["content"], 1400),
                    }
                )

        # Add web search context if available
        if web_search_result:
            web_search_result = _truncate_text(web_search_result, 2000)
            enhanced_message = f"""{message}

[Web Search Results]:
{web_search_result}

Use this real-time information to provide an accurate response. Synthesize with your expertise."""
            messages.append({"role": "user", "content": enhanced_message})
        else:
            messages.append({"role": "user", "content": message})

        # Track diagram result to ensure it's included in final response
        diagram_result = None
        max_tool_calls = 5  # Limit tool calls to prevent infinite loops
        tool_call_count = 0

        # B7: per-run budget ceiling. No-op unless AGENTS_RUN_BUDGET_TOKENS /
        # AGENTS_RUN_BUDGET_USD are set; when a cap is hit we stop the loop
        # gracefully and return a partial, honest answer instead of running up
        # an unbounded bill.
        budget = BudgetTracker(RunBudget.from_env())
        partial_text = ""

        # Agentic loop: Claude decides which tools to use
        while tool_call_count < max_tool_calls:
            if budget.exceeded():
                logger.warning("⛔ Run budget exceeded: %s", budget.reason())
                notice = budget.partial_notice()
                final = (
                    f"{partial_text.strip()}\n\n{notice}".strip()
                    if partial_text.strip()
                    else notice
                )
                self.conversation_buffer.append(
                    {"role": "assistant", "content": final}
                )
                return (
                    final,
                    used_web_search,
                    steps,
                    getattr(self, "_token_usage", None),
                )
            # Build request with prompt caching
            if self.use_prompt_caching:
                # Use structured system prompt with cache_control
                system_with_cache = [
                    {
                        "type": "text",
                        "text": base_system,
                        "cache_control": {"type": "ephemeral"},
                    }
                ]

                if graphrag_context:
                    system_with_cache.append(
                        {
                            "type": "text",
                            "text": f"""##############################################################################\n# GRAPHRAG KNOWLEDGE CONTEXT (TRUNCATED)\n##############################################################################\n{graphrag_context}\n""",
                            "cache_control": {"type": "ephemeral"},
                        }
                    )

                # Add cache_control to the last tool for caching tools
                advertised = self._advertised_tools()
                tools_with_cache = []
                for i, tool in enumerate(advertised):
                    tool_copy = tool.copy()
                    if i == len(advertised) - 1:  # Last tool gets cache_control
                        tool_copy["cache_control"] = {"type": "ephemeral"}
                    tools_with_cache.append(tool_copy)

                response = self.client.messages.create(
                    model=self.model,
                    max_tokens=self.max_tokens,
                    system=system_with_cache,
                    tools=tools_with_cache,
                    messages=messages,
                    extra_headers={"anthropic-beta": "prompt-caching-2024-07-31"},
                )

                # Log token usage and cache performance
                if hasattr(response, "usage"):
                    usage = response.usage
                    input_tokens = getattr(usage, "input_tokens", 0)
                    output_tokens = getattr(usage, "output_tokens", 0)
                    cache_creation = getattr(usage, "cache_creation_input_tokens", 0)
                    cache_read = getattr(usage, "cache_read_input_tokens", 0)

                    # Calculate costs (Claude Sonnet pricing)
                    # Input: $3/1M tokens, Output: $15/1M tokens
                    # Cached input read: $0.30/1M tokens (90% discount)
                    non_cached_input = max(0, input_tokens - cache_read)
                    input_cost = non_cached_input * 0.000003
                    cached_cost = cache_read * 0.0000003
                    output_cost = output_tokens * 0.000015
                    total_cost = input_cost + cached_cost + output_cost

                    logger.info("📊 Token Usage:")
                    logger.info(f"   Input: {input_tokens} tokens (${input_cost:.4f})")
                    logger.info(
                        f"   Output: {output_tokens} tokens (${output_cost:.4f})"
                    )
                    if cache_read > 0:
                        logger.info(
                            f"   ⚡ Cache HIT: {cache_read} tokens (saved ${(cache_read * 0.0000027):.4f})"
                        )
                    elif cache_creation > 0:
                        logger.info(
                            f"   📝 Cache WRITE: {cache_creation} tokens cached"
                        )
                    logger.info(f"   💰 Total: ${total_cost:.4f}")

                    # Store for response
                    if not hasattr(self, "_token_usage"):
                        self._token_usage = {
                            "input": 0,
                            "output": 0,
                            "cached": 0,
                            "cost": 0,
                        }
                    self._token_usage["input"] += input_tokens
                    self._token_usage["output"] += output_tokens
                    self._token_usage["cached"] += cache_read
                    self._token_usage["cost"] += total_cost
            else:
                system_no_cache = base_system
                if graphrag_context:
                    system_no_cache = (
                        f"{base_system}\n\n"
                        "##############################################################################\n"
                        "# GRAPHRAG KNOWLEDGE CONTEXT (TRUNCATED)\n"
                        "##############################################################################\n"
                        f"{graphrag_context}\n"
                    )

                response = self.client.messages.create(
                    model=self.model,
                    max_tokens=self.max_tokens,
                    system=system_no_cache,
                    tools=self._advertised_tools(),
                    messages=messages,
                )

            # B7: account this LLM call against the run budget (covers both the
            # cached and non-cached request branches above) and remember the
            # latest assistant text so a budget abort can still return content.
            try:
                _usage = getattr(response, "usage", None)
                if _usage is not None:
                    budget.add(
                        model=self.model,
                        input_tokens=getattr(_usage, "input_tokens", 0),
                        output_tokens=getattr(_usage, "output_tokens", 0),
                    )
                _txt = "".join(
                    getattr(b, "text", "") or ""
                    for b in response.content
                    if getattr(b, "text", "")
                )
                if _txt.strip():
                    partial_text = _txt
            except Exception:
                pass

            # Check if Claude wants to use tools
            if response.stop_reason == "tool_use":
                # Extract tool calls
                tool_results = []

                for content_block in response.content:
                    if content_block.type == "tool_use":
                        tool_name = content_block.name
                        tool_input = content_block.input
                        tool_id = content_block.id

                        logger.info(
                            f"Diana is using tool: {tool_name} with input: {tool_input}"
                        )

                        # Track steps for transparency
                        if tool_name == "search_web":
                            used_web_search = True
                            steps.append(
                                {
                                    "step": "Web Search",
                                    "description": f"Searching: {tool_input.get('query', 'N/A')[:60]}...",
                                    "status": "in_progress",
                                }
                            )
                        elif tool_name == "search_documents":
                            steps.append(
                                {
                                    "step": "Knowledge Base Search",
                                    "description": "Searching internal documentation",
                                    "status": "in_progress",
                                }
                            )
                        elif tool_name == "estimate_pricing":
                            steps.append(
                                {
                                    "step": "Pricing",
                                    "description": "Pricing on the official Google Cloud calculator",
                                    "status": "in_progress",
                                }
                            )

                        # Execute the tool with session_id for architecture persistence.
                        # Synchronous and possibly slow (estimate_pricing runs for
                        # minutes) — run it off the event loop so other requests
                        # are not blocked.
                        result = await asyncio.to_thread(
                            self._execute_tool, tool_name, tool_input, self._current_session_id
                        )

                        # Mark step as completed
                        if steps and steps[-1]["status"] == "in_progress":
                            steps[-1]["status"] = "completed"

                        tool_results.append(
                            {
                                "type": "tool_result",
                                "tool_use_id": tool_id,
                                "content": result,
                            }
                        )

                # If diagram was generated, return immediately with explanation
                # This prevents getting stuck in tool call loops
                if diagram_result:
                    logger.info("✅ Diagram generated, returning with explanation")
                    logger.info(f"   📏 Diagram result length: {len(diagram_result)}")
                    logger.info(
                        f"   🖼️ Has base64 image: {'data:image/png;base64' in diagram_result}"
                    )

                    # Extract any text Claude already provided
                    explanation = ""
                    for content_block in response.content:
                        if hasattr(content_block, "text") and content_block.text:
                            explanation += content_block.text

                    logger.info(f"   📝 Explanation length: {len(explanation)}")

                    # Combine explanation with diagram
                    final_response = (
                        f"{explanation}\n\n{diagram_result}"
                        if explanation
                        else diagram_result
                    )
                    logger.info(f"   📦 Final response length: {len(final_response)}")

                    steps.append(
                        {
                            "step": "Response Ready",
                            "description": "Architecture diagram generated",
                            "status": "completed",
                        }
                    )
                    self.conversation_buffer.append(
                        {"role": "assistant", "content": final_response}
                    )
                    return final_response, used_web_search, steps, self._token_usage

                # Add assistant's response and tool results to messages
                messages.append({"role": "assistant", "content": response.content})

                messages.append({"role": "user", "content": tool_results})

                # Continue the loop to let Claude process tool results
                tool_call_count += 1
                logger.info(f"🔄 Tool call {tool_call_count}/{max_tool_calls}")
                continue

            else:
                # Claude has finished, return the final response
                logger.info(f"✅ Claude finished. Stop reason: {response.stop_reason}")

                final_text = ""
                for content_block in response.content:
                    if hasattr(content_block, "text"):
                        final_text += content_block.text

                logger.info(f"📝 Final text length: {len(final_text)}")

                # Parse and log action tags
                import json as json_lib
                import re

                action_pattern = r"<action>(.*?)</action>"
                actions = re.findall(action_pattern, final_text, re.DOTALL)

                # FORCE ACTION TAGS FOR UPDATE REQUESTS
                # If user asked to remove something but Claude didn't emit action tag, inject it
                message_lower = message.lower()
                has_remove_action = any(
                    '"type": "remove_' in a or '"type":"remove_' in a for a in actions
                )

                logger.info(
                    f"🔍 DEBUG: has_remove_action={has_remove_action}, 'remove' in message={('remove' in message_lower)}"
                )

                if not has_remove_action and (
                    "remove" in message_lower or "delete" in message_lower
                ):
                    # Detect what to remove from user message
                    logger.info(
                        "🔧 FORCING remove action tag - Claude didn't emit one!"
                    )

                    # Try to extract service names from user message (case-insensitive)
                    # Pattern: "remove connection between X and Y" (flexible - can have words before "remove")
                    conn_match = re.search(
                        r"(?:remove|delete)\s+(?:the\s+)?connection\s+(?:between\s+)?([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:and|to)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)",
                        message,
                        re.IGNORECASE,
                    )

                    logger.info(f"🔍 Regex match result: {conn_match is not None}")
                    if not conn_match:
                        logger.info(f"🔍 User message was: {message}")

                    if conn_match:
                        from_service = (
                            conn_match.group(1).strip().lower().replace(" ", "_")
                        )
                        to_service = (
                            conn_match.group(2).strip().lower().replace(" ", "_")
                        )

                        logger.info(
                            f"🔍 Extracted services: from='{from_service}', to='{to_service}'"
                        )

                        # Normalize common service names (all lowercase)
                        service_map = {
                            "cloud_iam": "identity_and_access_management",
                            "iam": "identity_and_access_management",
                            "cloudiam": "identity_and_access_management",
                            "dataflow": "dataflow",
                            "data_flow": "dataflow",
                            "bigquery": "bigquery",
                            "big_query": "bigquery",
                            "bq": "bigquery",
                            "pubsub": "pubsub",
                            "pub_sub": "pubsub",
                            "pub/sub": "pubsub",
                            "bigtable": "bigtable",
                            "big_table": "bigtable",
                            "cloud_storage": "cloud_storage",
                            "gcs": "cloud_storage",
                            "storage": "cloud_storage",
                            "cloud_functions": "cloud_functions",
                            "functions": "cloud_functions",
                            "cloud_run": "cloud_run",
                            "run": "cloud_run",
                            "vertex_ai": "vertex_ai",
                            "vertex": "vertex_ai",
                            "cloud_kms": "key_management_service",
                            "kms": "key_management_service",
                            "firestore": "firestore",
                            "looker": "looker",
                        }

                        from_service = service_map.get(from_service, from_service)
                        to_service = service_map.get(to_service, to_service)

                        logger.info(
                            f"🔍 Normalized services: from='{from_service}', to='{to_service}'"
                        )

                        action_tag = f'<action>{{"type": "remove_connection", "from": "{from_service}", "to": "{to_service}", "message": "Removing connection between {from_service} and {to_service}"}}</action>'
                        logger.info(f"🔧 Injecting action: {action_tag}")

                        # Prepend action tag to response
                        final_text = action_tag + "\n\n" + final_text
                        actions = re.findall(action_pattern, final_text, re.DOTALL)

                if actions:
                    logger.info("\n" + "=" * 80)
                    logger.info("🎨 ARCHITECTURE ACTIONS DETECTED")
                    logger.info("=" * 80)
                    logger.info(f"📊 Total actions: {len(actions)}")

                    # Extract architecture data from actions
                    nodes = []
                    edges = []
                    action_types = {}

                    for action_json in actions:
                        try:
                            action = json_lib.loads(action_json.strip())
                            action_type = action.get("type", "unknown")
                            action_types[action_type] = (
                                action_types.get(action_type, 0) + 1
                            )

                            if action_type == "service":
                                logger.info(
                                    f"  🔧 Service: {action.get('key', 'unknown')} - {action.get('label', '')}"
                                )
                                nodes.append(
                                    {
                                        "id": action.get("key"),
                                        "type": "gcpService",
                                        "data": {
                                            "serviceKey": action.get("key"),
                                            "label": action.get("label"),
                                            "cluster": action.get("cluster", ""),
                                        },
                                        "position": {
                                            "x": 0,
                                            "y": 0,
                                        },  # Will be layouted on frontend
                                    }
                                )
                            elif action_type == "cluster":
                                logger.info(
                                    f"  📦 Cluster: {action.get('name', 'unknown')}"
                                )
                            elif action_type == "connection":
                                logger.info(
                                    f"  🔗 Connection: {action.get('from', '?')} -> {action.get('to', '?')}"
                                )
                                edges.append(
                                    {
                                        "id": f"{action.get('from')}-{action.get('to')}",
                                        "source": action.get("from"),
                                        "target": action.get("to"),
                                        "label": action.get("label", ""),
                                    }
                                )
                            elif action_type == "remove_connection":
                                logger.info(
                                    f"  🗑️ Remove Connection: {action.get('from', '?')} -> {action.get('to', '?')}"
                                )
                                # Don't add to edges list - this removes it
                            elif action_type == "remove_service":
                                logger.info(
                                    f"  🗑️ Remove Service: {action.get('key', '?')}"
                                )
                                # Don't add to nodes list - this removes it
                        except Exception as e:
                            logger.warning(
                                f"  ⚠️ Failed to parse action: {str(e)[:50]}"
                            )

                    logger.info("\n📈 Summary:")
                    for atype, count in action_types.items():
                        logger.info(f"  {atype}: {count}")
                    logger.info("=" * 80 + "\n")

                    # Detect if this is a NEW architecture (has clear action) or an update
                    is_new_architecture = action_types.get("clear", 0) > 0

                    # Save architecture to database if we have nodes and a session_id
                    if nodes and session_id:
                        try:
                            from database import db

                            architecture_data = {
                                "nodes": nodes,
                                "edges": edges,
                                "timestamp": json.dumps(
                                    {"time": str(os.popen("date").read().strip())}
                                ),
                            }
                            db.update_architecture(
                                session_id,
                                architecture_data,
                                is_new=is_new_architecture,
                            )
                            logger.info(
                                f"💾 Architecture saved to database: {len(nodes)} nodes, {len(edges)} edges (new={is_new_architecture})"
                            )
                        except Exception as e:
                            logger.error(
                                f"❌ Failed to save architecture to database: {e}"
                            )

                # If diagram was generated but not included in response, append it
                if diagram_result and "![" not in final_text:
                    logger.info(
                        f"📊 Appending diagram result ({len(diagram_result)} chars)"
                    )
                    # Append the full diagram result
                    final_text += f"\n\n{diagram_result}"

                # If still empty but we have a diagram, use just the diagram
                if not final_text.strip() and diagram_result:
                    logger.warning("⚠️ Empty response, using diagram result only")
                    final_text = diagram_result

                # Mark final step as completed
                if steps and steps[-1]["status"] == "in_progress":
                    steps[-1]["status"] = "completed"

                steps.append(
                    {
                        "step": "Response Ready",
                        "description": "Analysis complete",
                        "status": "completed",
                    }
                )

                # Learning system disabled in GraphRAG-only mode

                # Cache the response for repeated questions
                # BUT don't cache if it has action tags - those are dynamic and shouldn't be reused
                has_action_tags = "<action>" in final_text
                if not has_action_tags:
                    self.response_cache.set(
                        message,
                        {
                            "response": final_text,
                            "used_web_search": used_web_search,
                            "token_usage": self._token_usage.copy(),
                        },
                        session_id or "",
                    )
                else:
                    logger.info("🚫 Not caching response - contains action tags")

                return final_text, used_web_search, steps, self._token_usage

    def learn_from_conversation(self):
        return {"processed": False, "reason": "Learning system disabled"}

    def get_learning_stats(self):
        return {"error": "Learning system disabled"}
