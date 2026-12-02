/**
 * LemonSqueezy Payment Integration
 * https://docs.lemonsqueezy.com/api
 */

const LEMONSQUEEZY_API_URL = 'https://api.lemonsqueezy.com/v1';
const LEMONSQUEEZY_API_KEY = process.env.LEMONSQUEEZY_API_KEY || '';
const LEMONSQUEEZY_STORE_ID = process.env.LEMONSQUEEZY_STORE_ID || '';
const LEMONSQUEEZY_WEBHOOK_SECRET = process.env.LEMONSQUEEZY_WEBHOOK_SECRET || '';

// Product/Variant IDs - Configure these in your LemonSqueezy dashboard
// These should be set as environment variables in production
export const PRODUCTS = {
  // Base subscription product
  CUSTOM_PLAN: process.env.LEMONSQUEEZY_CUSTOM_PLAN_VARIANT_ID || '',
  ENTERPRISE_PLAN: process.env.LEMONSQUEEZY_ENTERPRISE_PLAN_VARIANT_ID || '',
};

export interface CheckoutData {
  email: string;
  name: string;
  userId: string;
  tenantId?: string;
  planType: 'custom' | 'enterprise';
  monthlyAmount: number;
  organizations: Array<{
    id: string;
    name: string;
    projects: Array<{
      id: string;
      name: string;
      features: string[];
    }>;
  }>;
  customData?: Record<string, string | number | boolean>;
}

export interface LemonSqueezyCheckoutResponse {
  data: {
    id: string;
    type: 'checkouts';
    attributes: {
      store_id: number;
      variant_id: number;
      custom_price: number | null;
      product_options: {
        name: string;
        description: string;
        redirect_url: string;
        receipt_button_text: string;
        receipt_link_url: string;
        receipt_thank_you_note: string;
      };
      checkout_options: {
        embed: boolean;
        media: boolean;
        logo: boolean;
        desc: boolean;
        discount: boolean;
        dark: boolean;
        subscription_preview: boolean;
        button_color: string;
      };
      checkout_data: {
        email: string;
        name: string;
        billing_address: object;
        tax_number: string;
        discount_code: string;
        custom: Record<string, unknown>;
      };
      expires_at: string | null;
      created_at: string;
      updated_at: string;
      test_mode: boolean;
      url: string;
    };
  };
}

export interface LemonSqueezyError {
  errors: Array<{
    status: string;
    title: string;
    detail: string;
  }>;
}

/**
 * Create a checkout session with LemonSqueezy
 */
export async function createCheckout(data: CheckoutData): Promise<{ url: string; checkoutId: string } | { error: string }> {
  if (!LEMONSQUEEZY_API_KEY) {
    console.error('LemonSqueezy API key not configured');
    return { error: 'Payment system not configured' };
  }

  const variantId = data.planType === 'enterprise' ? PRODUCTS.ENTERPRISE_PLAN : PRODUCTS.CUSTOM_PLAN;
  
  if (!variantId) {
    console.error('LemonSqueezy variant ID not configured for plan:', data.planType);
    return { error: 'Product not configured' };
  }

  try {
    // Calculate price in cents
    const priceInCents = Math.round(data.monthlyAmount * 100);

    const checkoutPayload = {
      data: {
        type: 'checkouts',
        attributes: {
          // Use custom price for dynamic pricing
          custom_price: priceInCents,
          product_options: {
            name: `PiSales ${data.planType === 'enterprise' ? 'Enterprise' : 'Custom'} Plan`,
            description: `Monthly subscription - ${data.organizations.length} organization(s), ${data.organizations.reduce((sum, org) => sum + org.projects.length, 0)} project(s)`,
            redirect_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/platform/upgrade/success`,
            receipt_button_text: 'Go to Dashboard',
            receipt_link_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/platform`,
            receipt_thank_you_note: 'Thank you for subscribing to PiSales! Your account has been upgraded.',
          },
          checkout_options: {
            embed: false,
            media: true,
            logo: true,
            desc: true,
            discount: true,
            dark: false,
            subscription_preview: true,
            button_color: '#f59e0b', // Amber color to match the theme
          },
          checkout_data: {
            email: data.email,
            name: data.name,
            custom: {
              user_id: data.userId,
              tenant_id: data.tenantId || '',
              plan_type: data.planType,
              monthly_amount: data.monthlyAmount,
              organizations_count: data.organizations.length,
              projects_count: data.organizations.reduce((sum, org) => sum + org.projects.length, 0),
              config: JSON.stringify(data.organizations),
              ...data.customData,
            },
          },
          preview: process.env.NODE_ENV === 'development',
        },
        relationships: {
          store: {
            data: {
              type: 'stores',
              id: LEMONSQUEEZY_STORE_ID,
            },
          },
          variant: {
            data: {
              type: 'variants',
              id: variantId,
            },
          },
        },
      },
    };

    const response = await fetch(`${LEMONSQUEEZY_API_URL}/checkouts`, {
      method: 'POST',
      headers: {
        'Accept': 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        'Authorization': `Bearer ${LEMONSQUEEZY_API_KEY}`,
      },
      body: JSON.stringify(checkoutPayload),
    });

    if (!response.ok) {
      const errorData = await response.json() as LemonSqueezyError;
      console.error('LemonSqueezy checkout error:', errorData);
      return { error: errorData.errors?.[0]?.detail || 'Failed to create checkout' };
    }

    const result = await response.json() as LemonSqueezyCheckoutResponse;
    
    return {
      url: result.data.attributes.url,
      checkoutId: result.data.id,
    };
  } catch (error) {
    console.error('LemonSqueezy API error:', error);
    return { error: 'Failed to connect to payment service' };
  }
}

/**
 * Verify webhook signature from LemonSqueezy
 */
export async function verifyWebhookSignature(
  payload: string,
  signature: string
): Promise<boolean> {
  if (!LEMONSQUEEZY_WEBHOOK_SECRET) {
    console.error('LemonSqueezy webhook secret not configured');
    return false;
  }

  try {
    const crypto = await import('crypto');
    const hmac = crypto.createHmac('sha256', LEMONSQUEEZY_WEBHOOK_SECRET);
    const digest = hmac.update(payload).digest('hex');
    
    const sigBuffer = Buffer.from(signature);
    const digestBuffer = Buffer.from(digest);
    
    if (sigBuffer.length !== digestBuffer.length) {
      return false;
    }
    
    return crypto.timingSafeEqual(
      new Uint8Array(sigBuffer),
      new Uint8Array(digestBuffer)
    );
  } catch (error) {
    console.error('Webhook signature verification error:', error);
    return false;
  }
}

/**
 * Get subscription details from LemonSqueezy
 */
export async function getSubscription(subscriptionId: string): Promise<unknown | null> {
  if (!LEMONSQUEEZY_API_KEY) {
    return null;
  }

  try {
    const response = await fetch(`${LEMONSQUEEZY_API_URL}/subscriptions/${subscriptionId}`, {
      headers: {
        'Accept': 'application/vnd.api+json',
        'Authorization': `Bearer ${LEMONSQUEEZY_API_KEY}`,
      },
    });

    if (!response.ok) {
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error('Failed to get subscription:', error);
    return null;
  }
}

/**
 * Cancel a subscription
 */
export async function cancelSubscription(subscriptionId: string): Promise<boolean> {
  if (!LEMONSQUEEZY_API_KEY) {
    return false;
  }

  try {
    const response = await fetch(`${LEMONSQUEEZY_API_URL}/subscriptions/${subscriptionId}`, {
      method: 'DELETE',
      headers: {
        'Accept': 'application/vnd.api+json',
        'Authorization': `Bearer ${LEMONSQUEEZY_API_KEY}`,
      },
    });

    return response.ok;
  } catch (error) {
    console.error('Failed to cancel subscription:', error);
    return false;
  }
}

/**
 * Update subscription (e.g., change plan)
 */
export async function updateSubscription(
  subscriptionId: string,
  variantId: string,
  priceInCents?: number
): Promise<boolean> {
  if (!LEMONSQUEEZY_API_KEY) {
    return false;
  }

  try {
    const payload: Record<string, unknown> = {
      data: {
        type: 'subscriptions',
        id: subscriptionId,
        attributes: {
          variant_id: Number.parseInt(variantId),
        },
      },
    };

    // Add custom price if provided
    if (priceInCents !== undefined) {
      (payload.data as Record<string, unknown>).attributes = {
        ...(payload.data as Record<string, unknown>).attributes as object,
        // Note: Custom pricing updates may require specific LemonSqueezy plan
      };
    }

    const response = await fetch(`${LEMONSQUEEZY_API_URL}/subscriptions/${subscriptionId}`, {
      method: 'PATCH',
      headers: {
        'Accept': 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        'Authorization': `Bearer ${LEMONSQUEEZY_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    return response.ok;
  } catch (error) {
    console.error('Failed to update subscription:', error);
    return false;
  }
}

export { LEMONSQUEEZY_WEBHOOK_SECRET };
