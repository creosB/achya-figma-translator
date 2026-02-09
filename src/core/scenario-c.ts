// Scenario C: Frame to Existing Page (Merge Strategy)
// Use Case: Add translated frame to existing "German Versions" page

import {
  ScenarioCConfig,
  TranslationResult,
  TranslationError,
  ValidationResult,
  PositionConfig,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingNamesOnPage,
  createNamingConfig,
} from '../core/naming-engine';
import { validateScenarioC } from '../core/validation';
import { createTranslationJob, completeJob, failJob } from '../core/transaction-manager';

/**
 * Execute Scenario C: Translate frame and add to existing page
 */
export async function executeScenarioC(
  frameId: string,
  config: ScenarioCConfig
): Promise<TranslationResult> {
  const job = createTranslationJob('single_frame', []);
  const errors: TranslationError[] = [];
  const warnings: string[] = [];
  const validations: ValidationResult[] = [];
  const createdNodes: string[] = [];

  try {
    // Get the source frame
    const sourceFrame = await figma.getNodeByIdAsync(frameId);
    if (!sourceFrame || sourceFrame.type !== 'FRAME') {
      throw new Error(`Frame not found or invalid type: ${frameId}`);
    }

    // Get the target page
    const targetPage = await figma.getNodeByIdAsync(config.targetPageId);
    if (!targetPage || targetPage.type !== 'PAGE') {
      throw new Error(`Target page not found: ${config.targetPageId}`);
    }

    // Validate configuration
    const preflightChecks = validateScenarioC(
      sourceFrame as FrameNode,
      config,
      targetPage as PageNode
    );
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    // Check for name collision on target page
    const existingNames = getExistingNamesOnPage(targetPage as PageNode);
    const nameExists = existingNames.includes(sourceFrame.name);

    if (nameExists) {
      switch (config.collisionStrategy) {
        case 'cancel': {
          throw new Error(`Frame "${sourceFrame.name}" already exists on target page.`);
        }
        case 'replace': {
          // Remove existing frame with same name
          const existingFrame = targetPage.children.find(c => c.name === sourceFrame.name);
          if (existingFrame) {
            if (config.showVisualDiff) {
              // TODO: Implement visual diff preview
              warnings.push(
                `Replacing existing frame "${sourceFrame.name}" without visual diff (not yet implemented)`
              );
            }
            existingFrame.remove();
          }
          break;
        }
        case 'auto-rename':
        default:
          // Will generate unique name below
          break;
      }
    }

    // Clone the frame
    const clonedFrame = (sourceFrame as FrameNode).clone();

    // Generate name (with collision handling if needed)
    const namingConfig = createNamingConfig(config.naming);
    if (config.naming.pattern !== 'replace') {
      clonedFrame.name = generateUniqueName(
        sourceFrame.name,
        '', // No language suffix for existing page strategy
        existingNames,
        namingConfig
      );
    } else {
      clonedFrame.name = sourceFrame.name;
    }

    // Position the frame
    positionFrameOnPage(
      clonedFrame,
      sourceFrame as FrameNode,
      config.position,
      targetPage as PageNode
    );

    // Add to target page
    (targetPage as PageNode).appendChild(clonedFrame);
    createdNodes.push(clonedFrame.id);

    // Apply translations
    await applyTranslationsToFrame(clonedFrame, '', config.translations);

    // Switch to target page
    figma.currentPage = targetPage as PageNode;

    // Complete the job
    completeJob(job, createdNodes, []);

    return {
      success: true,
      jobId: job.id,
      createdPages: [],
      createdNodes,
      errors,
      warnings,
      validations,
    };
  } catch (error) {
    failJob(job, error instanceof Error ? error.message : 'Unknown error');

    return {
      success: false,
      jobId: job.id,
      createdPages: [],
      createdNodes,
      errors: [
        {
          scenario: 'unknown',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'SCENARIO_C_FAILED',
          affectedIds: [frameId],
          suggestions: ['Check frame and target page exist', 'Verify permissions'],
          recoverable: false,
        },
      ],
      warnings,
      validations,
    };
  }
}

/**
 * Position frame on target page based on configuration
 */
function positionFrameOnPage(
  clonedFrame: FrameNode,
  sourceFrame: FrameNode,
  positionConfig: PositionConfig,
  targetPage: PageNode
): void {
  switch (positionConfig.strategy) {
    case 'manual': {
      clonedFrame.x = positionConfig.x ?? 0;
      clonedFrame.y = positionConfig.y ?? 0;
      break;
    }

    case 'relative': {
      // Position relative to similar frames on target page
      const referenceFrame = findReferenceFrame(targetPage, sourceFrame.name);
      if (referenceFrame) {
        clonedFrame.x = referenceFrame.x + (positionConfig.offsetX ?? 100);
        clonedFrame.y = referenceFrame.y + (positionConfig.offsetY ?? 0);
      } else {
        clonedFrame.x = 0;
        clonedFrame.y = 0;
      }
      break;
    }

    case 'auto':
    default: {
      // Auto-arrange: find empty space
      const position = findEmptySpace(targetPage, clonedFrame.width, clonedFrame.height);
      clonedFrame.x = position.x;
      clonedFrame.y = position.y;
      break;
    }
  }
}

/**
 * Find a reference frame with similar name on target page
 */
function findReferenceFrame(page: PageNode, name: string): FrameNode | null {
  // Look for frames with similar base name
  for (const child of page.children) {
    if (child.type === 'FRAME' || child.type === 'COMPONENT') {
      // Simple similarity check: shared words
      const childWords = child.name.toLowerCase().split(/[_\s-]+/);
      const nameWords = name.toLowerCase().split(/[_\s-]+/);
      const sharedWords = childWords.filter(w => nameWords.includes(w));

      if (sharedWords.length > 0) {
        return child as FrameNode;
      }
    }
  }
  return null;
}

/**
 * Find empty space on page for new frame
 */
function findEmptySpace(
  page: PageNode,
  frameWidth: number,
  frameHeight: number
): { x: number; y: number } {
  const spacing = 100;
  const maxX = 3000; // Approximate canvas limit
  const maxY = 3000;

  // Simple grid-based placement
  let x = 0;
  let y = 0;

  for (const child of page.children) {
    if (child.type === 'FRAME' || child.type === 'COMPONENT' || child.type === 'INSTANCE') {
      const childRight = child.x + child.width;
      const childBottom = child.y + child.height;

      // Try to place to the right
      if (childRight + spacing + frameWidth < maxX) {
        x = Math.max(x, childRight + spacing);
      }

      // Or below
      if (childBottom + spacing + frameHeight < maxY) {
        y = Math.max(y, childBottom + spacing);
      }
    }
  }

  return { x, y };
}

/**
 * Apply translations to all text nodes in a frame
 */
async function applyTranslationsToFrame(
  frame: FrameNode,
  _languageCode: string,
  translations?: Record<string, string>
): Promise<void> {
  const textNodes: TextNode[] = [];

  function traverse(node: SceneNode): void {
    if (node.type === 'TEXT') {
      textNodes.push(node);
    }
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child as SceneNode);
      }
    }
  }

  for (const child of frame.children) {
    traverse(child as SceneNode);
  }

  // Load fonts
  const fontPromises: Promise<void>[] = [];
  for (const textNode of textNodes) {
    if (textNode.fontName !== figma.mixed) {
      fontPromises.push(figma.loadFontAsync(textNode.fontName as FontName));
    }
  }
  await Promise.all(fontPromises);

  // Apply translations if provided
  if (translations && Object.keys(translations).length > 0) {
    for (const textNode of textNodes) {
      const key = generateKeyFromNode(textNode);
      const translation = translations[key];

      if (translation !== undefined) {
        try {
          textNode.characters = translation;
        } catch (error) {
          console.warn(`Failed to apply translation to node ${textNode.id}:`, error);
        }
      }
    }
  }
}

/**
 * Generate a key from a text node
 */
function generateKeyFromNode(textNode: TextNode): string {
  const text = textNode.characters || '';
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .slice(0, 3);
  const prefix = words.join('_') || 'untitled';
  return `${prefix}_${textNode.id.replace(':', '_')}`;
}
