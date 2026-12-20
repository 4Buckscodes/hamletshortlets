# Launch checklist

Items that need an owner's accounts, a real phone or real money. Work through them in order.

## 1. Paystack test booking
1. In the Supabase dashboard (Edge Functions, Secrets) check `PAYSTACK_SECRET_KEY` is a **test** key (`sk_test_...`).
2. As a guest, request a stay on hamlet.rest.
3. As the partner, open `/partners/bookings` and choose **Accept & request payment**.
4. As the guest, pay inside the 2-hour hold with Paystack's test card.
5. Confirm the booking shows **Confirmed** for both sides and the confirmation emails arrive.
6. Only then switch to the live `sk_live_...` key, make one small real payment and refund it.

## 2. Resend email
1. In Resend, verify the sending domain by adding the DNS records it shows.
2. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (on the verified domain) in the Supabase Edge Function secrets. `RESEND_REPLY_TO_EMAIL` is optional.
3. Trigger a booking request and confirm the partner email arrives and its link opens the right request.

## 3. Leaked-password protection
Supabase dashboard, Authentication, Settings, Password security: turn on "Prevent use of leaked passwords" (may need the Pro plan).

## 4. Search Console
1. Add `hamlet.rest` as a property and verify it with a DNS TXT record.
2. Submit the sitemap and request indexing for the homepage and `/stays`.

## 5. Guest ID upload
1. As a test guest, upload an ID.
2. Open `/admin/guest-ids` as an admin and confirm the document opens.
3. Confirm it does not open when signed out.

## 6. Partner Desk visual check
Open each of Overview, Studio, Performance, Booking requests, Calendar, Earnings, Profile and Deals under `/partners` on a phone, in both light and dark mode, and note anything that looks off.
