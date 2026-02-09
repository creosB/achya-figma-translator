import type { DocMetadata, DocEntry, ImportResult, TranslationStatus } from '../types';
import { validatePlaceholders } from '../utils/placeholders';

export interface ParsedDoc {
  metadata: DocMetadata;
  entries: DocEntry[];
  errors: string[];
}

export function parseDocContent(content: string): ParsedDoc {
  const errors: string[] = [];
  const entries: DocEntry[] = [];

  // Extract metadata
  const metadata = extractMetadata(content);
  if (!metadata) {
    errors.push('Could not parse document metadata');
    return { metadata: {} as DocMetadata, entries: [], errors };
  }

  // Parse entry blocks
  const entryBlocks = extractEntryBlocks(content);

  for (const block of entryBlocks) {
    try {
      const entry = parseEntryBlock(block);
      if (entry) {
        entries.push(entry);
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      errors.push(`Failed to parse entry block: ${message}`);
    }
  }

  return { metadata, entries, errors };
}

function extractMetadata(content: string): DocMetadata | null {
  const metadataMatch = content.match(
    /```\s*DOC_FORMAT_VERSION:\s*(\d+)\s*SOURCE_LANGUAGE:\s*(\w+)\s*TARGET_LANGUAGE:\s*(\w+)\s*FILE_KEY:\s*(\S+)\s*GENERATED_AT:\s*(\S+)\s*ENTRY_COUNT:\s*(\d+)\s*```/s
  );

  if (!metadataMatch) {
    // Try looser match
    const looseMatch = content.match(/DOC_FORMAT_VERSION:\s*(\d+)/);
    if (!looseMatch) return null;

    return {
      formatVersion: parseInt(looseMatch[1]),
      sourceLanguage: extractField(content, 'SOURCE_LANGUAGE') || 'en',
      targetLanguage: extractField(content, 'TARGET_LANGUAGE') || 'unknown',
      fileKey: extractField(content, 'FILE_KEY') || undefined,
      generatedAt: extractField(content, 'GENERATED_AT') || new Date().toISOString(),
      entryCount: parseInt(extractField(content, 'ENTRY_COUNT') || '0'),
    };
  }

  return {
    formatVersion: parseInt(metadataMatch[1]),
    sourceLanguage: metadataMatch[2],
    targetLanguage: metadataMatch[3],
    fileKey: metadataMatch[4] !== 'N/A' ? metadataMatch[4] : undefined,
    generatedAt: metadataMatch[5],
    entryCount: parseInt(metadataMatch[6]),
  };
}

function extractField(content: string, fieldName: string): string | null {
  const regex = new RegExp(`${fieldName}:[\\s]*(.+?)(?:\n|$)`);
  const match = content.match(regex);
  return match ? match[1].trim() : null;
}

function extractEntryBlocks(content: string): string[] {
  const blocks: string[] = [];
  const regex = /@@BEGIN\s+key=([^\n]+)[\s\S]*?@@END/g;
  let match;

  while ((match = regex.exec(content)) !== null) {
    blocks.push(match[0]);
  }

  return blocks;
}

function parseEntryBlock(block: string): DocEntry | null {
  const keyMatch = block.match(/@@BEGIN\s+key=(\S+)/);
  if (!keyMatch) return null;

  const key = keyMatch[1];
  const nodeId = extractBlockField(block, 'NODE_ID') || '';
  const page = extractBlockField(block, 'PAGE') || '';
  const path = extractBlockField(block, 'PATH') || '';
  const status = (extractBlockField(block, 'STATUS') || 'translate') as TranslationStatus;

  // Handle multiline source/target
  let source = '';
  let target = '';

  const sourceMultilineMatch = block.match(/SOURCE_MULTILINE:\s*<<<\s*([\s\S]*?)\s*>>>/);
  const targetMultilineMatch = block.match(/TARGET_MULTILINE:\s*<<<\s*([\s\S]*?)\s*>>>/);

  if (sourceMultilineMatch) {
    source = sourceMultilineMatch[1].trim();
    target = targetMultilineMatch ? targetMultilineMatch[1].trim() : '';
  } else {
    source = extractBlockField(block, 'SOURCE') || '';
    target = extractBlockField(block, 'TARGET') || '';
  }

  // Unescape special characters
  source = unescapeSpecialChars(source);
  target = unescapeSpecialChars(target);

  const placeholdersField = extractBlockField(block, 'PLACEHOLDERS');
  const placeholders = placeholdersField ? placeholdersField.split(',').map(p => p.trim()) : [];

  return {
    key,
    nodeId,
    page,
    path,
    status,
    source,
    target,
    placeholders,
  };
}

function extractBlockField(block: string, fieldName: string): string | null {
  const regex = new RegExp(`${fieldName}:[\\s]*([^\\n]+?)(?:\\n|@@END|$)`);
  const match = block.match(regex);
  return match ? match[1].trim() : null;
}

function unescapeSpecialChars(text: string): string {
  return text
    .replace(/\\\\/g, '\\')
    .replace(/\\@@/g, '@@')
    .replace(/\\<</g, '<<<')
    .replace(/\\>>/g, '>>>');
}

export function validateImport(
  parsed: ParsedDoc,
  options: { allowPlaceholderViolations?: boolean } = {}
): ImportResult {
  const result: ImportResult = {
    success: true,
    imported: 0,
    missing: 0,
    unmatched: 0,
    placeholderViolations: 0,
    errors: parsed.errors,
    entries: [],
  };

  for (const entry of parsed.entries) {
    const entryResult: {
      key: string;
      nodeId: string;
      source: string;
      target: string;
      applied: boolean;
      error?: string;
    } = {
      key: entry.key,
      nodeId: entry.nodeId,
      source: entry.source,
      target: entry.target,
      applied: false,
    };

    // Check for missing translation
    if (!entry.target || entry.target.trim() === '') {
      result.missing++;
      entryResult.error = 'Missing translation';
      result.entries.push(entryResult);
      continue;
    }

    // Validate placeholders
    const placeholderCheck = validatePlaceholders(entry.source, entry.target);
    if (!placeholderCheck.valid && !options.allowPlaceholderViolations) {
      result.placeholderViolations++;
      entryResult.error = `Placeholder violation: missing ${placeholderCheck.missing.join(', ')}`;
      result.entries.push(entryResult);
      continue;
    }

    entryResult.applied = true;
    result.imported++;
    result.entries.push(entryResult);
  }

  result.success =
    result.errors.length === 0 &&
    result.missing === 0 &&
    (options.allowPlaceholderViolations || result.placeholderViolations === 0);

  return result;
}
