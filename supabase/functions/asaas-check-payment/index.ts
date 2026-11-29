import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { eligiblePurchase, signReceipt } from '../_shared/purchaseEvidence.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const url = new URL(req.url);
    const subId = url.searchParams.get('subscriptionId');
    if (!subId || !UUID_RE.test(subId)) {
      return new Response(JSON.stringify({ error: 'Valid subscriptionId required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data, error } = await supabase
      .from('subscriptions')
      .select('id, status, plan_id, asaas_subscription_id, subscription_plans(name, slug)')
      .eq('id', subId)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let purchase = null;
    const apiKey = Deno.env.get('ASAAS_API_KEY');
    const signingKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const plan = data.subscription_plans as unknown as { name?: string; slug?: string } | null;
    // Confirm payment at the provider, not merely the local access/trial status.
    if (apiKey && signingKey && data.asaas_subscription_id &&
        ['ouvidoria', 'ouvidoria-smart'].includes(plan?.slug ?? '')) {
      const base = (Deno.env.get('ASAAS_ENV') ?? 'production').trim().toLowerCase() === 'sandbox'
        ? 'https://sandbox.asaas.com/api/v3' : 'https://api.asaas.com/v3';
      const response = await fetch(`${base}/payments?subscription=${encodeURIComponent(data.asaas_subscription_id)}&limit=1&order=asc`, {
        headers: { access_token: apiKey },
      });
      if (!response.ok) throw new Error('Payment verification unavailable');
      const payment = (await response.json()).data?.[0];
      if (payment && eligiblePurchase(payment, data.asaas_subscription_id)) {
        const paidAt = payment.confirmedDate || payment.paymentDate;
        const eventTime = Math.floor(new Date(paidAt).getTime() / 1000);
        if (Number.isFinite(eventTime) && eventTime <= Date.now() / 1000 && eventTime >= Date.now() / 1000 - 7 * 86400) {
          const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`first-purchase:${data.id}`));
          const eventId = `purchase-${Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')}`;
          purchase = await signReceipt({ eventId, value: payment.value, currency: 'BRL', eventTime, expiresAt: Date.now() + 10 * 60 * 1000 }, signingKey);
        }
      }
    }
    // Only return non-sensitive status info. Email and invoice URL removed
    // to prevent enumeration / phishing exposure on this unauthenticated endpoint.
    return new Response(JSON.stringify({
      status: data.status,
      planName: (data as any).subscription_plans?.name,
      purchase,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
