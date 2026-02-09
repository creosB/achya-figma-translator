// Scenario E: Multi-Language Master Page (All Languages in One View)
// Use Case: Design system documentation showing all language variants side-by-side

import {
  ScenarioEConfig,
  TranslationResult,
  TranslationError,
  ValidationResult,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingNamesOnPage,
  createNamingConfig,
} from '../core/naming-engine';
import { validateScenarioE } from '../core/validation';
import { createTranslationJob, completeJob, failJob } from '../core/transaction-manager';

/**
 * Execute Scenario E: Create a language matrix view on current page
 */
export async function executeScenarioE(
  frameId: string,
  config: ScenarioEConfig
): Promise<TranslationResult> {
  const job = createTranslationJob('matrix', config.languages);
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

    // Validate configuration
    const preflightChecks = validateScenarioE(sourceFrame as FrameNode, config);
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    const existingNames = getExistingNamesOnPage(figma.currentPage);

    // Create wrapper frame for the matrix
    const wrapperFrame = createMatrixWrapper(sourceFrame as FrameNode, config, existingNames);
    figma.currentPage.appendChild(wrapperFrame);
    createdNodes.push(wrapperFrame.id);

    // Add original frame (EN) to wrapper
    const originalClone = (sourceFrame as FrameNode).clone();
    originalClone.name = config.addLanguageLabels ? 'EN' : sourceFrame.name;
    wrapperFrame.appendChild(originalClone);
    createdNodes.push(originalClone.id);

    // Position original
    originalClone.x = 0;
    originalClone.y = config.addLanguageLabels ? 30 : 0; // Space for label

    // Add language label if enabled
    if (config.addLanguageLabels) {
      const label = createLanguageLabel('English', originalClone.width);
      wrapperFrame.appendChild(label);
      label.x = 0;
      label.y = 0;
    }

    // Create clones for each language
    let currentX = originalClone.x + originalClone.width + config.spacing;

    for (let i = 1; i < config.languages.length; i++) {
      const languageCode = config.languages[i];

      try {
        const clonedFrame = await createLanguageVariant(
          sourceFrame as FrameNode,
          languageCode,
          config,
          existingNames
        );

        // Position in matrix
        clonedFrame.x = currentX;
        clonedFrame.y = config.addLanguageLabels ? 30 : 0;
        wrapperFrame.appendChild(clonedFrame);
        createdNodes.push(clonedFrame.id);

        // Add language label if enabled
        if (config.addLanguageLabels) {
          const languageName = getLanguageName(languageCode);
          const label = createLanguageLabel(languageName, clonedFrame.width);
          label.x = currentX;
          label.y = 0;
          wrapperFrame.appendChild(label);
        }

        // Apply translations
        await applyTranslationsToFrame(
          clonedFrame,
          languageCode,
          config.translations?.get(languageCode)
        );

        currentX += clonedFrame.width + config.spacing;
      } catch (langError) {
        const error: TranslationError = {
          scenario: 'unknown',
          message: `Failed to create ${languageCode} variant: ${langError instanceof Error ? langError.message : 'Unknown error'}`,
          code: 'SCENARIO_E_LANGUAGE_FAILED',
          affectedIds: [frameId],
          suggestions: ['Check frame structure'],
          recoverable: true,
        };
        errors.push(error);
      }
    }

    // Set wrapper size to contain all variants
    wrapperFrame.resize(
      currentX - config.spacing,
      (sourceFrame as FrameNode).height + (config.addLanguageLabels ? 30 : 0)
    );

    // Configure auto-layout if enabled
    if (config.useAutoLayout) {
      wrapperFrame.layoutMode = config.layoutDirection === 'horizontal' ? 'HORIZONTAL' : 'VERTICAL';
      wrapperFrame.itemSpacing = config.spacing;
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
          code: 'SCENARIO_E_FAILED',
          affectedIds: [frameId],
          suggestions: ['Check frame exists', 'Verify canvas space'],
          recoverable: false,
        },
      ],
      warnings,
      validations,
    };
  }
}

/**
 * Create wrapper frame for the matrix
 */
function createMatrixWrapper(
  sourceFrame: FrameNode,
  _config: ScenarioEConfig,
  existingNames: string[]
): FrameNode {
  const wrapper = figma.createFrame();
  wrapper.name = generateUniqueName(
    `${sourceFrame.name} - i18n Matrix`,
    '',
    existingNames,
    createNamingConfig()
  );

  // Set initial size (will be adjusted)
  wrapper.resize(100, 100);

  // Position near source frame
  wrapper.x = sourceFrame.x;
  wrapper.y = sourceFrame.y + sourceFrame.height + 100;

  return wrapper;
}

/**
 * Create a language variant frame
 */
async function createLanguageVariant(
  sourceFrame: FrameNode,
  languageCode: string,
  config: ScenarioEConfig,
  existingNames: string[]
): Promise<FrameNode> {
  const clonedFrame = sourceFrame.clone();

  const baseName = config.addLanguageLabels ? languageCode.toUpperCase() : sourceFrame.name;
  clonedFrame.name = generateUniqueName(
    baseName,
    config.addLanguageLabels ? '' : languageCode,
    existingNames,
    createNamingConfig()
  );

  return clonedFrame;
}

/**
 * Create a language label text node
 */
function createLanguageLabel(languageName: string, width: number): TextNode {
  const label = figma.createText();
  label.name = `Label - ${languageName}`;

  // Set font (using default)
  label.fontName = { family: 'Inter', style: 'Regular' };
  label.fontSize = 12;
  label.characters = languageName;
  label.textAlignHorizontal = 'CENTER';
  label.textAlignVertical = 'CENTER';
  label.resize(width, 24);

  return label;
}

/**
 * Get language name from code
 */
function getLanguageName(code: string): string {
  const languageNames: Record<string, string> = {
    en: 'English',
    de: 'German',
    fr: 'French',
    es: 'Spanish',
    it: 'Italian',
    pt: 'Portuguese',
    ja: 'Japanese',
    ko: 'Korean',
    zh: 'Chinese',
    ru: 'Russian',
    ar: 'Arabic',
    nl: 'Dutch',
    pl: 'Polish',
    tr: 'Turkish',
    sv: 'Swedish',
  };
  return languageNames[code.toLowerCase()] || code.toUpperCase();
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
