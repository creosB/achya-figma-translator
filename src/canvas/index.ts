import type { TranslationBundle } from '../types';

/**
 * Update entry status in bundle
 */
export function updateEntryStatus(
  bundle: TranslationBundle,
  key: string,
  status: 'translate' | 'dont_translate' | 'needs_review'
): void {
  const entry = bundle.entries.find(e => e.key === key);
  if (entry) {
    entry.status = status;

    // Update metadata
    bundle.metadata.translateCount = bundle.entries.filter(e => e.status === 'translate').length;
    bundle.metadata.dontTranslateCount = bundle.entries.filter(
      e => e.status === 'dont_translate'
    ).length;
    bundle.metadata.needsReviewCount = bundle.entries.filter(
      e => e.status === 'needs_review'
    ).length;
  }
}
