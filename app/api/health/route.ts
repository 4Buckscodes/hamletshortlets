import { NextResponse } from 'next/server';
import { createHealthChecker } from '@/lib/platformHealth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public health check for uptime monitors. 200 means HAMLET's own listings can be read (status
 * "healthy", or "degraded" when only the partner catalogue is unreachable); 503 means they cannot.
 * See docs/resilience/MONITORING.md.
 */
const check = createHealthChecker({
  fetch: (input, init) => fetch(input, init),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});

export async function GET() {
  const report = await check();
  return NextResponse.json(report, {
    status: report.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
