import assert from 'node:assert/strict';
import { buildTxtExportContent } from '../export/txt-exporter';
import { handleImportTxt } from '../import/txt-importer';
import type { TranslationBundle } from '../types';

type TestCase = {
  name: string;
  run: () => Promise<void> | void;
};

type TxtParsedMessage = {
  type: 'txtParsed';
  validation: {
    success: boolean;
    matched: number;
    unmatched: number;
    empty: number;
    inferredFromSource?: number;
    inferredFromSwappedKeySource?: number;
    recoveredFromKeySourceMatch?: number;
    errors: string[];
    warnings?: string[];
  };
  entries: Array<{
    key: string;
    nodeId: string;
    translations: Record<string, string>;
  }>;
};

async function runTests(tests: TestCase[]): Promise<void> {
  let passed = 0;
  for (const test of tests) {
    try {
      await test.run();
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

function createBundle(): TranslationBundle {
  return {
    version: 1,
    sourceLanguage: 'en',
    generatedAt: '2026-02-08T00:00:00.000Z',
    entries: [
      {
        key: 'hero_title_1001',
        nodeId: '10:1',
        sourceText: 'Build better products',
        translations: {},
        pageName: 'Landing',
        path: ['Hero', 'Title'],
        status: 'translate',
        occurrences: 1,
      },
      {
        key: 'hero_subtitle_1002',
        nodeId: '10:2',
        sourceText: 'Ship updates with confidence',
        translations: {},
        pageName: 'Landing',
        path: ['Hero', 'Subtitle'],
        status: 'translate',
        occurrences: 1,
      },
      {
        key: 'cta_primary_1003',
        nodeId: '10:3',
        sourceText: 'Start free trial',
        translations: {},
        pageName: 'Landing',
        path: ['Hero', 'CTA'],
        status: 'translate',
        occurrences: 1,
      },
    ],
    metadata: {
      totalCount: 3,
      translateCount: 3,
      dontTranslateCount: 0,
      needsReviewCount: 0,
      scanScope: 'currentPage',
    },
  };
}

async function runImport(txtContent: string, bundle: TranslationBundle): Promise<TxtParsedMessage> {
  const globalRecord = globalThis as unknown as Record<string, unknown>;
  const originalFigma = globalRecord.figma;
  const posted: Array<Record<string, unknown>> = [];

  globalRecord.figma = {
    ui: {
      postMessage: (payload: Record<string, unknown>) => {
        posted.push(payload);
      },
    },
  };

  try {
    await handleImportTxt(txtContent, bundle);
  } finally {
    if (typeof originalFigma === 'undefined') {
      delete globalRecord.figma;
    } else {
      globalRecord.figma = originalFigma;
    }
  }

  const parsedMsg = posted.find(payload => payload.type === 'txtParsed') as
    | TxtParsedMessage
    | undefined;
  assert.ok(parsedMsg, 'Expected txtParsed message from importer');
  return parsedMsg;
}

const tests: TestCase[] = [
  {
    name: 'export->import single-language with minimal edits has zero parse errors',
    run: async () => {
      const bundle = createBundle();
      const exported = buildTxtExportContent(bundle, { targetLanguages: ['DE'] });
      const translated = exported.replace(
        '"hero_title_1001" = "Build better products" | ""',
        '"hero_title_1001" = "Build better products" | "Bessere Produkte entwickeln"'
      );

      const result = await runImport(translated, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.matched, 1);
      assert.equal(result.validation.empty, 2);
      assert.equal(result.entries.length, 1);
      assert.deepEqual(result.entries[0].translations, {
        DE: 'Bessere Produkte entwickeln',
      });
    },
  },
  {
    name: 'single-language import infers translation from SOURCE edits when target column is empty',
    run: async () => {
      const bundle = createBundle();
      const exported = buildTxtExportContent(bundle, { targetLanguages: ['EN'] });
      const translated = exported.replace(
        '"hero_title_1001" = "Build better products" | ""',
        '"hero_title_1001" = "bedava" | ""'
      );

      const result = await runImport(translated, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.matched, 1);
      assert.equal(result.validation.inferredFromSource, 1);
      assert.equal(result.entries.length, 1);
      assert.deepEqual(result.entries[0].translations, {
        EN: 'bedava',
      });
    },
  },
  {
    name: 'export->import single-language unchanged template reports no parse errors',
    run: async () => {
      const bundle = createBundle();
      const exported = buildTxtExportContent(bundle, { targetLanguages: ['DE'] });
      const result = await runImport(exported, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.matched, 0);
      assert.equal(result.validation.empty, bundle.entries.length);
      assert.equal(result.entries.length, 0);
    },
  },
  {
    name: 'export->import multi-language applies DE and FR columns',
    run: async () => {
      const bundle = createBundle();
      const exported = buildTxtExportContent(bundle, { targetLanguages: ['DE', 'FR'] });
      const translated = exported
        .replace(
          '"hero_title_1001" = "Build better products" | "" | ""',
          '"hero_title_1001" = "Build better products" | "Bessere Produkte entwickeln" | "Construire de meilleurs produits"'
        )
        .replace(
          '"cta_primary_1003" = "Start free trial" | "" | ""',
          '"cta_primary_1003" = "Start free trial" | "Kostenlos testen" | "Essai gratuit"'
        );

      const result = await runImport(translated, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.matched, 2);
      assert.equal(result.validation.empty, 1);
      assert.equal(result.entries.length, 2);
      assert.deepEqual(result.entries[0].translations, {
        DE: 'Bessere Produkte entwickeln',
        FR: 'Construire de meilleurs produits',
      });
      assert.deepEqual(result.entries[1].translations, {
        DE: 'Kostenlos testen',
        FR: 'Essai gratuit',
      });
    },
  },
  {
    name: 'imported unmatched keys are warnings and do not become parse errors',
    run: async () => {
      const bundle = createBundle();
      const input = [
        '# Figma Translations',
        '# Languages: SOURCE | DE',
        '# Format: "KEY" = "SOURCE" | "TRANS1" | "TRANS2"',
        '',
        '"hero_title_1001" = "Build better products" | "Bessere Produkte entwickeln"',
        '"nonexistent_key_9999" = "Ghost" | "Phantom"',
      ].join('\n');

      const result = await runImport(input, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.matched, 1);
      assert.equal(result.validation.unmatched, 1);
      assert.ok(
        (result.validation.warnings || []).some(message => message.includes('nonexistent_key_9999'))
      );
      assert.equal(result.entries.length, 1);
    },
  },
  {
    name: 'truly malformed TXT still reports parse errors',
    run: async () => {
      const bundle = createBundle();
      const malformed = [
        '# Languages: SOURCE | DE',
        '"hero_title_1001" = "Build better products" | "Bessere Produkte entwickeln"',
        '"hero_subtitle_1002" = Build better products | "Liefern"',
      ].join('\n');

      const result = await runImport(malformed, bundle);

      assert.ok(result.validation.errors.length > 0);
      assert.ok(result.validation.errors[0].includes('Values must be in quotes'));
    },
  },
  {
    name: 'single-language import recovers swapped KEY/SOURCE rows and ignores prompt prose',
    run: async () => {
      const bundle = createBundle();
      const exported = buildTxtExportContent(bundle, { targetLanguages: ['TR'] });
      const withPrompt = [
        'You will receive a TXT export from the Figma i18n plugin.',
        'This payload is identical to the plugin Export TXT format.',
        '',
        'Task: translate SOURCE content into TR by filling the TR column.',
        '',
        'TXT INPUT (same as Export TXT):',
        exported,
      ].join('\n');
      const translated = withPrompt.replace(
        '"cta_primary_1003" = "Start free trial" | ""',
        '"bedava" = "Start free trial" | ""'
      );

      const result = await runImport(translated, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.inferredFromSwappedKeySource, 1);
      assert.equal(result.validation.matched, 1);
      assert.equal(result.validation.empty, 2);
      assert.equal(result.entries.length, 1);
      assert.equal(result.entries[0].key, 'cta_primary_1003');
      assert.deepEqual(result.entries[0].translations, {
        TR: 'bedava',
      });
      assert.ok(
        (result.validation.warnings || []).some(message =>
          message.includes('Ignored non-entry line')
        )
      );
    },
  },
  {
    name: 'multi-language import remaps unmatched key by unique SOURCE match',
    run: async () => {
      const bundle = createBundle();
      const exported = buildTxtExportContent(bundle, { targetLanguages: ['DE', 'TR'] });
      const translated = exported.replace(
        '"cta_primary_1003" = "Start free trial" | "" | ""',
        '"bedava" = "Start free trial" | "Kostenlos testen" | "Bedava deneme başlat"'
      );

      const result = await runImport(translated, bundle);

      assert.equal(result.validation.errors.length, 0);
      assert.equal(result.validation.matched, 1);
      assert.equal(result.validation.unmatched, 0);
      assert.equal(result.validation.empty, 2);
      assert.equal(result.validation.recoveredFromKeySourceMatch, 1);
      assert.equal(result.entries.length, 1);
      assert.equal(result.entries[0].key, 'cta_primary_1003');
      assert.deepEqual(result.entries[0].translations, {
        DE: 'Kostenlos testen',
        TR: 'Bedava deneme başlat',
      });
    },
  },
];

runTests(tests);
