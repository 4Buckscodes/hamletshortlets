export interface RayPropBookingRequestMessage {
  reference: string;
  propertyTitle: string;
  location?: string | null;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  guestName: string;
  guestEmail: string;
  guestPhone?: string | null;
  guestNote?: string | null;
  adminUrl: string;
}

export interface RenderedRayPropNotification {
  subject: string;
  text: string;
  html: string;
  whatsappText: string;
}

function clean(value: unknown, max = 500): string {
  if (typeof value !== 'string') return '';
  // Strip control characters from untrusted guest/property text before email or WhatsApp rendering.
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char);
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function renderRayPropBookingRequest(
  input: RayPropBookingRequestMessage,
): RenderedRayPropNotification {
  const reference = clean(input.reference, 32);
  const propertyTitle = clean(input.propertyTitle, 180);
  const guestName = clean(input.guestName, 120);
  const guestEmail = clean(input.guestEmail, 254);
  const location = clean(input.location, 180);
  const guestPhone = clean(input.guestPhone, 32);
  const guestNote = clean(input.guestNote, 500);
  const adminUrl = clean(input.adminUrl, 500);

  if (!/^HML-[A-Z0-9]{10}$/.test(reference)) throw new Error('Invalid HAMLET request reference.');
  if (!propertyTitle || !guestName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
    throw new Error('Missing or invalid guest/property details.');
  }
  if (!validDate(input.checkIn) || !validDate(input.checkOut) || input.checkOut <= input.checkIn) {
    throw new Error('Invalid booking dates.');
  }
  if (!Number.isInteger(input.guestCount) || input.guestCount < 1 || input.guestCount > 20) {
    throw new Error('Invalid guest count.');
  }
  let trustedAdminUrl = 'https://hamlet.rest/admin/communications';
  try {
    const parsed = new URL(adminUrl);
    if (parsed.protocol === 'https:' && ['hamlet.rest', 'www.hamlet.rest'].includes(parsed.hostname)) {
      trustedAdminUrl = parsed.toString();
    }
  } catch {
    // Keep canonical URL.
  }

  const rows = [
    ['HAMLET reference', reference],
    ['Property', propertyTitle],
    ...(location ? [['Location', location]] : []),
    ['Check-in', input.checkIn],
    ['Check-out', input.checkOut],
    ['Guests', String(input.guestCount)],
    ['Guest name', guestName],
    ['Guest email', guestEmail],
    ...(guestPhone ? [['Guest phone', guestPhone]] : []),
    ...(guestNote ? [['Guest note', guestNote]] : []),
  ] as Array<[string, string]>;

  const subject = `Availability confirmation requested | ${reference}`;
  const text = [
    'A guest has submitted a shortlet booking request through HAMLET.',
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    'Please confirm whether the property is available for these exact dates.',
    'This message is a request for confirmation, not a reservation or payment instruction.',
    `HAMLET operations: ${trustedAdminUrl}`,
  ].join('\n');

  const html = [
    '<h2>New HAMLET booking request</h2>',
    '<p>Please confirm availability for the requested dates.</p>',
    '<table>',
    ...rows.map(([label, value]) => `<tr><th align="left">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`),
    '</table>',
    '<p><strong>This is not a confirmed reservation.</strong> No payment has been collected.</p>',
    `<p><a href="${escapeHtml(trustedAdminUrl)}">Open HAMLET operations</a></p>`,
  ].join('');

  const whatsappText = [
    '*New HAMLET booking request*',
    `Reference: ${reference}`,
    `Property: ${propertyTitle}`,
    ...(location ? [`Location: ${location}`] : []),
    `Check-in: ${input.checkIn}`,
    `Check-out: ${input.checkOut}`,
    `Guests: ${input.guestCount}`,
    `Guest: ${guestName}`,
    `Email: ${guestEmail}`,
    ...(guestPhone ? [`Phone: ${guestPhone}`] : []),
    ...(guestNote ? [`Guest note: ${guestNote}`] : []),
    '',
    'Please reply AVAILABLE or UNAVAILABLE for these exact dates.',
    'This is a request only. No reservation or payment has been made.',
    `HAMLET operations: ${trustedAdminUrl}`,
  ].join('\n');

  return { subject, text, html, whatsappText };
}
