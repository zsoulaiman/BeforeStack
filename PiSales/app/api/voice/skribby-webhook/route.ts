/**
 * Skribby Webhook API
 * Receives events from Skribby about meeting status
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifySkribbyWebhook } from '@/lib/security/webhook-verify';

export interface SkribbyWebhookPayload {
  event: 'bot.joined' | 'bot.left' | 'bot.error' | 'audio.ready' | 'participant.joined' | 'participant.left';
  bot_id: string;
  data?: {
    audio_stream_url?: string;
    message?: string;
    participant_name?: string;
    participant_id?: string;
  };
  timestamp: string;
}

// Store for active meeting sessions (in production, use Redis or database)
const activeSessions = new Map<string, {
  botId: string;
  status: string;
  audioStreamUrl?: string;
  participants: string[];
}>();

export async function POST(request: NextRequest) {
  try {
    // Verify the request is genuinely from Skribby against the RAW body.
    const rawBody = await request.text();
    const verification = verifySkribbyWebhook(request.headers, rawBody);
    if (!verification.valid) {
      console.error('Rejected Skribby webhook:', verification.reason);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload: SkribbyWebhookPayload = JSON.parse(rawBody);

    console.log('Skribby webhook received:', payload.event, payload.bot_id);

    const session = activeSessions.get(payload.bot_id) || {
      botId: payload.bot_id,
      status: 'unknown',
      participants: [],
    };

    switch (payload.event) {
      case 'bot.joined':
        session.status = 'joined';
        if (payload.data?.audio_stream_url) {
          session.audioStreamUrl = payload.data.audio_stream_url;
        }
        activeSessions.set(payload.bot_id, session);
        console.log(`Bot ${payload.bot_id} joined meeting`);
        break;

      case 'bot.left':
        session.status = 'left';
        activeSessions.delete(payload.bot_id);
        console.log(`Bot ${payload.bot_id} left meeting`);
        break;

      case 'bot.error':
        session.status = 'error';
        console.error(`Bot ${payload.bot_id} error:`, payload.data?.message);
        break;

      case 'audio.ready':
        if (payload.data?.audio_stream_url) {
          session.audioStreamUrl = payload.data.audio_stream_url;
          activeSessions.set(payload.bot_id, session);
        }
        console.log(`Audio stream ready for bot ${payload.bot_id}`);
        break;

      case 'participant.joined':
        if (payload.data?.participant_name) {
          session.participants.push(payload.data.participant_name);
          activeSessions.set(payload.bot_id, session);
        }
        console.log(`Participant joined: ${payload.data?.participant_name}`);
        break;

      case 'participant.left':
        if (payload.data?.participant_name) {
          session.participants = session.participants.filter(
            p => p !== payload.data?.participant_name
          );
          activeSessions.set(payload.bot_id, session);
        }
        console.log(`Participant left: ${payload.data?.participant_name}`);
        break;
    }

    // In production, you would broadcast this to connected WebSocket clients
    // For now, we just acknowledge the webhook

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Error processing Skribby webhook:', error);
    return NextResponse.json(
      { error: 'Failed to process webhook' },
      { status: 500 }
    );
  }
}

// GET endpoint to check session status
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const botId = searchParams.get('botId');

  if (!botId) {
    return NextResponse.json(
      { error: 'botId is required' },
      { status: 400 }
    );
  }

  const session = activeSessions.get(botId);
  
  if (!session) {
    return NextResponse.json(
      { error: 'Session not found' },
      { status: 404 }
    );
  }

  return NextResponse.json(session);
}
