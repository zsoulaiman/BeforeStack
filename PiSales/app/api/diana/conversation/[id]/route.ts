import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/platform_db",
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const email = request.nextUrl.searchParams.get("email");
  const conversationId = params.id;

  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  try {
    const client = await pool.connect();
    try {
      // Get conversation
      const convResult = await client.query(
        `SELECT id, title, preview, session_id, created_at 
         FROM diana_conversations 
         WHERE id = $1 AND user_email = $2`,
        [conversationId, email]
      );

      if (convResult.rows.length === 0) {
        return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
      }

      // Get messages
      const msgResult = await client.query(
        `SELECT id, role, content, created_at as timestamp
         FROM diana_messages 
         WHERE conversation_id = $1 
         ORDER BY created_at ASC`,
        [conversationId]
      );

      const messages = msgResult.rows.map((row) => ({
        id: `msg_${row.id}`,
        role: row.role,
        content: row.content,
        timestamp: row.timestamp,
      }));

      return NextResponse.json({
        conversation: {
          id: convResult.rows[0].id.toString(),
          title: convResult.rows[0].title,
          preview: convResult.rows[0].preview,
        },
        messages,
      });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error getting conversation:", error);
    return NextResponse.json({ error: "Failed to get conversation" }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const conversationId = params.id;

  try {
    const body = await request.json();
    const { title, preview, messages } = body;

    const client = await pool.connect();
    try {
      // Update conversation
      if (title || preview) {
        await client.query(
          `UPDATE diana_conversations 
           SET title = COALESCE($1, title), 
               preview = COALESCE($2, preview),
               updated_at = NOW()
           WHERE id = $3`,
          [title, preview, conversationId]
        );
      }

      // Add new messages if provided
      if (messages && Array.isArray(messages)) {
        for (const msg of messages) {
          await client.query(
            `INSERT INTO diana_messages (conversation_id, role, content)
             VALUES ($1, $2, $3)`,
            [conversationId, msg.role, msg.content]
          );
        }
      }

      return NextResponse.json({ success: true });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error updating conversation:", error);
    return NextResponse.json({ error: "Failed to update conversation" }, { status: 500 });
  }
}
