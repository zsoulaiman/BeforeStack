"""
Shared embedding configuration for Qdrant GraphRAG + Jina integration.
Ensures consistency across RAG system and learning system.
"""

import logging
import os

logger = logging.getLogger(__name__)


# Qdrant Configuration (Neo4j removed; Qdrant is the vector store)
def get_qdrant_config():
    """Get Qdrant configuration from environment."""
    return {
        "url": os.getenv("QDRANT_URL", "http://localhost:6333"),
        "api_key": os.getenv("QDRANT_API_KEY") or None,
        "collection": os.getenv("QDRANT_COLLECTION", "chunk_embedding"),
    }


# Jina Embedding Configuration
JINA_CONFIG = {
    "model": "jina-embeddings-v4",
    "api_url": "https://api.jina.ai/v1/embeddings",
    "dimensions": 2048,
    "late_chunking": True,
}

# Collection names
COLLECTIONS = {
    "knowledge_base": "cloud_knowledge_base",
    "learnings": "diana_learnings",
}

# Search configuration
SEARCH_CONFIG = {
    "min_relevance_score": 0.3,
    "rerank_threshold": 0.3,
    "duplicate_threshold": 0.92,  # For deduplication
}

# Privacy patterns for anonymization
ANONYMIZATION_PATTERNS = [
    # Email addresses
    (r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b", "[EMAIL]"),
    # IP addresses
    (r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b", "[IP_ADDRESS]"),
    # Phone numbers
    (r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b", "[PHONE]"),
    # Company names
    (r"\b[A-Z][a-z]+\s+(?:Inc|LLC|Ltd|Corp|Company|Co)\b", "[COMPANY]"),
    # Project names
    (r"\bproject\s+[A-Z][a-zA-Z0-9_-]+\b", "[PROJECT_NAME]"),
    # Credentials
    (r"\b(?:api[_-]?key|secret|password|token)\s*[:=]\s*\S+", "[CREDENTIAL]"),
    # Credit card numbers
    (r"\b[0-9]{4}[-\s]?[0-9]{4}[-\s]?[0-9]{4}[-\s]?[0-9]{4}\b", "[CARD_NUMBER]"),
    # Ticket IDs (JIRA, ServiceNow, etc.)
    (r"\b[A-Z]{2,}-\d{4,}\b", "[TICKET_ID]"),
    # URLs (often contain sensitive paths)
    (r"https?://[^\s]+", "[URL]"),
    # Long alphanumeric strings (potential API keys)
    (r"\b[A-Za-z0-9]{20,}\b", "[API_KEY]"),
    # Customer names
    (r"(?i)customer\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?", "[CUSTOMER_NAME]"),
    # US Social Security Numbers
    (r"\b\d{3}-\d{2}-\d{4}\b", "[SSN]"),
    # AWS Account IDs
    (r"\b\d{12}\b", "[AWS_ACCOUNT_ID]"),
    # GCP Project IDs
    (r"\b[a-z][a-z0-9-]{4,28}[a-z0-9]\b", "[GCP_PROJECT_ID]"),
]

# Keywords for conversation pre-filtering
ARCHITECTURE_KEYWORDS = [
    "architecture",
    "design",
    "cost",
    "vpc",
    "kubernetes",
    "bigquery",
    "cloud run",
    "migrate",
    "optimize",
    "scale",
    "terraform",
    "infrastructure",
    "deployment",
    "pipeline",
    "security",
    "iam",
    "networking",
    "storage",
    "compute",
    "serverless",
    "container",
    "microservice",
    "api gateway",
]

# Minimum keyword matches to consider conversation valuable
MIN_KEYWORD_MATCHES = 2
