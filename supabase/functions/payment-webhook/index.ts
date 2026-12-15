// TEMPLATE, NOT ACTIVE. No payment provider is connected to KAPRIKA yet.
// When one is, deploy this as a Supabase Edge Function and point the provider's webhook at it.
// It is the only place Kap Bucks may be credited from a payment: the browser can never do it.
//
//   supabase secrets set PAYMENT_WEBHOOK_SECRET=...
//   supabase functions deploy payment-webhook --no-verify-jwt
//
// Adapt verifySignature() and the payload mapping to the chosen provider's documented scheme.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const secret = Deno.env.get('PAYMENT_WEBHOOK_SECRET') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function verifySignature(body: string, signature: string): Promise<boolean> {
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const expected = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return expected.length === signature.length && expected === signature.toLowerCase();
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const body = await request.text();
  if (!(await verifySignature(body, request.headers.get('x-signature') ?? ''))) return new Response('Invalid signature', { status: 401 });

  const event = JSON.parse(body);
  // Only credit after the provider reports a settled, successful payment. Map these fields to your provider.
  if (event.status !== 'succeeded') return new Response('Ignored', { status: 200 });

  const { error } = await admin.rpc('credit_from_payment', {
    p_user: event.metadata.profile_id,
    p_amount: event.amount_naira,
    p_provider: 'provider-name', // replace with the provider's name
    p_provider_ref: event.id // credit_from_payment is idempotent on this reference
  });
  if (error) return new Response(error.message, { status: 500 });
  return new Response('ok', { status: 200 });
});
