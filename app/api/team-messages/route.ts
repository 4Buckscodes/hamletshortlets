import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getPublicSupabaseEnv } from '@/lib/next-supabase';

export const runtime = 'nodejs';

const UNAVAILABLE = 'We could not take your message just now. Please send it on WhatsApp instead.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Horatio hands a visitor's message to the team. The database function checks it again and applies the limits. */
export async function POST(request: Request) {
  const env = getPublicSupabaseEnv();
  if (!env) return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Your message could not be read. Please try again.' }, { status: 400 });
  }

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  // People never see this field. Something that fills it in is a bot: say thanks and keep nothing.
  if (text(body.website)) return NextResponse.json({ status: 'received' }, { status: 201 });

  const name = text(body.name);
  const contact = text(body.contact);
  const message = text(body.message);
  if (name.length < 2 || name.length > 120) {
    return NextResponse.json({ error: 'Enter your name (2–120 characters).' }, { status: 400 });
  }
  if (!contact || contact.length > 254) {
    return NextResponse.json({ error: 'Enter a valid email address or phone number.' }, { status: 400 });
  }
  if (message.length < 10 || message.length > 1500) {
    return NextResponse.json({ error: 'Enter a message between 10 and 1,500 characters.' }, { status: 400 });
  }

  const token = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  const db = createClient(env.url, env.publishableKey, {
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const requestKey = text(body.requestKey);
  const { data, error } = await db.rpc('submit_team_message', {
    sender_name: name,
    reply_contact: contact,
    message_text: message,
    is_urgent: body.urgent === true,
    client_request_key: UUID.test(requestKey) ? requestKey : null,
  });

  if (error) {
    // P0001 is a message the function wrote for the visitor. Anything else is ours to fix, not theirs to read.
    if (error.code === 'P0001') return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('submit_team_message failed', error.code);
    return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
  }
  return NextResponse.json(data ?? { status: 'received' }, { status: 201 });
}
