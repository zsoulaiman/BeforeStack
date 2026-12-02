import { NextRequest, NextResponse } from 'next/server';
import { createCheckout, CheckoutData } from '@/lib/lemonsqueezy';
import { getAuthFromRequest } from '@/lib/auth/middleware';

export async function POST(request: NextRequest) {
  try {
    // Verify authentication
    const user = await getAuthFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { 
      planType, 
      monthlyAmount, 
      organizations,
      email,
      name,
    } = body;

    // Validate required fields
    if (!planType || !monthlyAmount || !organizations) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Validate plan type
    if (!['custom', 'enterprise'].includes(planType)) {
      return NextResponse.json(
        { error: 'Invalid plan type' },
        { status: 400 }
      );
    }

    // Validate monthly amount
    if (typeof monthlyAmount !== 'number' || monthlyAmount < 0) {
      return NextResponse.json(
        { error: 'Invalid monthly amount' },
        { status: 400 }
      );
    }

    // Create checkout data
    const checkoutData: CheckoutData = {
      email: email || user.email,
      name: name || user.email.split('@')[0],
      userId: user.userId,
      ...(user.tenantId && { tenantId: user.tenantId }),
      planType,
      monthlyAmount,
      organizations,
    };

    // Create LemonSqueezy checkout
    const result = await createCheckout(checkoutData);

    if ('error' in result) {
      console.error('Checkout creation failed:', result.error);
      return NextResponse.json(
        { error: result.error },
        { status: 500 }
      );
    }

    return NextResponse.json({
      checkoutUrl: result.url,
      checkoutId: result.checkoutId,
    });

  } catch (error) {
    console.error('Checkout API error:', error);
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}
