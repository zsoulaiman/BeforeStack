# GraphRAG File Ingestion & Backup

This directory contains files for Neo4j GraphRAG knowledge base ingestion.

## 📁 Directory Structure

```
RAG/
├── data/           # Place your files here (PDF, TXT, MD, DOCX)
├── backups/        # Auto-generated Neo4j backup snapshots
└── .processed_files.json  # Tracks ingested files (auto-generated)
```

## 🚀 Quick Start

### 1. Add Files to Ingest

Place your knowledge base files in `RAG/data/`:
- PDF documents (`.pdf`)
- Text files (`.txt`)
- Markdown files (`.md`)
- Word documents (`.docx`)

### 2. Run Ingestion with Auto-Backup

```bash
# From project root
docker compose exec backend python -m graphrag.ingest_and_backup

# Or with custom options
docker compose exec backend python -m graphrag.ingest_and_backup --folder /app/RAG/data --force
```

### 3. Verify Backup

Backups are automatically saved to `RAG/backups/` with timestamps:
```
neo4j_backup_20260102_033900.dump
```

## 📝 Usage Options

### Ingest Files (with auto-backup)
```bash
docker compose exec backend python -m graphrag.ingest_and_backup
```

### Ingest Without Backup
```bash
docker compose exec backend python -m graphrag.ingest_and_backup --skip-backup
```

### Force Re-process All Files
```bash
docker compose exec backend python -m graphrag.ingest_and_backup --force
```

### Restore from Backup
```bash
docker compose exec backend python -m graphrag.ingest_and_backup --restore /app/RAG/backups/neo4j_backup_20260102_033900.dump
```

### List Available Backups
```bash
ls -lh claude_chatbot/RAG/backups/
```

## 🔧 How It Works

1. **File Extraction**: Extracts text from PDF/DOCX/TXT/MD files
2. **Chunking**: Splits text into 1500-char chunks with 200-char overlap
3. **Embedding**: Generates Jina embeddings (2048 dimensions)
4. **Storage**: Stores chunks as Neo4j `Chunk` nodes with vector embeddings
5. **Backup**: Creates Neo4j dump file after successful ingestion
6. **Cleanup**: Keeps only the 5 most recent backups

## 🔍 Verify Diana Uses GraphRAG

Diana retrieves GraphRAG context in 2 places:

1. **Architecture Generation** (`/api/diana/generate-architecture`):
   - Calls `_get_graphrag_context()` with 20s timeout
   - Retrieves top 5 relevant chunks from Neo4j
   - Injects into generation prompt

2. **Agent Run** (general architecture requests):
   - Retrieves GraphRAG context for every architecture request
   - Combines with World Model snapshot

## 📊 Backup Management

- **Auto-cleanup**: Keeps 5 most recent backups
- **Manual cleanup**: Delete old backups from `RAG/backups/`
- **Backup size**: Typically 10-100 MB depending on data volume

## ⚠️ Important Notes

- Ingestion requires `JINA_API_KEY` environment variable
- Neo4j must be running (`pisales-neo4j` container)
- Backups are created using `neo4j-admin dump`
- Restore operations will stop/restart Neo4j (brief downtime)

## 🐛 Troubleshooting

### "JINA_API_KEY not configured"
Ensure `.env` file has `JINA_API_KEY` and backend container is restarted.

### "Neo4j not configured"
Check `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD` in environment.

### "Container not running"
Start Neo4j: `docker compose up -d neo4j`

### Backup fails
Ensure Neo4j container has write permissions to `/data/dumps/`
