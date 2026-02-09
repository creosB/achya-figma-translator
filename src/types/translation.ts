// Multi-Language Translation Strategy Types
// This module defines comprehensive types for the multi-language translation system

import { StringEntry } from '../types';

// ============================================================================
// Core Translation Target Types
// ============================================================================

/**
 * Defines where translated content should be placed
 */
export type TranslationTargetType =
  | 'in-place' // Overwrite original text nodes (destructive)
  | 'frame-clone' // Duplicate specific frames within same page
  | 'page-clone' // Duplicate entire page with all content
  | 'cross-page-move' // Copy frames to different existing page
  | 'new-page'; // Generate new pages for each language

/**
 * Language identification patterns for naming conventions
 */
export type LanguageIdentificationPattern =
  | 'suffix' // _DE, _FR, _JA (ISO 639-1 codes, uppercase)
  | 'prefix' // DE_, FR_ (alternative, less common)
  | 'replace'; // Replace entire name with language code

/**
 * Separator options for language codes in names
 */
export type NamingSeparator = '_' | '-' | ' ' | '/';

/**
 * Language format options for display
 */
export type LanguageFormat = 'code' | 'name' | 'flag';

/**
 * Casing options for language identifiers
 */
export type LanguageCasing = 'upper' | 'lower' | 'title';

/**
 * Placement strategy for translated content
 */
export type PlacementStrategy =
  | 'same-page' // Place on current page (side-by-side)
  | 'new-page' // Create new page for translation
  | 'existing-page' // Place on existing target page
  | 'matrix'; // Create language matrix view

/**
 * Batch processing method
 */
export type BatchMethod = 'sequential' | 'parallel';

/**
 * Scope of translation operation
 */
export type TranslationScope =
  | 'selection' // Selected frames only
  | 'currentPage' // All frames on current page
  | 'document'; // All frames in document

// ============================================================================
// Configuration Interfaces
// ============================================================================

/**
 * Configuration for naming conventions
 */
export interface NamingConfig {
  /** Pattern for language identification in names */
  pattern: LanguageIdentificationPattern;
  /** Separator between name and language code */
  separator: NamingSeparator;
  /** Format for language display (code, name, or flag) */
  languageFormat: LanguageFormat;
  /** Casing style for language codes */
  casing: LanguageCasing;
  /** Whether to append numbers for collision resolution (Name_DE-1) */
  appendNumberIfExists: boolean;
}

/**
 * Default naming configuration
 */
export const DEFAULT_NAMING_CONFIG: NamingConfig = {
  pattern: 'suffix',
  separator: '_',
  languageFormat: 'code',
  casing: 'upper',
  appendNumberIfExists: true,
};

/**
 * Position configuration for placing translated frames
 */
export interface PositionConfig {
  /** Strategy for positioning */
  strategy: 'auto' | 'manual' | 'relative';
  /** X coordinate (for manual positioning) */
  x?: number;
  /** Y coordinate (for manual positioning) */
  y?: number;
  /** Offset from original (for relative positioning) */
  offsetX?: number;
  /** Offset from original (for relative positioning) */
  offsetY?: number;
  /** Spacing between matrix items */
  spacing?: number;
}

/**
 * Default position configuration for side-by-side placement
 */
export const DEFAULT_POSITION_CONFIG: PositionConfig = {
  strategy: 'auto',
  offsetX: 100,
  offsetY: 0,
  spacing: 40,
};

// ============================================================================
// Scenario Configuration Interfaces
// ============================================================================

/**
 * Scenario A: Single Frame - Same Page (Side-by-Side)
 * Use Case: Designer wants to see German version next to English version
 */
export interface ScenarioAConfig {
  /** Target languages to translate to */
  targetLanguages: string[];
  /** Naming configuration */
  naming: NamingConfig;
  /** Position configuration */
  position: PositionConfig;
  /** Whether to maintain auto-layout spacing */
  maintainAutoLayout: boolean;
  /** Whether to check canvas bounds before placing */
  checkCanvasBounds: boolean;
  /** Translation data: map of language code to translation map (key -> translated text) */
  translations?: Map<string, Record<string, string>>;
}

/**
 * Scenario B: Single Frame - New Page
 * Use Case: Clean separation - English on Page 1, German on Page 2
 */
export interface ScenarioBConfig {
  /** Target language */
  targetLanguage: string;
  /** Naming configuration */
  naming: NamingConfig;
  /** Whether to use page suffix or frame suffix */
  suffixStrategy: 'page' | 'frame';
  /** Collision handling strategy */
  collisionStrategy: 'rename' | 'replace' | 'prompt';
  /** Translation data: map of key to translated text */
  translations?: Record<string, string>;
}

/**
 * Scenario C: Frame to Existing Page (Merge Strategy)
 * Use Case: Add translated frame to existing "German Versions" page
 */
export interface ScenarioCConfig {
  /** Target page ID or name */
  targetPageId: string;
  /** Naming configuration */
  naming: NamingConfig;
  /** Position configuration */
  position: PositionConfig;
  /** Collision handling when frame name exists */
  collisionStrategy: 'auto-rename' | 'replace' | 'cancel';
  /** Whether to show visual diff before replacing */
  showVisualDiff: boolean;
  /** Translation data: map of key to translated text */
  translations?: Record<string, string>;
}

/**
 * Scenario D: Full Page Translation
 * Use Case: Translate entire page at once
 */
export interface ScenarioDConfig {
  /** Target languages */
  targetLanguages: string[];
  /** Naming configuration */
  naming: NamingConfig;
  /** Batch processing method */
  batchMethod: BatchMethod;
  /** Scope controls */
  scope: {
    includeHidden: boolean;
    includeComponentInstances: boolean;
    maintainScrollPositions: boolean;
    maintainPrototypeLinks: boolean;
  };
  /** Translation data: map of language code to translation map (key -> translated text) */
  translations?: Map<string, Record<string, string>>;
}

/**
 * Scenario E: Multi-Language Master Page (All Languages in One View)
 * Use Case: Design system documentation showing all language variants
 */
export interface ScenarioEConfig {
  /** Languages to include in matrix */
  languages: string[];
  /** Matrix layout direction */
  layoutDirection: 'horizontal' | 'vertical';
  /** Spacing between variants */
  spacing: number;
  /** Whether to add language labels */
  addLanguageLabels: boolean;
  /** Whether to wrap in auto-layout */
  useAutoLayout: boolean;
  /** Translation data: map of language code to translation map (key -> translated text) */
  translations?: Map<string, Record<string, string>>;
}

/**
 * Scenario F: Component-aware Translation
 * Use Case: Translating components without breaking instances
 */
export interface ScenarioFConfig {
  /** Strategy for handling main components */
  mainComponentStrategy: 'translate-direct' | 'create-variants' | 'skip';
  /** Whether to create new component set or add to existing */
  variantStrategy: 'new-set' | 'existing-set';
  /** Target page for new components (if creating variants) */
  targetPageId?: string;
  /** Warning level for main component translation */
  warningLevel: 'silent' | 'warn' | 'block';
  /** Translation data: map of language code to translation map (key -> translated text) */
  translations?: Record<string, string>;
}

/**
 * Scenario G: Section-based Translation (Partial Page)
 * Use Case: Only translate specific sections like footer
 */
export interface ScenarioGConfig {
  /** Frame IDs to translate */
  frameIds: string[];
  /** Naming configuration */
  naming: NamingConfig;
  /** Placement strategy */
  placement: PlacementStrategy;
  /** Whether to maintain relative positioning */
  maintainRelativePosition: boolean;
  /** Translation data: map of key to translated text */
  translations?: Record<string, string>;
}

// ============================================================================
// Translation Job and Transaction Management
// ============================================================================

/**
 * Operation types for translation jobs
 */
export type TranslationOperation =
  | 'single_frame'
  | 'page_clone'
  | 'matrix'
  | 'batch_multi_language'
  | 'component_translation';

/**
 * Translation job for transaction logging and undo support
 */
export interface TranslationJob {
  /** Unique job identifier */
  id: string;
  /** Timestamp when job was created */
  timestamp: number;
  /** Type of operation performed */
  operation: TranslationOperation;
  /** Target languages */
  languages: string[];
  /** Node IDs created during translation */
  createdNodes: string[];
  /** Page IDs created during translation */
  createdPages: string[];
  /** Original selection before translation */
  originalSelection: string;
  /** Source page ID */
  sourcePageId: string;
  /** Job status */
  status: 'pending' | 'in-progress' | 'completed' | 'failed' | 'rolled-back';
  /** Error messages if failed */
  errors?: string[];
}

/**
 * Transaction log for multi-language operations
 */
export interface TranslationTransaction {
  /** Transaction ID */
  id: string;
  /** Jobs in this transaction */
  jobs: TranslationJob[];
  /** Timestamp */
  timestamp: number;
  /** Whether transaction can be undone */
  canUndo: boolean;
  /** Undo deadline (timestamp) */
  undoDeadline: number;
}

// ============================================================================
// Validation and Error Types
// ============================================================================

/**
 * Validation severity levels
 */
export type ValidationSeverity = 'info' | 'warning' | 'error' | 'fatal';

/**
 * Validation result for a single check
 */
export interface ValidationResult {
  /** Whether validation passed */
  valid: boolean;
  /** Severity level */
  severity: ValidationSeverity;
  /** Validation message */
  message: string;
  /** Error code */
  code: string;
  /** Additional context */
  context?: Record<string, unknown>;
}

/**
 * Pre-flight checklist results
 */
export interface PreflightCheck {
  /** Check name */
  name: string;
  /** Check description */
  description: string;
  /** Validation result */
  result: ValidationResult;
  /** Whether this check blocks execution */
  blocking: boolean;
}

/**
 * Error scenarios that can occur during translation
 */
export type ErrorScenario =
  | 'page_limit_reached'
  | 'no_space_on_canvas'
  | 'font_missing'
  | 'component_detachment'
  | 'prototype_broken'
  | 'name_collision'
  | 'invalid_language_code'
  | 'text_overflow'
  | 'rate_limit'
  | 'unknown';

/**
 * Error details for translation operations
 */
export interface TranslationError {
  /** Error scenario type */
  scenario: ErrorScenario;
  /** Error message */
  message: string;
  /** Error code */
  code: string;
  /** Affected node/page IDs */
  affectedIds: string[];
  /** Recovery suggestions */
  suggestions: string[];
  /** Whether error is recoverable */
  recoverable: boolean;
}

// ============================================================================
// Multi-Language Export Types
// ============================================================================

/**
 * Language option for export UI
 */
export interface LanguageOption {
  /** ISO 639-1 language code */
  code: string;
  /** Language name in English */
  name: string;
  /** Native language name */
  nativeName: string;
  /** Language marker */
  flag: string;
  /** Whether language is selected */
  selected: boolean;
}

/**
 * Common languages supported by the plugin
 */
export const COMMON_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '[EN]', selected: false },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '[DE]', selected: false },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '[FR]', selected: false },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '[ES]', selected: false },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '[IT]', selected: false },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '[PT]', selected: false },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '[JA]', selected: false },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '[KO]', selected: false },
  { code: 'zh', name: 'Chinese', nativeName: '中文', flag: '[ZH]', selected: false },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '[RU]', selected: false },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '[AR]', selected: false },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '[NL]', selected: false },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '[PL]', selected: false },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '[TR]', selected: false },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', flag: '[SV]', selected: false },
];

/**
 * Multi-language export configuration
 */
export interface MultiLanguageExportConfig {
  /** Target languages */
  targetLanguages: string[];
  /** Placement strategy */
  placementStrategy: PlacementStrategy;
  /** Target page (for existing-page strategy) */
  targetPageId?: string;
  /** Naming configuration */
  naming: NamingConfig;
  /** Scope of translation */
  scope: TranslationScope;
  /** Whether to show preview before executing */
  showPreview: boolean;
}

/**
 * Export preview information
 */
export interface ExportPreview {
  /** Number of pages that will be created */
  pagesToCreate: number;
  /** Number of text nodes that will be translated */
  textNodesToTranslate: number;
  /** Number of frames that will be cloned */
  framesToClone: number;
  /** Estimated storage impact */
  estimatedSize: string;
  /** Warnings */
  warnings: string[];
}

// ============================================================================
// Cross-Page Reference Management
// ============================================================================

/**
 * Prototype link information
 */
export interface PrototypeLink {
  /** Source node ID */
  sourceId: string;
  /** Target node ID */
  targetId: string;
  /** Link type */
  type: 'intra-page' | 'inter-page';
  /** Whether link will be preserved */
  willBePreserved: boolean;
  /** Warning if link will break */
  warning?: string;
}

/**
 * Component instance information
 */
export interface ComponentInstanceInfo {
  /** Instance node ID */
  instanceId: string;
  /** Main component ID */
  mainComponentId: string;
  /** Whether main component is being translated */
  mainBeingTranslated: boolean;
  /** Strategy for handling */
  strategy: 'keep-linked' | 'make-local' | 'detach';
}

/**
 * Cross-page reference analysis
 */
export interface CrossPageReferenceAnalysis {
  /** Prototype links that may be affected */
  prototypeLinks: PrototypeLink[];
  /** Component instances that may be affected */
  componentInstances: ComponentInstanceInfo[];
  /** Style references */
  styleReferences: string[];
  /** Variable references */
  variableReferences: string[];
  /** Overall risk level */
  riskLevel: 'low' | 'medium' | 'high';
}

// ============================================================================
// Canvas Editor Enhancement Types
// ============================================================================

/**
 * Multi-column editor state
 */
export interface MultiColumnEditorState {
  /** Source language entries */
  sourceEntries: StringEntry[];
  /** Draft translations by language code */
  draftTranslations: Map<string, Map<string, string>>; // language -> (key -> translation)
  /** Currently selected language column */
  activeColumn: string;
  /** Column visibility */
  visibleColumns: string[];
}

/**
 * Column definition for canvas editor
 */
export interface LanguageColumn {
  /** Language code */
  languageCode: string;
  /** Column header */
  header: string;
  /** Column width */
  width: number;
  /** Whether column is editable */
  editable: boolean;
  /** Whether column is visible */
  visible: boolean;
}

// ============================================================================
// Utility Types
// ============================================================================

/**
 * Progress information for batch operations
 */
export interface TranslationProgress {
  /** Current operation */
  currentOperation: string;
  /** Current language being processed */
  currentLanguage?: string;
  /** Progress percentage (0-100) */
  percentage: number;
  /** Items processed */
  processed: number;
  /** Total items */
  total: number;
  /** Estimated time remaining (seconds) */
  estimatedTimeRemaining?: number;
}

/**
 * Result of a translation operation
 */
export interface TranslationResult {
  /** Whether operation succeeded */
  success: boolean;
  /** Job ID */
  jobId: string;
  /** Created page IDs */
  createdPages: string[];
  /** Created node IDs */
  createdNodes: string[];
  /** Errors encountered */
  errors: TranslationError[];
  /** Warnings */
  warnings: string[];
  /** Validation results */
  validations: ValidationResult[];
}

/**
 * Frame analysis result for translation planning
 */
export interface FrameAnalysis {
  /** Frame ID */
  frameId: string;
  /** Frame name */
  frameName: string;
  /** Number of text nodes */
  textNodeCount: number;
  /** Whether frame has auto-layout */
  hasAutoLayout: boolean;
  /** Auto-layout direction (if applicable) */
  layoutDirection?: 'HORIZONTAL' | 'VERTICAL';
  /** Child frame IDs */
  childFrames: string[];
  /** Estimated translation complexity */
  complexity: 'low' | 'medium' | 'high';
}
