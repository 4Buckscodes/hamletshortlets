import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb.ts';

/**
 * A guest uploads one valid means of identification once; after that it is on file and never asked again.
 * Only the guest and admins can read it; payment is unlocked by the upload (review happens afterwards).
 */
describe('Guest identity documents', () => {
  let db: PGlite;
  let guestId: string;
  let otherGuestId: string;
  let adminId: string;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    await db.query(`delete from storage.objects where bucket_id = 'guest-ids'`);
    guestId = await createTestUser(db, { email: 'guest-id@example.com', fullName: 'Ada Guest', role: 'guest' });
    otherGuestId = await createTestUser(db, { email: 'other-id@example.com', fullName: 'Bola Other', role: 'guest' });
    adminId = await createTestUser(db, { email: 'admin-id@example.com', fullName: 'Admin', role: 'admin' });
  });

  const upload = (userId: string, path: string) =>
    asUser(db, userId, tx =>
      tx.query(`insert into storage.objects (bucket_id, name) values ('guest-ids', $1)`, [path]),
    );
  const submit = (
    userId: string,
    type: string,
    front: string,
    back: string | null,
    consent = true,
    name: string | null = 'Ada Guest',
    dob: string | null = '1992-04-18',
  ) =>
    asUser(db, userId, async tx => {
      const { rows } = await tx.query<{ r: { id: string; status: string; already_on_file: boolean } }>(
        `select public.submit_guest_identity($1, $2, $3, $4, $5, $6) as r`,
        [type, front, back, consent, name, dob],
      );
      return rows[0].r;
    });
  const status = (userId: string) =>
    asUser(db, userId, async tx => {
      const { rows } = await tx.query<{ s: { status: string; review_note?: string } }>(
        `select public.my_guest_identity_status() as s`,
      );
      return rows[0].s;
    });

  it('starts with no identity on file', async () => {
    expect((await status(guestId)).status).toBe('none');
  });

  it('needs the full name and a real date of birth, and stores them', async () => {
    await upload(guestId, `${guestId}/front.jpg`);
    await expect(submit(guestId, 'passport', `${guestId}/front.jpg`, null, true, 'Ada', '1992-04-18')).rejects.toThrow(/full name/i);
    await expect(submit(guestId, 'passport', `${guestId}/front.jpg`, null, true, null, '1992-04-18')).rejects.toThrow(/full name/i);
    await expect(submit(guestId, 'passport', `${guestId}/front.jpg`, null, true, 'Ada Guest', null)).rejects.toThrow(/date of birth/i);
    await expect(submit(guestId, 'passport', `${guestId}/front.jpg`, null, true, 'Ada Guest', '2999-01-01')).rejects.toThrow(/date of birth/i);
    await submit(guestId, 'passport', `${guestId}/front.jpg`, null, true, '  Ada Guest ', '1992-04-18');
    const { rows } = await db.query<{ full_name_on_id: string; date_of_birth: string }>(
      `select full_name_on_id, date_of_birth::text from public.guest_identity_documents where user_id = $1`,
      [guestId],
    );
    expect(rows[0]).toEqual({ full_name_on_id: 'Ada Guest', date_of_birth: '1992-04-18' });
  });

  it('keeps the bucket private', async () => {
    const { rows } = await db.query<{ public: boolean; file_size_limit: string }>(
      `select public, file_size_limit::text from storage.buckets where id = 'guest-ids'`,
    );
    expect(rows[0].public).toBe(false);
    expect(Number(rows[0].file_size_limit)).toBe(5242880);
  });

  it('accepts a passport once and then reports it already on file', async () => {
    await upload(guestId, `${guestId}/front.jpg`);
    const first = await submit(guestId, 'passport', `${guestId}/front.jpg`, null);
    expect(first).toMatchObject({ status: 'submitted', already_on_file: false });

    // Asking again (a second booking) returns the same document and never asks for another upload.
    const second = await submit(guestId, 'passport', `${guestId}/other.jpg`, null);
    expect(second).toMatchObject({ id: first.id, already_on_file: true });
    expect((await status(guestId)).status).toBe('submitted');
  });

  it('needs the back of a licence, NIN card or voter card', async () => {
    await upload(guestId, `${guestId}/front.jpg`);
    await expect(submit(guestId, 'drivers_licence', `${guestId}/front.jpg`, null)).rejects.toThrow(/back of your ID/i);
    await upload(guestId, `${guestId}/back.jpg`);
    const done = await submit(guestId, 'drivers_licence', `${guestId}/front.jpg`, `${guestId}/back.jpg`);
    expect(done.status).toBe('submitted');
  });

  it('requires consent and a finished upload and a known ID type', async () => {
    await upload(guestId, `${guestId}/front.jpg`);
    await expect(submit(guestId, 'passport', `${guestId}/front.jpg`, null, false)).rejects.toThrow(/agree/i);
    await expect(submit(guestId, 'student_card', `${guestId}/front.jpg`, null)).rejects.toThrow(/valid type/i);
    await expect(submit(guestId, 'passport', `${guestId}/missing.jpg`, null)).rejects.toThrow(/did not finish uploading/i);
  });

  it('refuses paths outside the guest\'s own folder', async () => {
    await expect(submit(guestId, 'passport', `${otherGuestId}/front.jpg`, null)).rejects.toThrow(/front of your ID/i);
    await expect(upload(guestId, `${otherGuestId}/sneaky.jpg`)).rejects.toThrow();
  });

  it('hides one guest\'s ID from another guest but shows it to admins', async () => {
    await upload(guestId, `${guestId}/front.jpg`);
    await submit(guestId, 'passport', `${guestId}/front.jpg`, null);

    const other = await asUser(db, otherGuestId, async tx => (await tx.query(`select id from public.guest_identity_documents`)).rows);
    expect(other).toHaveLength(0);
    const otherFiles = await asUser(db, otherGuestId, async tx => (await tx.query(`select name from storage.objects where bucket_id = 'guest-ids'`)).rows);
    expect(otherFiles).toHaveLength(0);

    const admin = await asUser(db, adminId, async tx => (await tx.query(`select id from public.guest_identity_documents`)).rows);
    expect(admin).toHaveLength(1);
    const adminFiles = await asUser(db, adminId, async tx => (await tx.query(`select name from storage.objects where bucket_id = 'guest-ids'`)).rows);
    expect(adminFiles).toHaveLength(1);
  });

  it('cannot be written or changed directly, only through the RPCs', async () => {
    await expect(
      asUser(db, guestId, tx =>
        tx.query(
          `insert into public.guest_identity_documents (user_id, id_type, front_path) values ($1::uuid, 'passport', 'x')`,
          [guestId],
        ),
      ),
    ).rejects.toThrow();
  });

  it('lets only admins review, needs a reason to reject, and lets a rejected guest upload again', async () => {
    await upload(guestId, `${guestId}/front.jpg`);
    const doc = await submit(guestId, 'passport', `${guestId}/front.jpg`, null);

    await expect(
      asUser(db, guestId, tx => tx.query(`select public.review_guest_identity($1::uuid, 'approved', null)`, [doc.id])),
    ).rejects.toThrow(/Only HAMLET admins/i);
    await expect(
      asUser(db, adminId, tx => tx.query(`select public.review_guest_identity($1::uuid, 'rejected', '')`, [doc.id])),
    ).rejects.toThrow(/what to fix/i);

    await asUser(db, adminId, tx => tx.query(`select public.review_guest_identity($1::uuid, 'rejected', 'Photo is blurry.')`, [doc.id]));
    const rejected = await status(guestId);
    expect(rejected).toMatchObject({ status: 'rejected', review_note: 'Photo is blurry.' });

    await upload(guestId, `${guestId}/front2.jpg`);
    const again = await submit(guestId, 'passport', `${guestId}/front2.jpg`, null);
    expect(again).toMatchObject({ status: 'submitted', already_on_file: false });

    await asUser(db, adminId, tx => tx.query(`select public.review_guest_identity($1::uuid, 'approved', null)`, [again.id]));
    expect((await status(guestId)).status).toBe('approved');
  });
});
