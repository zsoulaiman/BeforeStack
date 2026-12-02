#!/bin/bash
set -e

echo "🚀 PiSales Backend Starting..."

# Wait for dependencies to be ready
echo "⏳ Waiting for dependencies..."
sleep 5

# Check if RAG data folder has files
RAG_DATA_DIR="/app/RAG/data"
if [ -d "$RAG_DATA_DIR" ] && [ "$(ls -A $RAG_DATA_DIR 2>/dev/null)" ]; then
    FILE_COUNT=$(find "$RAG_DATA_DIR" -type f \( -name "*.pdf" -o -name "*.txt" -o -name "*.md" -o -name "*.docx" \) | wc -l)
    echo "📁 Found $FILE_COUNT file(s) in RAG/data directory"
    echo "🔄 Starting automatic GraphRAG ingestion with live progress..."
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    
    # Run ingestion with backup in background (don't block startup)
    # Output goes to both console AND log file
    (
        sleep 10  # Wait for Qdrant to be fully ready
        echo "⏳ Waiting for Qdrant to be ready..."
        python -m graphrag.ingest_and_backup --folder "$RAG_DATA_DIR" 2>&1 | while IFS= read -r line; do
            echo "$line"
            echo "$line" >> /app/RAG/ingestion.log
        done
        echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        echo "✅ GraphRAG ingestion complete!"
    ) &
    
    INGESTION_PID=$!
    echo "📊 Ingestion running in background (PID: $INGESTION_PID)"
    echo "📝 Watch progress: docker compose logs -f backend"
else
    echo "📁 No files found in RAG/data - skipping ingestion"
    echo "   Place PDF/TXT/MD/DOCX files in claude_chatbot/RAG/data/ to auto-ingest on startup"
fi

# Start the FastAPI application
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🌐 Starting FastAPI server..."
exec uvicorn main:app --host 0.0.0.0 --port 8000 --reload
