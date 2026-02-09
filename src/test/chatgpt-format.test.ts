import assert from 'node:assert/strict';
import { constructChatGPTPrompt, handleSendToChatGPT } from '../chatgpt';
import { buildTxtExportContent } from '../export/txt-exporter';
import { parseTxtContent } from '../import/txt-parser';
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

function createBundle(): TranslationBundle {
  return {
    version: 1,
    sourceLanguage: 'EN',
    generatedAt: '2026-02-09T00:00:00.000Z',
    entries: [
      {
        key: 'free',
        nodeId: '1:10',
        sourceText: 'Free',
        translations: {},
        pageName: 'Home',
        path: ['Hero'],
        status: 'translate',
        occurrences: 1,
      },
      {
        key: 'welcome',
        nodeId: '1:11',
        sourceText: 'Welcome, {{name}}!\nStart now',
        translations: {},
        pageName: 'Home',
        path: ['Hero'],
        status: 'translate',
        occurrences: 1,
      },
      {
        key: 'skip_me',
        nodeId: '1:12',
        sourceText: 'Do not translate',
        translations: {},
        pageName: 'Home',
        path: ['Hero'],
        status: 'dont_translate',
        occurrences: 1,
      },
    ],
    metadata: {
      totalCount: 3,
      translateCount: 2,
      dontTranslateCount: 1,
      needsReviewCount: 0,
      scanScope: 'document',
    },
  };
}

function withMockFigma(callback: (messages: Array<Record<string, unknown>>) => void): void {
  const globalRecord = globalThis as unknown as Record<string, unknown>;
  const originalFigma = globalRecord.figma;
  const messages: Array<Record<string, unknown>> = [];

  globalRecord.figma = {
    currentPage: {
      name: 'Home',
      selection: [],
    },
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
    name: 'constructChatGPTPrompt uses Export TXT payload structure',
    run: () => {
      const bundle = createBundle();
      const prompt = constructChatGPTPrompt(bundle, 'tr');

      assert.match(prompt, /same as Export TXT/i);
      assert.match(prompt, /^# ChatGPT Task for Figma i18n/m);
      assert.match(prompt, /# Languages: SOURCE \| TR/);
      assert.match(prompt, /"free" = "Free" \| ""/);
      assert.match(prompt, /"welcome" = "Welcome, \{\{name\}\}!\\nStart now" \| ""/);
      assert.match(prompt, /"skip_me" = "Do not translate" \| ""/);
      assert.match(prompt, /filling the TR column/i);

      const allInstructionLinesAreImportSafe = prompt
        .split(/\r?\n/)
        .filter(line => line.trim().length > 0)
        .every(line => line.startsWith('#') || line.startsWith('"'));
      assert.equal(allInstructionLinesAreImportSafe, true);
    },
  },
  {
    name: 'entire ChatGPT prompt is valid TXT for parser',
    run: () => {
      const bundle = createBundle();
      const prompt = constructChatGPTPrompt(bundle, 'DE');

      const parsed = parseTxtContent(prompt);
      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.entries.length, 3);
      assert.equal(parsed.languages.length, 1);
      assert.equal(parsed.languages[0], 'DE');
    },
  },
  {
    name: 'constructChatGPTPrompt supports multi-language columns',
    run: () => {
      const bundle = createBundle();
      const prompt = constructChatGPTPrompt(bundle, ['de', 'fr']);

      assert.match(prompt, /# Languages: SOURCE \| DE \| FR/);
      assert.match(prompt, /"free" = "Free" \| "" \| ""/);
      assert.match(prompt, /filling target columns: DE, FR/i);
    },
  },
  {
    name: 'constructChatGPTPrompt includes exact Export TXT payload',
    run: () => {
      const bundle = createBundle();
      const prompt = constructChatGPTPrompt(bundle, 'TR');
      const exportPayload = buildTxtExportContent(bundle, {
        targetLanguages: ['TR'],
        includeExistingTranslations: true,
      });

      assert.equal(prompt.endsWith(exportPayload), true);
      assert.equal(prompt.includes('TXT INPUT (same as Export TXT):'), false);
    },
  },
  {
    name: 'handleSendToChatGPT rejects invalid target language codes',
    run: () => {
      withMockFigma(messages => {
        handleSendToChatGPT(createBundle(), {
          scope: 'document',
          targetLanguage: '@@@',
        });

        assert.equal(messages.length, 1);
        assert.equal(messages[0].type, 'chatGPTError');
      });
    },
  },
  {
    name: 'handleSendToChatGPT sends formatted prompt for valid language',
    run: () => {
      withMockFigma(messages => {
        handleSendToChatGPT(createBundle(), {
          scope: 'currentPage',
          targetLanguage: 'de',
        });

        assert.equal(messages.length, 1);
        const payload = messages[0];
        assert.ok(payload.type === 'chatGPTReady' || payload.type === 'chatGPTClipboard');

        if (payload.type === 'chatGPTClipboard') {
          assert.match(String(payload.prompt), /# Languages: SOURCE \| DE/);
          assert.match(String(payload.prompt), /"skip_me" = "Do not translate" \| ""/);
        }
        if (payload.type === 'chatGPTReady') {
          assert.match(decodeURIComponent(String(payload.url)), /# Languages: SOURCE \| DE/);
          assert.match(
            decodeURIComponent(String(payload.url)),
            /"skip_me" = "Do not translate" \| ""/
          );
        }
      });
    },
  },
  {
    name: 'handleSendToChatGPT accepts multi-language targets',
    run: () => {
      withMockFigma(messages => {
        handleSendToChatGPT(createBundle(), {
          scope: 'document',
          targetLanguages: ['de', 'fr'],
        });

        assert.equal(messages.length, 1);
        const payload = messages[0];
        assert.ok(payload.type === 'chatGPTReady' || payload.type === 'chatGPTClipboard');

        if (payload.type === 'chatGPTClipboard') {
          assert.match(String(payload.prompt), /# Languages: SOURCE \| DE \| FR/);
          assert.deepEqual(payload.targetLanguages, ['DE', 'FR']);
        }
        if (payload.type === 'chatGPTReady') {
          assert.match(decodeURIComponent(String(payload.url)), /# Languages: SOURCE \| DE \| FR/);
          assert.deepEqual(payload.targetLanguages, ['DE', 'FR']);
        }
      });
    },
  },
];

runTests(tests);
