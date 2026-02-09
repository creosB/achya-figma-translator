import type { TranslationBundle } from '../types';

export interface TxtExportOptions {
  targetLanguages?: string[];
  includeExistingTranslations?: boolean;
}

/**
 * Export TXT format optimized for bulk translation workflows.
 * Newline and tab characters are escaped to keep each entry on a single line.
 */
export function handleExportTxt(bundle: TranslationBundle, options: TxtExportOptions = {}): void {
  const content = buildTxtExportContent(bundle, options);

  figma.ui.postMessage({
    type: 'exportReady',
    format: 'txt',
    data: content,
    filename: `translations_${bundle.sourceLanguage}.txt`,
  });
}

export function buildTxtExportContent(
  bundle: TranslationBundle,
  options: TxtExportOptions = {}
): string {
  const languages = resolveTxtExportLanguages(bundle, options);

  let content = '# Figma Translations\n';
  content += `# Languages: SOURCE${languages.length > 0 ? ` | ${languages.join(' | ')}` : ''}\n`;
  content += '# Format: "KEY" = "SOURCE" | "TRANS1" | "TRANS2"\n\n';

  for (const entry of bundle.entries) {
    const escapedKey = escapeTxtValue(entry.key);
    const escapedSource = escapeTxtValue(entry.sourceText);
    const escapedTranslations = languages.map(languageCode => {
      const value = entry.translations[languageCode] || '';
      return escapeTxtValue(value);
    });

    const columnValues = [escapedSource, ...escapedTranslations]
      .map(value => `"${value}"`)
      .join(' | ');

    content += `"${escapedKey}" = ${columnValues}\n`;
  }

  return content;
}

export function resolveTxtExportLanguages(
  bundle: TranslationBundle,
  options: TxtExportOptions = {}
): string[] {
  const normalizedFromOptions = (options.targetLanguages || [])
    .map(normalizeLanguageCode)
    .filter(Boolean);

  const includeExistingTranslations = options.includeExistingTranslations !== false;
  const languageSet = new Set<string>(normalizedFromOptions);

  if (includeExistingTranslations || normalizedFromOptions.length === 0) {
    for (const entry of bundle.entries) {
      for (const languageCode of Object.keys(entry.translations || {})) {
        const normalizedCode = normalizeLanguageCode(languageCode);
        if (normalizedCode) {
          languageSet.add(normalizedCode);
        }
      }
    }
  }

  return Array.from(languageSet).sort((a, b) => a.localeCompare(b));
}

export function escapeTxtValue(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/"/g, '""');
}

function normalizeLanguageCode(rawCode: string): string {
  return String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10);
}
