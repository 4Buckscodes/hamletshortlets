import { NextResponse } from 'next/server';
import { getPublicSupabase } from '@/lib/supabase-public';
import { completeJson, fenceUntrusted } from '../../../../supabase/functions/_shared/agents/llm';
import {
  CONCIERGE_FACTS,
  CONCIERGE_SCHEMA,
  CONCIERGE_SYSTEM_PROMPT,
  MAX_QUESTION_LENGTH,
  buildConciergeReply,
  createRateLimiter,
  detectHandoff,
  handoffAnswer,
  renderListingsForPrompt,
  selectListings,
  type ConciergeListing,
} from '@/lib/horatioConcierge';

export const runtime = 'nodejs';

const allow = createRateLimiter(12, 60_000);

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!allow(ip)) {
    return NextResponse.json({ error: 'Horatio is busy. Please try again in a minute.' }, { status: 429 });
  }

  let body: { question?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Please ask a question.' }, { status: 400 }); }
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, MAX_QUESTION_LENGTH) : '';
  if (question.length < 2) return NextResponse.json({ error: 'Please ask a question.' }, { status: 400 });

  // Money, safety and disputes go to a person without calling the model.
  const handoff = detectHandoff(question);
  if (handoff) return NextResponse.json({ ...handoffAnswer(handoff), handoff: true, source: 'rules' });

  const apiKey = process.env.GROQ_API_KEY?.trim();
  const db = getPublicSupabase();
  if (!apiKey || !db) {
    // The drawer falls back to its built-in answers.
    return NextResponse.json({ error: 'The concierge is not configured.' }, { status: 503 });
  }

  const { data, error } = await db
    .from('public_properties')
    .select('id,title,area,property_type,guest_nightly_ngn,cleaning_fee,bedrooms,bathrooms,capacity,amenities,trust_label,first_available_date')
    .limit(300);
  if (error) return NextResponse.json({ error: 'Horatio could not load stays right now.' }, { status: 502 });

  const offered = selectListings(question, (data ?? []) as ConciergeListing[]);
  const output = await completeJson<Record<string, unknown>>(
    { apiKey, model: process.env.GROQ_MODEL },
    {
      system: CONCIERGE_SYSTEM_PROMPT,
      user: `FACTS:\n${CONCIERGE_FACTS.map(fact => `- ${fact}`).join('\n')}\n\nLISTINGS:\n${renderListingsForPrompt(offered)}\n\nGuest message:\n${fenceUntrusted(question, MAX_QUESTION_LENGTH)}`,
      schemaName: 'hamlet_concierge_reply',
      schema: CONCIERGE_SCHEMA as unknown as Record<string, unknown>,
      maxTokens: 500,
    },
  );
  const reply = output ? buildConciergeReply(output, offered) : null;
  if (!reply?.answer) return NextResponse.json({ error: 'Horatio could not answer that.' }, { status: 502 });
  return NextResponse.json({ ...reply, source: 'concierge' });
}
