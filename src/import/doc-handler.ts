import { parseDocContent, validateImport } from './doc-importer';

/**
 * Import Doc format
 */
export async function handleImportDoc(content: string): Promise<void> {
  try {
    const parsed = parseDocContent(content);
    const validation = validateImport(parsed, { allowPlaceholderViolations: false });

    figma.ui.postMessage({
      type: 'docParsed',
      metadata: parsed.metadata,
      validation,
      entries: parsed.entries,
    });
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : 'Unknown error';
    figma.ui.postMessage({
      type: 'importError',
      error: 'Failed to parse doc: ' + errorMessage,
    });
  }
}
