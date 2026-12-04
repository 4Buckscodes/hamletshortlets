/**
 * Picks the sender for admin direct email.
 *
 * Business emails (partnerships, owner outreach) read better from a person-style address such as
 * "HAMLET Team <hello@hamlet.rest>" than from the notifications address, and Gmail is less likely
 * to file them under "Updates". RESEND_OUTREACH_FROM_EMAIL holds that address. When it is unset or
 * not a valid sender, the normal RESEND_FROM_EMAIL is used so sending never breaks.
 */

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function isValidSender(value: string | undefined | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 254 || /[\r\n]/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('your-verified-domain') || lower.includes('replace_with_')) return false;
  const named = /^([^<>]+)<([^<>]+)>$/.exec(trimmed);
  return EMAIL.test(named ? named[2].trim() : trimmed);
}

export function resolveAdminSender(
  outreachFrom: string | undefined | null,
  defaultFrom: string | undefined | null,
): { from: string; usedOutreach: boolean } | null {
  if (isValidSender(outreachFrom)) return { from: outreachFrom.trim(), usedOutreach: true };
  if (isValidSender(defaultFrom)) return { from: defaultFrom.trim(), usedOutreach: false };
  return null;
}
