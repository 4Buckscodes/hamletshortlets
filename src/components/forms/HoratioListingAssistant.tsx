'use client';

import { useState } from 'react';
import { AlertTriangle, Check, ListChecks } from 'lucide-react';
import { HoratioMark } from '@/components/site/Horatio';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { formatNaira } from '@/lib/pricing';
import type { PropertyWizardValues } from './PropertyListingWizard';

const EXAMPLES = [
  {
    label: 'Lekki 2-bed',
    text: '2-bedroom apartment in Lekki Phase 1 with 2 bathrooms, 24/7 power with inverter backup, fast Wi-Fi, secure parking and a small gym. Sleeps 4. Owner rate ₦150,000 per night, cleaning fee ₦20,000, refundable deposit ₦100,000.',
  },
  {
    label: 'Yaba studio',
    text: 'Furnished studio in Yaba, 1 bathroom, queen bed, air conditioning, Wi-Fi, kitchenette and 24-hour security. Sleeps 2. Owner rate ₦65,000 per night. Cleaning fee ₦10,000.',
  },
  {
    label: 'VI 3-bed',
    text: '3-bedroom serviced apartment on Victoria Island with 3 bathrooms, generator, pool access, parking and a dedicated workspace. Sleeps 6. Owner rate ₦280,000 per night, refundable deposit ₦200,000.',
  },
];

type HoratioDraft = Partial<PropertyWizardValues> & {
  missingInformation: string[];
  unsupportedClaims: string[];
};

export function HoratioListingAssistant({
  onApply,
}: {
  onApply: (draft: Partial<PropertyWizardValues>) => void;
}) {
  const [description, setDescription] = useState('');
  const [draft, setDraft] = useState<HoratioDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);

  async function generateDraft() {
    setBusy(true);
    setError('');
    setDraft(null);
    setApplied(false);
    try {
      const db = getBrowserSupabase();
      const { data } = (await db?.auth.getSession()) ?? { data: { session: null } };
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      const response = await fetch('/api/partner/horatio/listing-draft', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ description }),
      });
      const payload = (await response.json()) as {
        error?: string;
        draft?: HoratioDraft;
      };
      if (!response.ok || !payload.draft) {
        throw new Error(payload.error || 'Horatio could not prepare the draft.');
      }
      setDraft(payload.draft);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  const ready = description.trim().length >= 30;
  // Mirrors hamlet_property_slug_base in the database: at most 60 characters, cut at a whole word.
  // The final address adds a short unique code.
  const slugFull = draft?.title && draft?.area
    ? (draft.title + ' ' + draft.area).toLowerCase().normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    : '';
  const slugPreview = slugFull.length <= 60
    ? slugFull
    : (slugFull[60] === '-' ? slugFull.slice(0, 60) : slugFull.slice(0, 60).replace(/-[^-]*$/, '')).replace(/-+$/g, '');

  const facts = draft
    ? ([
        ['Area', draft.area],
        ['Bedrooms', draft.bedrooms],
        ['Bathrooms', draft.bathrooms],
        ['Sleeps', draft.capacity],
        ['Owner rate', draft.nightlyRate ? `${formatNaira(draft.nightlyRate)} / night` : null],
        ['Amenities', draft.amenities?.length],
      ] as const).filter(([, value]) => Boolean(value))
    : [];

  return (
    <section aria-labelledby="horatio-heading" className="ho-draft">
      <div className="ho-draft-head">
        <HoratioMark />
        <div>
          <h3 id="horatio-heading">Draft it with Horatio</h3>
          <p className="ho-draft-sub">Our AI assistant fills in the form from your description. You check every field.</p>
        </div>
      </div>

      <div className="ho-draft-field">
        <label htmlFor="horatio-description">Describe your property</label>
        <textarea
          id="horatio-description"
          value={description}
          onChange={event => {
            setDescription(event.target.value);
            setApplied(false);
          }}
          maxLength={12000}
          rows={5}
          aria-describedby="horatio-hint"
          placeholder="Area, bedrooms and bathrooms, how many it sleeps, what’s included (power, Wi-Fi, parking) and your nightly rate."
        />
      </div>

      <div className="ho-draft-examples" role="group" aria-label="Example descriptions">
        <span className="ho-draft-sub">Try an example</span>
        {EXAMPLES.map(example => (
          <button
            key={example.label}
            type="button"
            onClick={() => {
              setDescription(example.text);
              setDraft(null);
              setApplied(false);
            }}
            className="hm-chip"
          >
            {example.label}
          </button>
        ))}
      </div>

      <div className="ho-draft-go">
        <p id="horatio-hint" className="ho-draft-sub">
          {ready
            ? 'Horatio only uses what you write.'
            : `Add ${Math.max(0, 30 - description.trim().length)} more characters.`}{' '}
          Never include passwords or payment details.
        </p>
        <button
          type="button"
          disabled={busy || !ready}
          onClick={() => void generateDraft()}
          className="hm-btn hm-btn-primary"
        >
          {busy ? 'Writing your draft…' : draft ? 'Draft again' : 'Draft my listing'}
        </button>
      </div>

      {busy && (
        <p role="status" className="ho-draft-sub">
          Reading your description and preparing an editable draft…
        </p>
      )}

      {error && (
        <p role="alert" className="ho-draft-error">
          {error}
        </p>
      )}

      {draft && (
        <div className="ho-result">
          <div>
            <p className="ho-draft-sub">Your draft</p>
            <h4>{draft.title || 'Untitled listing'}</h4>
          </div>

          {facts.length > 0 && (
            <dl className="ho-facts">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {draft.missingInformation.length > 0 && (
            <div>
              <h5>
                <ListChecks size={18} aria-hidden="true" /> Still needed from you
              </h5>
              <ul>
                {draft.missingInformation.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {draft.unsupportedClaims.length > 0 && (
            <div className="ho-check">
              <h5>
                <AlertTriangle size={18} aria-hidden="true" /> Claims to double-check
              </h5>
              <ul>
                {draft.unsupportedClaims.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {slugPreview && (
            <div>
              <p className="ho-draft-sub">Web address preview</p>
              <p className="ho-address">hamlet.rest/stays/{slugPreview}-[unique-id]</p>
              <p className="ho-draft-sub">The final address, with a short unique code, is created when you save the property.</p>
            </div>
          )}

          <p className="ho-draft-sub">Horatio has not verified any of this. You can edit every field after applying.</p>
          <div className="ho-apply">
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                setApplied(true);
              }}
              className="hm-btn hm-btn-primary"
            >
              {applied && <Check size={16} aria-hidden="true" />}
              {applied ? 'Applied to the form' : 'Apply to my listing'}
            </button>
            {applied && (
              <span role="status" className="ho-done">
                Scroll down to review and continue.
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
