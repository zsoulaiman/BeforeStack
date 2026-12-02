import os
from typing import Dict, Optional

import httpx


def perplexity_search(
    query: str, domain_filter: Optional[str] = "cloud.google.com"
) -> str:
    """
    Intelligent multi-step search using Perplexity with pathway navigation

    Args:
        query: The search query
        domain_filter: Domain to focus search on (default: GCP docs)

    Returns:
        Comprehensive search results with pathway information.
        Returns empty string if API key not configured (agent will use RAG or its own knowledge).
    """
    api_key = os.getenv("PERPLEXITY_API_KEY")

    if not api_key or api_key == "your_perplexity_api_key_here":
        # Return empty string - agent will fall back to RAG or its own knowledge
        # Don't return an error message that Claude would include in the response
        return ""

    try:
        url = "https://api.perplexity.ai/chat/completions"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        # Enhanced query with pathway instructions
        enhanced_query = f"""{query}

Please provide a comprehensive answer following this structure:
1. Direct answer to the question
2. Key technical details and specifications
3. Pricing information (if applicable, for 2025)
4. Best practices and recommendations
5. Related services or alternatives

Focus on the most recent and official documentation from {domain_filter}."""

        payload = {
            "model": "sonar",  # Real-time web search model
            "messages": [{"role": "user", "content": enhanced_query}],
            "temperature": 0.1,  # Lower for more focused results
            "max_tokens": 3000,  # Increased for comprehensive responses
            "search_recency_filter": "month",  # Recent content from 2025
        }

        # Focus search on specific domain (GCP docs by default)
        if domain_filter:
            payload["search_domain_filter"] = [domain_filter]

        with httpx.Client(timeout=60.0) as client:
            response = client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            result = response.json()

            if "choices" in result and len(result["choices"]) > 0:
                content = result["choices"][0]["message"]["content"]

                # Add metadata about the search
                metadata = "\n\n🔍 **Search Metadata:**\n"
                metadata += f"- Domain: {domain_filter}\n"
                metadata += "- Recency: Last 30 days (2025)\n"

                # Add source attribution if available
                if "citations" in result and result["citations"]:
                    metadata += (
                        f"- Sources: {len(result['citations'])} official docs found\n"
                    )
                    metadata += "\n📚 **Key Sources:**\n"
                    for i, citation in enumerate(result["citations"][:5], 1):
                        metadata += f"{i}. {citation}\n"

                return content + metadata
            else:
                return "No results found."

    except Exception as e:
        return f"Perplexity search error: {str(e)}"


def intelligent_gcp_search(user_question: str) -> Dict[str, any]:
    """
    Multi-step intelligent search pathway for GCP questions

    This function creates a smart search strategy based on question type:
    - Pricing questions → Focus on pricing pages
    - Feature questions → Focus on product docs
    - Tutorial questions → Focus on guides and tutorials
    - Comparison questions → Focus on comparison docs

    Returns structured data for Claude to synthesize
    """

    # Analyze question type and create targeted search pathway
    question_lower = user_question.lower()

    # Define search pathways based on question type
    if any(word in question_lower for word in ["price", "pricing", "cost", "billing"]):
        search_type = "pricing"
        targeted_query = f"{user_question} site:cloud.google.com/pricing 2025"

    elif any(
        word in question_lower
        for word in ["how to", "tutorial", "guide", "setup", "configure"]
    ):
        search_type = "tutorial"
        targeted_query = (
            f"{user_question} site:cloud.google.com/docs tutorial guide 2025"
        )

    elif any(
        word in question_lower
        for word in ["vs", "versus", "compare", "difference", "better"]
    ):
        search_type = "comparison"
        targeted_query = f"{user_question} site:cloud.google.com comparison 2025"

    elif any(
        word in question_lower
        for word in ["feature", "capability", "support", "can it"]
    ):
        search_type = "features"
        targeted_query = (
            f"{user_question} site:cloud.google.com features capabilities 2025"
        )

    else:
        search_type = "general"
        targeted_query = (
            f"{user_question} site:cloud.google.com official documentation 2025"
        )

    # Execute targeted search
    result = perplexity_search(targeted_query)

    return {
        "search_type": search_type,
        "query_used": targeted_query,
        "result": result,
        "pathway": f"Optimized for {search_type} queries",
    }
