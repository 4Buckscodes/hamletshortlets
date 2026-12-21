'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { ESSENTIAL_KEYS, ESSENTIAL_LABELS, type EssentialKey, type HostEssential } from '@/lib/stayFile';
import { FIELD_INPUT_CLASS, FormField } from '@/components/forms/ProgressiveFormPrimitives';

type Draft = { headline: string; note: string; status: '' | 'ok' | 'warn'; statusLabel: string };

const EMPTY: Draft = { headline: '', note: '', status: '', statusLabel: '' };

const PLACEHOLDERS: Record<EssentialKey, string> = {
  power: 'For example: Grid, inverter and generator',
  water: 'For example: Borehole, pumped to a rooftop tank',
  internet: 'For example: Fibre wifi, 24 hours',
  cooling: 'For example: One A/C and a rechargeable fan',
  kitchen: 'For example: Gas cooker, microwave, fridge, kettle',
  security: 'For example: Gated compound, guard on site',
};

/** Turns the editor's drafts into the list the RPC expects. Rows with no headline are left out. */
export function draftsToEssentials(drafts: Record<EssentialKey, Draft>): HostEssential[] {
  return ESSENTIAL_KEYS.filter(key => drafts[key].headline.trim()).map(key => {
    const d = drafts[key];
    const label = d.statusLabel.trim();
    return {
      key,
      headline: d.headline.trim(),
      note: d.note.trim(),
      status: d.status && label ? d.status : null,
      status_label: d.status && label ? label : null,
    };
  });
}

export function quirksFromText(text: string): string[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
}

/**
 * What the guest's Stay File says about power, water, internet, cooling, kitchen and security,
 * plus up to six plain quirks. Saving is a sign-off: HAMLET records who confirmed it and when,
 * and guests see the date. Nothing is generated or filled in for the host.
 */
export function StayFileEditor({ propertyId }: { propertyId: string }) {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [drafts, setDrafts] = useState<Record<EssentialKey, Draft>>(() =>
    Object.fromEntries(ESSENTIAL_KEYS.map(key => [key, { ...EMPTY }])) as Record<EssentialKey, Draft>,
  );
  const [quirksText, setQuirksText] = useState('');
  const [signedOffAt, setSignedOffAt] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setLoading(false);
      return;
    }
    const { data } = await db
      .from('property_stay_file')
      .select('essentials,quirks,signed_off_at')
      .eq('property_id', propertyId)
      .maybeSingle();
    if (data) {
      const row = data as { essentials: HostEssential[]; quirks: string[]; signed_off_at: string | null };
      setDrafts(prev => {
        const next = { ...prev };
        for (const item of row.essentials ?? []) {
          if ((ESSENTIAL_KEYS as readonly string[]).includes(item.key)) {
            next[item.key] = {
              headline: item.headline ?? '',
              note: item.note ?? '',
              status: item.status ?? '',
              statusLabel: item.status_label ?? '',
            };
          }
        }
        return next;
      });
      setQuirksText((row.quirks ?? []).join('\n'));
      setSignedOffAt(row.signed_off_at);
    }
    setLoading(false);
  }, [db, propertyId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const setDraft = (key: EssentialKey, patch: Partial<Draft>) =>
    setDrafts(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  async function save() {
    if (!db) return;
    setError('');
    setNotice('');
    const quirks = quirksFromText(quirksText);
    if (quirks.length > 6) {
      setError('Keep to at most 6 quirks, one per line.');
      return;
    }
    if (!confirmed) {
      setError('Tick the box to confirm these details are accurate.');
      return;
    }
    setSaving(true);
    const { error: rpcError } = await db.rpc('save_property_stay_file', {
      target_property_id: propertyId,
      next_essentials: draftsToEssentials(drafts),
      next_quirks: quirks,
      confirm_accurate: true,
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setConfirmed(false);
    setNotice('Saved. Guests with a confirmed booking now see these details.');
    await load();
  }

  return (
    <section className="space-y-6 rounded-3xl border border-ink-100 bg-white p-6">
      <div>
        <h3 className="serif m-0 text-xl font-medium text-ink-900">What guests should know before they arrive</h3>
        <p className="m-0 mt-1 text-sm text-ink-600">
          This goes in your guests&apos; Stay File. Be plain and specific. Say what is not perfect as well as what is,
          because guests trust a listing that tells them. Leave a row blank to leave it out.
        </p>
        {signedOffAt && (
          <p className="m-0 mt-2 text-sm text-ink-600">
            Last confirmed by you on{' '}
            {new Date(signedOffAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })}.
            Update it whenever something changes.
          </p>
        )}
      </div>

      {loading ? (
        <p className="m-0 text-sm text-ink-600">Loading…</p>
      ) : (
        <>
          <div className="space-y-5">
            {ESSENTIAL_KEYS.map(key => {
              const d = drafts[key];
              return (
                <fieldset key={key} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
                  <legend className="mb-1 p-0 text-sm font-semibold text-ink-900">{ESSENTIAL_LABELS[key]}</legend>
                  <FormField label="What it is">
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        type="text"
                        maxLength={160}
                        placeholder={PLACEHOLDERS[key]}
                        value={d.headline}
                        onChange={e => setDraft(key, { headline: e.target.value })}
                        className={FIELD_INPUT_CLASS}
                      />
                    )}
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="How reliable" optional>
                      {fieldProps => (
                        <select
                          {...fieldProps}
                          value={d.status}
                          onChange={e => setDraft(key, { status: e.target.value as Draft['status'] })}
                          className={FIELD_INPUT_CLASS}
                        >
                          <option value="">Not rated</option>
                          <option value="ok">Reliable</option>
                          <option value="warn">Has limits</option>
                        </select>
                      )}
                    </FormField>
                    <FormField label="In one or two words" optional>
                      {fieldProps => (
                        <input
                          {...fieldProps}
                          type="text"
                          maxLength={40}
                          placeholder="Mostly steady"
                          disabled={!d.status}
                          value={d.statusLabel}
                          onChange={e => setDraft(key, { statusLabel: e.target.value })}
                          className={FIELD_INPUT_CLASS}
                        />
                      )}
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField label="What a guest should expect" optional>
                      {fieldProps => (
                        <textarea
                          {...fieldProps}
                          rows={2}
                          maxLength={400}
                          value={d.note}
                          onChange={e => setDraft(key, { note: e.target.value })}
                          className={FIELD_INPUT_CLASS}
                        />
                      )}
                    </FormField>
                  </div>
                </fieldset>
              );
            })}
          </div>

          <FormField
            label="Honest quirks"
            optional
            hint="One per line, up to 6. For example: the water pump runs at 6 am for about 20 minutes."
          >
            {fieldProps => (
              <textarea
                {...fieldProps}
                rows={4}
                value={quirksText}
                onChange={e => setQuirksText(e.target.value)}
                className={FIELD_INPUT_CLASS}
              />
            )}
          </FormField>

          <label className="flex items-start gap-3 text-sm text-ink-900">
            <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />
            <span>I confirm these details are accurate today. HAMLET shows guests the date I confirmed them.</span>
          </label>

          {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="m-0 text-sm text-ink-700">{notice}</p>}

          <button type="button" className="hm-btn hm-btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save and confirm'}
          </button>
        </>
      )}
    </section>
  );
}
