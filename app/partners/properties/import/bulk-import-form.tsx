'use client';

import Link from 'next/link';
import { ChangeEvent, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, XCircle } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import {
  BULK_IMPORT_MAX_ROWS,
  buildTemplateCsv,
  parseBulkProperties,
  type BulkImportParseResult,
  type BulkImportRow,
} from '@/lib/propertyBulkImport';

const ROLE_OPTIONS = [
  { value: 'Authorised manager', label: 'I manage these properties for their owners' },
  { value: 'Property owner', label: 'I own these properties' },
  { value: 'Multi-property operator', label: 'I operate these under a lease or agreement' },
];

type SaveState = { status: 'saved' } | { status: 'failed'; message: string };

const naira = (value: number | null) => (value === null ? '—' : `₦${value.toLocaleString('en-NG')}`);

/**
 * Bulk import: the partner uploads a CSV, checks the preview, and every good row is saved as a
 * DRAFT through the normal one-property endpoint. Nothing is published and nothing is sent for
 * review here. The partner opens each draft to add what is missing, then submits it.
 */
export default function BulkImportForm() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<BulkImportParseResult | null>(null);
  const [role, setRole] = useState(ROLE_OPTIONS[0].value);
  const [results, setResults] = useState<Record<number, SaveState>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fatal, setFatal] = useState('');

  const readyRows = parsed?.rows.filter(row => row.payload) ?? [];
  const problemRows = parsed?.rows.filter(row => !row.payload) ?? [];
  const pendingRows = readyRows.filter(row => results[row.rowNumber]?.status !== 'saved');
  const savedCount = readyRows.length - pendingRows.length;

  function downloadTemplate() {
    const blob = new Blob([buildTemplateCsv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hamlet-properties-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFatal('');
    setResults({});
    setParsed(null);
    setFileName(file.name);
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      setFatal('That is an Excel file. In Excel choose File, then Save As, then "CSV (Comma delimited)", and upload the CSV.');
      return;
    }
    if (file.size > 2_000_000) {
      setFatal('That file is too large. A sheet of properties should be well under 2 MB.');
      return;
    }
    const result = parseBulkProperties(await file.text());
    if (result.fatalError) setFatal(result.fatalError);
    setParsed(result);
  }

  async function importRows(rows: BulkImportRow[]) {
    if (!db) {
      setFatal('Partner imports are not configured on this deployment.');
      return;
    }
    const { data: sessionData } = await db.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      window.location.assign('/signin?next=/partners/properties/import');
      return;
    }

    setBusy(true);
    setProgress(0);
    let done = 0;
    for (const row of rows) {
      if (!row.payload) continue;
      let state: SaveState;
      try {
        const response = await fetch('/api/partner/properties', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...row.payload, submittedRole: role }),
        });
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        state = response.ok
          ? { status: 'saved' }
          : { status: 'failed', message: body.error || 'This property could not be saved.' };
      } catch {
        state = { status: 'failed', message: 'Connection problem. Try this row again.' };
      }
      setResults(prev => ({ ...prev, [row.rowNumber]: state }));
      done += 1;
      setProgress(done);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-xs sm:p-8">
        <h2 className="hm-h3 m-0">How it works</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-700">
          <li>Download the sheet and add one row per property. Delete the two example rows.</li>
          <li>Save it as a CSV file and upload it here. You will see a check of every row first.</li>
          <li>Good rows are saved as <strong>drafts</strong> in your workspace. Nothing is published yet.</li>
          <li>Open each draft, add photos and anything missing, then submit it. HAMLET reviews each property separately.</li>
        </ol>
        <p className="mt-3 text-xs text-ink-600">
          Prices are what the owner receives per night. HAMLET adds its guest fee on top. Photos must be
          direct https:// links to the image files; you can also upload photos inside each draft.
          Up to {BULK_IMPORT_MAX_ROWS} properties per file.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" onClick={downloadTemplate} className="hm-btn hm-btn-ghost">
            <Download size={16} aria-hidden /> Download the sheet
          </button>
          <label className="btn-brass !py-3 cursor-pointer text-[13px]">
            <FileSpreadsheet size={16} aria-hidden /> Choose your CSV file
            <input type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only" disabled={busy} />
          </label>
          {fileName && <span className="text-sm text-ink-600">{fileName}</span>}
        </div>
      </section>

      {fatal && (
        <p role="alert" className="hm-notice hm-notice-bad">
          {fatal}
        </p>
      )}

      {parsed && !parsed.fatalError && (
        <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-xs sm:p-8" aria-live="polite">
          <h2 className="hm-h3 m-0">Check before you import</h2>
          <p className="mt-2 text-sm text-ink-700">
            <strong>{readyRows.length}</strong> ready to import
            {problemRows.length > 0 && (
              <>
                , <strong>{problemRows.length}</strong> need fixing in your sheet
              </>
            )}
            .
          </p>
          {parsed.ignoredColumns.length > 0 && (
            <p className="mt-1 text-xs text-ink-600">
              Ignored columns HAMLET does not use: {parsed.ignoredColumns.join(', ')}.
            </p>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">Properties found in your file</caption>
              <thead>
                <tr className="border-b border-ink-100 text-xs text-ink-600">
                  <th scope="col" className="whitespace-nowrap py-2 pr-4 font-semibold">Row</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Property</th>
                  <th scope="col" className="whitespace-nowrap py-2 pr-4 font-semibold">Area</th>
                  <th scope="col" className="whitespace-nowrap py-2 pr-4 font-semibold">Per night</th>
                  <th scope="col" className="whitespace-nowrap py-2 pr-4 font-semibold">Photos</th>
                  <th scope="col" className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map(row => {
                  const result = results[row.rowNumber];
                  return (
                    <tr key={row.rowNumber} className="border-b border-ink-50 align-top">
                      <td className="py-2.5 pr-4 text-ink-600">{row.rowNumber}</td>
                      <td className="py-2.5 pr-4 font-medium text-ink-900">{row.title || '—'}</td>
                      <td className="whitespace-nowrap py-2.5 pr-4">{row.area || '—'}</td>
                      <td className="whitespace-nowrap py-2.5 pr-4">{naira(row.nightlyRate)}</td>
                      <td className="py-2.5 pr-4">{row.photoCount}</td>
                      <td className="py-2.5">
                        {result?.status === 'saved' ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700">
                            <CheckCircle2 size={15} aria-hidden /> Saved as draft
                          </span>
                        ) : result?.status === 'failed' ? (
                          <span className="inline-flex items-start gap-1.5 text-red-700">
                            <XCircle size={15} className="mt-0.5 shrink-0" aria-hidden /> {result.message}
                          </span>
                        ) : row.errors.length > 0 ? (
                          <ul className="m-0 list-none space-y-1 p-0 text-red-700">
                            {row.errors.map(message => (
                              <li key={message} className="flex items-start gap-1.5">
                                <XCircle size={15} className="mt-0.5 shrink-0" aria-hidden /> {message}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-ink-700">Ready</span>
                        )}
                        {!result && row.warnings.length > 0 && (
                          <ul className="m-0 mt-1 list-none space-y-1 p-0 text-amber-800">
                            {row.warnings.map(message => (
                              <li key={message} className="flex items-start gap-1.5 text-xs">
                                <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {message}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {readyRows.length > 0 && (
            <div className="mt-6 border-t border-ink-100 pt-5">
              <label className="block text-sm font-semibold text-ink-900" htmlFor="import-role">
                Your role for these properties
              </label>
              <select
                id="import-role"
                value={role}
                onChange={event => setRole(event.target.value)}
                disabled={busy}
                className="hm-input mt-2 max-w-md"
              >
                {ROLE_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-ink-600">
                You will confirm your authority to list each property when you submit its draft. HAMLET checks
                it before anything goes live.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy || pendingRows.length === 0}
                  onClick={() => void importRows(pendingRows)}
                  className="btn-brass !py-3 text-[13px] disabled:opacity-60"
                >
                  {busy
                    ? `Saving ${progress} of ${pendingRows.length}…`
                    : savedCount > 0 && pendingRows.length > 0
                      ? `Try the remaining ${pendingRows.length} again`
                      : `Import ${pendingRows.length} ${pendingRows.length === 1 ? 'property' : 'properties'} as drafts`}
                </button>
                {savedCount > 0 && (
                  <span role="status" className="text-sm text-emerald-700">
                    {savedCount} saved as drafts.{' '}
                    <Link href="/partners" className="hm-link">
                      Open your workspace to finish them
                    </Link>
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
