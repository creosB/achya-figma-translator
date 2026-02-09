import type { TranslationBundle, ScanOptions, DocExportOptions, TranslationStatus } from './types';

// Modular imports
import { handleScan } from './scan';
import {
  handleExportJson,
  handleExportFlatJson,
  handleExportTxt,
  handleExportMarkdown,
  handleExportDoc,
} from './export';
import { handleImportJson, handleImportTxt, handleImportDoc } from './import';
import { handleApplyTranslations, handleHighlightNode, applyMultiLanguage } from './apply';
import { handleSendToChatGPT } from './chatgpt';
import { updateEntryStatus } from './canvas';
import { checkPremiumStatus, getPremiumStatus, clearPremiumStatus } from './premium/status';

// Multi-language translation imports
import { canUndoJob, undoJob, getLastCompletedJob } from './core';

// State
let currentBundle: TranslationBundle | null = null;

// Show UI
figma.showUI(__html__, { width: 600, height: 800 });

// Message handlers
figma.ui.onmessage = async (msg: {
  type: string;
  options?:
    | ScanOptions
    | DocExportOptions
    | {
        scope: 'selection' | 'currentPage' | 'document';
        targetLanguage?: string;
        targetLanguages?: string[];
      }
    | { mode: 'inPlace' | 'duplicateFrame' | 'newPage'; selectedLanguages: string[] }
    | { targetLanguages?: string[]; includeExistingTranslations?: boolean };
  key?: string;
  status?: TranslationStatus;
  data?: string;
  content?: string;
  entries?: Array<{
    key: string;
    nodeId: string;
    nodeIds?: string[];
    translations: { [lang: string]: string };
  }>;
  drafts?: [string, { [lang: string]: string }][];
  mode?: 'inPlace' | 'duplicatePage';
  nodeId?: string;
  width?: number;
  height?: number;
  settings?: {
    languages: Array<{ code: string; name: string }>;
    placementMode: 'inPlace' | 'duplicateFrame' | 'newPage';
    pluginSize: 'compact' | 'standard' | 'large';
    activeLanguage: string;
    selectedLanguages: string[];
  };
  config?: {
    targetLanguages: string[];
    placementStrategy: 'same-page' | 'new-page' | 'matrix';
    namingPattern: 'suffix' | 'prefix' | 'replace';
    scope: 'selection' | 'currentPage';
    maintainAutoLayout: boolean;
    addLanguageLabels: boolean;
  };
  language?: string;
  email?: string;
  code?: string;
  url?: string;
}): Promise<void> => {
  switch (msg.type) {
    case 'scan':
      if (msg.options && 'scope' in msg.options) {
        await handleScanMessage(msg.options as ScanOptions);
      }
      break;

    case 'updateStatus':
      if (msg.key && msg.status && currentBundle) {
        updateEntryStatus(currentBundle, msg.key, msg.status);
        figma.ui.postMessage({
          type: 'statusUpdated',
          key: msg.key,
          status: msg.status,
          metadata: currentBundle.metadata,
        });
      }
      break;

    case 'exportJson':
      if (currentBundle) handleExportJson(currentBundle);
      break;

    case 'exportFlatJson':
      if (currentBundle) handleExportFlatJson(currentBundle);
      break;

    case 'exportTxt':
      if (currentBundle) {
        handleExportTxt(currentBundle, extractTxtExportOptions(msg.options));
      }
      break;

    case 'exportMarkdown':
      if (currentBundle) handleExportMarkdown(currentBundle);
      break;

    case 'exportDoc':
      if (msg.options && 'targetLanguages' in msg.options && currentBundle) {
        handleExportDoc(currentBundle, msg.options as DocExportOptions);
      }
      break;

    case 'importJson':
      if (msg.data) {
        await handleImportJson(msg.data);
        // Import handlers communicate via postMessage, no return value
      }
      break;

    case 'importTxt':
      if (msg.data && currentBundle) {
        await handleImportTxt(msg.data, currentBundle);
        // Import handlers communicate via postMessage, no return value
      }
      break;

    case 'importDoc':
      if (msg.content) {
        await handleImportDoc(msg.content);
        // Import handlers communicate via postMessage, no return value
      }
      break;

    case 'applyTranslations':
      if (msg.entries && msg.mode) {
        await handleApplyTranslations(msg.entries, msg.mode);
      }
      break;

    case 'applyMultiLanguage':
      if (msg.options && currentBundle) {
        const options = msg.options as {
          mode: 'inPlace' | 'duplicateFrame' | 'newPage';
          selectedLanguages: string[];
        };
        await applyMultiLanguage({
          entries: currentBundle.entries,
          mode: options.mode,
          selectedLanguages: options.selectedLanguages,
        });
      }
      break;

    case 'sendToChatGPT':
      if (msg.options && 'scope' in msg.options && currentBundle) {
        handleSendToChatGPT(currentBundle, msg.options);
      }
      break;

    case 'highlightNode':
      if (msg.nodeId) {
        await handleHighlightNode(msg.nodeId);
      }
      break;

    case 'close':
      figma.closePlugin();
      break;

    case 'undoLastTranslation':
      await handleUndoLastTranslation();
      break;

    case 'checkUndoAvailability':
      handleCheckUndoAvailability();
      break;

    case 'saveCanvasDrafts':
      // Save canvas drafts to persistent storage (localStorage is disabled in Figma sandbox)
      if (msg.drafts && Array.isArray(msg.drafts)) {
        await figma.clientStorage.setAsync('figma-i18n-canvas-drafts', msg.drafts);
        console.log('Saved', msg.drafts.length, 'canvas drafts to persistent storage');
      }
      break;

    case 'loadCanvasDrafts': {
      // Load canvas drafts from persistent storage and send to UI
      const stored = await figma.clientStorage.getAsync('figma-i18n-canvas-drafts');
      if (stored) {
        const drafts = stored as [string, { [lang: string]: string }][];
        console.log('Loaded', drafts.length, 'canvas drafts from persistent storage');
        figma.ui.postMessage({
          type: 'canvasDraftsLoaded',
          drafts: drafts,
        });
      }
      break;
    }

    case 'clearCanvasDrafts':
      // Clear canvas drafts from persistent storage
      await figma.clientStorage.setAsync('figma-i18n-canvas-drafts', null);
      console.log('Cleared canvas drafts from persistent storage');
      figma.ui.postMessage({
        type: 'canvasDraftsCleared',
      });
      break;

    case 'mergeImportedTranslations':
      if (msg.entries && currentBundle) {
        for (const incomingEntry of msg.entries) {
          const existingEntry = currentBundle.entries.find(
            entry => entry.key === incomingEntry.key
          );
          if (!existingEntry) continue;
          existingEntry.translations = {
            ...existingEntry.translations,
            ...incomingEntry.translations,
          };
        }
      }
      break;

    case 'saveUserSettings':
      if (msg.settings) {
        await figma.clientStorage.setAsync('figma-i18n-user-settings', msg.settings);
      }
      break;

    case 'loadUserSettings': {
      const storedSettings = await figma.clientStorage.getAsync('figma-i18n-user-settings');
      if (storedSettings) {
        figma.ui.postMessage({
          type: 'userSettingsLoaded',
          settings: storedSettings,
        });
      }
      break;
    }

    case 'checkPremiumStatus':
      if (typeof msg.email === 'string' && typeof msg.code === 'string') {
        const result = await checkPremiumStatus(msg.email, msg.code);
        figma.ui.postMessage({
          type: 'premiumCheckResult',
          result,
        });

        if (result.success && result.isPremium) {
          figma.ui.postMessage({
            type: 'premiumStatus',
            status: {
              success: true,
              isPremium: true,
              email: msg.email.trim().toLowerCase(),
              lastChecked: result.lastChecked,
              checkPeriodDays: result.checkPeriodDays,
            },
          });
        } else if (result.success) {
          figma.ui.postMessage({
            type: 'premiumStatus',
            status: {
              success: true,
              isPremium: false,
              email: msg.email.trim().toLowerCase(),
              lastChecked: result.lastChecked,
              checkPeriodDays: result.checkPeriodDays,
            },
          });
        } else {
          const status = await getPremiumStatus();
          figma.ui.postMessage({
            type: 'premiumStatus',
            status,
          });
        }
      } else {
        figma.ui.postMessage({
          type: 'premiumCheckResult',
          result: {
            success: false,
            isPremium: false,
            error: 'Missing email or code',
          },
        });
      }
      break;

    case 'getPremiumStatus': {
      const status = await getPremiumStatus();
      figma.ui.postMessage({
        type: 'premiumStatus',
        status,
      });
      break;
    }

    case 'clearPremiumStatus':
      if (typeof msg.email === 'string') {
        await clearPremiumStatus(msg.email);
      }
      figma.ui.postMessage({
        type: 'premiumStatus',
        status: await getPremiumStatus(),
      });
      break;

    case 'openExternalUrl':
      if (typeof msg.url === 'string' && /^https?:\/\//i.test(msg.url)) {
        figma.openExternal(msg.url);
      }
      break;

    case 'resizeUI':
      if (typeof msg.width === 'number' && typeof msg.height === 'number') {
        const width = Math.max(420, Math.min(1200, Math.round(msg.width)));
        const height = Math.max(560, Math.min(1600, Math.round(msg.height)));
        figma.ui.resize(width, height);
      }
      break;

    default:
      console.warn(`Unknown message type: ${msg.type}`);
  }
};

/**
 * Handle scan message and update state
 */
async function handleScanMessage(options: ScanOptions): Promise<void> {
  const bundle = await handleScan(options, figma.fileKey || undefined);
  currentBundle = bundle;

  figma.ui.postMessage({
    type: 'scanComplete',
    bundle: currentBundle,
  });
}

/**
 * Handle undo last translation
 */
async function handleUndoLastTranslation(): Promise<void> {
  try {
    const lastJob = getLastCompletedJob();
    if (!lastJob) {
      figma.ui.postMessage({
        type: 'undoComplete',
        result: { success: false, error: 'No translation to undo' },
      });
      return;
    }

    if (!canUndoJob(lastJob.id)) {
      figma.ui.postMessage({
        type: 'undoComplete',
        result: { success: false, error: 'Undo window expired (30 minutes)' },
      });
      return;
    }

    const success = await undoJob(lastJob.id);
    figma.ui.postMessage({
      type: 'undoComplete',
      result: { success },
    });
  } catch (error) {
    console.error('Undo error:', error);
    figma.ui.postMessage({
      type: 'undoComplete',
      result: { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
    });
  }
}

/**
 * Handle check undo availability
 */
function handleCheckUndoAvailability(): void {
  const lastJob = getLastCompletedJob();
  const canUndo = lastJob ? canUndoJob(lastJob.id) : false;

  figma.ui.postMessage({
    type: 'undoAvailability',
    available: {
      canUndo,
      jobTimestamp: lastJob?.timestamp,
    },
  });
}

function extractTxtExportOptions(rawOptions: unknown): {
  targetLanguages?: string[];
  includeExistingTranslations?: boolean;
} {
  if (!rawOptions || typeof rawOptions !== 'object') {
    return {};
  }

  const options = rawOptions as {
    targetLanguages?: unknown;
    includeExistingTranslations?: unknown;
  };

  const targetLanguages = Array.isArray(options.targetLanguages)
    ? options.targetLanguages.filter((value): value is string => typeof value === 'string')
    : undefined;

  const includeExistingTranslations =
    typeof options.includeExistingTranslations === 'boolean'
      ? options.includeExistingTranslations
      : undefined;

  return {
    ...(targetLanguages && targetLanguages.length > 0 ? { targetLanguages } : {}),
    ...(typeof includeExistingTranslations === 'boolean' ? { includeExistingTranslations } : {}),
  };
}
