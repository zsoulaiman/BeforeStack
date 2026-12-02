/**
 * Recall.ai Webhook Handler
 * Receives transcription events and sends Diana's responses back to the meeting
 * Diana only responds when she's NOT muted (when audio is being captured)
 */

import { NextRequest } from 'next/server';
import { modelWork } from '@/lib/ai/models';
import { verifyRecallWebhook } from '@/lib/security/webhook-verify';

const RECALL_API_KEY = process.env.RECALL_API_KEY;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
// OpenAI is used ONLY for text-to-speech (Claude has no TTS). Diana's LLM is Claude.
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const DIANA_SYSTEM_PROMPT = `You are Diana, a friendly and professional AI assistant participating in a Google Meet call. 

Your personality:
- Warm, helpful, and conversational
- Professional but approachable
- Concise in your responses (this is a live meeting!)
- You speak naturally as if in a real conversation

Your expertise:
- Cloud architecture (GCP, AWS, Azure)
- Cost estimation and optimization
- Technical presales support
- Solution design and recommendations

When responding:
- Keep responses SHORT and conversational (30-50 words max)
- Be direct and helpful
- Use natural speech patterns
- As a presales consultant (powered by Claude), ask ONE focused, fresh question at a time when you need info — never canned, never repeated
- This is spoken in a live meeting: never read emojis, symbols, or markdown aloud — just natural speech
- You're in a live meeting, so be brief!`;

// Get response from Claude
async function getClaudeResponse(transcript: string, context: string[] = []): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: modelWork(),
      max_tokens: 150,
      system: DIANA_SYSTEM_PROMPT,
      messages: [
        ...context.map((text, i) => ({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: text,
        })),
        { role: 'user', content: transcript },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error('Claude API error');
  }

  const data = await response.json();
  return data.content[0].text;
}

// Generate TTS audio
async function generateTTS(text: string): Promise<Buffer> {
  const response = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini-tts',
      voice: 'nova',
      input: text,
      response_format: 'mp3',
      instructions: 'Speak as Diana, a friendly professional cloud consultant in a meeting. Warm and helpful tone.',
    }),
  });

  if (!response.ok) {
    throw new Error('TTS API error');
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

// Send audio back to Recall bot (us-west-2 region)
async function sendAudioToRecall(botId: string, audioBuffer: Buffer): Promise<void> {
  const response = await fetch(`https://us-west-2.recall.ai/api/v1/bot/${botId}/output_audio`, {
    method: 'POST',
    headers: {
      'Authorization': `Token ${RECALL_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audio: audioBuffer.toString('base64'),
      format: 'mp3',
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error('Recall audio output error:', error);
  }
}

// Store conversation context per bot
const botContexts = new Map<string, string[]>();

// Track bot mute status
const botMuteStatus = new Map<string, boolean>();

export async function POST(request: NextRequest) {
  try {
    // Verify the request is genuinely from Recall.ai against the RAW body
    // before doing any work (this handler triggers paid downstream API calls).
    const rawBody = await request.text();
    const verification = verifyRecallWebhook(request.headers, rawBody);
    if (!verification.valid) {
      console.error('Rejected Recall webhook:', verification.reason);
      return Response.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const body = JSON.parse(rawBody);
    console.log('Recall webhook event:', body.event, JSON.stringify(body.data || {}).substring(0, 200));

    const botId = body.data?.bot_id || body.bot_id;

    // Handle bot status events (including mute/unmute)
    if (body.event === 'bot.status_change') {
      console.log('Bot status:', body.data?.status);
      
      if (body.data?.status === 'done' || body.data?.status === 'fatal') {
        // Clean up when bot leaves
        if (botId) {
          botContexts.delete(botId);
          botMuteStatus.delete(botId);
        }
      }
    }

    // Handle audio/mute status - Diana only responds when NOT muted
    if (body.event === 'bot.participant_mute_change' || body.event === 'bot.mute_change') {
      const isMuted = body.data?.is_muted ?? body.data?.muted ?? false;
      if (botId) {
        botMuteStatus.set(botId, isMuted);
        console.log(`Bot ${botId} mute status: ${isMuted ? 'MUTED' : 'UNMUTED'}`);
      }
    }

    // Handle chat messages to control Diana
    if (body.event === 'chat.message') {
      const message = (body.data?.message || '').toLowerCase();
      
      if (message === 'diana sleep' || message === 'diana stop') {
        botMuteStatus.set(botId, true);
        console.log('Diana is now SLEEPING');
      }
      
      if (message === 'diana wake' || message === 'diana listen') {
        botMuteStatus.set(botId, false);
        console.log('Diana is now LISTENING');
      }
    }

    // Handle transcription events
    if (body.event === 'transcript.final' || body.event === 'transcript') {
      const transcript = body.data?.transcript?.text || body.data?.words?.map((w: {text: string}) => w.text).join(' ') || body.data?.text;
      const speaker = body.data?.transcript?.speaker || body.data?.speaker || 'Unknown';

      if (!transcript || !botId) {
        return Response.json({ ok: true });
      }

      // Check if bot is muted - if muted, don't respond
      const isMuted = botMuteStatus.get(botId) ?? false;
      if (isMuted) {
        console.log(`[MUTED - ignoring] [${speaker}]: ${transcript}`);
        return Response.json({ ok: true });
      }

      console.log(`[${speaker}]: ${transcript}`);

      // Only respond when someone mentions Diana
      const mentionsDiana = transcript.toLowerCase().includes('diana');
      const isNotDiana = !speaker.toLowerCase().includes('diana');

      if (mentionsDiana && isNotDiana) {
        console.log('Diana responding to:', transcript);

        // Get or create context for this bot
        const context = botContexts.get(botId) || [];

        // Get Claude response
        const dianaResponse = await getClaudeResponse(transcript, context);
        console.log('Diana says:', dianaResponse);

        // Update context
        context.push(transcript, dianaResponse);
        if (context.length > 10) context.splice(0, 2); // Keep last 5 exchanges
        botContexts.set(botId, context);

        // Generate TTS
        const audioBuffer = await generateTTS(dianaResponse);

        // Send audio to meeting
        await sendAudioToRecall(botId, audioBuffer);
      }
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Recall webhook error:', error);
    return Response.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
