// Scenario D: Full Page Translation
// Use Case: Translate entire page at once

import {
  ScenarioDConfig,
  TranslationResult,
  TranslationError,
  ValidationResult,
  TranslationProgress,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingPageNames,
  createNamingConfig,
} from '../core/naming-engine';
import { validateScenarioD } from '../core/validation';
import { createTranslationJob, completeJob, failJob, startJob } from '../core/transaction-manager';

/**
 * Execute Scenario D: Translate entire page to multiple languages
 */
export async function executeScenarioD(
  config: ScenarioDConfig,
  onProgress?: (progress: TranslationProgress) => void
): Promise<TranslationResult> {
  const job = createTranslationJob('page_clone', config.targetLanguages);
  const errors: TranslationError[] = [];
  const warnings: string[] = [];
  const validations: ValidationResult[] = [];
  const createdNodes: string[] = [];
  const createdPages: string[] = [];

  try {
    const sourcePage = figma.currentPage;
    const existingPageNames = getExistingPageNames();

    // Validate configuration
    const preflightChecks = validateScenarioD(config, existingPageNames);
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    startJob(job);

    const totalLanguages = config.targetLanguages.length;
    const namingConfig = createNamingConfig(config.naming);

    // Process languages based on batch method
    if (config.batchMethod === 'sequential') {
      // Sequential processing
      for (let i = 0; i < config.targetLanguages.length; i++) {
        const languageCode = config.targetLanguages[i];

        if (onProgress) {
          onProgress({
            currentOperation: `Creating ${languageCode.toUpperCase()} version`,
            currentLanguage: languageCode,
            percentage: Math.round((i / totalLanguages) * 100),
            processed: i,
            total: totalLanguages,
          });
        }

        try {
          await translatePageToLanguage(
            sourcePage,
            languageCode,
            namingConfig,
            existingPageNames,
            config.scope,
            createdPages,
            createdNodes,
            warnings
          );
        } catch (langError) {
          const error: TranslationError = {
            scenario: 'unknown',
            message: `Failed to create ${languageCode} version: ${langError instanceof Error ? langError.message : 'Unknown error'}`,
            code: 'SCENARIO_D_LANGUAGE_FAILED',
            affectedIds: [sourcePage.id],
            suggestions: ['Check page structure', 'Verify language code'],
            recoverable: true,
          };
          errors.push(error);
        }
      }
    } else {
      // Parallel processing
      const promises = config.targetLanguages.map((languageCode, index) =>
        translatePageToLanguage(
          sourcePage,
          languageCode,
          namingConfig,
          existingPageNames,
          config.scope,
          createdPages,
          createdNodes,
          warnings
        )
          .then(() => {
            if (onProgress) {
              onProgress({
                currentOperation: `Creating translations`,
                currentLanguage: languageCode,
                percentage: Math.round(((index + 1) / totalLanguages) * 100),
                processed: index + 1,
                total: totalLanguages,
              });
            }
          })
          .catch(langError => {
            const error: TranslationError = {
              scenario: 'unknown',
              message: `Failed to create ${languageCode} version: ${langError instanceof Error ? langError.message : 'Unknown error'}`,
              code: 'SCENARIO_D_LANGUAGE_FAILED',
              affectedIds: [sourcePage.id],
              suggestions: ['Check page structure'],
              recoverable: true,
            };
            errors.push(error);
          })
      );

      await Promise.all(promises);
    }

    if (onProgress) {
      onProgress({
        currentOperation: 'Complete',
        percentage: 100,
        processed: totalLanguages,
        total: totalLanguages,
      });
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
          code: 'SCENARIO_D_FAILED',
          affectedIds: [figma.currentPage.id],
          suggestions: ['Check page content', 'Verify permissions'],
          recoverable: false,
        },
      ],
      warnings,
      validations,
    };
  }
}

/**
 * Translate a page to a specific language
 */
async function translatePageToLanguage(
  sourcePage: PageNode,
  languageCode: string,
  namingConfig: ReturnType<typeof createNamingConfig>,
  existingPageNames: string[],
  scope: {
    includeHidden: boolean;
    includeComponentInstances: boolean;
    maintainScrollPositions: boolean;
    maintainPrototypeLinks: boolean;
  },
  createdPages: string[],
  createdNodes: string[],
  warnings: string[]
): Promise<void> {
  // Generate unique page name
  const pageName = generateUniqueName(
    sourcePage.name,
    languageCode,
    existingPageNames,
    namingConfig
  );

  // Create new page
  const newPage = figma.createPage();
  newPage.name = pageName;
  createdPages.push(newPage.id);
  existingPageNames.push(pageName);

  // Clone all children from source page
  for (const child of sourcePage.children) {
    // Skip hidden if not included
    if (!scope.includeHidden && child.visible === false) {
      continue;
    }

    // Skip instances if not included
    if (!scope.includeComponentInstances && child.type === 'INSTANCE') {
      continue;
    }

    try {
      const clone = child.clone();
      newPage.appendChild(clone);
      createdNodes.push(clone.id);

      // Apply translations to text nodes in this clone
      await applyTranslationsToNode(clone, languageCode);
    } catch (cloneError) {
      warnings.push(
        `Failed to clone ${child.name}: ${cloneError instanceof Error ? cloneError.message : 'Unknown error'}`
      );
    }
  }

  // Note: Prototype links and scroll positions would be handled here
  // if maintainPrototypeLinks and maintainScrollPositions are true
  if (!scope.maintainPrototypeLinks) {
    warnings.push('Prototype links may have been broken during page cloning');
  }
}

/**
 * Apply translations to a node and its children
 */
async function applyTranslationsToNode(
  node: SceneNode,
  languageCode: string,
  translations?: Record<string, string>
): Promise<void> {
  if (node.type === 'TEXT') {
    // Load font and prepare for translation
    if (node.fontName !== figma.mixed) {
      await figma.loadFontAsync(node.fontName as FontName);
    }

    // Apply translation if available
    if (translations) {
      const key = generateKeyFromNode(node as TextNode);
      const translation = translations[key];
      if (translation !== undefined) {
        try {
          (node as TextNode).characters = translation;
        } catch (error) {
          console.warn(`Failed to apply translation to node ${node.id}:`, error);
        }
      }
    }
  }

  if ('children' in node) {
    for (const child of node.children) {
      await applyTranslationsToNode(child as SceneNode, languageCode, translations);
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
