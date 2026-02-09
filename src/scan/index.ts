import type { TranslationBundle, ScanOptions } from '../types';
import { scanForText } from './node-finder';

/**
 * Handle scan operation - scan document for text and create translation bundle
 */
export async function handleScan(
  options: ScanOptions,
  fileKey: string | undefined
): Promise<TranslationBundle> {
  const entries = await scanForText(options);

  return {
    version: 1,
    docFormatVersion: 1,
    sourceLanguage: 'en',
    fileKey,
    generatedAt: new Date().toISOString(),
    entries,
    metadata: {
      totalCount: entries.length,
      translateCount: entries.filter(e => e.status === 'translate').length,
      dontTranslateCount: entries.filter(e => e.status === 'dont_translate').length,
      needsReviewCount: entries.filter(e => e.status === 'needs_review').length,
      scanScope: options.scope,
    },
  };
}
