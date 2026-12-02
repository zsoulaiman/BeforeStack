import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

// Use public_db for Diana public users - this is critical for persistence!
const pool = new Pool({
  connectionString: process.env.PUBLIC_DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/public_db",
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const client = await pool.connect();
    try {
      // Get current month's period
      const periodStart = new Date();
      periodStart.setDate(1);
      periodStart.setHours(0, 0, 0, 0);
      
      const periodEnd = new Date(periodStart);
      periodEnd.setMonth(periodEnd.getMonth() + 1);

      // Upsert request count
      const result = await client.query(
        `INSERT INTO diana_user_requests (user_email, request_count, period_start, period_end)
         VALUES ($1, 1, $2, $3)
         ON CONFLICT (user_email, period_start) 
         DO UPDATE SET 
           request_count = diana_user_requests.request_count + 1,
           updated_at = NOW()
         RETURNING request_count`,
        [email, periodStart.toISOString().split("T")[0], periodEnd.toISOString().split("T")[0]]
      );

      const count = result.rows[0]?.request_count || 1;

      return NextResponse.json({ 
        count, 
        limit: 10, 
        remaining: Math.max(0, 10 - count),
        limitReached: count >= 10 
      });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error incrementing request count:", error);
    // Try to create the table if it doesn't exist and retry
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
        
        // Retry the insert after creating table
        const body = await request.clone().json();
        const { email } = body;
        const periodStart = new Date();
        periodStart.setDate(1);
        periodStart.setHours(0, 0, 0, 0);
        const periodEnd = new Date(periodStart);
        periodEnd.setMonth(periodEnd.getMonth() + 1);
        
        const result = await client.query(
          `INSERT INTO diana_user_requests (user_email, request_count, period_start, period_end)
           VALUES ($1, 1, $2, $3)
           ON CONFLICT (user_email, period_start) 
           DO UPDATE SET 
             request_count = diana_user_requests.request_count + 1,
             updated_at = NOW()
           RETURNING request_count`,
          [email, periodStart.toISOString().split("T")[0], periodEnd.toISOString().split("T")[0]]
        );
        
        const count = result.rows[0]?.request_count || 1;
        return NextResponse.json({ 
          count, 
          limit: 10, 
          remaining: Math.max(0, 10 - count),
          limitReached: count >= 10 
        });
      } finally {
        client.release();
      }
    } catch (retryError) {
      console.error("Error on retry:", retryError);
    }
    // Return success even if DB fails to not block user
    return NextResponse.json({ count: 1, limit: 10, remaining: 9 });
  }
}
