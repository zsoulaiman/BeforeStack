/**
 * Inbound webhook signature verification.
 *
 * These endpoints are publicly reachable (they bypass JWT auth in middleware.ts)
 * and the Recall handler triggers paid downstream API calls, so every request
 * MUST be cryptographically verified to prevent spoofing and cost-amplification
 * (denial-of-wallet) attacks.
 *
 * Verification is performed against the RAW request body — callers must read the
 * body with `request.text()` and pass that exact string here BEFORE JSON.parse.
 *
 * Runtime: Node.js (uses `node:crypto`). These routes must not run on the Edge
 * runtime.
 *
 * Provider schemes:
 *  - Recall.ai (Svix): headers webhook-id / webhook-timestamp / webhook-signature
 *    (svix-* aliases accepted). Secret is `whsec_<base64>`. Signed content is
 *    `${id}.${timestamp}.${body}`, HMAC-SHA256 with the base64-decoded key,
 *    base64-encoded. The header is a space-delimited list of `v1,<b64sig>`.
 *  - Skribby: headers X-Skribby-Signature (`sha256=<hex>`) / X-Skribby-Timestamp.
 *    Signed content is `${timestamp}.${body}`, HMAC-SHA256 hex.
 */

import crypto from 'node:crypto';

export type WebhookVerifyResult =
  | { valid: true }
  | { valid: false; reason: string };

/** Default replay-protection window (seconds). */
const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(new Uint8Array(bufA), new Uint8Array(bufB));
}

function isTimestampFresh(timestamp: string, toleranceSeconds = TIMESTAMP_TOLERANCE_SECONDS): boolean {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const nowSeconds = Date.now() / 1000;
  return Math.abs(nowSeconds - ts) <= toleranceSeconds;
}

/**
 * Verify a Recall.ai (Svix) webhook. `headers` should be the request's Headers.
 */
export function verifyRecallWebhook(headers: Headers, rawBody: string): WebhookVerifyResult {
  const secret = process.env.RECALL_WEBHOOK_SECRET;
  if (!secret) {
    return { valid: false, reason: 'RECALL_WEBHOOK_SECRET is not configured' };
  }

  const msgId = headers.get('webhook-id') ?? headers.get('svix-id');
  const msgTimestamp = headers.get('webhook-timestamp') ?? headers.get('svix-timestamp');
  const msgSignature = headers.get('webhook-signature') ?? headers.get('svix-signature');

  if (!msgId || !msgTimestamp || !msgSignature) {
    return { valid: false, reason: 'Missing webhook id/timestamp/signature headers' };
  }
  if (!isTimestampFresh(msgTimestamp)) {
    return { valid: false, reason: 'Timestamp outside tolerance window' };
  }

  const base64Key = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  const key = Buffer.from(base64Key, 'base64');
  const expectedSig = crypto
    .createHmac('sha256', new Uint8Array(key))
    .update(`${msgId}.${msgTimestamp}.${rawBody}`)
    .digest('base64');

  // Header is a space-delimited list of `v1,<signature>` entries.
  for (const versioned of msgSignature.split(' ')) {
    const [version, signature] = versioned.split(',');
    if (version !== 'v1' || !signature) continue;
    if (timingSafeEqualStr(expectedSig, signature)) {
      return { valid: true };
    }
  }
  return { valid: false, reason: 'No matching signature' };
}

/**
 * Verify a Skribby webhook. `headers` should be the request's Headers.
 */
export function verifySkribbyWebhook(headers: Headers, rawBody: string): WebhookVerifyResult {
  const secret = process.env.SKRIBBY_WEBHOOK_SECRET;
  if (!secret) {
    return { valid: false, reason: 'SKRIBBY_WEBHOOK_SECRET is not configured' };
  }

  const signature = headers.get('x-skribby-signature');
  const timestamp = headers.get('x-skribby-timestamp');

  if (!signature || !timestamp) {
    return { valid: false, reason: 'Missing X-Skribby-Signature/Timestamp headers' };
  }
  if (!isTimestampFresh(timestamp)) {
    return { valid: false, reason: 'Timestamp outside tolerance window' };
  }

  const expected =
    'sha256=' +
    crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');

  if (timingSafeEqualStr(expected, signature)) {
    return { valid: true };
  }
  return { valid: false, reason: 'Invalid signature' };
}
