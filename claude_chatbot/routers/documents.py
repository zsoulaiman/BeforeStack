"""RFP + document-AI endpoints (Claude/Anthropic based).

Extracted verbatim from ``main.py`` during the architecture overhaul.
Self-contained: uses the Anthropic SDK directly (no ``agent``/``db`` coupling).
"""

from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime

from anthropic import Anthropic
from fastapi import APIRouter, File, HTTPException, UploadFile

from config.models import model_frontier, model_work
from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["documents"])


@router.post("/api/documents/extract-text")
async def extract_document_text(file: UploadFile = File(...)):
    """Extract plain text from an uploaded document (no LLM call).

    Used by the chat attachment / drag-and-drop flow: the extracted text is
    appended to the user's message client-side. Supports PDF, DOCX, XLSX,
    TXT, MD, CSV and JSON.
    """
    import io

    try:
        import PyPDF2
    except ImportError:
        PyPDF2 = None
    try:
        import docx2txt
    except ImportError:
        docx2txt = None
    try:
        import openpyxl
    except ImportError:
        openpyxl = None

    content = await file.read()
    filename = file.filename or "document"
    filename_lower = filename.lower()
    max_chars = 60000
    text = ""

    try:
        if filename_lower.endswith(".pdf"):
            if not PyPDF2:
                raise HTTPException(
                    status_code=500,
                    detail="PDF support is not installed on the server (PyPDF2 missing).",
                )
            try:
                pdf_reader = PyPDF2.PdfReader(io.BytesIO(content))
                parts = []
                for idx, page in enumerate(pdf_reader.pages):
                    page_text = (page.extract_text() or "").strip()
                    if page_text:
                        parts.append(f"=== PAGE {idx + 1} ===\n{page_text}")
                text = "\n\n".join(parts)
            except Exception as e:
                raise HTTPException(
                    status_code=400, detail=f"Failed to read the PDF: {e}"
                )
        elif filename_lower.endswith(".docx"):
            if not docx2txt:
                raise HTTPException(
                    status_code=500,
                    detail="DOCX support is not installed on the server (docx2txt missing).",
                )
            try:
                text = (docx2txt.process(io.BytesIO(content)) or "").strip()
            except Exception as e:
                raise HTTPException(
                    status_code=400, detail=f"Failed to read the .docx file: {e}"
                )
        elif filename_lower.endswith(".doc"):
            raise HTTPException(
                status_code=415,
                detail="Legacy .doc files are not supported. Please save as .docx or .pdf and re-upload.",
            )
        elif filename_lower.endswith((".xlsx", ".xlsm")):
            if not openpyxl:
                raise HTTPException(
                    status_code=500,
                    detail="Excel support is not installed on the server (openpyxl missing).",
                )
            try:
                workbook = openpyxl.load_workbook(
                    io.BytesIO(content), data_only=True, read_only=True
                )
                max_rows_per_sheet = 1000
                sheet_parts = []
                for worksheet in workbook.worksheets:
                    rows_out = []
                    truncated_rows = 0
                    for row_idx, row in enumerate(
                        worksheet.iter_rows(values_only=True)
                    ):
                        if row_idx >= max_rows_per_sheet:
                            truncated_rows = (
                                worksheet.max_row or 0
                            ) - max_rows_per_sheet
                            break
                        cells = [
                            "" if cell is None else str(cell).strip() for cell in row
                        ]
                        if not any(cells):
                            continue
                        rows_out.append(" | ".join(cells).rstrip(" |"))
                    if truncated_rows > 0:
                        rows_out.append(
                            f"[... {truncated_rows} more rows truncated ...]"
                        )
                    if rows_out:
                        sheet_parts.append(
                            f"=== SHEET: {worksheet.title} ===\n" + "\n".join(rows_out)
                        )
                workbook.close()
                text = "\n\n".join(sheet_parts)
            except HTTPException:
                raise
            except Exception as e:
                raise HTTPException(
                    status_code=400, detail=f"Failed to read the Excel file: {e}"
                )
        elif filename_lower.endswith(".xls"):
            raise HTTPException(
                status_code=415,
                detail="Legacy .xls files are not supported. Please save as .xlsx and re-upload.",
            )
        elif filename_lower.endswith(
            (".txt", ".md", ".csv", ".json", ".yaml", ".yml", ".log")
        ):
            try:
                text = content.decode("utf-8")
            except UnicodeDecodeError:
                text = content.decode("latin-1", errors="replace")
        else:
            raise HTTPException(
                status_code=415,
                detail=(
                    f"Unsupported document type: {filename}. "
                    "Supported formats: PDF, DOCX, XLSX, TXT, MD, CSV, JSON, YAML."
                ),
            )

        text = (text or "").strip()
        if not text:
            raise HTTPException(
                status_code=400,
                detail="The document is empty or contains no extractable text.",
            )

        truncated = len(text) > max_chars
        if truncated:
            text = text[:max_chars] + "\n\n[... content truncated ...]"

        return {
            "filename": filename,
            "text": text,
            "truncated": truncated,
            "characters": len(text),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {e}")


@router.post("/api/rfp/analyze")
async def analyze_rfp_document(file: UploadFile = File(...), user_email: str = None):
    """Analyze RFP document using Claude (Anthropic) AI"""
    try:
        import PyPDF2
    except ImportError:
        PyPDF2 = None

    try:
        import docx2txt
    except ImportError:
        docx2txt = None

    import io

    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500, detail="ANTHROPIC_API_KEY is not configured"
        )

    try:
        # Read file content
        content = await file.read()
        file_text = ""
        document_pages = []
        filename_lower = (file.filename or "").lower()

        # Extract text based on file type
        if filename_lower.endswith(".pdf") and PyPDF2:
            try:
                pdf_reader = PyPDF2.PdfReader(io.BytesIO(content))
                for idx, page in enumerate(pdf_reader.pages):
                    page_num = idx + 1
                    text = page.extract_text() or ""
                    text = text.strip()
                    document_pages.append(
                        {
                            "page": page_num,
                            "text": (
                                (text[:4000] + "\n\n[... page truncated ...]")
                                if len(text) > 4000
                                else text
                            ),
                        }
                    )
                    if text:
                        file_text += f"\n\n=== PAGE {page_num} ===\n{text}\n"
            except Exception as e:
                logger.info(f"PDF extraction error: {e}")
                file_text = "[Could not extract PDF content]"
        elif filename_lower.endswith(".docx") and docx2txt:
            try:
                raw_text = docx2txt.process(io.BytesIO(content)) or ""
                raw_text = raw_text.strip()
                if not raw_text:
                    raise HTTPException(
                        status_code=400,
                        detail="The .docx document is empty or contains no extractable text.",
                    )
                # Synthetic pagination: ~3500 chars per "page" so pageRef stays useful
                page_size = 3500
                paragraphs = [p for p in raw_text.split("\n") if p is not None]
                buf, page_num = [], 1
                buf_len = 0
                for para in paragraphs:
                    para_len = len(para) + 1
                    if buf and buf_len + para_len > page_size:
                        page_text = "\n".join(buf).strip()
                        document_pages.append(
                            {
                                "page": page_num,
                                "text": (
                                    (page_text[:4000] + "\n\n[... page truncated ...]")
                                    if len(page_text) > 4000
                                    else page_text
                                ),
                            }
                        )
                        if page_text:
                            file_text += f"\n\n=== PAGE {page_num} ===\n{page_text}\n"
                        page_num += 1
                        buf, buf_len = [para], para_len
                    else:
                        buf.append(para)
                        buf_len += para_len
                if buf:
                    page_text = "\n".join(buf).strip()
                    document_pages.append(
                        {
                            "page": page_num,
                            "text": (
                                (page_text[:4000] + "\n\n[... page truncated ...]")
                                if len(page_text) > 4000
                                else page_text
                            ),
                        }
                    )
                    if page_text:
                        file_text += f"\n\n=== PAGE {page_num} ===\n{page_text}\n"
            except HTTPException:
                raise
            except Exception as e:
                logger.info(f"DOCX extraction error: {e}")
                raise HTTPException(
                    status_code=400,
                    detail=f"Failed to read the .docx file: {e}",
                )
        elif filename_lower.endswith(".doc"):
            # Legacy binary .doc not supported (would need antiword/textract)
            raise HTTPException(
                status_code=415,
                detail="Legacy .doc files are not supported. Please save the document as .docx or .pdf and re-upload.",
            )
        elif filename_lower.endswith((".txt", ".md")):
            try:
                file_text = content.decode("utf-8")
            except UnicodeDecodeError:
                file_text = content.decode("latin-1", errors="replace")
        else:
            # Unknown / unsupported type — refuse instead of feeding binary garbage to Claude
            raise HTTPException(
                status_code=415,
                detail=(
                    f"Unsupported document type: {file.filename or 'unknown'}. "
                    "Supported formats: PDF, DOCX, TXT, MD."
                ),
            )

        if not file_text.strip():
            raise HTTPException(
                status_code=400,
                detail="The document is empty or contains no extractable text.",
            )

        max_chars = 80000
        if len(file_text) > max_chars:
            file_text = file_text[:max_chars] + "\n\n[... content truncated ...]"

        client = Anthropic(api_key=api_key)
        model = os.getenv("DIANA_CHAT_MODEL") or model_work()

        prompt = f"""You are an expert document analyst specialized in RFPs, contracts, CVs, and procurement documents.

Analyze the document and extract structured information.

IMPORTANT:
- The content includes page markers like '=== PAGE 3 ==='. Use those markers.
- For EVERY extracted item, include a page reference string in the format 'Page N' when possible.
- Respond ONLY with valid JSON. No markdown fences, no explanation.

**Document:** {file.filename}

**Content:**
{file_text}

Provide your analysis in the following JSON format (respond ONLY with valid JSON, no markdown):
{{
  "projectTitle": "Project title from the RFP / document",
  "clientName": "Client/organization name",
  "submissionDeadline": "Submission deadline date",
  "budget": "Budget range if mentioned",
  "summary": "2-3 sentence executive summary of the document",
  "sections": [
    {{
      "id": "requirements",
      "title": "Requirements",
      "items": [
        {{
          "id": "r1",
          "title": "Requirement title",
          "description": "Detailed description",
          "priority": "critical|high|medium|low",
          "status": "review",
          "details": ["Detail 1", "Detail 2"],
          "pageRef": "Page 3"
        }}
      ]
    }},
    {{
      "id": "compliance",
      "title": "Compliance & Security",
      "items": [
        {{
          "id": "c1",
          "title": "Compliance requirement",
          "description": "Description",
          "priority": "high",
          "status": "met|partial|unmet|review",
          "details": ["Detail 1"],
          "pageRef": "Page 3"
        }}
      ]
    }},
    {{
      "id": "technologies",
      "title": "Technologies",
      "items": [
        {{
          "id": "t1",
          "title": "Technology area",
          "description": "Description",
          "priority": "medium",
          "status": "review",
          "details": ["Tech 1", "Tech 2"],
          "pageRef": "Page 3"
        }}
      ]
    }},
    {{
      "id": "timeline",
      "title": "Timeline & Milestones",
      "items": [
        {{
          "id": "tm1",
          "title": "Phase/Milestone",
          "description": "Duration and description",
          "priority": "high",
          "status": "review",
          "details": ["Deliverable 1"],
          "pageRef": "Page 3"
        }}
      ]
    }},
    {{
      "id": "security",
      "title": "Security Requirements",
      "items": [
        {{
          "id": "s1",
          "title": "Security requirement",
          "description": "Description",
          "priority": "critical|high|medium|low",
          "status": "unmet",
          "details": ["Detail 1"],
          "pageRef": "Page 3"
        }}
      ]
    }},
    {{
      "id": "scope",
      "title": "Scope & Deliverables",
      "items": [
        {{
          "id": "sc1",
          "title": "Deliverable",
          "description": "Description",
          "priority": "medium",
          "status": "review",
          "details": ["Detail 1"],
          "pageRef": "Page 3"
        }}
      ]
    }}
  ],
  "toolRecommendations": [
    {{
      "id": "tr1",
      "title": "Recommended Cloud Tool/Service",
      "description": "Why this tool is recommended for this RFP",
      "provider": "GCP|AWS|Azure|Databricks",
      "details": ["Specific service 1", "Specific service 2"],
      "pageRef": "Page N"
    }}
  ]
}}

Extract as much relevant information as possible from the document. If certain information is not available, make reasonable inferences or mark as "Not specified"."""

        response = await asyncio.to_thread(
            client.messages.create,
            model=model,
            max_tokens=8192,
            messages=[{"role": "user", "content": prompt}],
        )

        response_text = response.content[0].text.strip()

        # Clean up response - remove markdown code blocks if present
        if response_text.startswith("```"):
            lines = response_text.split("\n")
            # Remove first and last ``` lines
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            response_text = "\n".join(lines)

        # Parse JSON response
        try:
            analysis = json.loads(response_text.strip())
        except json.JSONDecodeError as e:
            logger.info(f"JSON parse error: {e}")
            logger.info(f"Response text: {response_text[:500]}")
            analysis = {
                "projectTitle": "RFP Analysis",
                "clientName": "Unknown",
                "submissionDeadline": "Not specified",
                "budget": "Not specified",
                "summary": "Unable to parse document. Please try again.",
                "sections": [],
                "toolRecommendations": [],
            }

        if document_pages:
            analysis["documentPages"] = document_pages

        return analysis

    except HTTPException:
        # Preserve specific 4xx errors (unsupported type, empty doc, etc.)
        raise
    except Exception as e:
        logger.info(f"Error analyzing RFP with Claude: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@router.post("/api/rfp/chat")
async def chat_about_rfp(request: dict):
    """Chat about a previously analyzed RFP document using Claude"""
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500, detail="ANTHROPIC_API_KEY is not configured"
        )

    message = (request.get("message") or "").strip()
    analysis = request.get("analysis") or {}
    file_name = request.get("fileName") or request.get("filename") or "Document"

    if not message:
        raise HTTPException(status_code=400, detail="message is required")

    client = Anthropic(api_key=api_key)
    model = os.getenv("DIANA_CHAT_MODEL") or model_work()

    # Keep context bounded
    analysis_json = json.dumps(analysis, ensure_ascii=False)[:20000]

    prompt = f"""You are an expert presales/RFP assistant.

You have:
- Document name: {file_name}
- Structured extraction (JSON):
{analysis_json}

User question:
{message}

Answer directly and concisely.
If the question relates to a specific extracted requirement/compliance/security item, reference its section and include a page number if available in pageRef.
"""

    try:
        response = await asyncio.to_thread(
            client.messages.create,
            model=model,
            max_tokens=4096,
            messages=[{"role": "user", "content": prompt}],
        )
        text = (response.content[0].text or "").strip()
        if not text:
            text = "No response"
        return {"response": text}
    except Exception as e:
        logger.info(f"Error in RFP chat: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/diana/analyze-document")
async def analyze_document_with_diana(file: UploadFile = File(...)):
    """Analyze a document using Diana (Claude API)"""
    from anthropic import Anthropic

    try:
        # Read file content
        content = await file.read()
        file_text = ""

        # Try to decode as text
        try:
            file_text = content.decode("utf-8")
        except UnicodeDecodeError:
            try:
                file_text = content.decode("latin-1")
            except Exception:
                file_text = (
                    f"[Binary file: {file.filename}, size: {len(content)} bytes]"
                )

        # Truncate if too long
        max_chars = 50000
        if len(file_text) > max_chars:
            file_text = file_text[:max_chars] + "\n\n[... content truncated ...]"

        # Call Claude API for analysis
        client = Anthropic()

        response = client.messages.create(
            model=model_frontier(),
            max_tokens=2000,
            messages=[
                {
                    "role": "user",
                    "content": f"""You are Diana, an AI assistant specialized in analyzing presales and technical documents.

Analyze the following document and provide a comprehensive analysis:

**Document Name:** {file.filename}

**Document Content:**
```
{file_text}
```

Please provide your analysis in the following format:

## Document Summary
[Brief summary of what this document contains]

## Key Points
- [List the main points, requirements, or specifications found]

## Technical Details
[Any technical specifications, architecture details, or infrastructure requirements]

## Recommendations
[Your recommendations based on the document content]

## Potential Concerns
[Any risks, missing information, or areas that need clarification]

Be specific and reference actual content from the document.""",
                }
            ],
        )

        analysis = response.content[0].text
        return {"analysis": analysis, "filename": file.filename}

    except Exception as e:
        logger.info(f"Error analyzing document: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/diana/generate-report")
async def generate_diana_report(request: dict):
    """Generate a consolidated PDF report from multiple document analyses"""
    from anthropic import Anthropic

    try:
        documents = request.get("documents", [])
        deal_name = request.get("deal_name", "Deal")
        client_name = request.get("client_name", "Client")

        if not documents:
            raise HTTPException(status_code=400, detail="No documents provided")

        # Prepare document summaries
        doc_summaries = "\n\n".join(
            [
                f"### {doc.get('name', 'Document')}\n{doc.get('analysis', 'No analysis available')}"
                for doc in documents
            ]
        )

        # Call Claude API for consolidated report
        client = Anthropic()

        response = client.messages.create(
            model=model_frontier(),
            max_tokens=4000,
            messages=[
                {
                    "role": "user",
                    "content": f"""You are Diana, an AI assistant specialized in presales analysis.

Generate a comprehensive executive report consolidating the following document analyses for a presales deal.

**Deal:** {deal_name}
**Client:** {client_name}
**Number of Documents:** {len(documents)}

**Document Analyses:**
{doc_summaries}

Please generate a professional executive report with the following sections:

# DIANA ANALYSIS REPORT

## Executive Summary
[High-level overview of all documents and key findings]

## Document Overview
[Brief summary of each document analyzed]

## Key Requirements
[Consolidated list of requirements from all documents]

## Technical Specifications
[Combined technical details and architecture requirements]

## Risk Assessment
[Potential risks and concerns identified across all documents]

## Recommendations
[Strategic recommendations for the presales team]

## Next Steps
[Suggested action items]

---
Generated by Diana AI - {datetime.now().strftime('%Y-%m-%d %H:%M')}
""",
                }
            ],
        )

        report = response.content[0].text
        return {"report": report, "deal_name": deal_name}

    except Exception as e:
        logger.info(f"Error generating report: {e}")
        raise HTTPException(status_code=500, detail=str(e))
