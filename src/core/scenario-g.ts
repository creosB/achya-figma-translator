// Scenario G: Section-based Translation (Partial Page)
// Use Case: Only translate specific sections like footer

import {
  ScenarioGConfig,
  TranslationResult,
  TranslationError,
  ValidationResult,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingNamesOnPage,
  createNamingConfig,
} from '../core/naming-engine';
import { validateScenarioG } from '../core/validation';
import { createTranslationJob, completeJob, failJob } from '../core/transaction-manager';
import { calculateBoundingBox } from '../core/frame-analyzer';

/**
 * Execute Scenario G: Translate multiple selected frames (section-based)
 */
export async function executeScenarioG(
  frameIds: string[],
  languageCode: string,
  config: ScenarioGConfig
): Promise<TranslationResult> {
  const job = createTranslationJob('single_frame', [languageCode]);
  const errors: TranslationError[] = [];
  const warnings: string[] = [];
  const validations: ValidationResult[] = [];
  const createdNodes: string[] = [];
  const createdPages: string[] = [];

  try {
    // Validate configuration
    const preflightChecks = validateScenarioG(frameIds, config);
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    // Get source frames
    const sourceFrames: FrameNode[] = [];
    for (const frameId of frameIds) {
      const frame = await figma.getNodeByIdAsync(frameId);
      if (
        frame &&
        (frame.type === 'FRAME' || frame.type === 'COMPONENT' || frame.type === 'INSTANCE')
      ) {
        sourceFrames.push(frame as FrameNode);
      }
    }

    if (sourceFrames.length === 0) {
      throw new Error('No valid frames found to translate');
    }

    // Calculate bounding box of selection
    const boundingBox = calculateBoundingBox(sourceFrames);

    // Determine target location based on placement strategy
    let targetPage: PageNode;
    let existingNames: string[];

    switch (config.placement) {
      case 'new-page': {
        // Create new page
        const pageName = generateUniqueName(
          'Section',
          languageCode,
          getExistingPageNames(),
          createNamingConfig(config.naming)
        );
        targetPage = figma.createPage();
        targetPage.name = pageName;
        createdPages.push(targetPage.id);
        existingNames = [];
        break;
      }

      case 'existing-page': {
        // Use current page
        targetPage = figma.currentPage;
        existingNames = getExistingNamesOnPage(targetPage);
        break;
      }

      case 'same-page':
      default: {
        // Use current page
        targetPage = figma.currentPage;
        existingNames = getExistingNamesOnPage(targetPage);
        break;
      }
    }

    // Create a container frame for the section
    const containerName = generateUniqueName(
      `${sourceFrames[0].name}_Section`,
      languageCode,
      existingNames,
      createNamingConfig(config.naming)
    );

    const container = figma.createFrame();
    container.name = containerName;
    targetPage.appendChild(container);
    createdNodes.push(container.id);

    // Clone and position frames
    const clonedFrames: FrameNode[] = [];

    for (const sourceFrame of sourceFrames) {
      try {
        const clonedFrame = sourceFrame.clone();

        // Generate name
        clonedFrame.name = generateUniqueName(
          sourceFrame.name,
          languageCode,
          existingNames,
          createNamingConfig(config.naming)
        );

        // Calculate relative position
        if (config.maintainRelativePosition) {
          clonedFrame.x = sourceFrame.x - boundingBox.x;
          clonedFrame.y = sourceFrame.y - boundingBox.y;
        } else {
          clonedFrame.x = 0;
          clonedFrame.y = 0;
        }

        container.appendChild(clonedFrame);
        clonedFrames.push(clonedFrame);
        createdNodes.push(clonedFrame.id);
        existingNames.push(clonedFrame.name);

        // Apply translations
        await applyTranslationsToFrame(clonedFrame, languageCode, config.translations);
      } catch (frameError) {
        warnings.push(
          `Failed to clone frame ${sourceFrame.name}: ${frameError instanceof Error ? frameError.message : 'Unknown error'}`
        );
      }
    }

    // Resize container to fit all frames
    if (clonedFrames.length > 0) {
      const containerBounds = calculateBoundingBox(clonedFrames);
      container.resize(containerBounds.width + 40, containerBounds.height + 40);

      // Add padding
      for (const frame of clonedFrames) {
        frame.x += 20;
        frame.y += 20;
      }
    }

    // Position container on page
    if (config.placement === 'same-page') {
      // Place below the original section
      container.x = boundingBox.x;
      container.y = boundingBox.y + boundingBox.height + 100;
    } else {
      // Place at origin for new pages
      container.x = 0;
      container.y = 0;
    }

    // Switch to target page if different
    if (targetPage.id !== figma.currentPage.id) {
      figma.currentPage = targetPage;
    }

    // Complete the job
    completeJob(job, createdNodes, createdPages);

    return {
      success: errors.length === 0,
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
          code: 'SCENARIO_G_FAILED',
          affectedIds: frameIds,
          suggestions: ['Check frames exist', 'Verify permissions'],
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

/**
 * Get all existing page names
 */
function getExistingPageNames(): string[] {
  return figma.root.children
    .filter((node): node is PageNode => node.type === 'PAGE')
    .map(page => page.name);
}
