import assert from 'node:assert/strict';
import { applyMultiLanguage } from '../apply';
import type { StringEntry } from '../types';

type TestCase = {
  name: string;
  run: () => Promise<void> | void;
};

function runTests(tests: TestCase[]): Promise<void> {
  return tests
    .reduce<Promise<void>>(async (prev, test) => {
      await prev;
      try {
        await test.run();
        // eslint-disable-next-line no-console
        console.log(`PASS ${test.name}`);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error(`FAIL ${test.name}`);
        throw error;
      }
    }, Promise.resolve())
    .then(() => {
      // eslint-disable-next-line no-console
      console.log(`\n${tests.length}/${tests.length} tests passed`);
    });
}

function withMockFigma(
  callback: (ctx: {
    messages: Array<Record<string, unknown>>;
    pages: Array<{ id: string; type: string; name: string; children: unknown[] }>;
    textNodeId: string;
  }) => Promise<void>
): Promise<void> {
  const globalRecord = globalThis as unknown as Record<string, unknown>;
  const originalFigma = globalRecord.figma;
  const messages: Array<Record<string, unknown>> = [];

  let nodeCounter = 1;
  let pageCounter = 1;
  const nextNodeId = (prefix: string) => `${prefix}-${++nodeCounter}`;

  const makePage = (name: string) => ({
    id: `page-${pageCounter++}`,
    type: 'PAGE',
    name,
    children: [] as unknown[],
    appendChild(node: unknown) {
      this.children.push(node);
      return node;
    },
    findOne(_predicate: (node: { name?: string }) => boolean) {
      return null;
    },
  });

  const pages = [makePage('Home')];
  const sourcePage = pages[0];

  const sourceText = {
    id: 'text-1',
    type: 'TEXT',
    parent: null as unknown,
    characters: 'Free',
    fontName: { family: 'Inter', style: 'Regular' },
    getRangeFontName: () => ({ family: 'Inter', style: 'Regular' }),
  };

  const sourceFrame = {
    id: 'frame-1',
    type: 'FRAME',
    name: 'file cover',
    parent: sourcePage as unknown,
    x: 100,
    y: 80,
    width: 320,
    children: [sourceText] as unknown[],
    clone() {
      const clonedText = {
        id: nextNodeId('text'),
        type: 'TEXT',
        parent: null as unknown,
        characters: sourceText.characters,
        fontName: { family: 'Inter', style: 'Regular' },
        getRangeFontName: () => ({ family: 'Inter', style: 'Regular' }),
      };
      const clonedFrame = {
        id: nextNodeId('frame'),
        type: 'FRAME',
        name: sourceFrame.name,
        parent: sourcePage as unknown,
        x: sourceFrame.x,
        y: sourceFrame.y,
        width: sourceFrame.width,
        children: [clonedText] as unknown[],
        clone: sourceFrame.clone,
      };
      clonedText.parent = clonedFrame as unknown;
      return clonedFrame as unknown;
    },
  };
  sourceText.parent = sourceFrame as unknown;
  sourcePage.children.push(sourceFrame as unknown);

  const getNodeByIdAsync = async (id: string) => {
    if (id === sourceFrame.id) return sourceFrame as unknown;
    if (id === sourceText.id) return sourceText as unknown;
    return null;
  };

  const figmaMock: Record<string, unknown> = {
    currentPage: pages[0],
    root: {
      children: pages,
    },
    createPage: () => {
      const newPage = makePage('Untitled');
      pages.push(newPage);
      // Mimic Figma behavior where created page becomes current.
      figmaMock.currentPage = newPage;
      return newPage;
    },
    getNodeByIdAsync,
    loadFontAsync: async () => undefined,
    ui: {
      postMessage: (payload: Record<string, unknown>) => {
        messages.push(payload);
      },
    },
  };

  globalRecord.figma = figmaMock;

  return callback({ messages, pages, textNodeId: sourceText.id }).finally(() => {
    if (typeof originalFigma === 'undefined') {
      delete globalRecord.figma;
    } else {
      globalRecord.figma = originalFigma;
    }
  });
}

const tests: TestCase[] = [
  {
    name: 'newPage mode keeps source page name stable across multiple languages',
    run: async () => {
      await withMockFigma(async ({ messages, pages, textNodeId }) => {
        const entries: StringEntry[] = [
          {
            key: 'free',
            nodeId: textNodeId,
            sourceText: 'Free',
            translations: {
              DE: 'Kostenlos',
              TR: 'Bedava',
            },
            pageName: 'Home',
            path: ['file cover'],
            status: 'translate',
            occurrences: 1,
          },
        ];

        const result = await applyMultiLanguage({
          entries,
          mode: 'newPage',
          selectedLanguages: ['DE', 'TR'],
        });

        assert.equal(result.createdPages.length, 2);
        const post = messages.find(payload => payload.type === 'applyComplete');
        assert.ok(post, 'Expected applyComplete message');

        const pageNames = pages.map(page => page.name);

        assert.ok(pageNames.includes('Home_DE'));
        assert.ok(pageNames.includes('Home_TR'));
        assert.equal(pageNames.includes('Home_DE_TR'), false);
      });
    },
  },
];

runTests(tests).catch(error => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exit(1);
});
