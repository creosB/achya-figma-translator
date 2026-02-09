// Type definitions for the i18n plugin

export type TranslationStatus = 'translate' | 'dont_translate' | 'needs_review';

export interface EntryInstance {
  nodeId: string;
  pageName: string;
  path: string[];
}

/**
 * StringEntry with multi-language support
 * Stores multiple translations per text node
 */
export interface StringEntry {
  key: string;
  nodeId: string; // Primary node ID (first occurrence)
  nodeIds?: string[]; // All node IDs with this text (for duplicates)
  instances?: EntryInstance[]; // Detailed info for each instance
  sourceText: string; // Original/source text
  translations: {
    [languageCode: string]: string; // "DE": "Willkommen", "FR": "Bienvenue"
  };
  pageName: string;
  path: string[];
  targetLanguages?: string[]; // Track which langs user wants for this entry
  status: TranslationStatus;
  fontName?: FontName;
  fontSize?: number;
  characterStyleId?: string;
  occurrences: number;
  checksum?: string;
  placeholders?: string[];
}

/**
 * Legacy StringEntry for backwards compatibility during migration
 * @deprecated Use StringEntry with translations object instead
 */
export interface LegacyStringEntry {
  key: string;
  nodeId: string;
  text: string;
  pageName: string;
  path: string[];
  status: TranslationStatus;
  fontName?: FontName;
  fontSize?: number;
  characterStyleId?: string;
  occurrences: number;
  checksum?: string;
  placeholders?: string[];
}

export interface TranslationBundle {
  version: number;
  docFormatVersion?: number;
  sourceLanguage: string;
  targetLanguages?: string[];
  fileKey?: string;
  generatedAt: string;
  entries: StringEntry[];
  metadata: {
    totalCount: number;
    translateCount: number;
    dontTranslateCount: number;
    needsReviewCount: number;
    scanScope: string;
  };
}

export interface DocEntry {
  key: string;
  nodeId: string;
  page: string;
  path: string;
  status: TranslationStatus;
  source: string;
  target: string;
  placeholders?: string[];
}

export interface DocMetadata {
  formatVersion: number;
  sourceLanguage: string;
  targetLanguage: string;
  fileKey?: string;
  generatedAt: string;
  entryCount: number;
}

export interface ImportResult {
  success: boolean;
  imported: number;
  missing: number;
  unmatched: number;
  placeholderViolations: number;
  errors: string[];
  entries: Array<{
    key: string;
    nodeId: string;
    source: string;
    target: string;
    applied: boolean;
    error?: string;
  }>;
}

export interface ScanOptions {
  scope: 'selection' | 'currentPage' | 'document';
  includeHidden: boolean;
  includeLocked: boolean;
  includeInstances: boolean;
  deduplicate: boolean;
}

export interface DocExportOptions {
  targetLanguages: string[];
  includeNeedsReview: boolean;
  excludeDontTranslate: boolean;
  includeContext: boolean;
}

// Canvas Editor state
export interface CanvasState {
  drafts: Map<string, Map<string, string>>; // key -> (language -> draft translation)
  lastModified: number; // timestamp for auto-save
  filter: {
    search: string;
    status: 'all' | TranslationStatus | 'done';
    page: string | 'all';
  };
}

// ChatGPT Deep Link options
export interface ChatGPTOptions {
  scope: 'selection' | 'currentPage' | 'document';
  targetLanguages: string[]; // Multiple languages
}

// Apply translation options
export interface ApplyOptions {
  mode: 'inPlace' | 'duplicateFrame' | 'newPage';
  selectedLanguages: string[];
}

// Re-export all translation types from the translation module
export * from './types/translation';
