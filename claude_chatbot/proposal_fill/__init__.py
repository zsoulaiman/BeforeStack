"""Isolated proposal template-fill feature.

A standalone agent (own curated toolset, no Diana imports) that fills
yellow-highlighted placeholders in a .docx template, grounded in the RFP, and
writes each replacement as a Word tracked change.

The package ``__init__`` is intentionally side-effect-free (no eager router
import) so importing a leaf module (e.g. ``proposal_fill.placeholders``) does
not pull the FastAPI/Anthropic/pymupdf stack. Mount via
``from proposal_fill.router import router``.
"""
