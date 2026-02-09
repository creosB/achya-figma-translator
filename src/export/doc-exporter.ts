import type { TranslationBundle, DocExportOptions, DocMetadata, StringEntry } from '../types';
import { extractPlaceholders, generateChecksum } from '../utils/placeholders';

/**
 * Export to Doc format for professional translators
 */
export function exportToDoc(bundle: TranslationBundle, options: DocExportOptions): string {
  // Use first target language for single-language doc export
  const targetLanguage = options.targetLanguages[0] || 'unknown';
  const metadata: DocMetadata = {
    formatVersion: 1,
    sourceLanguage: bundle.sourceLanguage,
    targetLanguage: targetLanguage,
    fileKey: bundle.fileKey,
    generatedAt: new Date().toISOString(),
    entryCount: 0,
  };

  // Filter entries based on options
  let entries = bundle.entries;

  if (options.excludeDontTranslate) {
    entries = entries.filter(e => e.status !== 'dont_translate');
  }

  if (!options.includeNeedsReview) {
    entries = entries.filter(e => e.status !== 'needs_review');
  }

  metadata.entryCount = entries.length;

  // Build doc content
  let doc = buildHeader(metadata);
  doc += buildInstructions(targetLanguage);

  for (const entry of entries) {
    doc += buildEntryBlock(entry, options.includeContext);
  }

  doc += buildFooter();

  return doc;
}

/**
 * Handle Doc export from Figma plugin
 */
export function handleExportDoc(bundle: TranslationBundle, options: DocExportOptions): void {
  const doc = exportToDoc(bundle, options);
  const targetLanguage = options.targetLanguages[0] || 'unknown';

  figma.ui.postMessage({
    type: 'exportReady',
    format: 'md',
    data: doc,
    filename: `translation_doc_${targetLanguage}.md`,
  });
}

function buildHeader(metadata: DocMetadata): string {
  return `# Figma Translation Document

## Metadata
\`\`\`
DOC_FORMAT_VERSION: ${metadata.formatVersion}
SOURCE_LANGUAGE: ${metadata.sourceLanguage}
TARGET_LANGUAGE: ${metadata.targetLanguage}
FILE_KEY: ${metadata.fileKey || 'N/A'}
GENERATED_AT: ${metadata.generatedAt}
ENTRY_COUNT: ${metadata.entryCount}
\`\`\`

`;
}

function buildInstructions(targetLanguage: string): string {
  return `## Instructions for Translators

**IMPORTANT: READ BEFORE TRANSLATING**

Each entry contains:
- **KEY**: Internal identifier (DO NOT MODIFY)
- **SOURCE**: Original text to translate (DO NOT MODIFY)
- **TARGET**: Your translation goes here (FILL THIS IN)

**Translation Rules:**

1. **DO NOT** modify any keys, markers, NODE_ID, or SOURCE fields
2. **ONLY** fill in the **TARGET** fields with your translation
3. **PRESERVE** all placeholders exactly as they appear:
   - \`{name}\`, \`{{name}}\` - variable placeholders
   - \`%s\`, \`%d\`, \`%i\`, \`%f\` - format specifiers
   - \`$1\`, \`$2\`, etc. - positional arguments
   - HTML tags like \`<b>\`, \`<br>\`, \`</b>\`
4. **PRESERVE** any special formatting, line breaks (use \`\\n\` or multiline format)
5. **DO NOT** add comments inside entry blocks (\`@@BEGIN\` to \`@@END\`)
6. You may add general notes outside of entry blocks if needed

**Target Language:** ${targetLanguage}

---

## Translation Entries

`;
}

function buildEntryBlock(entry: StringEntry, includeContext: boolean): string {
  const placeholders = extractPlaceholders(entry.sourceText);
  const checksum = generateChecksum(entry.sourceText);

  let block = `@@BEGIN key=${entry.key}
`;
  block += `NODE_ID: ${entry.nodeId}
`;

  if (includeContext) {
    block += `PAGE: ${entry.pageName}
`;
    block += `PATH: ${entry.path.join(' / ')}
`;
  }

  block += `STATUS: ${entry.status}
`;
  block += `CHECKSUM: ${checksum}
`;

  if (placeholders.length > 0) {
    block += `PLACEHOLDERS: ${placeholders.join(', ')}
`;
  }

  // Handle multiline text
  if (entry.sourceText.includes('\n')) {
    block += `SOURCE_MULTILINE: <<<
${entry.sourceText}
>>>
TARGET_MULTILINE: <<<

>>>
`;
  } else {
    block += `SOURCE: ${escapeSpecialChars(entry.sourceText)}
TARGET: 
`;
  }

  block += `@@END

`;

  return block;
}

function buildFooter(): string {
  return `
---

## End of Document

**Note:** Do not modify the structure above. Only fill in TARGET fields.
`;
}

function escapeSpecialChars(text: string): string {
  // Escape backslashes and special markers to prevent parsing issues
  return text
    .replace(/\\/g, '\\\\')
    .replace(/@@/g, '\\@@')
    .replace(/<</g, '\\<<<')
    .replace(/>>/g, '\\>>>');
}
