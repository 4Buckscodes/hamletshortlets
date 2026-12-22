import { describe, expect, it } from 'vitest';
import { GET } from '../../app/api/health/flyer-renderer/route';

describe('flyer renderer health check', () => {
  it('draws the sample flyer natively and says so in the header', async () => {
    const response = await GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get('x-flyer-renderer')).toBe('native');
    expect(body).toMatchObject({ ok: true, renderer: 'native', mime: 'image/jpeg' });
    expect(body.bytes).toBeGreaterThan(5000);
  }, 60000);
});
