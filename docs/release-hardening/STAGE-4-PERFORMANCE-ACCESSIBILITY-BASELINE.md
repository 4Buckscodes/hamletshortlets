# Stage 4 — Performance, accessibility and reliability baseline

Status: measurement plan established; numeric results must come from a reproducible deployed build.

## Pages to measure

- Public homepage
- Search results and filters
- Property detail
- Guest sign-in/sign-up and booking request
- Checkout return/status
- Partner workspace
- Owner listing management
- Admin review and booking operations

## Performance evidence

Record build SHA, URL, device profile, browser, network profile, test date and at least three repeat runs.

| Metric | Evidence required | Initial release target |
|---|---|---|
| LCP | p75 mobile and desktop | ≤ 2.5s |
| INP | p75 field/lab evidence | ≤ 200ms |
| CLS | p75 | ≤ 0.1 |
| API latency | p50/p95 for search and booking | Establish baseline, then set capacity target |
| JS payload | Initial route transfer | Record and reduce unnecessary client code |
| Image payload | Listing card/detail | Responsive sizes, modern formats, lazy loading below fold |
| Error rate | Browser/API and server | No unexplained errors on critical journeys |

Targets are engineering acceptance goals, not claimed current measurements.

## Accessibility review

- Keyboard-only completion of search, sign-in, booking and partner workflows.
- Visible focus state and logical focus order.
- Form labels, error association and accessible status announcements.
- Heading hierarchy, landmarks and meaningful link/button names.
- Text and control contrast.
- Dialog focus trapping, Escape handling and focus restoration.
- Reduced-motion support for non-essential animation.
- Mobile zoom/reflow and touch target checks.

## Reliability/load test scenarios

- Concurrent search and listing-detail requests.
- Concurrent booking requests for the same dates/property.
- Repeated share-link visits.
- RayProp and Resend timeout/5xx simulation.
- Slow database and retry/backoff behaviour.

Do not run destructive or high-volume tests against production. Agree pilot concurrency and provider rate limits before executing.

## Exit evidence

Attach Lighthouse/Web Vitals exports, accessibility findings, load-test report, resolved issue links and before/after comparison. A checklist without measurements is not a pass.
