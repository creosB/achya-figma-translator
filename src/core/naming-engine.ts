// Naming Convention Engine
// Handles all naming logic for translated frames, pages, and components

import { NamingConfig, LanguageCasing, DEFAULT_NAMING_CONFIG } from '../types/translation';

/**
 * Generate a language identifier based on configuration
 */
export function generateLanguageIdentifier(languageCode: string, config: NamingConfig): string {
  let identifier: string;

  // Apply language format
  switch (config.languageFormat) {
    case 'name':
      identifier = getLanguageName(languageCode);
      break;
    case 'flag':
      identifier = getLanguageFlag(languageCode);
      break;
    case 'code':
    default:
      identifier = languageCode;
      break;
  }

  // Apply casing
  switch (config.casing) {
    case 'lower':
      identifier = identifier.toLowerCase();
      break;
    case 'title':
      identifier = toTitleCase(identifier);
      break;
    case 'upper':
    default:
      identifier = identifier.toUpperCase();
      break;
  }

  return identifier;
}

/**
 * Build a name with language identifier based on pattern
 */
export function buildNameWithLanguage(
  originalName: string,
  languageCode: string,
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): string {
  const identifier = generateLanguageIdentifier(languageCode, config);
  const separator = config.separator;

  switch (config.pattern) {
    case 'prefix':
      return `${identifier}${separator}${originalName}`;
    case 'replace':
      return identifier;
    case 'suffix':
    default:
      return `${originalName}${separator}${identifier}`;
  }
}

/**
 * Resolve name collision by appending a number
 */
export function resolveNameCollision(
  baseName: string,
  existingNames: string[],
  maxAttempts: number = 99
): string {
  if (!existingNames.includes(baseName)) {
    return baseName;
  }

  for (let i = 1; i <= maxAttempts; i++) {
    const candidate = `${baseName}-${i}`;
    if (!existingNames.includes(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Unable to resolve name collision for "${baseName}" after ${maxAttempts} attempts`
  );
}

/**
 * Generate a unique name with collision handling
 */
export function generateUniqueName(
  originalName: string,
  languageCode: string,
  existingNames: string[],
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): string {
  const nameWithLanguage = buildNameWithLanguage(originalName, languageCode, config);

  if (!config.appendNumberIfExists) {
    return nameWithLanguage;
  }

  return resolveNameCollision(nameWithLanguage, existingNames);
}

/**
 * Parse a name to extract language code if present
 */
export function parseLanguageFromName(
  name: string,
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): { baseName: string; languageCode?: string } | null {
  const separator = escapeRegex(config.separator);

  switch (config.pattern) {
    case 'prefix': {
      const prefixRegex = new RegExp(`^(.+?)${separator}(.+)$`);
      const match = name.match(prefixRegex);
      if (match) {
        const [, langPart, baseName] = match;
        const languageCode = findLanguageCode(langPart, config.casing);
        if (languageCode) {
          return { baseName, languageCode };
        }
      }
      break;
    }
    case 'suffix': {
      const suffixRegex = new RegExp(`^(.+?)${separator}(.+?)(?:-\\d+)?$`);
      const match = name.match(suffixRegex);
      if (match) {
        const [, baseName, langPart] = match;
        const languageCode = findLanguageCode(langPart, config.casing);
        if (languageCode) {
          return { baseName, languageCode };
        }
      }
      break;
    }
    case 'replace': {
      // Name is just the language identifier
      const languageCode = findLanguageCode(name, config.casing);
      if (languageCode) {
        return { baseName: '', languageCode };
      }
      break;
    }
  }

  return null;
}

/**
 * Generate page name for translated content
 */
export function generatePageName(
  originalPageName: string,
  languageCode: string,
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): string {
  return buildNameWithLanguage(originalPageName, languageCode, config);
}

/**
 * Generate frame name for translated content
 */
export function generateFrameName(
  originalFrameName: string,
  languageCode: string,
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): string {
  return buildNameWithLanguage(originalFrameName, languageCode, config);
}

/**
 * Generate component name for translated content
 */
export function generateComponentName(
  originalComponentName: string,
  languageCode: string,
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): string {
  // For components, we might want to use a different separator
  const componentConfig: NamingConfig = {
    ...config,
    separator: '/', // Use / for component path notation
  };
  return buildNameWithLanguage(originalComponentName, languageCode, componentConfig);
}

/**
 * Validate a language code
 */
export function validateLanguageCode(code: string): boolean {
  // ISO 639-1 codes are 2 letters
  const iso6391Regex = /^[a-zA-Z]{2}$/;
  return iso6391Regex.test(code);
}

/**
 * Get normalized language code (lowercase)
 */
export function normalizeLanguageCode(code: string): string {
  return code.toLowerCase().trim();
}

/**
 * Get all existing names on a page
 */
export function getExistingNamesOnPage(page: PageNode): string[] {
  const names: string[] = [];

  function traverse(node: SceneNode): void {
    names.push(node.name);
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child as SceneNode);
      }
    }
  }

  for (const node of page.children) {
    traverse(node);
  }

  return names;
}

/**
 * Get all existing page names in the document
 */
export function getExistingPageNames(): string[] {
  return figma.root.children
    .filter((node): node is PageNode => node.type === 'PAGE')
    .map(page => page.name);
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Convert string to title case
 */
function toTitleCase(str: string): string {
  return str.replace(/\w\S*/g, txt => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
}

/**
 * Escape special regex characters
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Get language name from code
 */
function getLanguageName(code: string): string {
  const languageNames: Record<string, string> = {
    en: 'English',
    de: 'German',
    fr: 'French',
    es: 'Spanish',
    it: 'Italian',
    pt: 'Portuguese',
    ja: 'Japanese',
    ko: 'Korean',
    zh: 'Chinese',
    ru: 'Russian',
    ar: 'Arabic',
    nl: 'Dutch',
    pl: 'Polish',
    tr: 'Turkish',
    sv: 'Swedish',
  };
  return languageNames[code.toLowerCase()] || code;
}

/**
 * Get language marker from code
 */
function getLanguageFlag(code: string): string {
  return `[${code.toUpperCase()}]`;
}

/**
 * Find language code from identifier string
 */
function findLanguageCode(identifier: string, casing: LanguageCasing): string | undefined {
  const normalized =
    casing === 'upper'
      ? identifier.toUpperCase()
      : casing === 'lower'
        ? identifier.toLowerCase()
        : identifier.toLowerCase();

  const codeMap: Record<string, string> = {
    // Codes
    en: 'en',
    de: 'de',
    fr: 'fr',
    es: 'es',
    it: 'it',
    pt: 'pt',
    ja: 'ja',
    ko: 'ko',
    zh: 'zh',
    ru: 'ru',
    ar: 'ar',
    nl: 'nl',
    pl: 'pl',
    tr: 'tr',
    sv: 'sv',
    // Names
    english: 'en',
    german: 'de',
    french: 'fr',
    spanish: 'es',
    italian: 'it',
    portuguese: 'pt',
    japanese: 'ja',
    korean: 'ko',
    chinese: 'zh',
    russian: 'ru',
    arabic: 'ar',
    dutch: 'nl',
    polish: 'pl',
    turkish: 'tr',
    swedish: 'sv',
  };

  return codeMap[normalized];
}

/**
 * Preview naming results for multiple languages
 */
export function previewNaming(
  originalName: string,
  languageCodes: string[],
  config: NamingConfig = DEFAULT_NAMING_CONFIG
): Array<{ languageCode: string; preview: string }> {
  return languageCodes.map(code => ({
    languageCode: code,
    preview: buildNameWithLanguage(originalName, code, config),
  }));
}

/**
 * Create naming configuration from partial config
 */
export function createNamingConfig(partial: Partial<NamingConfig> = {}): NamingConfig {
  return {
    ...DEFAULT_NAMING_CONFIG,
    ...partial,
  };
}
