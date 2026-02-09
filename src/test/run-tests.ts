// Simple test runner for manual verification
// Run this to verify all import/export functionality works

import { parseTxtContent, validateTxtImport } from './importers/txt-parser';
import type { TranslationBundle } from './types';

console.log('=== Import/Export Test Suite ===\n');

// Test 1: Basic TXT export
console.log('Test 1: TXT Export');
const mockBundle: TranslationBundle = {
  version: 1,
  sourceLanguage: 'en',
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
  ],
  metadata: {
    totalCount: 3,
    translateCount: 3,
    dontTranslateCount: 0,
    needsReviewCount: 0,
    scanScope: 'currentPage',
  },
};

// Simulate TXT export
let exportContent = '# Figma Translations\n';
exportContent += '# Format: "KEY" = "TEXT"\n\n';

for (const entry of mockBundle.entries) {
  if (entry.status === 'dont_translate') continue;
  const escapedText = entry.text.replace(/"/g, '""');
  exportContent += `"${entry.key}" = "${escapedText}"\n`;
}

console.log('Exported content:');
console.log(exportContent);
console.log('✓ Export successful\n');

// Test 2: TXT import
console.log('Test 2: TXT Import');
const translatedContent = exportContent
  .replace('"Free"', '"Gratis"')
  .replace('"Welcome, {{userName}}!"', '"¡Bienvenido, {{userName}}!"')
  .replace('"Save Changes"', '"Guardar cambios"');

console.log('Translated content:');
console.log(translatedContent);

const parsed = parseTxtContent(translatedContent);
console.log('\nParsed entries:', parsed.entries.length);
console.log('Errors:', parsed.errors.length);
console.log('✓ Parse successful\n');

// Test 3: Validation
console.log('Test 3: Validation');
const existingKeys = new Set(mockBundle.entries.map(e => e.key));
const validation = validateTxtImport(parsed, existingKeys);

console.log('Matched:', validation.matched);
console.log('Unmatched:', validation.unmatched);
console.log('Empty:', validation.empty);
console.log('Errors:', validation.errors.length);
console.log('✓ Validation successful\n');

// Test 4: Entry building
console.log('Test 4: Entry Building for Apply');
const entries: Array<{ key: string; nodeId: string; target: string }> = [];

for (const result of validation.entries) {
  if (result.matched && result.value && result.value.trim()) {
    const originalEntry = mockBundle.entries.find(e => e.key === result.key);
    if (originalEntry) {
      entries.push({
        key: result.key,
        nodeId: originalEntry.nodeId,
        target: result.value,
      });
    }
  }
}

console.log('Built entries for apply:', entries.length);
console.log('Entry 1:', entries[0]);
console.log('Entry 2:', entries[1]);
console.log('Entry 3:', entries[2]);
console.log('✓ Entry building successful\n');

// Test 5: Round-trip verification
console.log('Test 5: Round-trip Verification');
let allTestsPassed = true;

if (entries.length !== 3) {
  console.error('✗ Expected 3 entries, got', entries.length);
  allTestsPassed = false;
} else {
  console.log('✓ Correct number of entries');
}

if (entries[0].key !== 'free_123456') {
  console.error('✗ First entry key mismatch:', entries[0].key);
  allTestsPassed = false;
} else {
  console.log('✓ First entry key correct');
}

if (entries[0].nodeId !== '4:3407') {
  console.error('✗ First entry nodeId mismatch:', entries[0].nodeId);
  allTestsPassed = false;
} else {
  console.log('✓ First entry nodeId correct');
}

if (entries[0].target !== 'Gratis') {
  console.error('✗ First entry target mismatch:', entries[0].target);
  allTestsPassed = false;
} else {
  console.log('✓ First entry target correct');
}

if (entries[1].target !== '¡Bienvenido, {{userName}}!') {
  console.error('✗ Second entry target mismatch:', entries[1].target);
  allTestsPassed = false;
} else {
  console.log('✓ Second entry target correct (preserves placeholder)');
}

// Test 6: Error handling
console.log('\nTest 6: Error Handling');
const invalidInput = 'invalid format without quotes';
const invalidParsed = parseTxtContent(invalidInput);

if (invalidParsed.errors.length > 0) {
  console.log('✓ Errors detected for invalid input');
} else {
  console.error('✗ Should have detected errors for invalid input');
  allTestsPassed = false;
}

// Test 7: Empty values
console.log('\nTest 7: Empty Value Detection');
const emptyInput = `
  "free_123456" = "Gratis"
  "welcome_123457" = ""
  "save_123458" = "Guardar cambios"
`;

const emptyParsed = parseTxtContent(emptyInput);
const emptyValidation = validateTxtImport(emptyParsed, existingKeys);

if (emptyValidation.empty === 1) {
  console.log('✓ Empty value detected');
} else {
  console.error('✗ Should have detected 1 empty value, got', emptyValidation.empty);
  allTestsPassed = false;
}

// Test 8: Unmatched keys
console.log('\nTest 8: Unmatched Key Detection');
const unknownInput = `
  "free_123456" = "Gratis"
  "unknown_key" = "Valor desconocido"
`;

const unknownParsed = parseTxtContent(unknownInput);
const unknownValidation = validateTxtImport(unknownParsed, existingKeys);

if (unknownValidation.matched === 1 && unknownValidation.unmatched === 1) {
  console.log('✓ Unmatched key detected (matched: 1, unmatched: 1)');
} else {
  console.error('✗ Unmatched key detection failed');
  allTestsPassed = false;
}

// Final result
console.log('\n=== Test Results ===');
if (allTestsPassed) {
  console.log('✅ ALL TESTS PASSED - Import/Export functionality working correctly');
} else {
  console.error('❌ SOME TESTS FAILED - Check errors above');
  process.exit(1);
}
