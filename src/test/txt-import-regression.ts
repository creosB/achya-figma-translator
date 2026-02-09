import assert from 'node:assert/strict';
import { buildTxtExportContent, handleExportTxt } from '../export/txt-exporter';
import { parseTxtContent, validateTxtImport } from '../import/txt-parser';
import type { TranslationBundle } from '../types';

type TestCase = {
  name: string;
  run: () => void;
};

function runTests(tests: TestCase[]): void {
  let passed = 0;
  for (const test of tests) {
    try {
      test.run();
      passed += 1;
      // eslint-disable-next-line no-console
      console.log(`PASS ${test.name}`);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(`FAIL ${test.name}`);
      throw error;
    }
  }
  // eslint-disable-next-line no-console
  console.log(`\n${passed}/${tests.length} tests passed`);
}

function createBundle(overrides?: Partial<TranslationBundle>): TranslationBundle {
  const base: TranslationBundle = {
    version: 1,
    sourceLanguage: 'en',
    generatedAt: '2026-02-08T00:00:00.000Z',
    entries: [
      {
        key: 'save_1001',
        nodeId: '1:10',
        sourceText: 'Save',
        translations: {},
        pageName: 'Page 1',
        path: ['Frame 1'],
        status: 'translate',
        occurrences: 1,
      },
      {
        key: 'cancel_1002',
        nodeId: '1:11',
        sourceText: 'Cancel',
        translations: {},
        pageName: 'Page 1',
        path: ['Frame 1'],
        status: 'translate',
        occurrences: 1,
      },
    ],
    metadata: {
      totalCount: 2,
      translateCount: 2,
      dontTranslateCount: 0,
      needsReviewCount: 0,
      scanScope: 'currentPage',
    },
  };

  return {
    ...base,
    ...overrides,
    entries: overrides?.entries ?? base.entries,
    metadata: overrides?.metadata ?? base.metadata,
  };
}

function withMockFigma(callback: (messages: Array<Record<string, unknown>>) => void): void {
  const globalRecord = globalThis as unknown as Record<string, unknown>;
  const originalFigma = globalRecord.figma;
  const messages: Array<Record<string, unknown>> = [];
  globalRecord.figma = {
    ui: {
      postMessage: (payload: Record<string, unknown>) => {
        messages.push(payload);
      },
    },
  };

  try {
    callback(messages);
  } finally {
    if (typeof originalFigma === 'undefined') {
      delete globalRecord.figma;
    } else {
      globalRecord.figma = originalFigma;
    }
  }
}

const tests: TestCase[] = [
  {
    name: 'exports SOURCE + selected language columns for empty bundles',
    run: () => {
      const bundle = createBundle();
      const txt = buildTxtExportContent(bundle, { targetLanguages: ['de', 'fr'] });

      assert.match(txt, /# Languages: SOURCE \| DE \| FR\n/);
      assert.match(txt, /"save_1001" = "Save" \| "" \| ""/);
      assert.match(txt, /"cancel_1002" = "Cancel" \| "" \| ""/);
    },
  },
  {
    name: 'deduplicates and normalizes configured language columns',
    run: () => {
      const bundle = createBundle();
      const txt = buildTxtExportContent(bundle, {
        targetLanguages: ['fr', 'DE', 'de', 'FR', 'pt-br'],
      });

      assert.match(txt, /# Languages: SOURCE \| DE \| FR \| PT-BR\n/);
    },
  },
  {
    name: 'merges existing translation columns with configured language columns',
    run: () => {
      const bundle = createBundle({
        entries: [
          {
            ...createBundle().entries[0],
            translations: {
              JA: '保存',
            },
          },
          createBundle().entries[1],
        ],
      });
      const txt = buildTxtExportContent(bundle, { targetLanguages: ['de'] });

      assert.match(txt, /# Languages: SOURCE \| DE \| JA\n/);
      assert.match(txt, /"save_1001" = "Save" \| "" \| "保存"/);
    },
  },
  {
    name: 'escapes long multiline values for one-line TXT stability',
    run: () => {
      const complex = 'Line 1\nLine 2\tTabbed "quoted" \\ slash | pipe = equals';
      const bundle = createBundle({
        entries: [
          {
            ...createBundle().entries[0],
            sourceText: complex,
          },
          createBundle().entries[1],
        ],
      });

      const txt = buildTxtExportContent(bundle, { targetLanguages: ['DE'] });
      assert.match(txt, /Line 1\\nLine 2\\tTabbed ""quoted"" \\\\ slash \| pipe = equals/);
    },
  },
  {
    name: 'round-trips escaped multiline text without parse errors',
    run: () => {
      const complex = 'Hero line\nSub line with "quote" and \\ slash';
      const bundle = createBundle({
        entries: [
          {
            ...createBundle().entries[0],
            sourceText: complex,
          },
          createBundle().entries[1],
        ],
      });
      const txt = buildTxtExportContent(bundle, { targetLanguages: ['DE'] });
      const parsed = parseTxtContent(txt);

      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries.length, 2);
      assert.equal(parsed.entries[0].source, complex);
    },
  },
  {
    name: 'parses pipe and equals characters inside quoted values',
    run: () => {
      const input = '"formula_001" = "A | B = C"';
      const parsed = parseTxtContent(input);

      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries.length, 1);
      assert.equal(parsed.entries[0].translations.IMPORTED, 'A | B = C');
    },
  },
  {
    name: 'parses escaped quotes in value',
    run: () => {
      const input = '"quote_001" = "He said ""hello"""';
      const parsed = parseTxtContent(input);

      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries[0].translations.IMPORTED, 'He said "hello"');
    },
  },
  {
    name: 'parses multiline quoted values when users paste long text blocks',
    run: () => {
      const input = [
        '# Languages: SOURCE | DE',
        '"hero_001" = "Line one',
        'Line two" | "Zeile eins',
        'Zeile zwei"',
      ].join('\n');
      const parsed = parseTxtContent(input);

      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries.length, 1);
      assert.equal(parsed.entries[0].source, 'Line one\nLine two');
      assert.equal(parsed.entries[0].translations.DE, 'Zeile eins\nZeile zwei');
    },
  },
  {
    name: 'handles UTF-8 BOM and SOURCE-only language headers',
    run: () => {
      const input = '\uFEFF# Languages: SOURCE |\n"free_123456" = "Gratis"';
      const parsed = parseTxtContent(input);

      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries.length, 1);
      assert.equal(parsed.entries[0].translations.IMPORTED, 'Gratis');
    },
  },
  {
    name: 'maps no-header multi-column files to SOURCE + generic LANG columns',
    run: () => {
      const input = '"cta_100" = "Upgrade now" | "Jetzt upgraden" | "Passez a niveau"';
      const parsed = parseTxtContent(input);

      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries.length, 1);
      assert.equal(parsed.entries[0].source, 'Upgrade now');
      assert.equal(parsed.entries[0].translations.LANG1, 'Jetzt upgraden');
      assert.equal(parsed.entries[0].translations.LANG2, 'Passez a niveau');
    },
  },
  {
    name: 'validation counts matched, unmatched, and empty using non-empty translations only',
    run: () => {
      const parsed = parseTxtContent(
        [
          '# Languages: SOURCE | DE | FR',
          '"save_1001" = "Save" | "Speichern" | ""',
          '"cancel_1002" = "Cancel" | "" | ""',
          '"unknown_9999" = "Unknown" | "Unbekannt" | "Inconnu"',
        ].join('\n')
      );
      const validation = validateTxtImport(parsed, new Set(['save_1001', 'cancel_1002']));

      assert.equal(validation.matched, 1);
      assert.equal(validation.unmatched, 1);
      assert.equal(validation.empty, 1);
      assert.deepEqual(validation.entries[0].translations, { DE: 'Speichern' });
      assert.deepEqual(validation.entries[1].translations, {});
    },
  },
  {
    name: 'round-trip validates all keys after simulated DE+FR translation pass',
    run: () => {
      const bundle = createBundle();
      const template = buildTxtExportContent(bundle, { targetLanguages: ['DE', 'FR'] });
      const translated = template
        .replace(
          '"save_1001" = "Save" | "" | ""',
          '"save_1001" = "Save" | "Speichern" | "Enregistrer"'
        )
        .replace(
          '"cancel_1002" = "Cancel" | "" | ""',
          '"cancel_1002" = "Cancel" | "Abbrechen" | "Annuler"'
        );

      const parsed = parseTxtContent(translated);
      const validation = validateTxtImport(parsed, new Set(bundle.entries.map(entry => entry.key)));

      assert.equal(parsed.errors.length, 0);
      assert.equal(validation.matched, 2);
      assert.equal(validation.unmatched, 0);
      assert.equal(validation.empty, 0);
      assert.deepEqual(validation.entries[0].translations, {
        DE: 'Speichern',
        FR: 'Enregistrer',
      });
    },
  },
  {
    name: 'handleExportTxt posts exportReady payload through figma.ui.postMessage',
    run: () => {
      withMockFigma(messages => {
        const bundle = createBundle();
        handleExportTxt(bundle, { targetLanguages: ['DE'] });

        assert.equal(messages.length, 1);
        const payload = messages[0];
        assert.equal(payload.type, 'exportReady');
        assert.equal(payload.format, 'txt');
        assert.equal(payload.filename, 'translations_en.txt');
        assert.match(String(payload.data), /# Languages: SOURCE \| DE\n/);
      });
    },
  },
];

runTests(tests);
