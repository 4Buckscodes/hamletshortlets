import { afterEach, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { initializeMigratedTestDb } from './testDb.ts';

describe('PGlite test database initialization and teardown', () => {
  const openDatabases = new Set<PGlite>();

  async function openDb() {
    const db = await PGlite.create();
    openDatabases.add(db);
    return db;
  }

  async function forgetClosedDb(db: PGlite) {
    openDatabases.delete(db);
  }

  afterEach(async () => {
    // Only close instances this test actually created. Do not swallow teardown failures: Vitest
    // must report cleanup errors distinctly rather than replacing or hiding the test's root cause.
    const pending = [...openDatabases];
    openDatabases.clear();
    const cleanupErrors: unknown[] = [];
    for (const db of pending) {
      try {
        await db.close();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
    if (cleanupErrors.length > 0) {
      throw new AggregateError(cleanupErrors, 'Test database teardown failed.');
    }
  });

  it('keeps a bootstrap/setup failure visible and disposes the created database', async () => {
    const db = await openDb();
    const setupError = new Error('fixture bootstrap setup failed');
    const exec = vi.spyOn(db, 'exec').mockRejectedValueOnce(setupError);
    const close = vi.spyOn(db, 'close');

    await expect(initializeMigratedTestDb(db, [])).rejects.toBe(setupError);
    expect(exec).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    await forgetClosedDb(db);
  });

  it('closes a partially initialized database and preserves the failing migration', async () => {
    const db = await openDb();
    const close = vi.spyOn(db, 'close');

    await expect(
      initializeMigratedTestDb(db, [
        { fileName: 'fixture_created.sql', sql: 'create table public.fixture_created (id integer);' },
        { fileName: 'broken_fixture.sql', sql: 'select from;' },
      ]),
    ).rejects.toThrow(/Migration broken_fixture\.sql failed:.*syntax error/i);

    expect(close).toHaveBeenCalledTimes(1);
    await forgetClosedDb(db);
  });

  it('retains setup and cleanup errors when disposing a partially initialized database fails', async () => {
    const db = await openDb();
    const closeError = new Error('fixture cleanup failed');
    const close = vi.spyOn(db, 'close').mockRejectedValueOnce(closeError);

    let thrown: unknown;
    try {
      await initializeMigratedTestDb(db, [
        { fileName: 'broken_fixture.sql', sql: 'select from;' },
      ]);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toHaveLength(2);
    expect((thrown as AggregateError).errors[0]).toMatchObject({
      message: expect.stringMatching(/broken_fixture\.sql.*syntax error/i),
    });
    expect((thrown as AggregateError).errors[1]).toBe(closeError);

    // The injected cleanup failure did not close the handle. Restore the real closer and dispose
    // it here so the test's afterEach only sees resources it still owns.
    close.mockRestore();
    await db.close();
    await forgetClosedDb(db);
  });

  it('surfaces an ordinary teardown failure as its own error', async () => {
    const db = await openDb();
    const teardownError = new Error('fixture teardown failed');
    const close = vi.spyOn(db, 'close').mockRejectedValueOnce(teardownError);

    await expect(db.close()).rejects.toBe(teardownError);

    close.mockRestore();
    await db.close();
    await forgetClosedDb(db);
  });
});
