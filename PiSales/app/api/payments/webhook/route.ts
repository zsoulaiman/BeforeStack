import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhookSignature } from '@/lib/lemonsqueezy';
import pool from '@/lib/db';

// LemonSqueezy webhook event types
type WebhookEventName = 
  | 'subscription_created'
  | 'subscription_updated'
  | 'subscription_cancelled'
  | 'subscription_resumed'
  | 'subscription_expired'
  | 'subscription_paused'
  | 'subscription_unpaused'
  | 'subscription_payment_success'
  | 'subscription_payment_failed'
  | 'order_created'
  | 'order_refunded';

interface WebhookPayload {
  meta: {
    event_name: WebhookEventName;
    custom_data?: {
      user_id?: string;
      tenant_id?: string;
      plan_type?: string;
      monthly_amount?: number;
      organizations_count?: number;
      projects_count?: number;
      config?: string;
    };
  };
  data: {
    id: string;
    type: string;
    attributes: {
      store_id: number;
      customer_id: number;
      order_id: number;
      product_id: number;
      variant_id: number;
      product_name: string;
      variant_name: string;
      user_name: string;
      user_email: string;
      status: string;
      status_formatted: string;
      card_brand: string;
      card_last_four: string;
      pause: unknown;
      cancelled: boolean;
      trial_ends_at: string | null;
      billing_anchor: number;
      renews_at: string;
      ends_at: string | null;
      created_at: string;
      updated_at: string;
      test_mode: boolean;
    };
  };
}

export async function POST(request: NextRequest) {
  try {
    // Get raw body for signature verification
    const rawBody = await request.text();
    
    // Get signature from headers
    const signature = request.headers.get('x-signature') || '';
    
    // Verify webhook signature
    const isValid = await verifyWebhookSignature(rawBody, signature);
    
    if (!isValid) {
      console.error('Invalid webhook signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    // Parse the payload
    const payload: WebhookPayload = JSON.parse(rawBody);
    const eventName = payload.meta.event_name;
    const customData = payload.meta.custom_data;

    console.log(`Processing webhook event: ${eventName}`);

    // Handle different event types
    switch (eventName) {
      case 'subscription_created':
      case 'order_created':
        await handleSubscriptionCreated(payload, customData);
        break;

      case 'subscription_updated':
        await handleSubscriptionUpdated(payload, customData);
        break;

      case 'subscription_cancelled':
      case 'subscription_expired':
        await handleSubscriptionCancelled(payload, customData);
        break;

      case 'subscription_payment_success':
        await handlePaymentSuccess(payload, customData);
        break;

      case 'subscription_payment_failed':
        await handlePaymentFailed(payload, customData);
        break;

      case 'subscription_paused':
        await handleSubscriptionPaused(payload, customData);
        break;

      case 'subscription_resumed':
      case 'subscription_unpaused':
        await handleSubscriptionResumed(payload, customData);
        break;

      default:
        console.log(`Unhandled webhook event: ${eventName}`);
    }

    return NextResponse.json({ received: true });

  } catch (error) {
    console.error('Webhook processing error:', error);
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}

async function handleSubscriptionCreated(
  payload: WebhookPayload,
  customData?: WebhookPayload['meta']['custom_data']
) {
  const userId = customData?.user_id;
  const tenantId = customData?.tenant_id;
  const planType = customData?.plan_type || 'custom';
  const monthlyAmount = customData?.monthly_amount || 0;
  const config = customData?.config;

  if (!userId) {
    console.error('No user_id in webhook custom data');
    return;
  }

  const subscriptionId = payload.data.id;
  const status = payload.data.attributes.status;
  const renewsAt = payload.data.attributes.renews_at;

  try {
    // Update or create subscription record
    await pool.query(`
      INSERT INTO subscriptions (
        id, user_id, tenant_id, lemonsqueezy_subscription_id, 
        plan_type, status, monthly_amount, config, renews_at, created_at
      ) VALUES (
        gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, NOW()
      )
      ON CONFLICT (lemonsqueezy_subscription_id) 
      DO UPDATE SET 
        status = $5, 
        monthly_amount = $6, 
        config = $7, 
        renews_at = $8,
        updated_at = NOW()
    `, [userId, tenantId, subscriptionId, planType, status, monthlyAmount, config, renewsAt]);

    // Update user's subscription status
    await pool.query(`
      UPDATE users 
      SET subscription_status = $1, subscription_plan = $2, updated_at = NOW()
      WHERE id = $3
    `, [status, planType, userId]);

    console.log(`Subscription created for user ${userId}: ${subscriptionId}`);
  } catch (error) {
    console.error('Error creating subscription record:', error);
  }
}

async function handleSubscriptionUpdated(
  payload: WebhookPayload,
  _customData?: WebhookPayload['meta']['custom_data']
) {
  const subscriptionId = payload.data.id;
  const status = payload.data.attributes.status;
  const renewsAt = payload.data.attributes.renews_at;

  try {
    await pool.query(`
      UPDATE subscriptions 
      SET status = $1, renews_at = $2, updated_at = NOW()
      WHERE lemonsqueezy_subscription_id = $3
    `, [status, renewsAt, subscriptionId]);

    console.log(`Subscription updated: ${subscriptionId}`);
  } catch (error) {
    console.error('Error updating subscription:', error);
  }
}

async function handleSubscriptionCancelled(
  payload: WebhookPayload,
  _customData?: WebhookPayload['meta']['custom_data']
) {
  const subscriptionId = payload.data.id;
  const endsAt = payload.data.attributes.ends_at;

  try {
    await pool.query(`
      UPDATE subscriptions 
      SET status = 'cancelled', ends_at = $1, updated_at = NOW()
      WHERE lemonsqueezy_subscription_id = $2
    `, [endsAt, subscriptionId]);

    // Get user ID from subscription
    const result = await pool.query(`
      SELECT user_id FROM subscriptions WHERE lemonsqueezy_subscription_id = $1
    `, [subscriptionId]);

    if (result.rows[0]) {
      await pool.query(`
        UPDATE users 
        SET subscription_status = 'cancelled', updated_at = NOW()
        WHERE id = $1
      `, [result.rows[0].user_id]);
    }

    console.log(`Subscription cancelled: ${subscriptionId}`);
  } catch (error) {
    console.error('Error cancelling subscription:', error);
  }
}

async function handlePaymentSuccess(
  payload: WebhookPayload,
  _customData?: WebhookPayload['meta']['custom_data']
) {
  const subscriptionId = payload.data.id;

  try {
    // Log payment
    await pool.query(`
      INSERT INTO payment_logs (
        id, subscription_id, event_type, status, created_at
      ) VALUES (
        gen_random_uuid()::text, $1, 'payment_success', 'completed', NOW()
      )
    `, [subscriptionId]);

    console.log(`Payment success for subscription: ${subscriptionId}`);
  } catch (error) {
    console.error('Error logging payment success:', error);
  }
}

async function handlePaymentFailed(
  payload: WebhookPayload,
  _customData?: WebhookPayload['meta']['custom_data']
) {
  const subscriptionId = payload.data.id;

  try {
    // Log failed payment
    await pool.query(`
      INSERT INTO payment_logs (
        id, subscription_id, event_type, status, created_at
      ) VALUES (
        gen_random_uuid()::text, $1, 'payment_failed', 'failed', NOW()
      )
    `, [subscriptionId]);

    // Update subscription status
    await pool.query(`
      UPDATE subscriptions 
      SET status = 'past_due', updated_at = NOW()
      WHERE lemonsqueezy_subscription_id = $1
    `, [subscriptionId]);

    console.log(`Payment failed for subscription: ${subscriptionId}`);
  } catch (error) {
    console.error('Error logging payment failure:', error);
  }
}

async function handleSubscriptionPaused(
  payload: WebhookPayload,
  _customData?: WebhookPayload['meta']['custom_data']
) {
  const subscriptionId = payload.data.id;

  try {
    await pool.query(`
      UPDATE subscriptions 
      SET status = 'paused', updated_at = NOW()
      WHERE lemonsqueezy_subscription_id = $1
    `, [subscriptionId]);

    console.log(`Subscription paused: ${subscriptionId}`);
  } catch (error) {
    console.error('Error pausing subscription:', error);
  }
}

async function handleSubscriptionResumed(
  payload: WebhookPayload,
  _customData?: WebhookPayload['meta']['custom_data']
) {
  const subscriptionId = payload.data.id;
  const status = payload.data.attributes.status;

  try {
    await pool.query(`
      UPDATE subscriptions 
      SET status = $1, updated_at = NOW()
      WHERE lemonsqueezy_subscription_id = $2
    `, [status, subscriptionId]);

    console.log(`Subscription resumed: ${subscriptionId}`);
  } catch (error) {
    console.error('Error resuming subscription:', error);
  }
}
