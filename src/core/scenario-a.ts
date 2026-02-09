// Scenario A: Single Frame - Same Page (Side-by-Side)
// Use Case: Designer wants to see German version next to English version for comparison

import {
  ScenarioAConfig,
  TranslationResult,
  FrameAnalysis,
  ValidationResult,
  TranslationError,
  PositionConfig,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingNamesOnPage,
  createNamingConfig,
} from '../core/naming-engine';
import { analyzeFrame } from '../core/frame-analyzer';
import { validateScenarioA } from '../core/validation';
import { createTranslationJob, completeJob, failJob } from '../core/transaction-manager';

/**
 * Execute Scenario A: Translate a single frame and place it side-by-side on the same page
 */
export async function executeScenarioA(
  frameId: string,
  config: ScenarioAConfig
): Promise<TranslationResult> {
  const job = createTranslationJob('single_frame', config.targetLanguages);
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

    // Analyze the frame
    const frameAnalysis = analyzeFrame(sourceFrame as FrameNode);

    // Validate configuration
    const preflightChecks = validateScenarioA(sourceFrame as FrameNode, config);
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    // Get existing names for collision detection
    const existingNames = getExistingNamesOnPage(figma.currentPage);

    // Process each target language
    for (const languageCode of config.targetLanguages) {
      try {
        // Clone the frame
        const clonedFrame = await cloneFrameForTranslation(
          sourceFrame as FrameNode,
          languageCode,
          config,
          existingNames
        );

        // Position the cloned frame
        positionClonedFrame(clonedFrame, sourceFrame as FrameNode, config.position, frameAnalysis);

        // Apply translations to text nodes in the cloned frame
        const languageTranslations = config.translations?.get(languageCode);
        await applyTranslationsToFrame(clonedFrame, languageCode, languageTranslations);

        createdNodes.push(clonedFrame.id);
        existingNames.push(clonedFrame.name); // Track for next iteration
      } catch (langError) {
        const error: TranslationError = {
          scenario: 'unknown',
          message: `Failed to create ${languageCode} version: ${langError instanceof Error ? langError.message : 'Unknown error'}`,
          code: 'SCENARIO_A_LANGUAGE_FAILED',
          affectedIds: [frameId],
          suggestions: ['Check frame structure', 'Verify language code is valid'],
          recoverable: true,
        };
        errors.push(error);
      }
    }

    // Complete the job
    completeJob(job, createdNodes, []);

    return {
      success: errors.length === 0,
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
          code: 'SCENARIO_A_FAILED',
          affectedIds: [frameId],
          suggestions: ['Check frame exists', 'Verify permissions'],
          recoverable: false,
        },
      ],
      warnings,
      validations,
    };
  }
}

/**
 * Clone a frame for translation
 */
async function cloneFrameForTranslation(
  sourceFrame: FrameNode,
  languageCode: string,
  config: ScenarioAConfig,
  existingNames: string[]
): Promise<FrameNode> {
  // Clone the frame
  const clonedFrame = sourceFrame.clone();

  // Generate unique name
  const namingConfig = createNamingConfig(config.naming);
  const uniqueName = generateUniqueName(
    sourceFrame.name,
    languageCode,
    existingNames,
    namingConfig
  );
  clonedFrame.name = uniqueName;

  // Add to current page
  figma.currentPage.appendChild(clonedFrame);

  return clonedFrame;
}

/**
 * Position the cloned frame based on configuration
 */
function positionClonedFrame(
  clonedFrame: FrameNode,
  sourceFrame: FrameNode,
  positionConfig: PositionConfig,
  frameAnalysis: FrameAnalysis
): void {
  const sourceX = sourceFrame.x;
  const sourceY = sourceFrame.y;
  const sourceWidth = sourceFrame.width;
  const sourceHeight = sourceFrame.height;

  let targetX: number;
  let targetY: number;

  switch (positionConfig.strategy) {
    case 'manual': {
      targetX = positionConfig.x ?? sourceX + sourceWidth + 100;
      targetY = positionConfig.y ?? sourceY;
      break;
    }

    case 'relative': {
      targetX = sourceX + (positionConfig.offsetX ?? 100);
      targetY = sourceY + (positionConfig.offsetY ?? 0);
      break;
    }

    case 'auto':
    default: {
      // Auto-detect based on auto-layout direction
      if (frameAnalysis.hasAutoLayout && frameAnalysis.layoutDirection) {
        if (frameAnalysis.layoutDirection === 'HORIZONTAL') {
          // Place to the right
          targetX = sourceX + sourceWidth + (positionConfig.spacing ?? 40);
          targetY = sourceY;
        } else {
          // Place below
          targetX = sourceX;
          targetY = sourceY + sourceHeight + (positionConfig.spacing ?? 40);
        }
      } else {
        // Default: place to the right
        targetX = sourceX + sourceWidth + (positionConfig.spacing ?? 100);
        targetY = sourceY;
      }
      break;
    }
  }

  clonedFrame.x = targetX;
  clonedFrame.y = targetY;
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

  // Collect all text nodes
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

  // Load fonts before applying translations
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
      // Generate key for this text node (same as scanner does)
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
 * Generate a key from a text node (matching to scanner's key generation)
 */
function generateKeyFromNode(textNode: TextNode): string {
  // This should match the key generation in the scanner
  // Using a simplified approach that matches to pattern: text_nodeId
  const text = textNode.characters || '';
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .slice(0, 3);
  const prefix = words.join('_') || 'untitled';
  return `${prefix}_${textNode.id.replace(':', '_')}`;
}

/**
 * Check if there's enough space on the canvas for side-by-side placement
 */
export function checkCanvasSpace(
  sourceFrame: FrameNode,
  targetLanguagesCount: number,
  spacing: number = 100
): { hasSpace: boolean; requiredWidth: number; availableWidth: number } {
  const sourceWidth = sourceFrame.width;
  const requiredWidth = sourceWidth * (targetLanguagesCount + 1) + spacing * targetLanguagesCount;

  // Estimate available canvas space (Figma canvas is approximately 4000px wide)
  const canvasWidth = 4000;
  const availableWidth = canvasWidth - sourceFrame.x;

  return {
    hasSpace: availableWidth >= requiredWidth,
    requiredWidth,
    availableWidth,
  };
}

/**
 * Calculate optimal spacing for multiple language variants
 */
export function calculateOptimalSpacing(
  frameWidth: number,
  languageCount: number,
  minSpacing: number = 40,
  maxSpacing: number = 200
): number {
  const canvasWidth = 4000; // Approximate Figma canvas width
  const totalFramesWidth = frameWidth * (languageCount + 1);
  const availableSpace = canvasWidth - totalFramesWidth;
  const spacing = Math.floor(availableSpace / languageCount);

  return Math.max(minSpacing, Math.min(maxSpacing, spacing));
}
