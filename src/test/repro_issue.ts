import { handleApplyTranslations } from '../apply/index';
// Mock Figma globals
global.figma = {
  currentPage: {
    name: 'Test Page',
    selection: [],
  },
  showUI: () => {},
  ui: {
    postMessage: (msg: any) => {
      console.log('UI Message:', msg);
    },
    onmessage: () => {},
  },
  closePlugin: () => {},
  clientStorage: {
    getAsync: async () => null,
    setAsync: async () => {},
  },
  getNodeByIdAsync: async (id: string) => {
    // Return a mock node
    return {
      id,
      type: 'TEXT',
      fontName: { family: 'Inter', style: 'Regular' },
      getRangeFontName: () => ({ family: 'Inter', style: 'Regular' }),
      // Mock setter for characters to track changes
      set characters(val: string) {
        console.log(`Node ${id} updated to: "${val}"`);
        (this as any)._characters = val;
      },
      get characters() {
        return (this as any)._characters || 'Original Text';
      },
    } as any;
  },
  loadFontAsync: async () => {},
  mixed: Symbol('mixed'),
} as any;

// Test function
async function runTest() {
  console.log('--- Starting Reproduction Test ---');

  // Scenario: A text "bedava" appears 4 times on the canvas.
  // The entry object represents this grouped item.
  // The user wants to change "bedava" -> "free".

  const entry = {
    key: 'bedava_key',
    nodeId: 'node_1', // Primary node
    nodeIds: ['node_1', 'node_2', 'node_3', 'node_4'], // All instances
    translations: {
      DE: 'free', // Target translation
    },
  };

  // Current behavior simulation: UI only sends nodeId (singular)
  // But wait, we want to test the BACKEND logic.
  // If we fix the backend to respect nodeIds, we need to pass it here.
  // Let's pass it as if the UI was fixed, and see if the backend handles it.

  // NOTE: In the current code (before fix), handleApplyTranslations doesn't even look at nodeIds.
  // So even if we pass it, it should fail to update node_2, node_3, node_4.

  const payload = [entry];
  const mode = 'inPlace';

  console.log(
    `Applying translation for key "${entry.key}" with ${entry.nodeIds.length} instances...`
  );

  // We cast payload to any because the current type definition might not include nodeIds yet
  // but we want to see runtime behavior.
  await handleApplyTranslations(payload as any, mode);

  console.log('--- Verification ---');
  // In a real test we would assert based on the console logs or a spy.
  // Here we just look at the output.
  // Expected output (BEFORE FIX): "Node node_1 updated to: "free"" (only once)
  // Expected output (AFTER FIX): "Node node_1 updated...", "Node node_2 updated...", ...
}

runTest().catch(console.error);
