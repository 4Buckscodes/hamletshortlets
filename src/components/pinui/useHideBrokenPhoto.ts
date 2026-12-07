'use client';

import { useCallback, useState } from 'react';

/**
 * Tells a card its photo failed to load, so the card can hide itself instead of showing a blank picture.
 * The ref callback also catches an image that failed before the page became interactive.
 */
export function useHideBrokenPhoto() {
  const [broken, setBroken] = useState(false);
  const photoRef = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth === 0) setBroken(true);
  }, []);
  return { broken, photoRef, onPhotoError: () => setBroken(true) };
}
