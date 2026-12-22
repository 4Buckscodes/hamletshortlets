import { Check } from 'lucide-react';

type Step = { title: string; detail: string };

/**
 * What happens after a request is sent. The 2-hour payment window is a rule of HAMLET's own bookings only; stays
 * whose price HAMLET confirms first have no such timer, so their steps never mention one.
 */
export function requestSteps(priceNeedsConfirmation: boolean): Step[] {
  return priceNeedsConfirmation
    ? [
        { title: 'Request sent', detail: 'Nothing has been charged.' },
        { title: 'HAMLET confirms', detail: 'Your dates and the final price.' },
        { title: 'You pay', detail: 'Only once you have the final price.' },
        { title: 'Stay confirmed', detail: 'Address and arrival details are shared.' },
      ]
    : [
        { title: 'Request sent', detail: 'Nothing has been charged.' },
        { title: 'Partner replies', detail: 'They accept or decline your dates.' },
        { title: '2 hours to pay', detail: 'Starts when they accept. Your dates are held.' },
        { title: 'Stay confirmed', detail: 'Address and arrival details are shared.' },
      ];
}

export default function RequestTimeline({ priceNeedsConfirmation = false }: { priceNeedsConfirmation?: boolean }) {
  return (
    <ol className="hm-request-steps" aria-label="What happens next">
      {requestSteps(priceNeedsConfirmation).map((step, index) => (
        <li key={step.title} data-state={index === 0 ? 'done' : index === 1 ? 'now' : 'later'} aria-current={index === 1 ? 'step' : undefined}>
          <span className="hm-request-dot" aria-hidden="true">{index === 0 ? <Check size={14} strokeWidth={3} /> : null}</span>
          <span>
            <b>{step.title}{index === 0 ? <span className="hm-sr-only"> (done)</span> : null}</b>
            <small>{step.detail}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
