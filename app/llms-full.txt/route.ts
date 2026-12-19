import { NextResponse } from 'next/server';
import { renderLlmFull } from '@/lib/llm-discovery';
import { HAMLET_CANONICAL_ORIGIN } from '@/lib/structured-data';

export const revalidate = 900;

export function GET() {
  const reference = `
## Direct Answers for Common Guest Questions

- Pay only after the host confirms: ${HAMLET_CANONICAL_ORIGIN}/pay-after-host-confirms. A request does not take payment. After the host accepts, guests have two hours to pay through Paystack; one 30-minute extension may be requested.
- Guest fees and pricing: ${HAMLET_CANONICAL_ORIGIN}/fees. The domestic nightly price includes HAMLET's 20% guest service fee. Cleaning is itemised separately when applicable; refundable caution deposits remain separate.
- International payments: ${HAMLET_CANONICAL_ORIGIN}/foreign-card-payment. USD, GBP and EUR amounts are display-only equivalents with no exchange-rate markup, valid for 30 minutes, and payment is charged in NGN through Paystack. Foreign-issued card acceptance is not guaranteed.
`;
  return new NextResponse(`${renderLlmFull().trim()}\n\n${reference}`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
      'X-Robots-Tag': 'all',
    },
  });
}
