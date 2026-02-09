import type { StringEntry, ScanOptions } from '../types';
import { generateKey } from './key-generator';
import { extractPlaceholders, generateChecksum } from '../utils/placeholders';

/**
 * Scan document for text nodes and convert to StringEntry objects
 */
export async function scanForText(options: ScanOptions): Promise<StringEntry[]> {
  const textNodes: TextNode[] = [];
  // const seen = new Set<string>(); // Removed as deduplication is handled in aggregation

  // Determine scan scope
  let nodes: SceneNode[] = [];

  if (options.scope === 'selection') {
    nodes = Array.from(figma.currentPage.selection);
  } else if (options.scope === 'currentPage') {
    nodes = Array.from(figma.currentPage.children);
  } else {
    // Entire document
    for (const page of figma.root.children) {
      if (page.type === 'PAGE') {
        nodes.push(...page.children);
      }
    }
  }

  // Recursively find text nodes
  function traverse(node: SceneNode): void {
    // Skip hidden
    if (!options.includeHidden && node.visible === false) {
      return;
    }

    // Skip locked
    if (!options.includeLocked && node.locked) {
      return;
    }

    // Skip instances if configured
    if (!options.includeInstances && node.type === 'INSTANCE') {
      return;
    }

    if (node.type === 'TEXT') {
      const text = node.characters;

      // Skip empty text
      if (!text || text.trim() === '') {
        return;
      }

      // De-duplicate logic moved to aggregation phase to ensure we capture all node IDs
      // options.deduplicate check removed from here

      textNodes.push(node);
    }

    // Traverse children
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child as SceneNode);
      }
    }
  }

  for (const node of nodes) {
    traverse(node);
  }

  // Convert to StringEntry
  const entries: StringEntry[] = [];
  const textToEntry = new Map<string, StringEntry>();

  for (const node of textNodes) {
    const text = node.characters;
    const page = getPageForNode(node);
    const path = getNodePath(node);
    const key = generateKey(node, text);

    // Group duplicates
    if (options.deduplicate) {
      const existing = textToEntry.get(text);
      if (existing) {
        existing.occurrences++;
        // Track all node IDs for this text
        // Track all node IDs for this text
        if (!existing.nodeIds) {
          existing.nodeIds = [existing.nodeId];
        }
        existing.nodeIds.push(node.id);

        // Track instance details
        if (!existing.instances) {
          existing.instances = [
            {
              nodeId: existing.nodeId,
              pageName: existing.pageName,
              path: existing.path,
            },
          ];
        }
        existing.instances.push({
          nodeId: node.id,
          pageName: page?.name || 'Unknown',
          path: path,
        });
        continue;
      }
    }

    const entry: StringEntry = {
      key,
      nodeId: node.id,
      nodeIds: [node.id], // Initialize with first node ID
      instances: [
        {
          nodeId: node.id,
          pageName: page?.name || 'Unknown',
          path: path,
        },
      ],
      sourceText: text,
      translations: {},
      pageName: page?.name || 'Unknown',
      path,
      status: 'translate',
      fontName: node.fontName as FontName,
      fontSize: node.fontSize as number,
      characterStyleId: node.textStyleId as string,
      occurrences: 1,
      checksum: generateChecksum(text),
      placeholders: extractPlaceholders(text),
      targetLanguages: [],
    };

    entries.push(entry);

    if (options.deduplicate) {
      textToEntry.set(text, entry);
    }
  }

  return entries;
}

/**
 * Get the page that contains a node
 */
export function getPageForNode(node: SceneNode): PageNode | null {
  let current: BaseNode | null = node;
  while (current) {
    if (current.type === 'PAGE') {
      return current as PageNode;
    }
    current = current.parent;
  }
  return null;
}

/**
 * Get the path from root to node (excluding page)
 */
export function getNodePath(node: SceneNode): string[] {
  const path: string[] = [];
  let current: BaseNode | null = node;

  while (current && current.type !== 'PAGE') {
    path.unshift(current.name);
    current = current.parent;
  }

  return path;
}
