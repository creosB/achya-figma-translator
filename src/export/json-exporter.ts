import type { TranslationBundle } from '../types';

/**
 * Export full JSON format with all metadata
 */
export function handleExportJson(bundle: TranslationBundle): void {
  figma.ui.postMessage({
    type: 'exportReady',
    format: 'json',
    data: JSON.stringify(bundle, null, 2),
    filename: `translations_${bundle.sourceLanguage}.json`,
  });
}

/**
 * Export flat JSON format (key-value pairs only)
 */
export function handleExportFlatJson(bundle: TranslationBundle): void {
  const flat: Record<string, Record<string, string>> = {};
  for (const entry of bundle.entries) {
    flat[entry.key] = {
      source: entry.sourceText,
      ...entry.translations,
    };
  }

  figma.ui.postMessage({
    type: 'exportReady',
    format: 'json',
    data: JSON.stringify(flat, null, 2),
    filename: `translations_flat_${bundle.sourceLanguage}.json`,
  });
}
