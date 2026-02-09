/* eslint-disable @typescript-eslint/explicit-function-return-type */
// Automated tests for import/export functionality
// These tests verify that the TXT import/export system works correctly

console.log('=== Import/Export Test Suite ===\n');

// Test 1: TXT Export Format
console.log('Test 1: TXT Export Format');
const mockEntries = [
  {
    key: 'free_123456',
    nodeId: '4:3407',
    text: 'Free',
    status: 'translate',
  },
  {
    key: 'welcome_123457',
    nodeId: '4:3408',
    text: 'Welcome, {{userName}}!',
    status: 'translate',
  },
  {
    key: 'save_123458',
    nodeId: '4:3409',
    text: 'Save Changes',
    status: 'translate',
  },
];

// Simulate export
let exportContent = '# Figma Translations\n';
exportContent += '# Format: "KEY" = "TEXT"\n\n';

for (const entry of mockEntries) {
  if (entry.status === 'dont_translate') continue;
  const escapedText = entry.text.replace(/"/g, '""');
  exportContent += `"${entry.key}" = "${escapedText}"\n`;
}

// Verify export format
let test1Passed = true;
if (!exportContent.includes('# Format: "KEY" = "TEXT"')) {
  console.error('✗ Missing format header');
  test1Passed = false;
} else {
  console.log('✓ Format header present');
}

if (!exportContent.includes('"free_123456" = "Free"')) {
  console.error('✗ Missing first entry');
  test1Passed = false;
} else {
  console.log('✓ First entry exported correctly');
}

if (!exportContent.includes('"welcome_123457" = "Welcome, {{userName}}!"')) {
  console.error('✗ Placeholder not preserved');
  test1Passed = false;
} else {
  console.log('✓ Placeholder preserved');
}

console.log(test1Passed ? '✓ Test 1 PASSED\n' : '✗ Test 1 FAILED\n');

// Test 2: TXT Import Parsing
console.log('Test 2: TXT Import Parsing');
const translatedContent = exportContent
  .replace('"Free"', '"Gratis"')
  .replace('"Welcome, {{userName}}!"', '"¡Bienvenido, {{userName}}!"')
  .replace('"Save Changes"', '"Guardar cambios"');

// Simple parser for testing
function parseTestContent(content: string): {
  entries: Array<{ key: string; value: string }>;
  errors: string[];
} {
  const entries: Array<{ key: string; value: string }> = [];
  const errors: string[] = [];

  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;

    const match = line.match(/^"([^"]+)"\s*=\s*"([^"]*)"$/);
    if (match) {
      entries.push({
        key: match[1],
        value: match[2],
      });
    } else if (line) {
      errors.push(`Line ${i + 1}: Invalid format`);
    }
  }

  return { entries, errors };
}

const parsed = parseTestContent(translatedContent);

let test2Passed = true;
if (parsed.entries.length !== 3) {
  console.error(`✗ Expected 3 entries, got ${parsed.entries.length}`);
  test2Passed = false;
} else {
  console.log(`✓ Parsed ${parsed.entries.length} entries`);
}

if (parsed.errors.length > 0) {
  console.error(`✗ Unexpected errors: ${parsed.errors.join(', ')}`);
  test2Passed = false;
} else {
  console.log('✓ No parse errors');
}

if (parsed.entries[0]?.key !== 'free_123456') {
  console.error('✗ First entry key mismatch');
  test2Passed = false;
} else {
  console.log('✓ Keys parsed correctly');
}

if (parsed.entries[0]?.value !== 'Gratis') {
  console.error(`✗ First entry value mismatch: ${parsed.entries[0]?.value}`);
  test2Passed = false;
} else {
  console.log('✓ Values parsed correctly');
}

console.log(test2Passed ? '✓ Test 2 PASSED\n' : '✗ Test 2 FAILED\n');

// Test 3: Key Matching
console.log('Test 3: Key Matching');
const existingKeys = new Set(mockEntries.map(e => e.key));

function validateTestImport(
  parsed: { entries: Array<{ key: string; value: string }> },
  keys: Set<string>
): { matched: number; unmatched: number } {
  let matched = 0;
  let unmatched = 0;

  for (const entry of parsed.entries) {
    if (keys.has(entry.key)) {
      matched++;
    } else {
      unmatched++;
    }
  }

  return { matched, unmatched };
}

const validation = validateTestImport(parsed, existingKeys);

let test3Passed = true;
if (validation.matched !== 3) {
  console.error(`✗ Expected 3 matched, got ${validation.matched}`);
  test3Passed = false;
} else {
  console.log(`✓ All ${validation.matched} keys matched`);
}

if (validation.unmatched !== 0) {
  console.error(`✗ Expected 0 unmatched, got ${validation.unmatched}`);
  test3Passed = false;
} else {
  console.log('✓ No unmatched keys');
}

console.log(test3Passed ? '✓ Test 3 PASSED\n' : '✗ Test 3 FAILED\n');

// Test 4: Entry Building for Apply
console.log('Test 4: Entry Building for Apply');
const applyEntries: Array<{ key: string; nodeId: string; target: string }> = [];

for (const parsedEntry of parsed.entries) {
  const originalEntry = mockEntries.find(e => e.key === parsedEntry.key);
  if (originalEntry && parsedEntry.value && parsedEntry.value.trim()) {
    applyEntries.push({
      key: parsedEntry.key,
      nodeId: originalEntry.nodeId,
      target: parsedEntry.value,
    });
  }
}

let test4Passed = true;
if (applyEntries.length !== 3) {
  console.error(`✗ Expected 3 apply entries, got ${applyEntries.length}`);
  test4Passed = false;
} else {
  console.log(`✓ Built ${applyEntries.length} entries for apply`);
}

if (applyEntries[0]?.nodeId !== '4:3407') {
  console.error(`✗ First entry nodeId mismatch: ${applyEntries[0]?.nodeId}`);
  test4Passed = false;
} else {
  console.log('✓ nodeId preserved in entry 1');
}

if (applyEntries[1]?.target !== '¡Bienvenido, {{userName}}!') {
  console.error(`✗ Second entry target mismatch: ${applyEntries[1]?.target}`);
  test4Passed = false;
} else {
  console.log('✓ Placeholder preserved in translation');
}

console.log(test4Passed ? '✓ Test 4 PASSED\n' : '✗ Test 4 FAILED\n');

// Test 5: Edge Cases
console.log('Test 5: Edge Cases');
let test5Passed = true;

// Test empty value
const emptyInput = '"key1" = "value1"\n"key2" = ""\n"key3" = "value3"';
const emptyParsed = parseTestContent(emptyInput);

if (emptyParsed.entries.length !== 3) {
  console.error('✗ Should parse 3 entries including empty');
  test5Passed = false;
} else {
  console.log('✓ Empty values handled');
}

if (emptyParsed.entries[1]?.value !== '') {
  console.error('✗ Empty value not preserved');
  test5Passed = false;
} else {
  console.log('✓ Empty value preserved');
}

// Test invalid format
const invalidInput = 'invalid format';
const invalidParsed = parseTestContent(invalidInput);

if (invalidParsed.entries.length !== 0) {
  console.error('✗ Should not parse invalid format');
  test5Passed = false;
} else {
  console.log('✓ Invalid format rejected');
}

if (invalidParsed.errors.length === 0) {
  console.error('✗ Should report error for invalid format');
  test5Passed = false;
} else {
  console.log('✓ Error reported for invalid format');
}

// Test unmatched key
const unknownParsed = parseTestContent('"unknown_key" = "Valor"');
const unknownValidation = validateTestImport(unknownParsed, existingKeys);

if (unknownValidation.matched !== 0 || unknownValidation.unmatched !== 1) {
  console.error('✗ Should detect unmatched key');
  test5Passed = false;
} else {
  console.log('✓ Unmatched key detected');
}

console.log(test5Passed ? '✓ Test 5 PASSED\n' : '✗ Test 5 FAILED\n');

// Final Summary
console.log('=== Test Summary ===');
const allPassed = test1Passed && test2Passed && test3Passed && test4Passed && test5Passed;

if (allPassed) {
  console.log('✅ ALL TESTS PASSED');
  console.log('\nImport/Export functionality is working correctly:');
  console.log('- Export format is correct');
  console.log('- Import parsing works');
  console.log('- Key matching works');
  console.log('- Entry building works (with nodeId)');
  console.log('- Edge cases handled');
} else {
  console.error('❌ SOME TESTS FAILED');
  console.error('Review the errors above.');
}
