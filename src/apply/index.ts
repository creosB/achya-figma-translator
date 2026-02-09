import { applyToNode } from './node-applier';
import { duplicatePage } from './page-duplicator';
import type { StringEntry } from '../types';
import { getNodePath, getNodeByPath, getTopLevelFrame } from '../utils/node-path';

/**
 * Multi-language apply options
 */
export interface MultiLanguageApplyOptions {
  entries: StringEntry[];
  mode: 'inPlace' | 'duplicateFrame' | 'newPage';
  selectedLanguages: string[];
}

/**
 * Calculate X position for per-language frame clones so languages do not overlap.
 */
export function calculateDuplicateFrameX(
  sourceX: number,
  sourceWidth: number,
  languageIndex: number,
  spacing = 100
): number {
  const safeIndex = Number.isFinite(languageIndex) ? Math.max(0, Math.floor(languageIndex)) : 0;
  const safeWidth = Number.isFinite(sourceWidth) ? Math.max(0, sourceWidth) : 0;
  const safeSpacing = Number.isFinite(spacing) ? Math.max(0, spacing) : 0;
  return sourceX + (safeWidth + safeSpacing) * (safeIndex + 1);
}

export function hasNonEmptyTranslation(entry: StringEntry, language: string): boolean {
  const translation = entry.translations?.[language];
  return typeof translation === 'string' && translation.trim().length > 0;
}

export function selectEntriesWithTranslation(
  entries: StringEntry[],
  language: string
): StringEntry[] {
  return entries.filter(entry => hasNonEmptyTranslation(entry, language));
}

/**
 * Apply translations to Figma nodes (legacy single-language support)
 */
export async function handleApplyTranslations(
  entries: Array<{
    key: string;
    nodeId: string;
    nodeIds?: string[];
    translations: { [lang: string]: string };
  }>,
  mode: 'inPlace' | 'duplicatePage'
): Promise<{ applied: number; failed: number; errors: string[] }> {
  console.log('[Apply] Starting apply translations:', entries.length, 'entries, mode:', mode);

  if (mode === 'duplicatePage') {
    console.log('[Apply] Duplicating page:', figma.currentPage.name);
    duplicatePage();
    console.log('[Apply] Duplicated to new page:', figma.currentPage.name);
  }

  let applied = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const entry of entries) {
    // For single-target apply, we take the first available translation
    const langs = Object.keys(entry.translations);
    if (langs.length === 0) continue;

    const target = entry.translations[langs[0]];

    // Support Applying to ALL instances if nodeIds are provided
    const nodeIdsToApply =
      entry.nodeIds && entry.nodeIds.length > 0 ? entry.nodeIds : [entry.nodeId];

    console.log(`[Apply] Processing ${entry.key}: ${nodeIdsToApply.length} instances`);

    for (const nodeId of nodeIdsToApply) {
      const result = await applyToNode(nodeId, target);

      if (result.success) {
        applied++;
        console.log('[Apply] SUCCESS: Applied to', nodeId);
      } else {
        failed++;
        errors.push(result.error || `Unknown error for ${nodeId}`);
        console.error('[Apply] ERROR:', result.error);
      }
    }
  }

  console.log('[Apply] Complete. Applied:', applied, 'Failed:', failed, 'Errors:', errors.length);

  figma.ui.postMessage({
    type: 'applyComplete',
    applied,
    failed,
    errors,
  });

  return { applied, failed, errors };
}

/**
 * Apply multi-language translations with three placement modes
 *
 * Mode A: inPlace - Overwrite original text nodes directly
 * Mode B: duplicateFrame - Clone frames, suffix with _LANG, place side-by-side
 * Mode C: newPage - Create new page per language
 */
export async function applyMultiLanguage(
  options: MultiLanguageApplyOptions
): Promise<{ applied: number; failed: number; errors: string[]; createdPages: string[] }> {
  const { entries, mode, selectedLanguages } = options;
  const sourcePageName = figma.currentPage.name;

  console.log(
    '[Multi-Language Apply] Starting:',
    entries.length,
    'entries, mode:',
    mode,
    'languages:',
    selectedLanguages
  );

  let totalApplied = 0;
  let totalFailed = 0;
  const allErrors: string[] = [];
  const createdPages: string[] = [];

  for (let languageIndex = 0; languageIndex < selectedLanguages.length; languageIndex++) {
    const language = selectedLanguages[languageIndex];
    const translatedEntries = selectEntriesWithTranslation(entries, language);
    console.log(`[Multi-Language Apply] Processing language: ${language}`);

    if (translatedEntries.length === 0) {
      console.log(
        `[Multi-Language Apply] Skipping ${language}: no non-empty translations in imported entries`
      );
      continue;
    }

    try {
      if (mode === 'inPlace') {
        // Mode A: Apply directly to original nodes
        const result = await applyInPlace(translatedEntries, language);
        totalApplied += result.applied;
        totalFailed += result.failed;
        allErrors.push(...result.errors);
      } else if (mode === 'duplicateFrame') {
        // Mode B: Clone frames and apply to clones
        const result = await applyDuplicateFrame(translatedEntries, language, languageIndex);
        totalApplied += result.applied;
        totalFailed += result.failed;
        allErrors.push(...result.errors);
      } else if (mode === 'newPage') {
        // Mode C: Create new page per language
        const result = await applyNewPage(translatedEntries, language, sourcePageName);
        totalApplied += result.applied;
        totalFailed += result.failed;
        allErrors.push(...result.errors);
        if (result.createdPageId) {
          createdPages.push(result.createdPageId);
        }
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[Multi-Language Apply] Error processing ${language}:`, errorMsg);
      allErrors.push(`Failed to process ${language}: ${errorMsg}`);
    }
  }

  console.log(
    '[Multi-Language Apply] Complete. Applied:',
    totalApplied,
    'Failed:',
    totalFailed,
    'Pages created:',
    createdPages.length
  );

  figma.ui.postMessage({
    type: 'applyComplete',
    applied: totalApplied,
    failed: totalFailed,
    errors: allErrors,
    createdPages,
  });

  return { applied: totalApplied, failed: totalFailed, errors: allErrors, createdPages };
}

/**
 * Mode A: Apply translations in-place (overwrite original nodes)
 */
async function applyInPlace(
  entries: StringEntry[],
  language: string
): Promise<{ applied: number; failed: number; errors: string[] }> {
  let applied = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const entry of entries) {
    const translation = entry.translations[language];
    if (!translation) {
      console.warn(`[Apply In-Place] No translation for ${entry.key} in ${language}`);
      continue;
    }

    // Get all node IDs to apply to (supports duplicates)
    const nodeIdsToApply =
      entry.nodeIds && entry.nodeIds.length > 0 ? entry.nodeIds : [entry.nodeId];

    for (const nodeId of nodeIdsToApply) {
      const result = await applyToNode(nodeId, translation);

      if (result.success) {
        applied++;
      } else {
        failed++;
        if (result.error) errors.push(result.error);
      }
    }
  }

  return { applied, failed, errors };
}

/**
 * Mode B: Duplicate frames and apply translations to clones
 */
async function applyDuplicateFrame(
  entries: StringEntry[],
  language: string,
  languageIndex: number
): Promise<{ applied: number; failed: number; errors: string[] }> {
  let applied = 0;
  let failed = 0;
  const errors: string[] = [];

  // Group entries by their parent frame (now returns { entry, nodeId } tuples)
  const frameGroups = await groupEntriesByFrame(entries);
  if (frameGroups.size === 0) {
    console.warn(`[Apply Duplicate Frame] No frame groups found for ${language}; skipping.`);
    return { applied, failed, errors };
  }

  for (const [frameId, frameItems] of frameGroups) {
    try {
      const frame = await figma.getNodeByIdAsync(frameId);
      if (
        !frame ||
        (frame.type !== 'FRAME' && frame.type !== 'COMPONENT' && frame.type !== 'INSTANCE')
      ) {
        console.warn(`[Apply Duplicate Frame] Frame not found or invalid type: ${frameId}`);
        continue;
      }

      const sourceFrame = frame as FrameNode;

      // Clone the frame
      const clonedFrame = sourceFrame.clone();
      clonedFrame.name = generateClonedFrameName(sourceFrame.name, language);

      // Position per language lane so multiple language clones remain visible.
      clonedFrame.x = calculateDuplicateFrameX(sourceFrame.x, sourceFrame.width, languageIndex);
      clonedFrame.y = sourceFrame.y;

      // Apply translations using path-based finding
      for (const item of frameItems) {
        const { entry, nodeId } = item;
        const originalNode = await figma.getNodeByIdAsync(nodeId);
        if (!originalNode) {
          console.warn(`[Apply Duplicate Frame] Original node not found: ${nodeId}`);
          continue;
        }

        const path = getNodePath(originalNode as SceneNode, sourceFrame);
        const targetNode = getNodeByPath(clonedFrame, path);

        if (targetNode && targetNode.type === 'TEXT') {
          const translation = entry.translations[language];
          if (translation) {
            try {
              const textNode = targetNode as TextNode;
              if (textNode.fontName !== figma.mixed) {
                await figma.loadFontAsync(textNode.fontName as FontName);
              }
              textNode.characters = translation;
              applied++;
            } catch (error) {
              const errorMsg = error instanceof Error ? error.message : 'Unknown error';
              console.warn(
                `[Apply Duplicate Frame] Failed to apply to node ${targetNode.id}:`,
                errorMsg
              );
              failed++;
              errors.push(`Failed to apply to ${entry.key}: ${errorMsg}`);
            }
          }
        } else {
          console.warn(
            `[Apply Duplicate Frame] Target node not found or not text for entry: ${entry.key}`
          );
          failed++;
        }
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[Apply Duplicate Frame] Error processing frame ${frameId}:`, errorMsg);
      errors.push(`Frame ${frameId}: ${errorMsg}`);
    }
  }

  return { applied, failed, errors };
}

/**
 * Mode C: Create new page per language
 */
async function applyNewPage(
  entries: StringEntry[],
  language: string,
  sourcePageName: string
): Promise<{ applied: number; failed: number; errors: string[]; createdPageId?: string }> {
  let applied = 0;
  let failed = 0;
  const errors: string[] = [];

  try {
    // Group entries by their parent frame before creating the page
    // so empty/invalid groups do not create blank pages.
    const frameGroups = await groupEntriesByFrame(entries);
    if (frameGroups.size === 0) {
      console.warn(
        `[Apply New Page] No frame groups found for ${language}; skipping page creation.`
      );
      return { applied, failed, errors };
    }

    // Create new page
    const newPage = figma.createPage();
    newPage.name = generatePageName(sourcePageName, language);

    // Clone all frames to new page
    for (const [frameId, frameItems] of frameGroups) {
      try {
        const frame = await figma.getNodeByIdAsync(frameId);
        if (
          !frame ||
          (frame.type !== 'FRAME' && frame.type !== 'COMPONENT' && frame.type !== 'INSTANCE')
        ) {
          console.warn(`[Apply New Page] Frame not found or invalid type: ${frameId}`);
          continue;
        }

        const sourceFrame = frame as FrameNode;
        const clonedFrame = sourceFrame.clone();
        newPage.appendChild(clonedFrame);

        // Apply translations
        for (const item of frameItems) {
          const { entry, nodeId } = item;
          const originalNode = await figma.getNodeByIdAsync(nodeId);
          if (!originalNode) {
            console.warn(`[Apply New Page] Original node not found: ${nodeId}`);
            continue;
          }

          const path = getNodePath(originalNode as SceneNode, sourceFrame);
          const targetNode = getNodeByPath(clonedFrame, path);

          if (targetNode && targetNode.type === 'TEXT') {
            const translation = entry.translations[language];
            if (translation) {
              try {
                const textNode = targetNode as TextNode;
                if (textNode.fontName !== figma.mixed) {
                  await figma.loadFontAsync(textNode.fontName as FontName);
                }
                textNode.characters = translation;
                applied++;
              } catch (error) {
                const errorMsg = error instanceof Error ? error.message : 'Unknown error';
                console.warn(
                  `[Apply New Page] Failed to apply to node ${targetNode.id}:`,
                  errorMsg
                );
                failed++;
                errors.push(`Failed to apply to ${entry.key}: ${errorMsg}`);
              }
            }
          } else {
            console.warn(
              `[Apply New Page] Target node not found or not text for entry: ${entry.key}`
            );
            failed++;
          }
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        console.error(`[Apply New Page] Error processing frame ${frameId}:`, errorMsg);
        errors.push(`Frame ${frameId}: ${errorMsg}`);
      }
    }

    return { applied, failed, errors, createdPageId: newPage.id };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[Apply New Page] Error creating page:`, errorMsg);
    errors.push(`Failed to create page: ${errorMsg}`);
    return { applied, failed, errors };
  }
}

/**
 * Group entries by their parent frame
 */
async function groupEntriesByFrame(
  entries: StringEntry[]
): Promise<Map<string, { entry: StringEntry; nodeId: string }[]>> {
  const groups = new Map<string, { entry: StringEntry; nodeId: string }[]>();

  for (const entry of entries) {
    // Iterate ALL instances for this entry
    const nodeIds = entry.nodeIds && entry.nodeIds.length > 0 ? entry.nodeIds : [entry.nodeId];

    for (const nodeId of nodeIds) {
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node) continue;

      const topLevelFrame = getTopLevelFrame(node as SceneNode);
      if (!topLevelFrame) continue;

      const frameId = topLevelFrame.id;

      if (!groups.has(frameId)) {
        groups.set(frameId, []);
      }

      // Store both the entry and the specific instance node ID
      groups.get(frameId)!.push({ entry, nodeId });
    }
  }

  return groups;
}

/**
 * Generate name for cloned frame with language suffix
 */
function generateClonedFrameName(originalName: string, language: string): string {
  // Check if name already has language suffix
  const suffix = `_${language.toUpperCase()}`;

  // Check for collision
  let newName = `${originalName}${suffix}`;
  let counter = 1;

  while (figma.currentPage.findOne(n => n.name === newName)) {
    newName = `${originalName}${suffix}-${counter}`;
    counter++;
  }

  return newName;
}

/**
 * Generate name for new page with language suffix
 */
function generatePageName(originalName: string, language: string): string {
  const suffix = `_${language.toUpperCase()}`;

  // Check for collision
  let newName = `${originalName}${suffix}`;
  let counter = 1;

  const existingPages = figma.root.children.filter(n => n.type === 'PAGE');
  while (existingPages.some(p => p.name === newName)) {
    newName = `${originalName}${suffix}-${counter}`;
    counter++;
  }

  return newName;
}

/**
 * Highlight a node on the canvas
 */
export async function handleHighlightNode(nodeId: string): Promise<void> {
  console.log('[Highlight] Looking for node:', nodeId);

  try {
    const node = await figma.getNodeByIdAsync(nodeId);

    if (!node) {
      console.error('[Highlight] Node not found:', nodeId);
      figma.ui.postMessage({
        type: 'highlightError',
        error: 'Node not found. It may have been deleted.',
      });
      return;
    }

    // Select the node
    figma.currentPage.selection = [node as SceneNode];

    // Scroll to view the node
    figma.viewport.scrollAndZoomIntoView([node as SceneNode]);

    console.log('[Highlight] Node highlighted and viewport centered');

    figma.ui.postMessage({
      type: 'highlightSuccess',
      nodeId,
    });
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : 'Unknown error';
    console.error('[Highlight] Error:', errorMessage);
    figma.ui.postMessage({
      type: 'highlightError',
      error: 'Failed to highlight node: ' + errorMessage,
    });
  }
}
