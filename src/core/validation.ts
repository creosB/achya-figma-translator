// Validation System
// Validates translation configurations and operations

import {
  ScenarioAConfig,
  ScenarioBConfig,
  ScenarioCConfig,
  ScenarioDConfig,
  ScenarioEConfig,
  ScenarioFConfig,
  ScenarioGConfig,
  PreflightCheck,
  ValidationResult,
  ValidationSeverity,
  MultiLanguageExportConfig,
} from '../types/translation';
import { validateLanguageCode } from './naming-engine';
import { checkCanvasSpace } from './scenario-a';
import { analyzeFrame } from './frame-analyzer';

/**
 * Validate Scenario A configuration
 */
export function validateScenarioA(
  sourceFrame: FrameNode,
  config: ScenarioAConfig
): PreflightCheck[] {
  const checks: PreflightCheck[] = [];

  // Check 1: Language codes validity
  const invalidLanguages = config.targetLanguages.filter(lang => !validateLanguageCode(lang));
  checks.push({
    name: 'language_codes_valid',
    description: 'All target language codes are valid ISO 639-1 codes',
    result: {
      valid: invalidLanguages.length === 0,
      severity: invalidLanguages.length > 0 ? 'error' : 'info',
      message:
        invalidLanguages.length > 0
          ? `Invalid language codes: ${invalidLanguages.join(', ')}`
          : 'All language codes are valid',
      code: 'INVALID_LANGUAGE_CODES',
      context: { invalidLanguages },
    },
    blocking: invalidLanguages.length > 0,
  });

  // Check 2: Canvas space availability
  const spaceCheck = checkCanvasSpace(
    sourceFrame,
    config.targetLanguages.length,
    config.position.spacing
  );
  checks.push({
    name: 'canvas_space_available',
    description: 'Sufficient space on canvas for side-by-side placement',
    result: {
      valid: spaceCheck.hasSpace,
      severity: spaceCheck.hasSpace ? 'info' : 'warning',
      message: spaceCheck.hasSpace
        ? 'Sufficient canvas space available'
        : `Canvas may be crowded. Required: ${Math.round(spaceCheck.requiredWidth)}px, Available: ${Math.round(spaceCheck.availableWidth)}px`,
      code: 'CANVAS_SPACE_WARNING',
      context: { spaceCheck },
    },
    blocking: false, // Don't block, just warn
  });

  // Check 3: Frame complexity
  const frameAnalysis = analyzeFrame(sourceFrame);
  checks.push({
    name: 'frame_complexity',
    description: 'Frame complexity is manageable for translation',
    result: {
      valid: frameAnalysis.complexity !== 'high',
      severity: frameAnalysis.complexity === 'high' ? 'warning' : 'info',
      message:
        frameAnalysis.complexity === 'high'
          ? `Frame has high complexity (${frameAnalysis.textNodeCount} text nodes, ${frameAnalysis.childFrames.length} child frames). Translation may take longer.`
          : `Frame complexity: ${frameAnalysis.complexity}`,
      code: 'HIGH_COMPLEXITY_WARNING',
      context: { frameAnalysis },
    },
    blocking: false,
  });

  // Check 4: Auto-layout compatibility
  if (config.maintainAutoLayout && frameAnalysis.hasAutoLayout) {
    checks.push({
      name: 'autolayout_compatible',
      description: 'Auto-layout settings are compatible',
      result: {
        valid: true,
        severity: 'info',
        message: `Auto-layout detected (${frameAnalysis.layoutDirection}). Spacing will be maintained.`,
        code: 'AUTOLAYOUT_INFO',
        context: { layoutDirection: frameAnalysis.layoutDirection },
      },
      blocking: false,
    });
  }

  return checks;
}

/**
 * Validate Scenario B configuration
 */
export function validateScenarioB(
  sourceFrame: FrameNode,
  config: ScenarioBConfig,
  existingPageNames: string[]
): PreflightCheck[] {
  const checks: PreflightCheck[] = [];

  // Check 1: Language code validity
  checks.push({
    name: 'language_code_valid',
    description: 'Target language code is valid',
    result: {
      valid: validateLanguageCode(config.targetLanguage),
      severity: validateLanguageCode(config.targetLanguage) ? 'info' : 'error',
      message: validateLanguageCode(config.targetLanguage)
        ? 'Language code is valid'
        : `Invalid language code: ${config.targetLanguage}`,
      code: 'INVALID_LANGUAGE_CODE',
    },
    blocking: !validateLanguageCode(config.targetLanguage),
  });

  // Check 2: Page name collision
  const expectedPageName = `${sourceFrame.name}_${config.targetLanguage.toUpperCase()}`;
  const pageExists = existingPageNames.includes(expectedPageName);
  checks.push({
    name: 'page_name_collision',
    description: 'Target page name does not conflict',
    result: {
      valid: !pageExists || config.collisionStrategy !== 'prompt',
      severity: pageExists ? 'warning' : 'info',
      message: pageExists
        ? `Page "${expectedPageName}" already exists. Will use collision strategy: ${config.collisionStrategy}`
        : `Will create page: "${expectedPageName}"`,
      code: 'PAGE_NAME_COLLISION',
      context: { expectedPageName, pageExists },
    },
    blocking: false,
  });

  return checks;
}

/**
 * Validate Scenario C configuration
 */
export function validateScenarioC(
  sourceFrame: FrameNode,
  config: ScenarioCConfig,
  targetPage: PageNode
): PreflightCheck[] {
  const checks: PreflightCheck[] = [];

  // Check 1: Target page exists
  checks.push({
    name: 'target_page_exists',
    description: 'Target page exists and is accessible',
    result: {
      valid: !!targetPage,
      severity: targetPage ? 'info' : 'error',
      message: targetPage ? `Target page: "${targetPage.name}"` : 'Target page not found',
      code: 'TARGET_PAGE_MISSING',
    },
    blocking: !targetPage,
  });

  // Check 2: Frame name collision on target page
  if (targetPage) {
    const existingNames = targetPage.children.map(child => child.name);
    const nameExists = existingNames.includes(sourceFrame.name);
    checks.push({
      name: 'frame_name_collision',
      description: 'Frame name does not conflict on target page',
      result: {
        valid: !nameExists || config.collisionStrategy !== 'cancel',
        severity: nameExists ? 'warning' : 'info',
        message: nameExists
          ? `Frame "${sourceFrame.name}" exists on target page. Will use strategy: ${config.collisionStrategy}`
          : 'No name collision detected',
        code: 'FRAME_NAME_COLLISION',
      },
      blocking: nameExists && config.collisionStrategy === 'cancel',
    });
  }

  return checks;
}

/**
 * Validate Scenario D configuration
 */
export function validateScenarioD(
  config: ScenarioDConfig,
  existingPageNames: string[]
): PreflightCheck[] {
  void existingPageNames;
  const checks: PreflightCheck[] = [];

  // Check 1: Language codes validity
  const invalidLanguages = config.targetLanguages.filter(lang => !validateLanguageCode(lang));
  checks.push({
    name: 'language_codes_valid',
    description: 'All target language codes are valid',
    result: {
      valid: invalidLanguages.length === 0,
      severity: invalidLanguages.length > 0 ? 'error' : 'info',
      message:
        invalidLanguages.length > 0
          ? `Invalid language codes: ${invalidLanguages.join(', ')}`
          : `Will translate to ${config.targetLanguages.length} languages`,
      code: 'INVALID_LANGUAGE_CODES',
    },
    blocking: invalidLanguages.length > 0,
  });

  // Check 2: Page creation capacity
  const expectedNewPages = config.targetLanguages.length;
  checks.push({
    name: 'page_creation_capacity',
    description: 'Sufficient capacity for new pages',
    result: {
      valid: expectedNewPages <= 50, // Figma has generous limits but let's warn
      severity: expectedNewPages > 20 ? 'warning' : 'info',
      message: `Will create ${expectedNewPages} new pages`,
      code: 'PAGE_CREATION_WARNING',
    },
    blocking: false,
  });

  return checks;
}

/**
 * Validate Scenario E configuration
 */
export function validateScenarioE(
  sourceFrame: FrameNode,
  config: ScenarioEConfig
): PreflightCheck[] {
  const checks: PreflightCheck[] = [];

  // Check 1: Minimum languages
  checks.push({
    name: 'minimum_languages',
    description: 'At least 2 languages for matrix view',
    result: {
      valid: config.languages.length >= 2,
      severity: config.languages.length < 2 ? 'error' : 'info',
      message:
        config.languages.length < 2
          ? 'Matrix view requires at least 2 languages'
          : `Creating matrix with ${config.languages.length} languages`,
      code: 'INSUFFICIENT_LANGUAGES',
    },
    blocking: config.languages.length < 2,
  });

  // Check 2: Canvas space for matrix
  const frameWidth = sourceFrame.width;
  const totalWidth =
    frameWidth * config.languages.length + config.spacing * (config.languages.length - 1);
  checks.push({
    name: 'matrix_canvas_space',
    description: 'Sufficient canvas space for matrix layout',
    result: {
      valid: totalWidth < 4000, // Approximate canvas limit
      severity: totalWidth > 3000 ? 'warning' : 'info',
      message: `Matrix will occupy ${Math.round(totalWidth)}px width`,
      code: 'MATRIX_SPACE_WARNING',
    },
    blocking: false,
  });

  return checks;
}

/**
 * Validate Scenario F configuration
 */
export function validateScenarioF(
  sourceNode: SceneNode,
  config: ScenarioFConfig
): PreflightCheck[] {
  const checks: PreflightCheck[] = [];

  // Check 1: Main component detection
  const isMain = sourceNode.type === 'COMPONENT' || sourceNode.type === 'COMPONENT_SET';
  checks.push({
    name: 'main_component_check',
    description: 'Handle main component appropriately',
    result: {
      valid: !isMain || config.mainComponentStrategy !== 'translate-direct',
      severity: isMain && config.mainComponentStrategy === 'translate-direct' ? 'warning' : 'info',
      message: isMain
        ? `Main component detected. Strategy: ${config.mainComponentStrategy}`
        : 'Not a main component',
      code: 'MAIN_COMPONENT_WARNING',
    },
    blocking: isMain && config.warningLevel === 'block',
  });

  return checks;
}

/**
 * Validate Scenario G configuration
 */
export function validateScenarioG(frameIds: string[], config: ScenarioGConfig): PreflightCheck[] {
  void config;
  const checks: PreflightCheck[] = [];

  // Check 1: Frame existence
  const missingFrames = frameIds.filter(id => !figma.getNodeById(id));
  checks.push({
    name: 'frames_exist',
    description: 'All selected frames exist',
    result: {
      valid: missingFrames.length === 0,
      severity: missingFrames.length > 0 ? 'error' : 'info',
      message:
        missingFrames.length > 0
          ? `${missingFrames.length} frames not found`
          : `Will translate ${frameIds.length} frames`,
      code: 'FRAMES_MISSING',
    },
    blocking: missingFrames.length > 0,
  });

  return checks;
}

/**
 * Run preflight checks for multi-language export
 */
export function runPreflightChecks(
  config: MultiLanguageExportConfig,
  selectedFrameIds: string[]
): PreflightCheck[] {
  const checks: PreflightCheck[] = [];

  // Check 1: Language selection
  checks.push({
    name: 'languages_selected',
    description: 'At least one target language selected',
    result: {
      valid: config.targetLanguages.length > 0,
      severity: config.targetLanguages.length === 0 ? 'error' : 'info',
      message:
        config.targetLanguages.length === 0
          ? 'No target languages selected'
          : `${config.targetLanguages.length} languages selected`,
      code: 'NO_LANGUAGES_SELECTED',
    },
    blocking: config.targetLanguages.length === 0,
  });

  // Check 2: Selection for scope
  if (config.scope === 'selection') {
    checks.push({
      name: 'selection_exists',
      description: 'Frames are selected when using selection scope',
      result: {
        valid: selectedFrameIds.length > 0,
        severity: selectedFrameIds.length === 0 ? 'error' : 'info',
        message:
          selectedFrameIds.length === 0
            ? 'No frames selected'
            : `${selectedFrameIds.length} frames selected`,
        code: 'NO_SELECTION',
      },
      blocking: selectedFrameIds.length === 0,
    });
  }

  // Check 3: Target page for existing-page strategy
  if (config.placementStrategy === 'existing-page' && !config.targetPageId) {
    checks.push({
      name: 'target_page_specified',
      description: 'Target page specified for existing-page strategy',
      result: {
        valid: false,
        severity: 'error',
        message: 'Target page must be specified for existing-page placement',
        code: 'NO_TARGET_PAGE',
      },
      blocking: true,
    });
  }

  return checks;
}

/**
 * Create a simple validation result
 */
export function createValidationResult(
  valid: boolean,
  message: string,
  severity: ValidationSeverity = 'info',
  code: string = 'UNKNOWN'
): ValidationResult {
  return {
    valid,
    severity,
    message,
    code,
  };
}
