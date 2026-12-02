import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/platform_db",
});

export async function GET(request: NextRequest) {
  const email = request.nextUrl.searchParams.get("email");

  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  try {
    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT id, title, preview, session_id, created_at, updated_at
         FROM diana_conversations 
         WHERE user_email = $1 
         ORDER BY updated_at DESC 
         LIMIT 50`,
        [email]
      );

      const conversations = result.rows.map((row) => ({
        id: row.id.toString(),
        title: row.title || "New Conversation",
        preview: row.preview || "",
        timestamp: row.updated_at,
      }));

      return NextResponse.json({ conversations });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error getting conversations:", error);
    return NextResponse.json({ conversations: [] });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, title, preview, session_id } = body;

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const client = await pool.connect();
    try {
      const result = await client.query(
        `INSERT INTO diana_conversations (user_email, title, preview, session_id)
         VALUES ($1, $2, $3, $4)
         RETURNING id, title, preview, session_id, created_at`,
        [email, title || "New Conversation", preview || "", session_id || `diana_${Date.now()}`]
      );

      return NextResponse.json({ 
        conversation: {
          id: result.rows[0].id.toString(),
          title: result.rows[0].title,
          preview: result.rows[0].preview,
          timestamp: result.rows[0].created_at,
        }
      });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error creating conversation:", error);
    return NextResponse.json({ error: "Failed to create conversation" }, { status: 500 });
  }
}
