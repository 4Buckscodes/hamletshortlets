import { describe, expect, it } from 'vitest';
import { renderRayPropBookingRequest } from './messages';

const valid = {
  reference: 'HML-ABC123XYZ9',
  propertyTitle: 'Lekki <Luxury> Apartment',
  location: 'Lekki Phase 1',
  checkIn: '2027-01-15',
  checkOut: '2027-01-17',
  guestCount: 2,
  guestName: 'Amina & Co',
  guestEmail: 'guest@example.com',
  guestPhone: '+2348012345678',
  guestNote: 'Please confirm late check-in.',
  adminUrl: 'https://hamlet.rest/admin/communications',
};

describe('RayProp booking request messages', () => {
  it('renders one clear request for email and WhatsApp without implying a confirmed booking', () => {
    const result = renderRayPropBookingRequest(valid);
    expect(result.subject).toContain(valid.reference);
    expect(result.text).toContain('Please confirm whether the property is available');
    expect(result.text).toContain('This message is a request for confirmation');
    expect(result.html).toContain('&lt;Luxury&gt;');
    expect(result.html).not.toContain('<Luxury>');
    expect(result.whatsappText).toContain('reply AVAILABLE or UNAVAILABLE');
    expect(result.whatsappText).toContain(valid.reference);
    expect(result.whatsappText).toContain('No reservation or payment has been made.');
  });

  it('does not include empty optional details', () => {
    const result = renderRayPropBookingRequest({
      ...valid,
      location: null,
      guestPhone: null,
      guestNote: null,
    });
    expect(result.text).not.toContain('Guest phone:');
    expect(result.text).not.toContain('Guest note:');
    expect(result.whatsappText).not.toContain('Location:');
  });

  it('rejects malformed references, dates, guest counts and emails', () => {
    expect(() => renderRayPropBookingRequest({ ...valid, reference: 'bad-ref' })).toThrow();
    expect(() => renderRayPropBookingRequest({ ...valid, checkOut: '2027-01-15' })).toThrow();
    expect(() => renderRayPropBookingRequest({ ...valid, checkIn: '2027-02-30' })).toThrow();
    expect(() => renderRayPropBookingRequest({ ...valid, guestCount: 0 })).toThrow();
    expect(() => renderRayPropBookingRequest({ ...valid, guestEmail: 'not-an-email' })).toThrow();
  });

  it('only links to the canonical HAMLET admin host', () => {
    const result = renderRayPropBookingRequest({
      ...valid,
      adminUrl: 'https://attacker.example/collect',
    });
    expect(result.text).toContain('https://hamlet.rest/admin/communications');
    expect(result.text).not.toContain('attacker.example');
  });
});
