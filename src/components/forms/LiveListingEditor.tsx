'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  deletePropertyMediaObjects,
  extractPropertyMediaObjectPath,
} from '@/lib/imageOptimiser';
import { DEFAULT_PROPERTY_MEDIA_POLICY, guestFacingNightlyNgn } from '@/lib/pricing';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { parseTourVideo } from '@/lib/tourVideo';
import { PropertyMediaManager } from '@/components/forms/PropertyMediaManager';
import { AMENITY_PRESETS } from '@/components/forms/PropertyListingWizard';
import {
  ChipMultiSelect,
  FIELD_INPUT_CLASS,
  FormField,
} from '@/components/forms/ProgressiveFormPrimitives';

export interface LiveListingValues {
  nightlyRate: number;
  cleaningFee: number;
  deposit: number;
  bedSetup: string;
  amenities: string[];
  houseRulesText: string;
  imageUrls: string[];
  tourVideoUrl: string;
}

const naira = (n: number) => `₦${Math.round(n || 0).toLocaleString('en-NG')}`;

/**
 * Lets a partner keep an approved or paused listing current — price, fees, photos, amenities,
 * rules, video — without a new review. Title, address, area and room counts stay locked.
 */
export function LiveListingEditor({
  propertyId,
  initial,
  onSaved,
}: {
  propertyId: string;
  initial: LiveListingValues;
  onSaved: () => void;
}) {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [values, setValues] = useState<LiveListingValues>(initial);
  const [persistedUrls, setPersistedUrls] = useState<string[]>(initial.imageUrls);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const set = <K extends keyof LiveListingValues>(key: K, value: LiveListingValues[K]) =>
    setValues(prev => ({ ...prev, [key]: value }));

  const changeImages = useCallback(
    (updater: string[] | ((prev: string[]) => string[])) =>
      setValues(prev => ({
        ...prev,
        imageUrls: typeof updater === 'function' ? updater(prev.imageUrls) : updater,
      })),
    [],
  );

  async function save() {
    if (!db) return;
    setError('');
    setNotice('');
    const rate = Math.round(Number(values.nightlyRate));
    if (!Number.isFinite(rate) || rate < 1000) {
      setError('Nightly price must be at least ₦1,000.');
      return;
    }
    if (values.imageUrls.length < 1) {
      setError('Keep at least one photo on a live listing.');
      return;
    }
    const videoText = values.tourVideoUrl.trim();
    const video = videoText ? parseTourVideo(videoText) : null;
    if (videoText && !video) {
      setError('That does not look like a YouTube, Vimeo or Instagram link.');
      return;
    }
    setSaving(true);
    try {
      const { error: rpcError } = await db.rpc('update_live_property_details', {
        target_property_id: propertyId,
        next_nightly_rate: rate,
        next_cleaning_fee: Math.max(0, Math.round(Number(values.cleaningFee) || 0)),
        next_refundable_deposit: Math.max(0, Math.round(Number(values.deposit) || 0)),
        next_bed_setup: values.bedSetup,
        next_amenities: values.amenities,
        next_house_rules: values.houseRulesText
          .split('\n')
          .map(line => line.trim())
          .filter(Boolean),
        next_image_urls: values.imageUrls,
        next_video_provider: video?.provider ?? null,
        next_video_id: video?.id ?? null,
      });
      if (rpcError) throw new Error(rpcError.message);

      const kept = new Set(values.imageUrls);
      const removed = persistedUrls
        .filter(url => !kept.has(url))
        .map(url => extractPropertyMediaObjectPath(url))
        .filter((p): p is string => Boolean(p));
      if (removed.length > 0) void deletePropertyMediaObjects(db, removed);
      setPersistedUrls(values.imageUrls);

      setNotice('Saved. Guests see the changes now. Bookings already requested keep their original price.');
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save your changes.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6 rounded-3xl border border-ink-100 bg-white p-6">
      <div>
        <h3 className="serif m-0 text-xl font-medium text-ink-900">Update your live listing</h3>
        <p className="m-0 mt-1 text-sm text-ink-600">
          Changes go live straight away, no review needed. Price changes apply to new requests only.
          The title, address, area and room counts are fixed; email hello@hamlet.rest to change those.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Your nightly price (₦)" hint="What you receive per night.">
          {fieldProps => (
            <input
              {...fieldProps}
              type="number"
              inputMode="numeric"
              min={1000}
              value={values.nightlyRate || ''}
              onChange={e => set('nightlyRate', Number(e.target.value))}
              className={FIELD_INPUT_CLASS}
            />
          )}
        </FormField>
        <FormField label="Cleaning fee (₦)" optional>
          {fieldProps => (
            <input
              {...fieldProps}
              type="number"
              inputMode="numeric"
              min={0}
              value={values.cleaningFee || ''}
              onChange={e => set('cleaningFee', Number(e.target.value))}
              className={FIELD_INPUT_CLASS}
            />
          )}
        </FormField>
        <FormField label="Refundable deposit (₦)" optional>
          {fieldProps => (
            <input
              {...fieldProps}
              type="number"
              inputMode="numeric"
              min={0}
              value={values.deposit || ''}
              onChange={e => set('deposit', Number(e.target.value))}
              className={FIELD_INPUT_CLASS}
            />
          )}
        </FormField>
      </div>
      <p className="m-0 text-sm text-ink-700">
        Guests will see <strong>{naira(guestFacingNightlyNgn(values.nightlyRate || 0))}</strong> per
        night (your price plus HAMLET&apos;s 20% guest fee). Lower it for a promotion and raise it
        again later.
      </p>

      <PropertyMediaManager
        db={db}
        imageUrls={values.imageUrls}
        initialPersistedUrls={persistedUrls}
        maxImages={DEFAULT_PROPERTY_MEDIA_POLICY.maxImagesPerListing}
        onChangeImageUrls={changeImages}
        onActivityChange={state => setUploading(state.hasActiveUploads ?? false)}
      />

      <FormField
        label="Video tour"
        optional
        hint="YouTube, Vimeo or Instagram link. Clear the box to remove it."
      >
        {fieldProps => (
          <input
            {...fieldProps}
            type="url"
            value={values.tourVideoUrl}
            onChange={e => set('tourVideoUrl', e.target.value)}
            className={FIELD_INPUT_CLASS}
          />
        )}
      </FormField>

      <FormField label="Bed setup" hint="For example: 1 queen bed and a sofa bed.">
        {fieldProps => (
          <input
            {...fieldProps}
            value={values.bedSetup}
            maxLength={300}
            onChange={e => set('bedSetup', e.target.value)}
            className={FIELD_INPUT_CLASS}
          />
        )}
      </FormField>

      <div>
        <p className="m-0 mb-2 text-sm font-semibold text-ink-900">
          Amenities and recent upgrades
        </p>
        <ChipMultiSelect
          options={AMENITY_PRESETS}
          selected={values.amenities}
          onChange={next => set('amenities', next)}
          ariaLabel="Amenities"
          allowCustom
          customPlaceholder="Add an upgrade, e.g. New solar inverter"
          maxItems={30}
        />
      </div>

      <FormField label="House rules" hint="One rule per line.">
        {fieldProps => (
          <textarea
            {...fieldProps}
            rows={5}
            value={values.houseRulesText}
            onChange={e => set('houseRulesText', e.target.value)}
            className={FIELD_INPUT_CLASS}
          />
        )}
      </FormField>

      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="m-0 text-sm font-semibold text-emerald-700">
          {notice}
        </p>
      )}
      <button
        type="button"
        className="primary-button min-h-[46px]"
        disabled={saving || uploading}
        onClick={() => void save()}
      >
        {saving ? 'Saving…' : uploading ? 'Finishing photo uploads…' : 'Save changes'}
      </button>
    </section>
  );
}
