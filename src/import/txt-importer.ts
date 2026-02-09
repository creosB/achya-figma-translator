import type { TranslationBundle } from '../types';
import { parseTxtContent, validateTxtImport } from './txt-parser';

/**
 * Import TXT format with validation
 */
export async function handleImportTxt(
  data: string,
  currentBundle: TranslationBundle
): Promise<void> {
  console.log('[Import] Starting TXT import, data length:', data.length);

  try {
    console.log('[Import] Current bundle has', currentBundle.entries.length, 'entries');
    console.log(
      '[Import] Bundle keys:',
      currentBundle.entries.map(e => e.key)
    );

    const parsed = parseTxtContent(data);
    console.log('[Import] Parsed', parsed.entries.length, 'entries from TXT');
    console.log('[Import] Parse errors:', parsed.errors.length);

    if (parsed.errors.length > 0) {
      console.error('[Import] Parse errors:', parsed.errors);
    }

    // Get existing keys for validation
    const existingKeys = new Set(currentBundle.entries.map(e => e.key));
    console.log('[Import] Existing keys in bundle:', Array.from(existingKeys));

    const validation = validateTxtImport(parsed, existingKeys);
    console.log(
      '[Import] Validation - matched:',
      validation.matched,
      'unmatched:',
      validation.unmatched,
      'empty:',
      validation.empty
    );

    // Build apply-ready entries
    const entries: Array<{
      key: string;
      nodeId: string;
      translations: { [lang: string]: string };
    }> = [];
    let inferredFromSource = 0;
    let inferredFromSwappedKeySource = 0;
    let recoveredFromKeySourceMatch = 0;
    const recoveredInputKeys = new Set<string>();
    const singleLanguageFromHeader = parsed.languages.length === 1 ? parsed.languages[0] : '';
    const parsedByKey = new Map(parsed.entries.map(entry => [entry.key, entry]));
    const entriesBySourceLower = new Map<string, TranslationBundle['entries']>();
    for (const entry of currentBundle.entries) {
      const sourceKey = String(entry.sourceText || '')
        .trim()
        .toLowerCase();
      if (!entriesBySourceLower.has(sourceKey)) {
        entriesBySourceLower.set(sourceKey, []);
      }
      entriesBySourceLower.get(sourceKey)!.push(entry);
    }
    const inferredSwappedResolvedKeys = new Set<string>();

    console.log('[Import] Building apply entries...');
    for (const result of validation.entries) {
      const parsedEntry = parsedByKey.get(result.key);
      let originalEntry = currentBundle.entries.find(e => e.key === result.key);
      let resolvedKey = result.key;
      let resolvedMatched = result.matched;
      let effectiveTranslations = { ...result.translations };

      // Compatibility fallback:
      // If file has exactly one target language and translator edited SOURCE
      // while leaving the target column empty, infer it as translation.
      if (
        Object.keys(effectiveTranslations).length === 0 &&
        resolvedMatched &&
        originalEntry &&
        parsedEntry &&
        singleLanguageFromHeader
      ) {
        const editedSource = String(parsedEntry.source || '').trim();
        const originalSource = String(originalEntry.sourceText || '').trim();
        if (editedSource.length > 0 && editedSource !== originalSource) {
          effectiveTranslations = { [singleLanguageFromHeader]: parsedEntry.source || '' };
          inferredFromSource += 1;
          recoveredInputKeys.add(result.key);
          console.warn(
            '[Import] Inferred translation from edited SOURCE for key:',
            result.key,
            'language:',
            singleLanguageFromHeader
          );
        }
      }

      // Compatibility fallback:
      // Recover common manual edit mistake where translator changes KEY instead of SOURCE/TARGET:
      // "bedava" = "free" | ""  -> infer translation "bedava" for entry whose source is "free".
      if (
        Object.keys(effectiveTranslations).length === 0 &&
        !resolvedMatched &&
        parsedEntry &&
        singleLanguageFromHeader
      ) {
        const candidateSource = String(parsedEntry.source || '')
          .trim()
          .toLowerCase();
        const candidates = entriesBySourceLower.get(candidateSource) || [];
        if (candidates.length === 1) {
          const candidateEntry = candidates[0];
          const inferredValue = String(parsedEntry.key || '').trim();
          if (inferredValue.length > 0 && !inferredSwappedResolvedKeys.has(candidateEntry.key)) {
            effectiveTranslations = { [singleLanguageFromHeader]: inferredValue };
            originalEntry = candidateEntry;
            resolvedKey = candidateEntry.key;
            resolvedMatched = true;
            inferredFromSwappedKeySource += 1;
            recoveredInputKeys.add(result.key);
            inferredSwappedResolvedKeys.add(candidateEntry.key);
            console.warn(
              '[Import] Inferred translation from swapped key/source columns for source:',
              candidateSource,
              'resolved key:',
              candidateEntry.key,
              'language:',
              singleLanguageFromHeader
            );
          }
        }
      }

      // Compatibility fallback (multi-language safe):
      // If KEY does not match current scan but SOURCE uniquely matches one scanned entry
      // and translation columns are filled, remap the row to the matched key.
      if (
        Object.keys(effectiveTranslations).length > 0 &&
        !resolvedMatched &&
        parsedEntry &&
        !singleLanguageFromHeader
      ) {
        const candidateSource = String(parsedEntry.source || '')
          .trim()
          .toLowerCase();
        const candidates = entriesBySourceLower.get(candidateSource) || [];
        if (candidates.length === 1) {
          const candidateEntry = candidates[0];
          if (!inferredSwappedResolvedKeys.has(candidateEntry.key)) {
            originalEntry = candidateEntry;
            resolvedKey = candidateEntry.key;
            resolvedMatched = true;
            recoveredFromKeySourceMatch += 1;
            recoveredInputKeys.add(result.key);
            inferredSwappedResolvedKeys.add(candidateEntry.key);
            console.warn(
              '[Import] Recovered unmatched key by source match. source:',
              candidateSource,
              'resolved key:',
              candidateEntry.key
            );
          }
        }
      }

      console.log(
        '[Import] Processing validation result:',
        result.key,
        'matched:',
        resolvedMatched,
        'hasTranslations:',
        Object.keys(effectiveTranslations).length > 0
      );

      if (resolvedMatched && Object.keys(effectiveTranslations).length > 0) {
        console.log(
          '[Import] Looking up original entry for key:',
          resolvedKey,
          'found:',
          !!originalEntry
        );

        if (originalEntry) {
          // Update the original entry with new translations
          originalEntry.translations = {
            ...originalEntry.translations,
            ...effectiveTranslations,
          };

          entries.push({
            key: resolvedKey,
            nodeId: originalEntry.nodeId,
            translations: effectiveTranslations,
          });
          console.log(
            '[Import] Added apply entry:',
            resolvedKey,
            '→ nodeId:',
            originalEntry.nodeId
          );
        } else {
          console.error('[Import] WARNING: Original entry not found for key:', resolvedKey);
        }
      } else {
        if (!resolvedMatched) {
          console.warn('[Import] Skipping unmatched key:', result.key);
        }
        if (Object.keys(effectiveTranslations).length === 0) {
          console.warn('[Import] Skipping empty translations for key:', result.key);
        }
      }
    }

    console.log('[Import] Built', entries.length, 'apply entries');
    console.log(
      '[Import] Apply entries:',
      entries.map(e => ({ key: e.key, nodeId: e.nodeId }))
    );

    const totalInferred =
      inferredFromSource + inferredFromSwappedKeySource + recoveredFromKeySourceMatch;
    const adjustedEmptyCount = Math.max(
      validation.empty - (inferredFromSource + inferredFromSwappedKeySource),
      0
    );
    const adjustedUnmatchedCount = Math.max(validation.unmatched - recoveredFromKeySourceMatch, 0);
    const filteredValidationWarnings = validation.entries
      .filter(e => e.error && !recoveredInputKeys.has(e.key))
      .map(e => `${e.key}: ${e.error}`);
    const parserWarnings = parsed.warnings || [];

    figma.ui.postMessage({
      type: 'txtParsed',
      validation: {
        success: parsed.errors.length === 0,
        matched: validation.matched + totalInferred,
        unmatched: adjustedUnmatchedCount,
        empty: adjustedEmptyCount,
        inferredFromSource,
        inferredFromSwappedKeySource,
        recoveredFromKeySourceMatch,
        // `errors` is reserved for parse errors only.
        // Unmatched/empty rows are validation outcomes and shown via counts.
        errors: parsed.errors,
        warnings: [...parserWarnings, ...filteredValidationWarnings],
      },
      entries,
    });

    console.log('[Import] Sent txtParsed message to UI');
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : 'Unknown error';
    console.error('[Import] EXCEPTION:', errorMessage);
    figma.ui.postMessage({
      type: 'importError',
      error: 'Failed to parse TXT: ' + errorMessage,
    });
  }
}
