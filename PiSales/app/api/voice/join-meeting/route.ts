/**
 * Join Meeting API
 * Creates a Skribby bot to join a meeting
 */

import { NextRequest, NextResponse } from 'next/server';

const SKRIBBY_API_URL = 'https://api.skribby.ai/v1';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { meetingUrl, projectId, userEmail } = body;

    if (!meetingUrl) {
      return NextResponse.json(
        { error: 'meetingUrl is required' },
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

    // Determine webhook URL
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const webhookUrl = `${appUrl}/api/voice/skribby-webhook`;

    // Create Skribby bot
    const response = await fetch(`${SKRIBBY_API_URL}/bots`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        meeting_url: meetingUrl,
        bot_name: 'Diana - PiSales Assistant',
        recording_mode: 'audio_only',
        real_time_transcription: false,
        real_time_media: {
          audio: {
            output_enabled: true,
            input_enabled: true,
            sample_rate: 16000,
            encoding: 'linear16',
          }
        },
        webhook_url: webhookUrl,
        metadata: {
          project_id: projectId,
          user_email: userEmail,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return NextResponse.json(
        { error: error.message || 'Failed to create meeting bot' },
        { status: response.status }
      );
    }

    const data = await response.json();

    return NextResponse.json({
      success: true,
      botId: data.bot_id,
      status: 'joining',
      meetingUrl,
    });
  } catch (error) {
    console.error('Error joining meeting:', error);
    return NextResponse.json(
      { error: 'Failed to join meeting' },
      { status: 500 }
    );
  }
}
