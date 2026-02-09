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

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

type MockNode = {
  id: string;
  type: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  parent: MockNode | null;
  children?: MockNode[];
  characters?: string;
  fontName?: { family: string; style: string };
  getRangeFontName?: (start: number, end: number) => { family: string; style: string };
  clone?: () => MockNode;
};

function cloneNode(node: MockNode, parent: MockNode | null): MockNode {
  if (node.type === 'TEXT') {
    return {
      id: nextId('text'),
      type: 'TEXT',
      parent,
      characters: node.characters || '',
      fontName: node.fontName || { family: 'Inter', style: 'Regular' },
      getRangeFontName: () => ({ family: 'Inter', style: 'Regular' }),
    };
  }

  const cloned: MockNode = {
    id: nextId('frame'),
    type: node.type,
    name: node.name || '',
    parent,
    x: node.x || 0,
    y: node.y || 0,
    width: node.width || 300,
    children: [],
  };
  cloned.children = (node.children || []).map(child => cloneNode(child, cloned));
  cloned.clone = () => cloneNode(cloned, cloned.parent);
  return cloned;
}

function createScene() {
  idCounter = 1;

  const page: MockNode = {
    id: 'page-1',
    type: 'PAGE',
    name: 'Page',
    parent: null,
    children: [],
  };

  const topFrame: MockNode = {
    id: 'frame-top',
    type: 'FRAME',
    name: 'file cover',
    x: 100,
    y: 100,
    width: 300,
    parent: page,
    children: [],
  };

  const nestedFrame: MockNode = {
    id: 'frame-nested',
    type: 'FRAME',
    name: 'badge',
    x: 20,
    y: 30,
    width: 80,
    parent: topFrame,
    children: [],
  };

  const textNode: MockNode = {
    id: 'text-1',
    type: 'TEXT',
    parent: nestedFrame,
    characters: 'Free',
    fontName: { family: 'Inter', style: 'Regular' },
    getRangeFontName: () => ({ family: 'Inter', style: 'Regular' }),
  };

  nestedFrame.children = [textNode];
  topFrame.children = [nestedFrame];
  page.children = [topFrame];

  topFrame.clone = () => {
    const cloned = cloneNode(topFrame, page);
    page.children!.push(cloned);
    return cloned;
  };
  nestedFrame.clone = () => {
    const cloned = cloneNode(nestedFrame, topFrame);
    topFrame.children!.push(cloned);
    return cloned;
  };

  const idMap = new Map<string, MockNode>();
  const register = (node: MockNode) => {
    idMap.set(node.id, node);
    (node.children || []).forEach(register);
  };
  register(page);

  return { page, topFrame, nestedFrame, textNode, idMap };
}

function withMockFigma(
  callback: (
    ctx: ReturnType<typeof createScene> & { messages: Array<Record<string, unknown>> }
  ) => Promise<void>
): Promise<void> {
  const globalRecord = globalThis as unknown as Record<string, unknown>;
  const originalFigma = globalRecord.figma;
  const messages: Array<Record<string, unknown>> = [];
  const scene = createScene();

  const findOne = (
    root: MockNode,
    predicate: (node: { name?: string }) => boolean
  ): MockNode | null => {
    const queue: MockNode[] = [...(root.children || [])];
    while (queue.length > 0) {
      const node = queue.shift()!;
      if (predicate(node)) {
        return node;
      }
      queue.push(...(node.children || []));
    }
    return null;
  };

  globalRecord.figma = {
    mixed: Symbol('mixed'),
    currentPage: {
      ...scene.page,
      findOne: (predicate: (node: { name?: string }) => boolean) => findOne(scene.page, predicate),
    },
    getNodeByIdAsync: async (id: string) => {
      const node = scene.idMap.get(id) || null;
      return node as unknown;
    },
    loadFontAsync: async () => undefined,
    ui: {
      postMessage: (payload: Record<string, unknown>) => {
        messages.push(payload);
      },
    },
  };

  return callback({ ...scene, messages }).finally(() => {
    if (typeof originalFigma === 'undefined') {
      delete globalRecord.figma;
    } else {
      globalRecord.figma = originalFigma;
    }
  });
}

function createEntry(textNodeId: string, deValue: string): StringEntry {
  return {
    key: 'free',
    nodeId: textNodeId,
    sourceText: 'Free',
    translations: { DE: deValue },
    pageName: 'Page',
    path: ['file cover', 'badge'],
    status: 'translate',
    occurrences: 1,
  };
}

const tests: TestCase[] = [
  {
    name: 'duplicateFrame clones top-level frame (not nested fragments) and applies translation',
    run: async () => {
      await withMockFigma(async ({ page, textNode, topFrame, messages }) => {
        const result = await applyMultiLanguage({
          entries: [createEntry(textNode.id, 'Test')],
          mode: 'duplicateFrame',
          selectedLanguages: ['DE'],
        });

        assert.equal(result.failed, 0);
        assert.equal(result.applied, 1);
        assert.equal(page.children!.length, 2);

        const clonedTop = page.children![1];
        assert.equal(clonedTop.type, 'FRAME');
        assert.equal(clonedTop.name, `${topFrame.name}_DE`);

        const clonedText = clonedTop.children![0].children![0];
        assert.equal(clonedText.type, 'TEXT');
        assert.equal(clonedText.characters, 'Test');

        const applyComplete = messages.find(payload => payload.type === 'applyComplete');
        assert.ok(applyComplete, 'Expected applyComplete message');
      });
    },
  },
  {
    name: 'duplicateFrame skips cloning when selected language has no non-empty translations',
    run: async () => {
      await withMockFigma(async ({ page, textNode }) => {
        const result = await applyMultiLanguage({
          entries: [createEntry(textNode.id, '   ')],
          mode: 'duplicateFrame',
          selectedLanguages: ['DE'],
        });

        assert.equal(result.applied, 0);
        assert.equal(result.failed, 0);
        assert.equal(page.children!.length, 1);
      });
    },
  },
];

runTests(tests).catch(error => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exit(1);
});
