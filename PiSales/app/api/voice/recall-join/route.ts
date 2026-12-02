/**
 * Join Meeting via Recall.ai
 * Creates a Recall bot (Diana) to join a Google Meet
 */

import { NextRequest, NextResponse } from 'next/server';

const RECALL_API_KEY = process.env.RECALL_API_KEY;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { meetingUrl } = body;

    if (!meetingUrl) {
      return NextResponse.json({ error: 'meetingUrl is required' }, { status: 400 });
    }

    if (!RECALL_API_KEY) {
      return NextResponse.json({ error: 'Recall API key not configured' }, { status: 500 });
    }

    const webhookUrl = process.env.RECALL_WEBHOOK_URL;
    console.log('Creating Recall bot for meeting:', meetingUrl);
    console.log('Webhook URL:', webhookUrl);

    // Create Recall bot (us-west-2 region)
    const response = await fetch('https://us-west-2.recall.ai/api/v1/bot', {
      method: 'POST',
      headers: {
        'Authorization': `Token ${RECALL_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        meeting_url: meetingUrl,
        bot_name: 'Diana',
        recording_config: {
          transcript: {
            provider: {
              recallai_streaming: {
                mode: 'prioritize_low_latency',
                language_code: 'en',
              },
            },
          },
        },
        output_media: {
          microphone: {
            kind: 'unmuted',
          },
        },
        real_time_transcription: {
          destination_url: webhookUrl,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('Recall API error details:', JSON.stringify(error, null, 2));
      return NextResponse.json({ error: error }, { status: response.status });
    }

    const data = await response.json();
    console.log('Recall bot created:', data.id);

    return NextResponse.json({
      success: true,
      botId: data.id,
      status: 'joining',
      meetingUrl,
      message: 'Diana is joining the meeting...',
    });
  } catch (error) {
    console.error('Error joining meeting:', error);
    return NextResponse.json({ error: 'Failed to join meeting' }, { status: 500 });
  }
}
