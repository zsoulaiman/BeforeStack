#!/usr/bin/env python3
"""
Qdrant GraphRAG Ingestion Pipeline

Extracts text (and optional entities) from documents and stores chunk
embeddings in Qdrant for vector retrieval (Neo4j removed),
with multimodal PDF support (image extraction + Claude Vision descriptions).

Features:
- Knowledge graph construction with entities and relationships
- Multimodal PDF processing (text + images via Claude Vision)
- Parallel file processing with ThreadPoolExecutor
- File hash tracking to skip already-processed files
- Retry logic with exponential backoff

Usage:
    python -m graphrag.ingest_files [--folder PATH] [--force] [--workers N]

Default folder: ./RAG/data
"""

import argparse
import base64
import hashlib
import json
import os
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from config.models import model_work
from logging_config import get_logger

logger = get_logger(__name__)

# Entity types for Diana's domain (100 types across 9 categories)
DIANA_ENTITY_TYPES = [
    # CLOUD INFRASTRUCTURE (15)
    "CloudProvider",
    "Service",
    "Product",
    "Feature",
    "Limitation",
    "SKU",
    "Region",
    "AvailabilityZone",
    "EdgeLocation",
    "Quota",
    "ResourceType",
    "Instance",
    "Endpoint",
    "Network",
    "VPC",
    # ARCHITECTURE & DESIGN (15)
    "Architecture",
    "Pattern",
    "AntiPattern",
    "Component",
    "Workload",
    "Tier",
    "Layer",
    "Module",
    "Technology",
    "Framework",
    "Integration",
    "API",
    "Protocol",
    "DataFlow",
    "Blueprint",
    # FINOPS & COST (15)
    "PricingModel",
    "CostComponent",
    "Discount",
    "Commitment",
    "Reservation",
    "SavingsPlan",
    "Budget",
    "CostDriver",
    "CostSaving",
    "Benchmark",
    "TCO",
    "ROI",
    "CostAnomaly",
    "CostForecast",
    "CostAllocation",
    # GOVERNANCE & COMPLIANCE (13)
    "SecurityControl",
    "ComplianceStandard",
    "Certification",
    "Policy",
    "SLA",
    "RiskFactor",
    "AuditRequirement",
    "DataResidency",
    "PrivacyRegulation",
    "AccessControl",
    "EncryptionStandard",
    "Vulnerability",
    "ThreatModel",
    # OPERATIONS & RELIABILITY (12)
    "Metric",
    "Alert",
    "Threshold",
    "Incident",
    "Runbook",
    "SLO",
    "SLI",
    "ErrorBudget",
    "FailureMode",
    "RecoveryStrategy",
    "BackupPolicy",
    "DisasterRecovery",
    # PERFORMANCE (8)
    "PerformanceTier",
    "LatencyTarget",
    "ThroughputLimit",
    "IOPS",
    "Bandwidth",
    "ScalingPolicy",
    "Bottleneck",
    "Optimization",
    # DATA & AI/ML (10)
    "DataStore",
    "DataFormat",
    "DataPipeline",
    "MLModel",
    "TrainingJob",
    "InferenceEndpoint",
    "Dataset",
    "FeatureStore",
    "ModelRegistry",
    "Experiment",
    # MIGRATION (8)
    "MigrationPath",
    "MigrationStrategy",
    "LegacySystem",
    "TargetState",
    "Dependency",
    "RefactorPattern",
    "StranglerFig",
    "Cutover",
    # BUSINESS CONTEXT (4)
    "UseCase",
    "Industry",
    "CustomerSegment",
    "Requirement",
]

# Relationship types for Diana's domain (100 types across 9 categories)
DIANA_RELATIONSHIP_TYPES = [
    # STRUCTURAL (12)
    "PROVIDES",
    "CONTAINS",
    "PART_OF",
    "BELONGS_TO",
    "INSTANCE_OF",
    "DEPLOYED_IN",
    "HOSTED_ON",
    "RUNS_ON",
    "COMPOSED_OF",
    "PARENT_OF",
    "CHILD_OF",
    "VERSION_OF",
    # CAPABILITIES (12)
    "HAS_FEATURE",
    "HAS_LIMITATION",
    "SUPPORTS",
    "ENABLES",
    "EXPOSES",
    "IMPLEMENTS",
    "SCALES_TO",
    "EXTENDS",
    "ABSTRACTS",
    "WRAPS",
    "EMITS",
    "CONSUMES",
    # DEPENDENCIES (10)
    "REQUIRES",
    "DEPENDS_ON",
    "INTEGRATES_WITH",
    "COMPATIBLE_WITH",
    "CONFLICTS_WITH",
    "PREREQUISITE_FOR",
    "BLOCKS",
    "TRIGGERED_BY",
    "CALLS",
    "INVOKES",
    # FINOPS (15)
    "COSTS",
    "PRICED_BY",
    "HAS_DISCOUNT",
    "COMMITTED_TO",
    "RESERVED_AS",
    "REDUCES_COST",
    "INCREASES_COST",
    "IMPACTS_TCO",
    "BENCHMARKED_AGAINST",
    "BUDGETED_UNDER",
    "ALLOCATED_TO",
    "FORECASTED_AT",
    "ANOMALY_IN",
    "SAVES",
    "WASTES",
    # GOVERNANCE (12)
    "CERTIFIED_FOR",
    "COMPLIES_WITH",
    "ENFORCES",
    "MITIGATES",
    "AUDITED_BY",
    "GOVERNED_BY",
    "VIOLATES",
    "ENCRYPTS_WITH",
    "PROTECTS",
    "EXPOSES_RISK",
    "REMEDIATES",
    "CONTROLS",
    # OPERATIONS & RELIABILITY (12)
    "MONITORS",
    "ALERTS_ON",
    "TRIGGERS",
    "RECOVERS_TO",
    "FAILS_TO",
    "BACKS_UP_TO",
    "REPLICATES_TO",
    "RESTORES_FROM",
    "DEGRADES_TO",
    "TOLERATES",
    "RETRIES",
    "CIRCUITS_TO",
    # PERFORMANCE (8)
    "OPTIMIZES",
    "THROTTLES",
    "CACHES",
    "LOAD_BALANCES",
    "RATE_LIMITS",
    "QUEUES",
    "BATCHES",
    "PARALLELIZES",
    # DATA FLOW (10)
    "READS_FROM",
    "WRITES_TO",
    "STREAMS_TO",
    "TRANSFORMS",
    "ENRICHES",
    "VALIDATES",
    "AGGREGATES",
    "PARTITIONS",
    "INDEXES",
    "QUERIES",
    # DECISION & COMPARISON (9)
    "COMPETES_WITH",
    "ALTERNATIVE_TO",
    "REPLACES",
    "MIGRATES_TO",
    "RECOMMENDED_FOR",
    "TRADEOFF_WITH",
    "PREFERRED_OVER",
    "SUITS",
    "SUPERSEDES",
]

# Supported file types
SUPPORTED_EXTENSIONS = {".pdf", ".txt", ".md", ".docx"}

# Default paths
DEFAULT_DATA_FOLDER = Path(__file__).parent.parent / "RAG" / "data"
PROCESSED_FILES_PATH = Path(__file__).parent.parent / "RAG" / ".processed_files_kg.json"

# Rate limiting
MAX_WORKERS = 3
BATCH_SIZE = 16
MAX_RETRIES = 3


@dataclass
class ProcessingResult:
    filepath: Path
    success: bool
    entities_count: int = 0
    relationships_count: int = 0
    chunks_count: int = 0
    error: Optional[str] = None


def load_processed_files() -> Dict[str, str]:
    """Load list of already processed files with their hashes."""
    if PROCESSED_FILES_PATH.exists():
        try:
            with open(PROCESSED_FILES_PATH, "r") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}


def save_processed_files(processed: Dict[str, str]):
    """Save list of processed files."""
    PROCESSED_FILES_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(PROCESSED_FILES_PATH, "w") as f:
        json.dump(processed, f, indent=2)


def get_file_hash(filepath: Path) -> str:
    """Get hash of file for change detection."""
    stat = filepath.stat()
    return hashlib.md5(
        f"{filepath}:{stat.st_mtime}:{stat.st_size}".encode()
    ).hexdigest()


def get_neo4j_driver():
    """Deprecated: Neo4j removed. Vector storage now uses the Qdrant retriever
    from ``graphrag.retrieval.get_vector_retriever_from_env``. Kept only so any
    stale import does not crash at module load; calling it is an error."""
    raise RuntimeError(
        "Neo4j removed — use get_vector_retriever_from_env() (Qdrant) instead"
    )


def extract_images_from_pdf(
    filepath: Path, max_images: int = 10
) -> List[Tuple[bytes, str]]:
    """Extract images from PDF using pymupdf."""
    images = []
    try:
        import fitz  # pymupdf

        doc = fitz.open(str(filepath))

        for page_num in range(min(len(doc), 50)):  # Limit to first 50 pages for images
            page = doc[page_num]
            image_list = page.get_images()

            for img_idx, img in enumerate(image_list[:3]):  # Max 3 images per page
                if len(images) >= max_images:
                    break

                try:
                    xref = img[0]
                    pix = fitz.Pixmap(doc, xref)

                    # Convert to PNG bytes
                    if pix.n - pix.alpha > 3:  # CMYK
                        pix = fitz.Pixmap(fitz.csRGB, pix)

                    img_bytes = pix.tobytes("png")
                    img_context = f"Page {page_num + 1}, Image {img_idx + 1}"
                    images.append((img_bytes, img_context))
                    pix = None
                except Exception:
                    continue

            if len(images) >= max_images:
                break

        doc.close()
    except ImportError:
        pass  # pymupdf not installed
    except Exception as e:
        logger.warning(f"      ⚠️ Image extraction failed: {str(e)[:50]}")

    return images


def describe_image_with_claude(
    image_bytes: bytes, context: str, anthropic_client
) -> str:
    """Use Claude Vision to describe an image."""
    try:
        base64_image = base64.standard_b64encode(image_bytes).decode("utf-8")

        response = anthropic_client.messages.create(
            model=model_work(),
            max_tokens=500,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": "image/png",
                                "data": base64_image,
                            },
                        },
                        {
                            "type": "text",
                            "text": f"Describe this image from a technical document ({context}). Focus on: diagrams, architecture, data flows, charts, or technical illustrations. Be concise (2-3 sentences). If it's just decorative or a logo, say 'Decorative image'.",
                        },
                    ],
                }
            ],
        )

        description = response.content[0].text.strip()
        if "decorative" in description.lower():
            return ""
        return f"\n[Image from {context}]: {description}\n"
    except Exception:
        return ""


def extract_text_from_pdf_multimodal(filepath: Path, anthropic_client=None) -> str:
    """Extract text and image descriptions from PDF."""
    text_parts = []

    # Extract text with pymupdf (better than pypdf for complex PDFs)
    try:
        import fitz

        doc = fitz.open(str(filepath))
        for page_num in range(len(doc)):
            page = doc[page_num]
            page_text = page.get_text()
            if page_text.strip():
                text_parts.append(f"[Page {page_num + 1}]\n{page_text}")
        doc.close()
    except ImportError:
        # Fallback to pypdf
        try:
            from pypdf import PdfReader

            reader = PdfReader(str(filepath))
            for page_num, page in enumerate(reader.pages):
                page_text = page.extract_text() or ""
                if page_text.strip():
                    text_parts.append(f"[Page {page_num + 1}]\n{page_text}")
        except Exception as e:
            logger.error(f"      ❌ PDF text extraction failed: {e}")
            return ""
    except Exception as e:
        logger.error(f"      ❌ PDF text extraction failed: {e}")
        return ""

    # Extract and describe images if Claude client available
    if anthropic_client:
        images = extract_images_from_pdf(filepath, max_images=5)
        if images:
            logger.info(
                f"      🖼️ Processing {len(images)} images with Claude Vision..."
            )
            for img_bytes, img_context in images:
                description = describe_image_with_claude(
                    img_bytes, img_context, anthropic_client
                )
                if description:
                    text_parts.append(description)
                time.sleep(0.5)  # Rate limiting

    return "\n\n".join(text_parts)


def extract_text_from_docx(filepath: Path) -> str:
    """Extract text from DOCX file."""
    try:
        import docx2txt

        return docx2txt.process(str(filepath))
    except Exception as e:
        logger.error(f"      ❌ Failed to extract DOCX: {e}")
        return ""


def extract_text_from_file(filepath: Path, anthropic_client=None) -> str:
    """Extract text from a file based on its extension."""
    ext = filepath.suffix.lower()

    if ext == ".pdf":
        return extract_text_from_pdf_multimodal(filepath, anthropic_client)
    elif ext == ".docx":
        return extract_text_from_docx(filepath)
    elif ext in {".txt", ".md"}:
        try:
            return filepath.read_text(encoding="utf-8")
        except Exception as e:
            logger.error(f"      ❌ Failed to read text file: {e}")
            return ""
    else:
        logger.warning(f"      ⚠️ Unsupported file type: {ext}")
        return ""


def ensure_kg_schema(driver):
    """Ensure Neo4j has the required constraints and indexes for knowledge graph."""
    with driver.session() as session:
        # Constraints for entity types
        for entity_type in DIANA_ENTITY_TYPES:
            try:
                session.run(f"""
                    CREATE CONSTRAINT {entity_type.lower()}_name IF NOT EXISTS 
                    FOR (n:{entity_type}) REQUIRE n.name IS UNIQUE
                """)
            except Exception:
                pass

        # Chunk constraint and vector index
        try:
            session.run(
                "CREATE CONSTRAINT chunk_id IF NOT EXISTS FOR (c:Chunk) REQUIRE c.id IS UNIQUE"
            )
        except Exception:
            pass

        try:
            session.run("""
                CREATE VECTOR INDEX chunk_embedding IF NOT EXISTS
                FOR (c:Chunk) ON (c.embedding)
                OPTIONS {indexConfig: {
                    `vector.dimensions`: 2048,
                    `vector.similarity_function`: 'cosine'
                }}
            """)
        except Exception:
            pass

        # Document node
        try:
            session.run(
                "CREATE CONSTRAINT document_id IF NOT EXISTS FOR (d:Document) REQUIRE d.id IS UNIQUE"
            )
        except Exception:
            pass

        # Fulltext index for entity search (key entity types)
        try:
            session.run("""
                CREATE FULLTEXT INDEX entity_name_fulltext IF NOT EXISTS
                FOR (n:Service|Product|CloudProvider|Technology|Feature|Architecture|Pattern|Component|DataStore|MLModel|SecurityControl|PricingModel|MigrationStrategy)
                ON EACH [n.name, n.description]
            """)
        except Exception:
            pass

        # Index for FinOps queries
        try:
            session.run("""
                CREATE INDEX cost_entity_idx IF NOT EXISTS
                FOR (n:CostComponent) ON (n.name)
            """)
        except Exception:
            pass


def extract_entities_with_llm(
    text: str, anthropic_client, source_name: str
) -> Tuple[List[Dict], List[Dict]]:
    """Use Claude to extract entities and relationships from text."""
    # Truncate very long texts
    max_chars = 15000
    if len(text) > max_chars:
        text = text[:max_chars] + "\n\n[... text truncated for processing ...]"

    prompt = f"""Extract entities and relationships from this technical document for a cloud architecture knowledge graph.

=== ENTITY CATEGORIES ===
CLOUD INFRASTRUCTURE: CloudProvider, Service, Product, Feature, Limitation, SKU, Region, AvailabilityZone, EdgeLocation, Quota, ResourceType, Instance, Endpoint, Network, VPC
ARCHITECTURE: Architecture, Pattern, AntiPattern, Component, Workload, Tier, Layer, Module, Technology, Framework, Integration, API, Protocol, DataFlow, Blueprint
FINOPS: PricingModel, CostComponent, Discount, Commitment, Reservation, SavingsPlan, Budget, CostDriver, CostSaving, Benchmark, TCO, ROI, CostAnomaly, CostForecast, CostAllocation
GOVERNANCE: SecurityControl, ComplianceStandard, Certification, Policy, SLA, RiskFactor, AuditRequirement, DataResidency, PrivacyRegulation, AccessControl, EncryptionStandard, Vulnerability, ThreatModel
OPERATIONS: Metric, Alert, Threshold, Incident, Runbook, SLO, SLI, ErrorBudget, FailureMode, RecoveryStrategy, BackupPolicy, DisasterRecovery
PERFORMANCE: PerformanceTier, LatencyTarget, ThroughputLimit, IOPS, Bandwidth, ScalingPolicy, Bottleneck, Optimization
DATA/AI: DataStore, DataFormat, DataPipeline, MLModel, TrainingJob, InferenceEndpoint, Dataset, FeatureStore, ModelRegistry, Experiment
MIGRATION: MigrationPath, MigrationStrategy, LegacySystem, TargetState, Dependency, RefactorPattern, StranglerFig, Cutover
BUSINESS: UseCase, Industry, CustomerSegment, Requirement

=== RELATIONSHIP CATEGORIES ===
STRUCTURAL: PROVIDES, CONTAINS, PART_OF, BELONGS_TO, INSTANCE_OF, DEPLOYED_IN, HOSTED_ON, RUNS_ON, COMPOSED_OF
CAPABILITIES: HAS_FEATURE, HAS_LIMITATION, SUPPORTS, ENABLES, EXPOSES, IMPLEMENTS, SCALES_TO, EXTENDS
DEPENDENCIES: REQUIRES, DEPENDS_ON, INTEGRATES_WITH, COMPATIBLE_WITH, CONFLICTS_WITH, PREREQUISITE_FOR, CALLS, INVOKES
FINOPS: COSTS, PRICED_BY, HAS_DISCOUNT, COMMITTED_TO, REDUCES_COST, INCREASES_COST, IMPACTS_TCO, SAVES, WASTES
GOVERNANCE: CERTIFIED_FOR, COMPLIES_WITH, ENFORCES, MITIGATES, GOVERNED_BY, VIOLATES, PROTECTS, CONTROLS
OPERATIONS: MONITORS, ALERTS_ON, TRIGGERS, RECOVERS_TO, FAILS_TO, BACKS_UP_TO, REPLICATES_TO, TOLERATES
PERFORMANCE: OPTIMIZES, THROTTLES, CACHES, LOAD_BALANCES, RATE_LIMITS, QUEUES, BATCHES
DATA_FLOW: READS_FROM, WRITES_TO, STREAMS_TO, TRANSFORMS, ENRICHES, VALIDATES, AGGREGATES, QUERIES
COMPARISON: COMPETES_WITH, ALTERNATIVE_TO, REPLACES, MIGRATES_TO, RECOMMENDED_FOR, TRADEOFF_WITH, PREFERRED_OVER

Return ONLY valid JSON:
{{
  "entities": [
    {{"type": "Service", "name": "Cloud Run", "description": "Serverless container platform on GCP"}},
    {{"type": "PricingModel", "name": "Pay-per-request", "description": "Charged per invocation with no idle cost"}},
    {{"type": "Pattern", "name": "Event-driven architecture", "description": "Async processing via events"}}
  ],
  "relationships": [
    {{"source": "Cloud Run", "target": "Google Cloud", "type": "BELONGS_TO"}},
    {{"source": "Cloud Run", "target": "Pay-per-request", "type": "PRICED_BY"}},
    {{"source": "Cloud Run", "target": "Cloud Functions", "type": "ALTERNATIVE_TO"}}
  ]
}}

Extract up to 50 entities and 60 relationships. Prioritize:
1. Named cloud services, products, SKUs with specific details
2. Cost/pricing information (discounts, commitments, TCO factors)
3. Architecture patterns and anti-patterns
4. Security controls and compliance standards
5. Performance characteristics and SLAs
6. Migration paths and dependencies

DOCUMENT:
{text}

JSON OUTPUT:"""

    try:
        response = anthropic_client.messages.create(
            model=model_work(),
            max_tokens=4000,
            messages=[{"role": "user", "content": prompt}],
        )

        response_text = response.content[0].text.strip()

        # Extract JSON from response
        if "```json" in response_text:
            response_text = response_text.split("```json")[1].split("```")[0]
        elif "```" in response_text:
            response_text = response_text.split("```")[1].split("```")[0]

        data = json.loads(response_text)
        entities = data.get("entities", [])
        relationships = data.get("relationships", [])

        # Add source to entities
        for entity in entities:
            entity["source_document"] = source_name

        return entities, relationships

    except json.JSONDecodeError as e:
        logger.warning(f"      ⚠️ JSON parse error: {str(e)[:50]}")
        return [], []
    except Exception as e:
        logger.warning(f"      ⚠️ Entity extraction error: {str(e)[:50]}")
        return [], []


def store_knowledge_graph(
    driver,
    entities: List[Dict],
    relationships: List[Dict],
    chunks: List[Dict],
    document_id: str,
    source_name: str,
):
    """Store extracted knowledge graph in Neo4j."""
    with driver.session() as session:
        # Create Document node
        session.run(
            """
            MERGE (d:Document {id: $id})
            SET d.name = $name, d.updated_at = datetime()
        """,
            {"id": document_id, "name": source_name},
        )

        # Create entity nodes
        for entity in entities:
            entity_type = entity.get("type", "Entity")
            if entity_type not in DIANA_ENTITY_TYPES:
                entity_type = "Entity"

            session.run(
                f"""
                MERGE (e:{entity_type} {{name: $name}})
                SET e.description = $description,
                    e.source_document = $source_document,
                    e.updated_at = datetime()
                WITH e
                MATCH (d:Document {{id: $doc_id}})
                MERGE (e)-[:EXTRACTED_FROM]->(d)
            """,
                {
                    "name": entity.get("name", "Unknown"),
                    "description": entity.get("description", ""),
                    "source_document": source_name,
                    "doc_id": document_id,
                },
            )

        # Create relationships
        for rel in relationships:
            rel_type = rel.get("type", "RELATED_TO")
            if rel_type not in DIANA_RELATIONSHIP_TYPES:
                rel_type = "RELATED_TO"

            # Find source and target entities (any type)
            session.run(
                f"""
                MATCH (source) WHERE source.name = $source_name
                MATCH (target) WHERE target.name = $target_name
                MERGE (source)-[r:{rel_type}]->(target)
                SET r.source_document = $doc_name, r.updated_at = datetime()
            """,
                {
                    "source_name": rel.get("source", ""),
                    "target_name": rel.get("target", ""),
                    "doc_name": source_name,
                },
            )

        # Store chunks with embeddings
        for chunk in chunks:
            session.run(
                """
                MERGE (c:Chunk {id: $id})
                SET c.text = $text,
                    c.source = $source,
                    c.embedding = $embedding,
                    c.chunk_index = $chunk_index,
                    c.updated_at = datetime()
                WITH c
                MATCH (d:Document {id: $doc_id})
                MERGE (c)-[:PART_OF]->(d)
            """,
                {
                    "id": chunk["id"],
                    "text": chunk["text"],
                    "source": source_name,
                    "embedding": chunk["embedding"],
                    "chunk_index": chunk.get("chunk_index", 0),
                    "doc_id": document_id,
                },
            )

            # Link chunks to mentioned entities
            for entity in entities:
                entity_name = entity.get("name", "")
                if entity_name.lower() in chunk["text"].lower():
                    session.run(
                        """
                        MATCH (c:Chunk {id: $chunk_id})
                        MATCH (e) WHERE e.name = $entity_name
                        MERGE (c)-[:MENTIONS]->(e)
                    """,
                        {"chunk_id": chunk["id"], "entity_name": entity_name},
                    )


def process_file_kg(
    filepath: Path,
    driver,
    jina_client,
    anthropic_client,
    force: bool = False,
    processed_files: Dict[str, str] = None,
) -> ProcessingResult:
    """Process a single file with knowledge graph extraction."""
    if processed_files is None:
        processed_files = load_processed_files()

    file_hash = get_file_hash(filepath)

    # Skip if already processed (unless force)
    if not force and str(filepath) in processed_files:
        if processed_files[str(filepath)] == file_hash:
            logger.info(f"  ⏭️  Skipping (already processed): {filepath.name}")
            return ProcessingResult(filepath, False)

    logger.info(f"  📄 Processing: {filepath.name}")

    # Extract text (with multimodal support for PDFs)
    text = extract_text_from_file(filepath, anthropic_client)
    if not text or len(text.strip()) < 100:
        logger.warning("      ⚠️ No text extracted or too short")
        return ProcessingResult(filepath, False, error="No text extracted")

    logger.info(f"      📝 Extracted {len(text):,} characters")

    # Extract entities and relationships
    logger.info("      🔍 Extracting entities and relationships...")
    entities, relationships = extract_entities_with_llm(
        text, anthropic_client, filepath.name
    )
    logger.info(
        f"      🏷️ Found {len(entities)} entities, {len(relationships)} relationships"
    )

    # Chunk text for vector search
    from .chunking import ChunkConfig, chunk_text

    chunk_config = ChunkConfig(chunk_size=1500, chunk_overlap=200)
    chunk_list = chunk_text(text, chunk_config)
    logger.info(f"      🔪 Created {len(chunk_list)} chunks")

    if not chunk_list:
        return ProcessingResult(filepath, False, error="No chunks created")

    # Generate embeddings with batching and retry
    logger.info("      🧠 Generating embeddings...")
    embeddings = []
    total_batches = (len(chunk_list) + BATCH_SIZE - 1) // BATCH_SIZE

    for batch_idx in range(0, len(chunk_list), BATCH_SIZE):
        batch = chunk_list[batch_idx : batch_idx + BATCH_SIZE]
        batch_num = batch_idx // BATCH_SIZE + 1

        for retry in range(MAX_RETRIES):
            try:
                batch_embeddings = jina_client.embed_passages(batch)
                embeddings.extend(batch_embeddings)
                if total_batches > 1:
                    logger.info(f"         📦 Batch {batch_num}/{total_batches} done")
                delay = 1.0 if total_batches > 20 else 0.5 if total_batches > 5 else 0.2
                time.sleep(delay)
                break
            except Exception as e:
                if retry < MAX_RETRIES - 1:
                    wait_time = (2**retry) * 2
                    logger.warning(
                        f"         ⚠️ Batch {batch_num} retry {retry + 1}..."
                    )
                    time.sleep(wait_time)
                else:
                    logger.error(f"         ❌ Batch {batch_num} failed: {str(e)[:50]}")
                    return ProcessingResult(
                        filepath, False, error=f"Embedding failed: {str(e)[:50]}"
                    )

    if len(embeddings) != len(chunk_list):
        return ProcessingResult(filepath, False, error="Embedding count mismatch")

    # Prepare chunks with embeddings
    source_name = filepath.name
    document_id = f"doc:{hashlib.md5(source_name.encode()).hexdigest()[:16]}"

    chunks_with_embeddings = []
    for i, (text_chunk, embedding) in enumerate(zip(chunk_list, embeddings)):
        chunk_id = f"{document_id}:chunk_{i}"
        chunks_with_embeddings.append(
            {
                "id": chunk_id,
                "text": text_chunk,
                "embedding": embedding,
                "chunk_index": i,
            }
        )

    # Store chunk embeddings in Qdrant (vector RAG). The entity/relationship
    # graph is best-effort and lives in the in-memory NetworkX store populated
    # via the /api/graphrag ingest+approve API; batch ingestion handles vectors.
    # NOTE: ``driver`` is a Qdrant vector retriever (see ingest_folder).
    logger.info(
        f"      💾 Storing {len(chunks_with_embeddings)} chunk embeddings in Qdrant..."
    )
    driver.upsert_chunks(
        [
            {
                "id": ch["id"],
                "text": ch["text"],
                "source": source_name,
                "page": ch.get("chunk_index"),
                "embedding": ch["embedding"],
            }
            for ch in chunks_with_embeddings
        ]
    )

    # Mark as processed
    processed_files[str(filepath)] = file_hash
    save_processed_files(processed_files)

    logger.info(
        f"      ✅ Done! {len(entities)} entities, {len(relationships)} rels, {len(chunks_with_embeddings)} chunks"
    )

    return ProcessingResult(
        filepath,
        True,
        entities_count=len(entities),
        relationships_count=len(relationships),
        chunks_count=len(chunks_with_embeddings),
    )


def ingest_folder(
    folder_path: Path, force: bool = False, max_workers: int = MAX_WORKERS
) -> int:
    """Ingest all files from a folder: embed chunks into Qdrant."""
    logger.info("\n🚀 Qdrant GraphRAG Ingestion Pipeline")
    logger.info(f"📁 Scanning folder: {folder_path}")
    logger.info(
        f"🔧 Entity types: {len(DIANA_ENTITY_TYPES)}, Relationship types: {len(DIANA_RELATIONSHIP_TYPES)}"
    )

    if not folder_path.exists():
        folder_path.mkdir(parents=True, exist_ok=True)
        logger.info(f"  📁 Created folder: {folder_path}")

    # Find all supported files
    files_to_process = []
    for ext in SUPPORTED_EXTENSIONS:
        files_to_process.extend(folder_path.glob(f"*{ext}"))
        files_to_process.extend(folder_path.glob(f"**/*{ext}"))

    files_to_process = sorted(set(files_to_process))

    if not files_to_process:
        logger.warning(f"\n⚠️ No files found with extensions: {SUPPORTED_EXTENSIONS}")
        return 0

    logger.info(f"📄 Found {len(files_to_process)} files to process")

    # Initialize clients
    from .embeddings_jina import get_jina_client_from_env

    jina_client = get_jina_client_from_env()
    if jina_client is None:
        logger.error("❌ JINA_API_KEY not set. Cannot generate embeddings.")
        return 0

    anthropic_api_key = os.getenv("ANTHROPIC_API_KEY")
    if not anthropic_api_key:
        logger.error("❌ ANTHROPIC_API_KEY not set. Cannot extract entities.")
        return 0

    from anthropic import Anthropic

    anthropic_client = Anthropic(api_key=anthropic_api_key)

    from .retrieval import get_vector_retriever_from_env

    retriever = get_vector_retriever_from_env()
    if retriever is None:
        logger.error(
            "❌ QDRANT_URL not set (or Jina unconfigured). Cannot store embeddings."
        )
        return 0

    processed_files = load_processed_files()

    # Process files (sequential for rate limiting)
    total_entities = 0
    total_relationships = 0
    total_chunks = 0
    processed_count = 0

    for i, filepath in enumerate(files_to_process, 1):
        logger.info(f"\n[{i}/{len(files_to_process)}]")
        try:
            result = process_file_kg(
                filepath,
                retriever,
                jina_client,
                anthropic_client,
                force,
                processed_files,
            )
            if result.success:
                processed_count += 1
                total_entities += result.entities_count
                total_relationships += result.relationships_count
                total_chunks += result.chunks_count
        except Exception as e:
            logger.error(f"      ❌ Error: {str(e)[:100]}")

    logger.info(f"\n{'='*60}")
    logger.info("✅ Knowledge Graph Ingestion Complete!")
    logger.info(f"   📄 Files processed: {processed_count}/{len(files_to_process)}")
    logger.info(f"   🏷️ Entities extracted: {total_entities}")
    logger.info(f"   🔗 Relationships created: {total_relationships}")
    logger.info(f"   📦 Chunks embedded: {total_chunks}")
    logger.info(f"{'='*60}")

    return processed_count


def main():
    parser = argparse.ArgumentParser(
        description="Ingest files into Neo4j Knowledge Graph for Diana AI"
    )
    parser.add_argument(
        "--folder",
        "-f",
        type=Path,
        default=DEFAULT_DATA_FOLDER,
        help=f"Folder containing files to ingest (default: {DEFAULT_DATA_FOLDER})",
    )
    parser.add_argument(
        "--force", action="store_true", help="Force re-processing of all files"
    )
    parser.add_argument(
        "--workers",
        "-w",
        type=int,
        default=MAX_WORKERS,
        help=f"Max parallel workers (default: {MAX_WORKERS})",
    )

    args = parser.parse_args()

    ingest_folder(args.folder, args.force, args.workers)


if __name__ == "__main__":
    main()
