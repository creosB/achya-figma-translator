// No type imports needed

/**
 * Import JSON format (full bundle or flat key-value)
 */
export async function handleImportJson(data: string): Promise<void> {
  try {
    const parsed: unknown = JSON.parse(data);

    // Check if it's a full bundle or flat JSON
    if (isRecord(parsed) && Array.isArray(parsed.entries)) {
      // Full bundle
      figma.ui.postMessage({
        type: 'importParsed',
        bundle: parsed,
      });
    } else if (isRecord(parsed)) {
      // Flat JSON - convert to entries
      const entries = Object.entries(parsed).map(([key, value]) => {
        if (typeof value === 'object' && value !== null) {
          // New format: { source: "...", DE: "...", ... }
          const recordValue = value as Record<string, unknown>;
          const source = typeof recordValue.source === 'string' ? recordValue.source : '';
          const translations: Record<string, string> = {};
          for (const [translationKey, translationValue] of Object.entries(recordValue)) {
            if (translationKey !== 'source' && typeof translationValue === 'string') {
              translations[translationKey] = translationValue;
            }
          }

          return {
            key,
            nodeId: '',
            source,
            translations,
          };
        } else {
          // Simple format: value is just string (assume it's a translation for a default/current language)
          return {
            key,
            nodeId: '',
            source: '',
            translations: { IMPORTED: value as string },
          };
        }
      });

      figma.ui.postMessage({
        type: 'importParsed',
        entries,
      });
    } else {
      throw new Error('Unsupported JSON structure');
    }
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : 'Unknown error';
    figma.ui.postMessage({
      type: 'importError',
      error: 'Failed to parse JSON: ' + errorMessage,
    });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
