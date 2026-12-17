# HAMLET RayProp request-to-book and partner notification workflow

**Status:** Approved product direction for implementation planning. This document does not deploy code, apply migrations, send messages, create provider holds, or change production data.

## The rule in plain language

A RayProp listing shown on HAMLET is discoverable inventory, not a promise that the property is currently available. HAMLET does not run live availability checks while guests browse.

When a guest requests a RayProp property, HAMLET sends the same request to RayProp through two communication channels:
1. Email to the configured RayProp booking contact.
2. WhatsApp message to the configured RayProp booking contact.

These are two delivery routes for one booking request, not two separate requests. One internal request reference ties everything together.

RayProp must confirm availability before HAMLET attempts to place a provider hold. The guest is not asked to pay until the hold is successfully created and its expiry is known.

## Guest journey

1. Guest chooses a RayProp listing, dates and guest count.
2. Guest submits a booking request. No payment is collected.
3. HAMLET creates one durable request record and reference.
4. HAMLET queues an email and a WhatsApp notification for RayProp using the same request reference and details.
5. Operations can see the request and both delivery statuses in Elsinore.
6. RayProp replies through the agreed confirmation method. An authorised HAMLET operator records the response in Elsinore, or a verified RayProp webhook updates it automatically if RayProp provides one.
7. If RayProp says unavailable, HAMLET declines the request and informs the guest. No hold or payment is attempted.
8. If RayProp says available, HAMLET requests a RayProp hold. This is a server-side provider action, not an email/WhatsApp action.
9. Only after RayProp confirms the hold does HAMLET create a payment opportunity for the guest. The payment deadline must not exceed the hold expiry.
10. After Paystack verifies payment server-side, HAMLET completes the RayProp reservation according to RayProp's documented contract.
11. HAMLET confirms the guest booking only after the provider reservation is confirmed and payment is reconciled.

## Clear separation of responsibilities

| Part | What it does | What it does not do |
| --- | --- | --- |
| Listing catalogue | Displays cached RayProp inventory | Does not promise current availability |
| Guest request | Captures requested dates and guest details | Does not charge the guest |
| Email notification | Alerts RayProp to the request | Does not confirm availability |
| WhatsApp notification | Duplicates the alert through a second channel | Does not create a second request |
| RayProp reply / webhook | Supplies availability decision | Does not automatically mean a hold exists |
| Provider hold | Temporarily secures dates | Does not mean the guest has paid |
| Paystack | Collects guest payment after hold | Does not itself confirm RayProp reservation |
| Provider reservation | Confirms the external stay | Must not be assumed successful from payment alone |

## Recommended operational design

### One request, two outbound notifications

Use one internal event, such as `rayprop_booking_request.created`, to enqueue two delivery jobs:
- `email`
- `whatsapp`

Both jobs use the same request UUID and public reference. Each channel has its own delivery status, attempt count, provider message ID and last safe error. Retrying one channel must never create a second booking request or re-send the other channel unnecessarily.

The notification should include:
- HAMLET request reference;
- RayProp listing ID and property title;
- requested check-in and check-out;
- guest count;
- guest name and contact details only to the extent RayProp needs them and HAMLET's privacy notice permits;
- a secure link or clear instruction for RayProp to confirm availability.

Do not put payment-card details, identity documents, API keys or sensitive guest documents in either message.

### How RayProp responds

Preferred order:
1. A signed RayProp webhook, if RayProp supports one for availability confirmation.
2. Otherwise, a secure, expiring confirmation link or authenticated response form for the RayProp contact.
3. Until either is available, a HAMLET operator records the response in the admin request queue after checking RayProp's email/WhatsApp reply.

Do not treat a WhatsApp delivery receipt, email acceptance, read receipt or message reply such as "received" as an availability confirmation.

### Admin statuses in everyday language

- **Request received** — guest has submitted the request.
- **Sent to RayProp** — both notification jobs have been queued; show email and WhatsApp delivery separately.
- **Waiting for RayProp** — request is awaiting an availability decision.
- **Available** — RayProp has explicitly confirmed the requested dates.
- **Unavailable** — RayProp has explicitly declined the dates.
- **Securing property** — HAMLET is creating the provider hold.
- **Hold secured** — RayProp has returned a valid hold reference and expiry.
- **Awaiting guest payment** — payment can be initiated before the hold expires.
- **Payment received** — Paystack webhook has verified the amount and reference.
- **Confirming reservation** — HAMLET is completing the provider reservation.
- **Confirmed** — provider reservation and payment are reconciled.
- **Needs attention** — delivery failure, timeout, uncertain provider result or payment/provider mismatch requires an operator.
- **Expired / cancelled** — request or hold is no longer active.

Keep provider raw statuses separate from HAMLET's plain-language statuses.

## Failure handling

- Email succeeds, WhatsApp fails: keep the request open, show the channel failure, retry WhatsApp with bounded backoff and alert operations.
- WhatsApp succeeds, email fails: same handling for email.
- Both notifications fail: keep the request visible in Elsinore and alert operations. Do not lose the guest request.
- RayProp does not respond: keep it waiting, show the age of the request and allow an operator to follow up. Do not tell the guest it is available.
- RayProp says unavailable: notify guest; no hold and no payment.
- Hold fails or times out: do not show a payment button. If the provider result is uncertain, reconcile before retrying.
- Hold expires before payment: invalidate the payment opportunity and obtain a new availability confirmation and hold before asking for payment again.
- Paystack payment succeeds but RayProp reservation fails: mark **Needs attention**, preserve the payment evidence, stop automatic guest confirmation and run the approved refund/recovery procedure.
- Provider reservation succeeds but Paystack payment is not verified: do not mark confirmed; reconcile and follow the approved compensation procedure.
- Duplicate guest submission: return the existing matching open request where appropriate; do not send duplicate notifications.
- Duplicate/out-of-order provider replies: process idempotently and reject stale state transitions.

## Required configuration

Keep contacts and provider credentials server-side:
- `RAYPROP_BOOKING_EMAIL`
- `RAYPROP_BOOKING_WHATSAPP` in E.164 format
- approved WhatsApp Business provider credentials and sender ID;
- approved WhatsApp template ID(s), if the provider requires templates;
- Resend email configuration already used by HAMLET;
- signed webhook secret only if RayProp supplies a webhook contract.

Do not hard-code RayProp's personal contact details in source code. Do not assume the current WhatsApp number is approved for automated business messaging. Use an approved WhatsApp Business Platform provider and approved templates; if not configured, leave the WhatsApp job visibly pending/blocked and surface it to operations rather than pretending it was sent.

## Implementation sequence

1. Remove the RayProp availability API call from the guest booking-request submission path. Listing display and search remain based on cached catalogue data.
2. Keep guest request validation, idempotency and private provider listing identity.
3. Add a durable RayProp notification outbox with one logical event and per-channel delivery records.
4. Connect email to HAMLET's existing Resend dispatcher.
5. Add the WhatsApp adapter only after an approved provider, sender, credentials and templates are configured.
6. Add an Elsinore queue that shows request details, notification delivery states, request age and clear actions to record **Available** or **Unavailable** with an operator note.
7. On **Available**, enable a server-side hold action using the documented RayProp hold contract.
8. On successful hold, store the provider hold reference and expiry, then offer Paystack payment to the guest.
9. Confirm the RayProp reservation only after Paystack's verified webhook, using the provider's documented idempotency and reservation contract.
10. Add reconciliation jobs and audit events for uncertain outcomes.

## Safety and release gates

- No availability API calls during browsing or initial request submission.
- No guest payment before an explicit availability confirmation and successful provider hold.
- No booking confirmation before both Paystack payment verification and RayProp reservation confirmation.
- Every external side effect must be idempotent or reconciled before retry.
- Guest-facing status must be honest and understandable.
- Notification content must be privacy-minimised.
- RLS and server-side authorization must keep provider IDs, contact details and operational notes out of guest access.
- Test in sandbox/staging first. No production migration, deployment, live hold, reservation or charge is authorised by this design document.
