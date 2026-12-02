import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

// Use public_db for Diana public users - this is critical for persistence!
const pool = new Pool({
  connectionString: process.env.PUBLIC_DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/public_db",
});

export async function GET(request: NextRequest) {
  const email = request.nextUrl.searchParams.get("email");

  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  try {
    const client = await pool.connect();
    try {
      // Get current month's period start
      const periodStart = new Date();
      periodStart.setDate(1);
      periodStart.setHours(0, 0, 0, 0);

      const result = await client.query(
        `SELECT request_count FROM diana_user_requests 
         WHERE user_email = $1 AND period_start = $2`,
        [email, periodStart.toISOString().split("T")[0]]
      );

      const count = result.rows[0]?.request_count || 0;

      return NextResponse.json({ count, limit: 10, remaining: Math.max(0, 10 - count) });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error getting request count:", error);
    // Try to create the table if it doesn't exist
    try {
      const client = await pool.connect();
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS diana_user_requests (
            id SERIAL PRIMARY KEY,
            user_email VARCHAR(255) NOT NULL,
            request_count INTEGER DEFAULT 0,
            period_start DATE DEFAULT CURRENT_DATE,
            period_end DATE DEFAULT (CURRENT_DATE + INTERVAL '1 month'),
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
            UNIQUE(user_email, period_start)
          )
        `);
        console.log("Created diana_user_requests table");
      } finally {
        client.release();
      }
    } catch (createError) {
      console.error("Error creating table:", createError);
    }
    // Return 0 if table doesn't exist yet
    return NextResponse.json({ count: 0, limit: 10, remaining: 10 });
  }
}
