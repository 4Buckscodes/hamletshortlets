import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const MODEL = process.env.GROQ_WHISPER_MODEL?.trim() || 'whisper-large-v3-turbo';
const MAX_BYTES = 2 * 1024 * 1024;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

/** Best-effort per-instance limiter: this endpoint is public and each call costs money. */
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < WINDOW_MS)) hits.delete(k);
  return recent.length > MAX_PER_WINDOW;
}

const HINT = 'A Nigerian guest speaking Nigerian English, searching for a shortlet apartment in Lagos. Areas: Shomolu, Somolu, Bariga, Yaba, Surulere, Ikoyi, Victoria Island, V.I., Lekki Phase 1, Chevron, Osapa London, Ikota, Ikate, Oniru, Banana Island, Ajah, Sangotedo, Ikeja GRA, Opebi, Allen, Gbagada, Maryland, Ilupeju, Ogudu, Magodo, Omole, Ebute Metta. Words: shortlet, mini flat, self-contain, two-bedroom, below, under, above, naira, N100,000, 150k, two hundred thousand, one million, half a million.';

export async function POST(request: Request) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return NextResponse.json({ error: 'Voice is not available right now. Type it instead.' }, { status: 503 });

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return NextResponse.json({ error: 'Too many voice searches. Try again in a few minutes, or type it instead.' }, { status: 429 });

  let audio: FormDataEntryValue | null;
  try {
    audio = (await request.formData()).get('audio');
  } catch {
    return NextResponse.json({ error: 'We could not read that recording.' }, { status: 400 });
  }
  if (!(audio instanceof Blob) || audio.size < 800) return NextResponse.json({ error: 'That recording was too short. Try again.' }, { status: 400 });
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: 'That recording was too long. Keep it under 20 seconds.' }, { status: 413 });
  if (audio.type && !/^(audio|video)\//.test(audio.type)) return NextResponse.json({ error: 'Unsupported recording.' }, { status: 415 });

  const ext = /mp4|aac|m4a/.test(audio.type) ? 'm4a' : /ogg/.test(audio.type) ? 'ogg' : 'webm';
  const form = new FormData();
  form.set('file', audio, `voice.${ext}`);
  form.set('model', MODEL);
  form.set('language', 'en');
  form.set('temperature', '0');
  form.set('response_format', 'json');
  form.set('prompt', HINT);

  try {
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return NextResponse.json({ error: 'We could not understand that. Try again or type it.' }, { status: 502 });
    const data = (await response.json()) as { text?: unknown };
    const text = typeof data.text === 'string' ? data.text.trim().slice(0, 300) : '';
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: 'Voice search timed out. Try again or type it.' }, { status: 504 });
  }
}
