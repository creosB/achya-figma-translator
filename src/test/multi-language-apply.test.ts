import assert from 'node:assert/strict';
import { calculateDuplicateFrameX, selectEntriesWithTranslation } from '../apply';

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

const tests: TestCase[] = [
  {
    name: 'language index 0 positions first clone to the right of source frame',
    run: () => {
      const x = calculateDuplicateFrameX(120, 300, 0);
      assert.equal(x, 520);
    },
  },
  {
    name: 'each language index gets a unique, increasing horizontal lane',
    run: () => {
      const first = calculateDuplicateFrameX(120, 300, 0);
      const second = calculateDuplicateFrameX(120, 300, 1);
      const third = calculateDuplicateFrameX(120, 300, 2);

      assert.ok(first < second);
      assert.ok(second < third);
      assert.equal(second - first, 400);
      assert.equal(third - second, 400);
    },
  },
  {
    name: 'negative and invalid indexes are clamped to first language lane',
    run: () => {
      const negative = calculateDuplicateFrameX(10, 200, -4);
      const invalid = calculateDuplicateFrameX(10, 200, Number.NaN);
      const first = calculateDuplicateFrameX(10, 200, 0);

      assert.equal(negative, first);
      assert.equal(invalid, first);
    },
  },
  {
    name: 'custom spacing changes lane distance deterministically',
    run: () => {
      const first = calculateDuplicateFrameX(0, 250, 0, 60);
      const second = calculateDuplicateFrameX(0, 250, 1, 60);

      assert.equal(first, 310);
      assert.equal(second, 620);
    },
  },
  {
    name: 'selectEntriesWithTranslation returns only entries with non-empty target text',
    run: () => {
      const entries = [
        {
          key: 'a',
          nodeId: '1:1',
          sourceText: 'A',
          translations: { DE: 'Alpha', TR: '' },
          pageName: 'P',
          path: ['Frame'],
          status: 'translate' as const,
          occurrences: 1,
        },
        {
          key: 'b',
          nodeId: '1:2',
          sourceText: 'B',
          translations: { DE: '   ', TR: 'Beta' },
          pageName: 'P',
          path: ['Frame'],
          status: 'translate' as const,
          occurrences: 1,
        },
      ];

      const de = selectEntriesWithTranslation(entries, 'DE');
      const tr = selectEntriesWithTranslation(entries, 'TR');

      assert.deepEqual(
        de.map(entry => entry.key),
        ['a']
      );
      assert.deepEqual(
        tr.map(entry => entry.key),
        ['b']
      );
    },
  },
];

runTests(tests);
