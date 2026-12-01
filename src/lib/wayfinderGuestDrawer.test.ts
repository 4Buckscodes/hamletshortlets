import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const page = read('app/account/bookings/page.tsx');
const migration = read('supabase/migrations/20261024180000_hamlet_wayfinder_arrival_guidance.sql');

/**
 * The guest arrival-guide drawer must read exactly what get_guest_booking_wayfinder returns.
 * A mismatch is silent: guests would always see "guide isn't ready" and never their codes.
 */
describe('guest arrival-guide drawer matches get_guest_booking_wayfinder', () => {
  it('reads the fields the RPC actually returns', () => {
    for (const key of ['guide_available', 'guide', 'has_sensitive_codes', 'codes_unlocked', 'codes_unlock_at', 'secrets']) {
      expect(migration).toContain(`'${key}'`);
      expect(page).toContain(key);
    }
    // Steps are nested inside the guide and use heading/instruction.
    expect(migration).toContain("'heading', s.heading");
    expect(migration).toContain("'steps', steps_json");
    expect(page).toMatch(/guide\?\.steps/);
    expect(page).toContain('st.heading');
    // The old, wrong contract is gone.
    expect(page).not.toContain('payload.available');
    expect(page).not.toContain('arrival_summary');
  });

  it('shows access codes only when the server says both has_sensitive_codes and codes_unlocked', () => {
    expect(page).toMatch(/payload\.has_sensitive_codes && payload\.codes_unlocked && payload\.secrets/);
    // Codes are only copied into state from the gated value.
    expect(page).toContain('const secrets = codesVisible ? payload.secrets : null;');
  });

  it('stays honest when the migration is not deployed yet', () => {
    expect(page).toContain('isMissingSchemaObjectError(rpcError)');
    expect(page).toContain("Your arrival guide isn&apos;t available yet");
  });
});
