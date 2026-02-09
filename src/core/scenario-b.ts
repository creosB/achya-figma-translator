// Scenario B: Single Frame - New Page
// Use Case: Clean separation - English on Page 1, German on Page 2

import {
  ScenarioBConfig,
  TranslationResult,
  TranslationError,
  ValidationResult,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingPageNames,
  createNamingConfig,
} from '../core/naming-engine';
import { validateScenarioB } from '../core/validation';
import { createTranslationJob, completeJob, failJob } from '../core/transaction-manager';

/**
 * Execute Scenario B: Translate a single frame to a new page
 */
export async function executeScenarioB(
  frameId: string,
  config: ScenarioBConfig
): Promise<TranslationResult> {
  const job = createTranslationJob('single_frame', [config.targetLanguage]);
  const errors: TranslationError[] = [];
  const warnings: string[] = [];
  const validations: ValidationResult[] = [];
  const createdNodes: string[] = [];
  const createdPages: string[] = [];

  try {
    // Get the source frame
    const sourceFrame = await figma.getNodeByIdAsync(frameId);
    if (!sourceFrame || sourceFrame.type !== 'FRAME') {
      throw new Error(`Frame not found or invalid type: ${frameId}`);
    }

    // Validate configuration
    const existingPageNames = getExistingPageNames();
    const preflightChecks = validateScenarioB(sourceFrame as FrameNode, config, existingPageNames);
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    // Check for page name collision
    const namingConfig = createNamingConfig(config.naming);
    const basePageName = generateUniqueName(
      sourceFrame.name,
      config.targetLanguage,
      existingPageNames,
      namingConfig
    );

    let pageName = basePageName;
    const pageExists = existingPageNames.includes(pageName);

    if (pageExists) {
      switch (config.collisionStrategy) {
        case 'rename': {
          pageName = generateUniqueName(
            sourceFrame.name,
            config.targetLanguage,
            existingPageNames,
            { ...namingConfig, appendNumberIfExists: true }
          );
          break;
        }
        case 'replace': {
          // Find and remove existing page
          const existingPage = figma.root.children.find(
            p => p.type === 'PAGE' && p.name === pageName
          );
          if (existingPage) {
            existingPage.remove();
          }
          break;
        }
        case 'prompt':
        default:
          throw new Error(`Page "${pageName}" already exists. Choose a different strategy.`);
      }
    }

    // Create new page
    const newPage = figma.createPage();
    newPage.name = pageName;
    createdPages.push(newPage.id);

    // Clone the frame
    const clonedFrame = (sourceFrame as FrameNode).clone();

    // Apply naming based on suffix strategy
    if (config.suffixStrategy === 'frame') {
      clonedFrame.name = generateUniqueName(
        sourceFrame.name,
        config.targetLanguage,
        [],
        namingConfig
      );
    } else {
      // Page is suffixed, frame keeps original name
      clonedFrame.name = sourceFrame.name;
    }

    // Add to new page at origin
    newPage.appendChild(clonedFrame);
    clonedFrame.x = 0;
    clonedFrame.y = 0;
    createdNodes.push(clonedFrame.id);

    // Apply translations
    await applyTranslationsToFrame(clonedFrame, config.targetLanguage, config.translations);

    // Switch to new page
    figma.currentPage = newPage;

    // Complete the job
    completeJob(job, createdNodes, createdPages);

    return {
      success: true,
      jobId: job.id,
      createdPages,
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
      createdPages,
      createdNodes,
      errors: [
        {
          scenario: 'unknown',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'SCENARIO_B_FAILED',
          affectedIds: [frameId],
          suggestions: ['Check frame exists', 'Verify page name is unique'],
          recoverable: false,
        },
      ],
      warnings,
      validations,
    };
  }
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
