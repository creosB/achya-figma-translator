// TXT format parser for key-value translations
// Format: "KEY" = "VALUE"

export interface ParsedTxtEntry {
  key: string;
  source?: string;
  translations: { [lang: string]: string };
  lineNumber: number;
}

export interface ParsedTxtResult {
  entries: ParsedTxtEntry[];
  languages: string[]; // e.g. ["DE", "FR"]
  errors: string[];
  warnings: string[];
}

export function parseTxtContent(content: string): ParsedTxtResult {
  const entries: ParsedTxtEntry[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  let languages: string[] = [];

  // Strip BOM if present (common in files saved from editors)
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  let lineNumber = 0;
  let pendingEntry = '';
  let pendingEntryStartLine = 0;

  for (const line of lines) {
    lineNumber++;
    const trimmedLine = line.trim();

    if (pendingEntry.length > 0) {
      pendingEntry += `\n${line}`;
      if (!hasBalancedQuotes(pendingEntry)) {
        continue;
      }

      try {
        const entry = parsePipeLine(pendingEntry.trim(), pendingEntryStartLine, languages);
        entries.push(entry);
      } catch (e) {
        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        errors.push(errorMsg);
      }
      pendingEntry = '';
      pendingEntryStartLine = 0;
      continue;
    }

    if (!trimmedLine) {
      continue;
    }

    // Parse languages header: # Languages: SOURCE | DE | FR
    if (trimmedLine.startsWith('# Languages:')) {
      const headerParts = trimmedLine
        .replace('# Languages:', '')
        .split('|')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
      // Skip SOURCE and deduplicate
      languages = Array.from(new Set(headerParts.filter(l => l !== 'SOURCE')));
      continue;
    }

    if (trimmedLine.startsWith('#')) {
      continue;
    }

    // Accept prompt-like metadata lines (e.g., instructions above TXT payload)
    // and keep parser strict only for actual entry rows.
    if (!trimmedLine.startsWith('"')) {
      warnings.push(`Line ${lineNumber}: Ignored non-entry line`);
      continue;
    }

    pendingEntry = line.trim();
    pendingEntryStartLine = lineNumber;

    if (!hasBalancedQuotes(pendingEntry)) {
      continue;
    }

    try {
      const entry = parsePipeLine(pendingEntry, pendingEntryStartLine, languages);
      entries.push(entry);
    } catch (e) {
      const errorMsg = e instanceof Error ? e.message : 'Unknown error';
      errors.push(errorMsg);
    }
    pendingEntry = '';
    pendingEntryStartLine = 0;
  }

  if (pendingEntry.length > 0) {
    errors.push(`Line ${pendingEntryStartLine}: Unterminated quoted value`);
  }

  return { entries, languages, errors, warnings };
}

function parsePipeLine(line: string, lineNumber: number, languages: string[]): ParsedTxtEntry {
  // Pattern: "KEY" = "VAL1" | "VAL2" | ...
  const separatorIndex = findSeparatorOutsideQuotes(line, '=');
  if (separatorIndex === -1) {
    throw new Error(`Line ${lineNumber}: Invalid format. Expected "KEY" = "VALUES"`);
  }

  const keyPart = line.slice(0, separatorIndex).trim();
  const valuesPart = line.slice(separatorIndex + 1).trim();

  // Extract key
  const key = parseQuotedToken(keyPart, lineNumber, 'Key');
  if (!key) {
    throw new Error(`Line ${lineNumber}: Key must be in quotes and escaped with "" when needed`);
  }

  // Extract values (split by | and unquote)
  const values = parseQuotedColumns(valuesPart, lineNumber);

  const translations: { [langCode: string]: string } = {};

  // Handle different scenarios:
  // 1. No languages header and single value: treat value as translation for default language "IMPORTED"
  // 2. Languages header exists: parse according to header
  if (languages.length === 0) {
    // No languages header - treat all values as translations
    // First value becomes translation for "IMPORTED" key (or multiple if pipe-separated)
    if (values.length === 1) {
      // Single value - treat as translation for default language
      translations['IMPORTED'] = values[0];
    } else {
      // Multiple pipe-separated values - treat as source | translation(s)
      // First is source, rest are translations with generic lang codes
      for (let i = 1; i < values.length; i++) {
        translations[`LANG${i}`] = values[i];
      }
    }
    return {
      key,
      source: values.length > 1 ? values[0] : undefined,
      translations,
      lineNumber,
    };
  }

  // Languages header exists - parse according to header
  // If we have more values than languages, values[0] is source
  const hasSource = values.length > languages.length;
  const startIdx = hasSource ? 1 : 0;

  languages.forEach((lang, idx) => {
    if (values[startIdx + idx]) {
      translations[lang] = values[startIdx + idx];
    }
  });

  return {
    key,
    source: hasSource ? values[0] : undefined,
    translations,
    lineNumber,
  };
}

function parseQuotedColumns(valuesPart: string, lineNumber: number): string[] {
  const values: string[] = [];
  let cursor = 0;

  while (cursor < valuesPart.length) {
    cursor = skipWhitespace(valuesPart, cursor);
    if (cursor >= valuesPart.length) {
      break;
    }

    if (valuesPart[cursor] !== '"') {
      throw new Error(`Line ${lineNumber}: Values must be in quotes and separated by |`);
    }

    const parsedValue = readQuotedToken(valuesPart, cursor, lineNumber);
    values.push(unescapeTxtValue(parsedValue.value));
    cursor = skipWhitespace(valuesPart, parsedValue.nextIndex);

    if (cursor >= valuesPart.length) {
      break;
    }

    if (valuesPart[cursor] !== '|') {
      throw new Error(`Line ${lineNumber}: Values must be separated by |`);
    }

    cursor += 1;
  }

  if (values.length === 0) {
    throw new Error(`Line ${lineNumber}: Missing value columns`);
  }

  return values;
}

function parseQuotedToken(token: string, lineNumber: number, label: string): string {
  const trimmed = token.trim();
  if (!trimmed.startsWith('"') || !trimmed.endsWith('"')) {
    throw new Error(`Line ${lineNumber}: ${label} must be in quotes`);
  }

  const parsed = readQuotedToken(trimmed, 0, lineNumber);
  const remaining = trimmed.slice(parsed.nextIndex).trim();
  if (remaining.length > 0) {
    throw new Error(`Line ${lineNumber}: Invalid ${label.toLowerCase()} token`);
  }

  return unescapeTxtValue(parsed.value);
}

function readQuotedToken(
  input: string,
  startIndex: number,
  lineNumber: number
): { value: string; nextIndex: number } {
  if (input[startIndex] !== '"') {
    throw new Error(`Line ${lineNumber}: Expected opening quote`);
  }

  let cursor = startIndex + 1;
  let value = '';

  while (cursor < input.length) {
    const char = input[cursor];
    if (char === '"') {
      if (input[cursor + 1] === '"') {
        value += '"';
        cursor += 2;
        continue;
      }

      return { value, nextIndex: cursor + 1 };
    }

    value += char;
    cursor += 1;
  }

  throw new Error(`Line ${lineNumber}: Unterminated quoted value`);
}

function skipWhitespace(input: string, startIndex: number): number {
  let cursor = startIndex;
  while (cursor < input.length && /\s/.test(input[cursor])) {
    cursor += 1;
  }
  return cursor;
}

function findSeparatorOutsideQuotes(input: string, separator: string): number {
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (char === '"') {
      if (inQuotes && input[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }

    if (!inQuotes && char === separator) {
      return i;
    }
  }

  return -1;
}

function hasBalancedQuotes(input: string): boolean {
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char !== '"') {
      continue;
    }

    if (inQuotes && input[i + 1] === '"') {
      i += 1;
      continue;
    }

    inQuotes = !inQuotes;
  }

  return !inQuotes;
}

function unescapeTxtValue(text: string): string {
  let decoded = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char !== '\\' || i === text.length - 1) {
      decoded += char;
      continue;
    }

    const next = text[i + 1];
    if (next === 'n') {
      decoded += '\n';
      i += 1;
      continue;
    }
    if (next === 'r') {
      decoded += '\r';
      i += 1;
      continue;
    }
    if (next === 't') {
      decoded += '\t';
      i += 1;
      continue;
    }
    if (next === '\\') {
      decoded += '\\';
      i += 1;
      continue;
    }

    decoded += `\\${next}`;
    i += 1;
  }

  return decoded;
}

export function validateTxtImport(
  parsed: ParsedTxtResult,
  existingKeys: Set<string>
): {
  valid: boolean;
  matched: number;
  unmatched: number;
  empty: number;
  entries: Array<{
    key: string;
    translations: { [lang: string]: string };
    matched: boolean;
    error?: string;
  }>;
} {
  const result = {
    valid: parsed.errors.length === 0,
    matched: 0,
    unmatched: 0,
    empty: 0,
    entries: [] as Array<{
      key: string;
      translations: { [lang: string]: string };
      matched: boolean;
      error?: string;
    }>,
  };

  for (const entry of parsed.entries) {
    const nonEmptyTranslations = Object.entries(entry.translations).reduce(
      (acc, [langCode, value]) => {
        if (typeof value === 'string' && value.trim().length > 0) {
          acc[langCode] = value;
        }
        return acc;
      },
      {} as { [lang: string]: string }
    );

    const entryResult = {
      key: entry.key,
      translations: nonEmptyTranslations,
      matched: existingKeys.has(entry.key),
      error: undefined as string | undefined,
    };

    const hasTranslations = Object.keys(nonEmptyTranslations).length > 0;

    if (!hasTranslations) {
      entryResult.error = 'No translations found';
      result.empty++;
    } else if (!existingKeys.has(entry.key)) {
      entryResult.error = 'Key not found in current file';
      result.unmatched++;
    } else {
      result.matched++;
    }

    result.entries.push(entryResult);
  }

  return result;
}
