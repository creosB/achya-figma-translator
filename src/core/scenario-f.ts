// Scenario F: Component-aware Translation
// Use Case: Translating components without breaking instances

import {
  ScenarioFConfig,
  TranslationResult,
  TranslationError,
  ValidationResult,
} from '../types/translation';
import {
  generateUniqueName,
  getExistingNamesOnPage,
  createNamingConfig,
} from '../core/naming-engine';
import { validateScenarioF } from '../core/validation';
import { createTranslationJob, completeJob, failJob } from '../core/transaction-manager';

/**
 * Execute Scenario F: Translate component with awareness of instances
 */
export async function executeScenarioF(
  componentId: string,
  languageCode: string,
  config: ScenarioFConfig
): Promise<TranslationResult> {
  const job = createTranslationJob('component_translation', [languageCode]);
  const errors: TranslationError[] = [];
  const warnings: string[] = [];
  const validations: ValidationResult[] = [];
  const createdNodes: string[] = [];
  const createdPages: string[] = [];

  try {
    // Get the component
    const component = await figma.getNodeByIdAsync(componentId);
    if (!component) {
      throw new Error(`Component not found: ${componentId}`);
    }

    const isMainComponent = component.type === 'COMPONENT' || component.type === 'COMPONENT_SET';

    // Validate configuration
    const preflightChecks = validateScenarioF(component as FrameNode, config);
    validations.push(...preflightChecks.map(c => c.result));

    const blockingValidation = preflightChecks.find(v => v.blocking && !v.result.valid);
    if (blockingValidation) {
      throw new Error(`Validation failed: ${blockingValidation.result.message}`);
    }

    if (isMainComponent) {
      // Handle main component translation
      switch (config.mainComponentStrategy) {
        case 'skip': {
          warnings.push('Main component translation skipped as per configuration');
          break;
        }

        case 'translate-direct': {
          warnings.push('Translating main component directly. This will affect all instances!');
          await translateMainComponent(
            component as ComponentNode,
            languageCode,
            config.translations
          );
          break;
        }

        case 'create-variants':
        default: {
          // Create language variant as new component
          const variantComponent = await createLanguageVariant(
            component as ComponentNode,
            languageCode,
            config
          );
          createdNodes.push(variantComponent.id);
          break;
        }
      }
    } else {
      // Regular frame/instance - translate normally
      await translateFrame(component as FrameNode, languageCode, config.translations);
      createdNodes.push(component.id);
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
          scenario: 'component_detachment',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'SCENARIO_F_FAILED',
          affectedIds: [componentId],
          suggestions: ['Check component exists', 'Verify permissions'],
          recoverable: false,
        },
      ],
      warnings,
      validations,
    };
  }
}

/**
 * Translate a main component directly (affects all instances)
 */
async function translateMainComponent(
  component: ComponentNode,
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

  // Get all children of the component
  for (const child of component.children) {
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
 * Create a language variant of a component
 */
async function createLanguageVariant(
  component: ComponentNode,
  languageCode: string,
  config: ScenarioFConfig
): Promise<ComponentNode> {
  // Determine target location
  let targetPage: PageNode;

  if (config.targetPageId) {
    const page = await figma.getNodeByIdAsync(config.targetPageId);
    if (page && page.type === 'PAGE') {
      targetPage = page as PageNode;
    } else {
      targetPage = figma.currentPage;
    }
  } else {
    targetPage = figma.currentPage;
  }

  // Create new component
  const newComponent = figma.createComponent();
  newComponent.name = generateUniqueName(
    component.name,
    languageCode,
    getExistingNamesOnPage(targetPage),
    createNamingConfig({ separator: '/' })
  );

  // Clone children from original component
  for (const child of component.children) {
    const clone = child.clone();
    newComponent.appendChild(clone);
  }

  // Copy component properties
  newComponent.resize(component.width, component.height);

  // Add to target page
  targetPage.appendChild(newComponent);

  // Apply translations
  await translateMainComponent(newComponent, languageCode, config.translations);

  return newComponent;
}

/**
 * Translate a regular frame
 */
async function translateFrame(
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
 * Check if translating a component would affect instances
 */
export function wouldAffectInstances(componentId: string): boolean {
  // In a real implementation, this would check if instances exist
  // For now, we assume main components always have instances
  const component = figma.getNodeById(componentId);
  if (!component) return false;

  return component.type === 'COMPONENT' || component.type === 'COMPONENT_SET';
}

/**
 * Get count of instances for a component
 */
export function getInstanceCount(componentId: string): number {
  void componentId;
  // This would require scanning the entire document
  // For now, return a placeholder
  return -1; // Unknown
}
