/**
 * Path-based node finding utilities
 *
 * When frames are cloned in Figma, all child nodes get new IDs.
 * We can't use stored `nodeId` to find text nodes in cloned frames.
 * Instead, we use path-based traversal (child indices) which remains consistent after cloning.
 */

/**
 * Get the path from root frame to a node as an array of child indices
 * Returns array of indices: [0, 2, 1] means root.children[0].children[2].children[1]
 */
export function getNodePath(node: SceneNode, rootFrame: FrameNode): number[] {
  const path: number[] = [];
  let current: SceneNode | null = node;

  while (current && current !== rootFrame) {
    const parent = current.parent as (ChildrenMixin & SceneNode) | null;
    if (!parent || !('children' in parent)) break;

    const index = parent.children.indexOf(current);
    if (index === -1) break;

    path.unshift(index);
    current = parent;
  }

  return path;
}

/**
 * Get a node by path from root frame
 * @param rootFrame - The root frame to start from
 * @param path - Array of child indices
 * @returns The node at the specified path, or null if not found
 */
export function getNodeByPath(rootFrame: FrameNode, path: number[]): SceneNode | null {
  let current: SceneNode = rootFrame as unknown as SceneNode;

  for (const index of path) {
    if (!('children' in current) || index >= current.children.length) {
      return null;
    }
    current = current.children[index] as SceneNode;
  }

  return current;
}

/**
 * Find all text nodes in a frame and return their paths
 * @param frame - The frame to search
 * @returns Array of objects containing the text node and its path
 */
export function findTextNodesWithPaths(
  frame: FrameNode
): Array<{ node: TextNode; path: number[] }> {
  const results: Array<{ node: TextNode; path: number[] }> = [];

  function traverse(node: SceneNode, currentPath: number[]): void {
    if (node.type === 'TEXT') {
      results.push({ node: node as TextNode, path: [...currentPath] });
    }

    if ('children' in node) {
      for (let i = 0; i < node.children.length; i++) {
        traverse(node.children[i] as SceneNode, [...currentPath, i]);
      }
    }
  }

  for (let i = 0; i < frame.children.length; i++) {
    traverse(frame.children[i] as SceneNode, [i]);
  }

  return results;
}

/**
 * Get the parent frame of a node
 * @param node - The node to find parent for
 * @returns The parent frame, or null if not found
 */
export function getParentFrame(node: SceneNode): FrameNode | null {
  let current: BaseNode | null = node;

  while (current) {
    if (current.type === 'FRAME' || current.type === 'COMPONENT' || current.type === 'INSTANCE') {
      return current as FrameNode;
    }
    current = current.parent;
  }

  return null;
}

/**
 * Get the top-level frame/component/instance under PAGE for a node.
 * This avoids cloning nested helper frames as standalone translation copies.
 */
export function getTopLevelFrame(node: SceneNode): FrameNode | null {
  let current: BaseNode | null = node;
  let topLevelFrame: FrameNode | null = null;

  while (current && current.type !== 'PAGE') {
    if (current.type === 'FRAME' || current.type === 'COMPONENT' || current.type === 'INSTANCE') {
      topLevelFrame = current as FrameNode;
    }
    current = current.parent;
  }

  return topLevelFrame;
}

/**
 * Build a map of node paths to their original nodes for a frame
 * This is useful for tracking which nodes should receive which translations
 */
export function buildNodePathMap(frame: FrameNode): Map<string, TextNode> {
  const map = new Map<string, TextNode>();
  const textNodes = findTextNodesWithPaths(frame);

  for (const { node, path } of textNodes) {
    const pathKey = path.join('.');
    map.set(pathKey, node);
  }

  return map;
}
