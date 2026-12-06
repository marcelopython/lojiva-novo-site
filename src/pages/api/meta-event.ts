import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';

export const prerender = false;

const EVENT_NAMES = new Set(['PageView', 'Lead', 'InitiateCheckout', 'CTAClick', 'WhatsAppClick']);
const SITE_ORIGINS = new Set(['https://www.lojiva.com.br', 'https://lojiva.com.br']);
const PIXEL_ID = '1585221612536736';

type EventBody = Record<string, unknown>;

const stringValue = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const hash = (value: string): string => createHash('sha256').update(value).digest('hex');

export function buildMetaPayload(body: EventBody, ip: string, userAgent: string) {
  const userData: Record<string, string> = {};
  const email = stringValue(body.email).toLowerCase();
  const phoneDigits = stringValue(body.phone).replace(/\D/g, '');
  const phone = phoneDigits ? (phoneDigits.startsWith('55') ? phoneDigits : `55${phoneDigits}`) : '';
  const nameParts = stringValue(body.name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean);
  const firstName = nameParts[0];
  const lastName = nameParts.length > 1 ? nameParts.at(-1) : undefined;
  const externalId = stringValue(body.external_id);

  if (email) userData.em = hash(email);
  if (phone) userData.ph = hash(phone);
  if (firstName) userData.fn = hash(firstName);
  if (lastName) userData.ln = hash(lastName);
  if (externalId) userData.external_id = hash(externalId);
  if (ip) userData.client_ip_address = ip;
  if (userAgent) userData.client_user_agent = userAgent;
  for (const key of ['fbp', 'fbc'] as const) {
    const value = stringValue(body[key]);
    if (value) userData[key] = value;
  }

  return {
    data: [{
      event_name: body.event_name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: body.event_id,
      action_source: 'website',
      event_source_url: body.event_source_url,
      user_data: userData,
    }],
  };
}

export const POST: APIRoute = async ({ request }) => {
  const token = import.meta.env.META_CAPI_ACCESS_TOKEN;
  if (!token) return new Response(null, { status: 204 });

  const origin = request.headers.get('origin');
  if (!origin || !SITE_ORIGINS.has(origin)) return new Response(null, { status: 403 });

  let body: EventBody;
  try {
    const raw = await request.text();
    if (raw.length > 8192) return new Response(null, { status: 413 });
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid body');
  } catch {
    return new Response(null, { status: 400 });
  }

  const sourceUrl = stringValue(body.event_source_url);
  let sourceOrigin: string;
  try { sourceOrigin = new URL(sourceUrl).origin; } catch { return new Response(null, { status: 422 }); }
  if (!EVENT_NAMES.has(stringValue(body.event_name)) ||
      !/^[0-9a-f-]{36}$/i.test(stringValue(body.event_id)) ||
      !SITE_ORIGINS.has(sourceOrigin) || sourceOrigin !== origin) {
    return new Response(null, { status: 422 });
  }

  const ip = (request.headers.get('x-forwarded-for')?.split(',')[0] || request.headers.get('x-real-ip') || '').trim();
  const userAgent = request.headers.get('user-agent') || '';
  const payload = buildMetaPayload(body, ip, userAgent);

  try {
    await fetch(`https://graph.facebook.com/${PIXEL_ID}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, access_token: token }),
    });
  } catch { /* A falha do espelho não interfere no site. */ }
  return new Response(null, { status: 204 });
};
