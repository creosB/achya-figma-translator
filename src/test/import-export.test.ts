import { parseTxtContent, validateTxtImport } from '../importers/txt-parser';
import type { TranslationBundle } from '../types';
import { exportToDoc } from '../doc/exporter';
import { parseDocContent, validateImport } from '../doc/importer';

describe('Import/Export Functionality Tests', () => {
  // Helper to create a mock bundle
  function createMockBundle(): TranslationBundle {
    return {
      version: 1,
      docFormatVersion: 1,
      sourceLanguage: 'en',
      fileKey: 'test-file',
      generatedAt: new Date().toISOString(),
      entries: [
        {
          key: 'free_123456',
          nodeId: '4:3407',
          text: 'Free',
          pageName: 'Home',
          path: ['Page', 'Frame'],
          status: 'translate',
          occurrences: 1,
        },
        {
          key: 'welcome_123457',
          nodeId: '4:3408',
          text: 'Welcome, {{userName}}!',
          pageName: 'Home',
          path: ['Page'],
          status: 'translate',
          occurrences: 1,
        },
        {
          key: 'save_123458',
          nodeId: '4:3409',
          text: 'Save Changes',
          pageName: 'Settings',
          path: ['Page', 'Modal'],
          status: 'translate',
          occurrences: 1,
        },
        {
          key: 'settings_123459',
          nodeId: '4:3410',
          text: 'Settings',
          pageName: 'Home',
          path: ['Page', 'Nav'],
          status: 'dont_translate',
          occurrences: 1,
        },
      ],
      metadata: {
        totalCount: 4,
        translateCount: 3,
        dontTranslateCount: 1,
        needsReviewCount: 0,
        scanScope: 'currentPage',
      },
    };
  }

  describe('TXT Export Format', () => {
    it('should generate proper header comment', () => {
      const bundle = createMockBundle();
      const exportContent = generateTxtExport(bundle);

      expect(exportContent).toContain('# Format: "KEY" = "TEXT"');
      expect(exportContent).toContain('# Figma Translations');
    });

    it('should export entries in quoted format', () => {
      const bundle = createMockBundle();
      const exportContent = generateTxtExport(bundle);

      expect(exportContent).toContain('"free_123456" = "Free"');
      expect(exportContent).toContain('"welcome_123457" = "Welcome, {{userName}}!"');
      expect(exportContent).toContain('"save_123458" = "Save Changes"');
    });

    it('should skip dont_translate entries', () => {
      const bundle = createMockBundle();
      const exportContent = generateTxtExport(bundle);

      expect(exportContent).not.toContain('settings_123459');
    });

    it('should escape quotes in text', () => {
      const bundle = createMockBundle();
      bundle.entries[0].text = 'File "name.txt" not found';

      const exportContent = generateTxtExport(bundle);
      expect(exportContent).toContain('"free_123456" = "File ""name.txt"" not found"');
    });
  });

  describe('TXT Import Parsing', () => {
    it('should parse basic key-value pairs', () => {
      const input = '"free_123456" = "Gratis"';
      const result = parseTxtContent(input);

      expect(result.entries).toHaveLength(1);
      expect(result.entries[0].key).toBe('free_123456');
      expect(result.entries[0].value).toBe('Gratis');
      expect(result.errors).toHaveLength(0);
    });

    it('should parse multiple entries', () => {
      const input = `
        "free_123456" = "Gratis"
        "welcome_123457" = "¡Bienvenido, {{userName}}!"
        "save_123458" = "Guardar cambios"
      `;

      const result = parseTxtContent(input);
      expect(result.entries).toHaveLength(3);
    });

    it('should unescape quotes in values', () => {
      const input = '"error_123" = "File ""name.txt"" not found"';
      const result = parseTxtContent(input);

      expect(result.entries[0].value).toBe('File "name.txt" not found');
    });

    it('should skip comments and empty lines', () => {
      const input = `
        # This is a comment
        "key1" = "value1"
        
        "key2" = "value2"
        # Another comment
      `;

      const result = parseTxtContent(input);
      expect(result.entries).toHaveLength(2);
    });

    it('should report format errors', () => {
      const input = 'invalid format without quotes';
      const result = parseTxtContent(input);

      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should handle multiline values', () => {
      const input = `
        "multiline_123" = "Line 1\\nLine 2"
      `;

      const result = parseTxtContent(input);
      expect(result.entries[0].value).toBe('Line 1\nLine 2');
    });
  });

  describe('TXT Import Validation', () => {
    it('should match existing keys', () => {
      const bundle = createMockBundle();
      const parsed = {
        entries: [
          { key: 'free_123456', value: 'Gratis', lineNumber: 1 },
          { key: 'welcome_123457', value: 'Bienvenido', lineNumber: 2 },
        ],
        errors: [],
        warnings: [],
      };

      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      expect(validation.matched).toBe(2);
      expect(validation.unmatched).toBe(0);
    });

    it('should detect unmatched keys', () => {
      const bundle = createMockBundle();
      const parsed = {
        entries: [
          { key: 'free_123456', value: 'Gratis', lineNumber: 1 },
          { key: 'unknown_key', value: 'Valor', lineNumber: 2 },
        ],
        errors: [],
        warnings: [],
      };

      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      expect(validation.matched).toBe(1);
      expect(validation.unmatched).toBe(1);
    });

    it('should detect empty translations', () => {
      const bundle = createMockBundle();
      const parsed = {
        entries: [
          { key: 'free_123456', value: 'Gratis', lineNumber: 1 },
          { key: 'welcome_123457', value: '', lineNumber: 2 },
        ],
        errors: [],
        warnings: [],
      };

      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      expect(validation.empty).toBe(1);
    });

    it('should mark entries for apply', () => {
      const bundle = createMockBundle();
      const parsed = {
        entries: [
          { key: 'free_123456', value: 'Gratis', lineNumber: 1 },
          { key: 'unknown_key', value: 'Valor', lineNumber: 2 },
        ],
        errors: [],
        warnings: [],
      };

      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      const applyReadyEntries = validation.entries.filter(e => e.matched && !e.error);
      expect(applyReadyEntries).toHaveLength(1);
      expect(applyReadyEntries[0].key).toBe('free_123456');
    });
  });

  describe('Entry Building for Apply', () => {
    it('should build entries with correct nodeIds', () => {
      const bundle = createMockBundle();
      const parsed = {
        entries: [
          { key: 'free_123456', value: 'Gratis', lineNumber: 1 },
          { key: 'welcome_123457', value: 'Bienvenido', lineNumber: 2 },
        ],
        errors: [],
        warnings: [],
      };

      // Simulate handleImportTxt logic
      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      const entries: Array<{ key: string; nodeId: string; target: string }> = [];

      for (const result of validation.entries) {
        if (result.matched && result.value && result.value.trim()) {
          const originalEntry = bundle.entries.find(e => e.key === result.key);
          if (originalEntry) {
            entries.push({
              key: result.key,
              nodeId: originalEntry.nodeId,
              target: result.value,
            });
          }
        }
      }

      expect(entries).toHaveLength(2);
      expect(entries[0].nodeId).toBe('4:3407');
      expect(entries[0].target).toBe('Gratis');
      expect(entries[1].nodeId).toBe('4:3408');
      expect(entries[1].target).toBe('Bienvenido');
    });

    it('should skip entries with empty values', () => {
      const bundle = createMockBundle();
      const parsed = {
        entries: [
          { key: 'free_123456', value: 'Gratis', lineNumber: 1 },
          { key: 'welcome_123457', value: '', lineNumber: 2 },
        ],
        errors: [],
        warnings: [],
      };

      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      const entries: Array<{ key: string; nodeId: string; target: string }> = [];

      for (const result of validation.entries) {
        if (result.matched && result.value && result.value.trim()) {
          const originalEntry = bundle.entries.find(e => e.key === result.key);
          if (originalEntry) {
            entries.push({
              key: result.key,
              nodeId: originalEntry.nodeId,
              target: result.value,
            });
          }
        }
      }

      expect(entries).toHaveLength(1);
      expect(entries[0].key).toBe('free_123456');
    });
  });

  describe('Doc Format Export/Import', () => {
    it('should export to Doc format', () => {
      const bundle = createMockBundle();
      const options = {
        targetLanguage: 'es',
        includeNeedsReview: true,
        excludeDontTranslate: true,
        includeContext: true,
      };

      const doc = exportToDoc(bundle, options);

      expect(doc).toContain('DOC_FORMAT_VERSION: 1');
      expect(doc).toContain('SOURCE_LANGUAGE: en');
      expect(doc).toContain('TARGET_LANGUAGE: es');
      expect(doc).toContain('@@BEGIN key=free_123456');
      expect(doc).toContain('NODE_ID: 4:3407');
      expect(doc).toContain('SOURCE: Free');
      expect(doc).toContain('TARGET:');
    });

    it('should parse Doc format', () => {
      const docContent = `
        DOC_FORMAT_VERSION: 1
        SOURCE_LANGUAGE: en
        TARGET_LANGUAGE: es
        
        @@BEGIN key=free_123456
        NODE_ID: 4:3407
        PAGE: Home
        PATH: Page / Frame
        STATUS: translate
        SOURCE: Free
        TARGET: Gratis
        @@END
      `;

      const parsed = parseDocContent(docContent);

      expect(parsed.metadata.formatVersion).toBe(1);
      expect(parsed.entries).toHaveLength(1);
      expect(parsed.entries[0].key).toBe('free_123456');
      expect(parsed.entries[0].nodeId).toBe('4:3407');
      expect(parsed.entries[0].target).toBe('Gratis');
    });

    it('should validate Doc import with placeholders', () => {
      const docContent = `
        @@BEGIN key=welcome_123
        NODE_ID: 4:3408
        SOURCE: Welcome, {{userName}}!
        TARGET: ¡Bienvenido, {{userName}}!
        PLACEHOLDERS: {{userName}}
        @@END
      `;

      const parsed = parseDocContent(docContent);
      const validation = validateImport(parsed, { allowPlaceholderViolations: false });

      expect(validation.imported).toBe(1);
      expect(validation.placeholderViolations).toBe(0);
    });

    it('should detect missing placeholders in Doc', () => {
      const docContent = `
        @@BEGIN key=welcome_123
        NODE_ID: 4:3408
        SOURCE: Welcome, {{userName}}!
        TARGET: ¡Bienvenido!
        PLACEHOLDERS: {{userName}}
        @@END
      `;

      const parsed = parseDocContent(docContent);
      const validation = validateImport(parsed, { allowPlaceholderViolations: false });

      expect(validation.placeholderViolations).toBe(1);
      expect(validation.imported).toBe(0);
    });
  });

  describe('Round-trip Integrity', () => {
    it('should maintain key consistency through export-import cycle', () => {
      const bundle = createMockBundle();

      // Export
      const exportContent = generateTxtExport(bundle);

      // Simulate translation
      const translatedContent = exportContent
        .replace('"Free"', '"Gratis"')
        .replace('"Welcome, {{userName}}!"', '"¡Bienvenido, {{userName}}!"')
        .replace('"Save Changes"', '"Guardar cambios"');

      // Import
      const parsed = parseTxtContent(translatedContent);

      // Validate
      const existingKeys = new Set(bundle.entries.map(e => e.key));
      const validation = validateTxtImport(parsed, existingKeys);

      // Build entries
      const entries: Array<{ key: string; nodeId: string; target: string }> = [];
      for (const result of validation.entries) {
        if (result.matched && result.value && result.value.trim()) {
          const originalEntry = bundle.entries.find(e => e.key === result.key);
          if (originalEntry) {
            entries.push({
              key: result.key,
              nodeId: originalEntry.nodeId,
              target: result.value,
            });
          }
        }
      }

      // Verify
      expect(entries).toHaveLength(3);
      expect(entries[0].key).toBe('free_123456');
      expect(entries[0].nodeId).toBe('4:3407');
      expect(entries[0].target).toBe('Gratis');
    });
  });

  describe('Edge Cases', () => {
    it('should handle special characters in text', () => {
      const input = '"special_123" = "Text with <b>bold</b> and symbols [ok]"';
      const result = parseTxtContent(input);

      expect(result.entries[0].value).toBe('Text with <b>bold</b> and symbols [ok]');
    });

    it('should handle very long text', () => {
      const longText = 'A'.repeat(1000);
      const input = `"long_123" = "${longText}"`;
      const result = parseTxtContent(input);

      expect(result.entries[0].value).toBe(longText);
    });

    it('should handle empty bundle', () => {
      const emptyBundle: TranslationBundle = {
        version: 1,
        sourceLanguage: 'en',
        generatedAt: new Date().toISOString(),
        entries: [],
        metadata: {
          totalCount: 0,
          translateCount: 0,
          dontTranslateCount: 0,
          needsReviewCount: 0,
          scanScope: 'currentPage',
        },
      };

      const exportContent = generateTxtExport(emptyBundle);
      const parsed = parseTxtContent(exportContent);

      expect(parsed.entries).toHaveLength(0);
    });

    it('should handle whitespace-only values', () => {
      const input = '"whitespace_123" = "   "';
      const result = parseTxtContent(input);

      expect(result.entries[0].value).toBe('   ');
    });
  });
});

// Helper function for TXT export
function generateTxtExport(bundle: TranslationBundle): string {
  let content = '# Figma Translations\n';
  content += '# Format: "KEY" = "TEXT"\n\n';

  for (const entry of bundle.entries) {
    if (entry.status === 'dont_translate') continue;

    const escapedText = entry.text.replace(/"/g, '""');
    content += `"${entry.key}" = "${escapedText}"\n`;
  }

  return content;
}
