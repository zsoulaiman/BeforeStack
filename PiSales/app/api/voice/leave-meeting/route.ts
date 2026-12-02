/**
 * Leave Meeting API
 * Disconnects the Skribby bot from a meeting
 */

import { NextRequest, NextResponse } from 'next/server';

const SKRIBBY_API_URL = 'https://api.skribby.ai/v1';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { botId } = body;

    if (!botId) {
      return NextResponse.json(
        { error: 'botId is required' },
        { status: 400 }
      );
    }

    const apiKey = process.env.SKRIBBY_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Skribby API key not configured' },
        { status: 500 }
      );
    }

    // Leave the meeting
    const response = await fetch(`${SKRIBBY_API_URL}/bots/${botId}/leave`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      return NextResponse.json(
        { error: error.message || 'Failed to leave meeting' },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      botId,
      status: 'leaving',
    });
  } catch (error) {
    console.error('Error leaving meeting:', error);
    return NextResponse.json(
      { error: 'Failed to leave meeting' },
      { status: 500 }
    );
  }
}
