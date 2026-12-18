import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMigratedTestDb } from './helpers/testDb.ts';

describe('owner-agent deal offer API privileges', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });

  afterAll(async () => {
    await db?.close();
  });

  it('grants authenticated only the RLS-governed read and write operations', async () => {
    const { rows } = await db.query<{ priv: string; granted: boolean }>(
      `select p.priv, has_table_privilege('authenticated', 'public.owner_agent_deal_offers', p.priv) as granted
         from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(priv)
        order by p.priv`,
    );
    const grants = rows.filter(row => row.granted).map(row => row.priv).sort();
    expect(grants).toEqual(['INSERT', 'SELECT', 'UPDATE']);
  });

  it('grants anon no access to owner-agent deal offers', async () => {
    const { rows } = await db.query<{ granted: boolean }>(
      `select has_table_privilege('anon', 'public.owner_agent_deal_offers', 'SELECT') as granted`,
    );
    expect(rows[0].granted).toBe(false);
  });
});
