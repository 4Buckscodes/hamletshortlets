'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { FormField, FIELD_INPUT_CLASS } from '@/components/forms/ProgressiveFormPrimitives';
import { Button, Card, StatusPill } from '@/components/ui';
import '@/components/partners/calendar.css';
import { PartnerNav } from '../partner-nav';

type Property = {
  id: string;
  title: string;
  area: string;
  status: string;
  first_available_date: string | null;
  availability_confirmation_status: string | null;
  calendar_responsible_person: string | null;
  last_availability_update: string | null;
};

type Block = {
  id: string;
  property_id: string;
  start_date: string;
  end_date: string;
  block_type: string;
  note: string | null;
};

function nightsBetween(start: string, end: string) {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.max(0, Math.round((b - a) / 86_400_000));
}

function shortDate(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function daysSince(iso: string | null) {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

export default function PartnerAvailabilityPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [properties, setProperties] = useState<Property[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [propertyId, setPropertyId] = useState('');
  const [firstDate, setFirstDate] = useState('');
  const [responsiblePerson, setResponsiblePerson] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Availability controls are not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners/availability');
      return;
    }
    const [{ data: profile }, { data: membership }] = await Promise.all([
      db.from('profiles').select('role,account_status').eq('id', user.id).maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
    ]);
    const profileRole = String(profile?.role || 'guest');
    const userRole = profileRole === 'admin' ? 'admin' :
      (profileRole === 'partner' || membership?.status === 'active') && profile?.account_status !== 'suspended' ? 'partner' : 'guest';
    setRole(userRole);
    if (userRole !== 'partner' && userRole !== 'admin') {
      setLoading(false);
      return;
    }

    const [propRes, blockRes] = await Promise.all([
      db
        .from('properties')
        .select(
          'id,title,area,status,first_available_date,availability_confirmation_status,calendar_responsible_person,last_availability_update',
        )
        .order('updated_at', { ascending: false }),
      db
        .from('property_availability_blocks')
        .select('id,property_id,start_date,end_date,block_type,note')
        .order('start_date', { ascending: true }),
    ]);

    if (propRes.error) {
      setError('Could not load your properties.');
    } else {
      const list = (propRes.data || []) as Property[];
      setProperties(list);
      const requestedProp = new URLSearchParams(window.location.search).get('property');
      const selected =
        list.find(p => p.id === requestedProp) ||
        list.find(p => p.id === propertyId) ||
        list[0];
      if (selected) {
        setPropertyId(selected.id);
        setFirstDate(selected.first_available_date || '');
        setResponsiblePerson(selected.calendar_responsible_person || '');
      }
    }
    if (!blockRes.error) {
      setBlocks((blockRes.data || []) as Block[]);
    }
    setLoading(false);
  }, [db, propertyId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function handleSelectProperty(nextId: string) {
    setPropertyId(nextId);
    const found = properties.find(p => p.id === nextId);
    if (found) {
      setFirstDate(found.first_available_date || '');
      setResponsiblePerson(found.calendar_responsible_person || '');
    }
  }

  async function confirmAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !propertyId) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await db.rpc(
        'update_property_availability_settings',
        {
          target_property_id: propertyId,
          next_first_available_date: firstDate || null,
          next_confirmation_status: 'confirmed',
          next_responsible_person: responsiblePerson.trim() || null,
        },
      );
      if (rpcError) throw new Error(rpcError.message);
      setNotice('Calendar availability status confirmed.');
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Could not confirm calendar status.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function addBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !propertyId || !startDate || !endDate) return;
    if (endDate <= startDate) {
      setError('End date must be after start date.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await db.rpc('add_property_availability_block', {
        target_property_id: propertyId,
        block_start: startDate,
        block_end: endDate,
        kind: 'owner_block',
        block_source: 'partner',
        block_note: reason.trim() || 'Blocked by property partner',
      });
      if (rpcError) throw new Error(rpcError.message);
      setStartDate('');
      setEndDate('');
      setReason('');
      setNotice('Unavailable date range added to the property calendar.');
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Could not block those dates.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeBlock(id: string) {
    if (!db) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await db.rpc('remove_property_availability_block', {
        target_block_id: id,
      });
      if (rpcError) throw new Error(rpcError.message);
      setNotice('Blocked dates removed.');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not remove block.');
    } finally {
      setSaving(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const activeBlocks = blocks.filter(b => b.property_id === propertyId);
  const upcomingBlocks = activeBlocks.filter(b => b.end_date >= today);
  const pastBlocks = activeBlocks.filter(b => b.end_date < today);
  const selectedProperty = properties.find(p => p.id === propertyId);
  const staleDays = daysSince(selectedProperty?.last_availability_update ?? null);
  const calendarFresh = selectedProperty?.availability_confirmation_status === 'confirmed' && staleDays !== null && staleDays <= 14;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Calendar & Availability</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Unavailable dates
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-600">
              Guests only see dates that are free. Block anything you cannot host, and confirm the calendar is current so requests are never for dates you cannot give.
            </p>
          </div>
          {(role === 'partner' || role === 'admin') && (
            <PartnerNav current="availability" />
          )}
        </div>

        {error && (
          <p role="alert" className="hm-notice hm-notice-bad mt-5">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="hm-notice hm-notice-ok mt-5">
            {notice}
          </p>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading calendar…</p>
        ) : properties.length === 0 ? (
          <Card className="cal-empty">
            <h2>Add a listing to manage its calendar</h2>
            <p>Once you have submitted a property, you can block dates and confirm availability here.</p>
            <Button href="/partners/properties/new">Add a new listing</Button>
          </Card>
        ) : (
          <div className="cal-grid">
            {/* Property selector + Block Date Form */}
            <div className="cal-col">
              <Card as="section">
                <FormField label="Select property">
                  {fieldProps => (
                    <select
                      {...fieldProps}
                      value={propertyId}
                      onChange={e => handleSelectProperty(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    >
                      {properties.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.area} · {p.status})
                        </option>
                      ))}
                    </select>
                  )}
                </FormField>

                <div className="cal-status">
                  <StatusPill tone={calendarFresh ? 'ok' : 'warn'}>{calendarFresh ? 'Calendar confirmed' : 'Needs confirming'}</StatusPill>
                  <span>
                    {staleDays === null
                      ? 'You have not confirmed this calendar yet.'
                      : staleDays === 0
                        ? 'Last updated today.'
                        : `Last updated ${staleDays} ${staleDays === 1 ? 'day' : 'days'} ago.`}
                    {selectedProperty?.first_available_date ? ` Earliest open check-in: ${shortDate(selectedProperty.first_available_date)}.` : ''}
                  </span>
                </div>

                <form onSubmit={addBlock} className="mt-6 space-y-4 border-t border-ink-100 pt-5">
                  <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                    Block unavailable dates
                  </h2>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <FormField label="Start date">
                      {fieldProps => (
                        <input
                          {...fieldProps}
                          required
                          type="date"
                          value={startDate}
                          onChange={e => setStartDate(e.target.value)}
                          className={FIELD_INPUT_CLASS}
                        />
                      )}
                    </FormField>

                    <FormField label="End date">
                      {fieldProps => (
                        <input
                          {...fieldProps}
                          required
                          type="date"
                          min={startDate || undefined}
                          value={endDate}
                          onChange={e => setEndDate(e.target.value)}
                          className={FIELD_INPUT_CLASS}
                        />
                      )}
                    </FormField>
                  </div>

                  <FormField label="Reason" optional>
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        maxLength={240}
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        placeholder="e.g. Owner personal stay / external booking / maintenance"
                        className={FIELD_INPUT_CLASS}
                      />
                    )}
                  </FormField>

                  <Button type="submit" block disabled={saving}>
                    {saving ? 'Saving…' : 'Block selected dates'}
                  </Button>
                </form>
              </Card>

              <Card as="section">
                <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                  Calendar readiness confirmation
                </h2>
                <form onSubmit={confirmAvailability} className="mt-4 space-y-4">
                  <FormField label="Earliest open check-in date" optional>
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        type="date"
                        value={firstDate}
                        onChange={e => setFirstDate(e.target.value)}
                        className={FIELD_INPUT_CLASS}
                      />
                    )}
                  </FormField>

                  <FormField label="Person responsible for calendar updates" optional>
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        maxLength={120}
                        value={responsiblePerson}
                        onChange={e => setResponsiblePerson(e.target.value)}
                        placeholder="Name or operations desk"
                        className={FIELD_INPUT_CLASS}
                      />
                    )}
                  </FormField>

                  <Button type="submit" variant="ghost" block disabled={saving}>
                    Confirm calendar is up to date
                  </Button>
                </form>
              </Card>
            </div>

            {/* Active Blocks List */}
            <Card as="section" className="cal-blocks">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Blocked dates ({upcomingBlocks.length})
              </h2>
              {upcomingBlocks.length > 0 ? (
                <ul className="cal-list">
                  {upcomingBlocks.map(block => (
                    <BlockRow key={block.id} block={block} saving={saving} onRemove={removeBlock} />
                  ))}
                </ul>
              ) : (
                <p className="cal-none">No upcoming blocks. Every date on this stay is open to guests.</p>
              )}
              {pastBlocks.length > 0 && (
                <details className="cal-past">
                  <summary>Past blocks ({pastBlocks.length})</summary>
                  <ul className="cal-list">
                    {pastBlocks.map(block => (
                      <BlockRow key={block.id} block={block} saving={saving} onRemove={removeBlock} past />
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function BlockRow({ block, saving, onRemove, past }: { block: Block; saving: boolean; onRemove: (id: string) => Promise<void>; past?: boolean }) {
  const nights = nightsBetween(block.start_date, block.end_date);
  return (
    <li className={`cal-row${past ? ' cal-row-past' : ''}`}>
      <div>
        <strong>
          {shortDate(block.start_date)} → {shortDate(block.end_date)}
        </strong>
        <span className="cal-nights">{nights} {nights === 1 ? 'night' : 'nights'}</span>
        {block.note && <p>{block.note}</p>}
      </div>
      {!past && (
        <button type="button" disabled={saving} onClick={() => void onRemove(block.id)} aria-label="Remove blocked dates" className="cal-remove">
          <Trash2 className="h-4 w-4 shrink-0" />
        </button>
      )}
    </li>
  );
}
