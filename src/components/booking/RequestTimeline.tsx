import { Check } from 'lucide-react';

type Step = { title: string; short: string; detail: string };

/**
 * What happens after a request is sent. The 2-hour payment window is a rule of HAMLET's own bookings only; stays
 * whose price HAMLET confirms first have no such timer, so their steps never mention one.
 */
export function requestSteps(priceNeedsConfirmation: boolean): Step[] {
  return priceNeedsConfirmation
    ? [
        { title: 'Request sent', short: 'Sent', detail: 'Nothing has been charged.' },
        { title: 'HAMLET confirms', short: 'Price', detail: 'Your dates and the final price.' },
        { title: 'You pay', short: 'Pay', detail: 'Only once you have the final price.' },
        { title: 'Stay confirmed', short: 'Confirmed', detail: 'Address and arrival details are shared.' },
      ]
    : [
        { title: 'Request sent', short: 'Sent', detail: 'Nothing has been charged.' },
        { title: 'Partner replies', short: 'Reply', detail: 'They accept or decline your dates.' },
        { title: '2 hours to pay', short: 'Pay', detail: 'Starts when they accept. Your dates are held.' },
        { title: 'Stay confirmed', short: 'Confirmed', detail: 'Address and arrival details are shared.' },
      ];
}

type Props = {
  priceNeedsConfirmation?: boolean;
  /** Index of the step under way; every step before it is done. 4 means all are done. */
  current?: number;
  /** One row of step names for lists of bookings; the full version explains each step. */
  compact?: boolean;
};

export default function RequestTimeline({ priceNeedsConfirmation = false, current = 1, compact = false }: Props) {
  return (
    <ol className={compact ? 'hm-request-steps hm-request-steps-compact' : 'hm-request-steps'} aria-label={compact ? 'Progress' : 'What happens next'}>
      {requestSteps(priceNeedsConfirmation).map((step, index) => {
        const done = index < current;
        return (
          <li key={step.title} data-state={done ? 'done' : index === current ? 'now' : 'later'} aria-current={index === current ? 'step' : undefined}>
            <span className="hm-request-dot" aria-hidden="true">{done ? <Check size={compact ? 11 : 14} strokeWidth={3} /> : null}</span>
            <span>
              <b>{compact ? step.short : step.title}{done ? <span className="hm-sr-only"> (done)</span> : null}</b>
              {compact ? null : <small>{step.detail}</small>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
