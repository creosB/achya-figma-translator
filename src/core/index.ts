// Core module exports
// Central export point for all multi-language translation core functionality

// Re-export types
export type {
  ScenarioAConfig,
  ScenarioBConfig,
  ScenarioCConfig,
  ScenarioDConfig,
  ScenarioEConfig,
  ScenarioFConfig,
  ScenarioGConfig,
  NamingConfig,
  PositionConfig,
  TranslationResult,
  TranslationJob,
  PreflightCheck,
  ValidationResult,
} from '../types/translation';

// Naming Convention Engine
export {
  generateLanguageIdentifier,
  buildNameWithLanguage,
  resolveNameCollision,
  generateUniqueName,
  parseLanguageFromName,
  generatePageName,
  generateFrameName,
  generateComponentName,
  validateLanguageCode,
  normalizeLanguageCode,
  getExistingNamesOnPage,
  getExistingPageNames,
  previewNaming,
  createNamingConfig,
} from './naming-engine';

// Frame Analyzer
export {
  analyzeFrame,
  analyzeFrames,
  getTotalTextNodeCount,
  canPlaceSideBySide,
  calculateBoundingBox,
  findBestInsertionPoint,
  isMainComponent,
  containsComponentInstances,
  getParentFrame,
} from './frame-analyzer';

// Validation System
export {
  validateScenarioA,
  validateScenarioB,
  validateScenarioC,
  validateScenarioD,
  validateScenarioE,
  validateScenarioF,
  validateScenarioG,
  runPreflightChecks,
  createValidationResult,
} from './validation';

// Transaction Manager
export {
  createTranslationJob,
  startJob,
  completeJob,
  failJob,
  rollbackJob,
  retrieveJobFromPluginData,
  getAllStoredJobs,
  canUndoJob,
  undoJob,
  getLastCompletedJob,
  cleanupOldJobs,
  getJobStatistics,
} from './transaction-manager';

// Scenario A: Single Frame Same Page
export { executeScenarioA, checkCanvasSpace, calculateOptimalSpacing } from './scenario-a';

// Scenario B: Single Frame New Page
export { executeScenarioB } from './scenario-b';

// Scenario C: Frame to Existing Page
export { executeScenarioC } from './scenario-c';

// Scenario D: Full Page Translation
export { executeScenarioD } from './scenario-d';

// Scenario E: Multi-Language Master Page
export { executeScenarioE } from './scenario-e';

// Scenario F: Component-aware Translation
export { executeScenarioF, wouldAffectInstances, getInstanceCount } from './scenario-f';

// Scenario G: Section-based Translation
export { executeScenarioG } from './scenario-g';
