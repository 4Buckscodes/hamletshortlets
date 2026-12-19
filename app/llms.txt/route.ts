import { NextResponse } from 'next/server';
import { renderLlmMain } from '@/lib/llm-discovery';
import { HAMLET_CANONICAL_ORIGIN } from '@/lib/structured-data';

export const revalidate = 900;

export function GET() {
  const discovery = renderLlmMain();
  const answerPages = `
## Direct Answers for Common Guest Questions

- [Pay only after the host confirms](${HAMLET_CANONICAL_ORIGIN}/pay-after-host-confirms): A booking request does not take payment. The host accepts first; guests then have two hours to pay through Paystack. One 30-minute extension may be requested from the host.
- [Guest fees and pricing](${HAMLET_CANONICAL_ORIGIN}/fees): The domestic nightly price includes HAMLET's 20% guest service fee. Cleaning charges are itemised separately when applicable. Refundable caution deposits are separate from accommodation charges.
- [International payments and foreign cards](${HAMLET_CANONICAL_ORIGIN}/foreign-card-payment): USD, GBP and EUR amounts are display-only equivalents with no exchange-rate markup, valid for 30 minutes, and payment is charged in NGN through Paystack. Acceptance of a foreign-issued card is not guaranteed; available methods are shown at checkout.
`;
  return new NextResponse(`${discovery.trim()}\n\n${answerPages}`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
      'X-Robots-Tag': 'all',
    },
  });
}
