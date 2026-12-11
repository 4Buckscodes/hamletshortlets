'use client';

import { useCallback, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Film, Trash2, Upload, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { HostedVideoPlayer } from '@/components/site/HostedVideoPlayer';
import type { TourVideo } from '@/lib/tourVideo';
import {
  createUploadFunctionAdapters,
  DEFAULT_TOUR_VIDEO_LIMITS,
  describeLimits,
  readVideoDuration,
  sendFileToCloudinary,
  TOUR_VIDEO_ACCEPT,
  TourVideoUploadError,
  uploadTourVideo,
  type UploadStage,
} from '@/lib/tourVideoUpload';

const STAGE_TEXT: Record<UploadStage, string> = {
  checking: 'Checking your video…',
  preparing: 'Getting ready…',
  uploading: 'Uploading your video…',
  finishing: 'Adding it to your listing…',
};

/**
 * Upload a walkthrough video straight from the phone or computer. The video goes to HAMLET's media
 * account, is checked on the server, and is attached to the listing before this reports success.
 * Shows the current hosted video (with remove) when there is one.
 */
export function TourVideoUploader({
  db,
  propertyId,
  title,
  video,
  allowUpload,
  onUploaded,
  onRemove,
}: {
  db: SupabaseClient | null;
  propertyId: string;
  title: string;
  /** The listing's current HAMLET-hosted video, if any. */
  video: TourVideo | null;
  /** False hides the picker (for example the listing is no longer editable) but still shows the video. */
  allowUpload: boolean;
  onUploaded: (video: TourVideo) => void;
  onRemove: () => void;
}) {
  const [stage, setStage] = useState<UploadStage | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [retryable, setRetryable] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const busy = stage !== null;

  const deps = useMemo(
    () =>
      db
        ? {
            ...createUploadFunctionAdapters(db),
            sendFile: sendFileToCloudinary,
            readDuration: readVideoDuration,
          }
        : null,
    [db],
  );

  const handleFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const file = input.files?.[0];
      input.value = ''; // lets the same file be chosen again after an error
      if (!file) return;
      if (!deps) {
        setError('Video uploads are not available right now.');
        setRetryable(false);
        return;
      }
      setError('');
      setRetryable(false);
      setProgress(0);
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const uploaded = await uploadTourVideo({
          propertyId,
          file,
          deps,
          signal: controller.signal,
          onStage: setStage,
          onProgress: setProgress,
        });
        onUploaded(uploaded);
      } catch (caught) {
        const cancelled = controller.signal.aborted;
        if (!cancelled) {
          setError(
            caught instanceof TourVideoUploadError
              ? caught.message
              : 'Something went wrong with the upload. Please try again.',
          );
          setRetryable(caught instanceof TourVideoUploadError ? caught.retryable : true);
        }
      } finally {
        controllerRef.current = null;
        setStage(null);
      }
    },
    [deps, onUploaded, propertyId],
  );

  const picker = (label: string, className: string) => (
    <label className={`${className} ${busy ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'}`}>
      <Upload className="h-4 w-4 shrink-0 text-brass-400" aria-hidden="true" />
      <span>{label}</span>
      <input
        type="file"
        accept={TOUR_VIDEO_ACCEPT}
        disabled={busy}
        onChange={handleFile}
        className="sr-only"
      />
    </label>
  );

  return (
    <div className="space-y-3" data-testid="tour-video-uploader">
      {video && !busy ? (
        <div className="max-w-md space-y-3">
          <HostedVideoPlayer video={video} title={title || 'Your property'} />
          <div className="flex flex-wrap items-center gap-3">
            {allowUpload && picker('Replace video', 'primary-button inline-flex min-h-[44px]')}
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800 hover:border-ink-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Remove video
            </button>
          </div>
          <p className="m-0 text-xs text-ink-600">Removing a video takes effect when you save your changes.</p>
        </div>
      ) : busy ? (
        <div className="max-w-md rounded-2xl border border-ink-200 bg-paper p-4" aria-live="polite">
          <p className="m-0 text-sm font-bold text-ink-900">{stage ? STAGE_TEXT[stage] : ''}</p>
          <div
            role="progressbar"
            aria-label="Video upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-ink-100"
          >
            <div
              className="h-full rounded-full bg-brass-500 transition-[width] duration-200"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <p className="m-0 mt-2 text-xs text-ink-600">
            {stage === 'uploading'
              ? `${Math.round(progress * 100)}%. Keep this page open until it finishes.`
              : 'Just a moment.'}
          </p>
          {stage === 'uploading' && (
            <button
              type="button"
              onClick={() => controllerRef.current?.abort()}
              className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800 hover:border-ink-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel upload
            </button>
          )}
        </div>
      ) : (
        allowUpload && (
          <div className="rounded-2xl border-2 border-dashed border-ink-200 bg-paper p-5 text-center transition-colors hover:border-brass-500">
            <Film className="mx-auto h-6 w-6 text-brass-600" aria-hidden="true" />
            <p className="m-0 mt-2 text-sm font-bold text-ink-900">Upload a walkthrough video of the property</p>
            <p className="mx-auto m-0 mt-1 max-w-xl text-xs leading-relaxed text-ink-600">
              {describeLimits(DEFAULT_TOUR_VIDEO_LIMITS)} Show every room, the bathroom and the kitchen, and film the real property.
            </p>
            <div className="mt-4 flex justify-center">
              {picker('Select a video', 'primary-button inline-flex min-h-[48px]')}
            </div>
          </div>
        )
      )}

      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-red-700">
          {error}
          {retryable && ' You can choose the video again to retry.'}
        </p>
      )}
    </div>
  );
}
