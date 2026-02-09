// No type imports needed

/**
 * Apply translation to a single node
 * @returns true if successful, false if failed
 */
export async function applyToNode(
  nodeId: string,
  target: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const node = await figma.getNodeByIdAsync(nodeId);

    if (!node) {
      return { success: false, error: `Node not found: ${nodeId}` };
    }

    if (node.type !== 'TEXT') {
      return { success: false, error: `Node is not text: ${nodeId} (type: ${node.type})` };
    }

    const textNode = node as TextNode;

    // Load fonts before modifying
    let fontToLoad = textNode.fontName;
    if (fontToLoad === figma.mixed) {
      // If mixed, use the font of the first character
      fontToLoad = textNode.getRangeFontName(0, 1) as FontName;
    }

    await figma.loadFontAsync(fontToLoad as FontName);

    textNode.characters = target;
    return { success: true };
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : 'Unknown error';
    return { success: false, error: `Failed to apply to ${nodeId}: ${errorMessage}` };
  }
}
