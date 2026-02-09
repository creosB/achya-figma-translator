import type { StringEntry, TranslationBundle } from '../types';
import { buildTxtExportContent } from '../export/txt-exporter';

interface ChatGPTOptions {
  scope: 'selection' | 'currentPage' | 'document';
  targetLanguage?: string;
  targetLanguages?: string[];
}

/**
 * Send entries to ChatGPT for translation
 */
export function handleSendToChatGPT(
  currentBundle: TranslationBundle,
  options: ChatGPTOptions
): void {
  const normalizedTargetLanguages = resolveTargetLanguages(options);
  if (normalizedTargetLanguages.length === 0) {
    figma.ui.postMessage({
      type: 'chatGPTError',
      error: 'At least one target language code is required.',
    });
    return;
  }

  console.log(
    '[ChatGPT] Generating prompt for',
    options.scope,
    'target language(s):',
    normalizedTargetLanguages.join(', ')
  );

  // Filter entries based on scope
  let entriesToSend = currentBundle.entries;

  if (options.scope === 'selection') {
    const selectedNodes = figma.currentPage.selection;
    const selectedIds = new Set(selectedNodes.map(n => n.id));
    entriesToSend = entriesToSend.filter(e => selectedIds.has(e.nodeId));
  } else if (options.scope === 'currentPage') {
    const currentPageName = figma.currentPage.name;
    entriesToSend = entriesToSend.filter(e => e.pageName === currentPageName);
  }

  if (entriesToSend.length === 0) {
    figma.ui.postMessage({
      type: 'chatGPTError',
      error: 'No entries to translate for the selected scope.',
    });
    return;
  }

  const scopedBundle = createScopedBundle(currentBundle, entriesToSend);
  const prompt = constructChatGPTPrompt(scopedBundle, normalizedTargetLanguages);

  // Check URL length (max ~2000 chars for safety)
  const encodedPrompt = encodeURIComponent(prompt);
  const chatGPTUrl = `https://chatgpt.com/?q=${encodedPrompt}`;

  if (chatGPTUrl.length > 2000) {
    // URL too long, copy to clipboard instead
    console.log('[ChatGPT] URL too long (' + chatGPTUrl.length + ' chars), copying to clipboard');
    figma.ui.postMessage({
      type: 'chatGPTClipboard',
      prompt,
      message: 'Prompt copied to clipboard! ChatGPT will open. Paste the prompt there.',
      targetLanguages: normalizedTargetLanguages,
    });
  } else {
    // Send URL to UI to open
    console.log('[ChatGPT] Opening ChatGPT with URL length:', chatGPTUrl.length);
    figma.ui.postMessage({
      type: 'chatGPTReady',
      url: chatGPTUrl,
      entryCount: entriesToSend.length,
      targetLanguages: normalizedTargetLanguages,
    });
  }
}

/**
 * Construct prompt that uses the same TXT payload mechanics as Export TXT.
 */
export function constructChatGPTPrompt(
  bundle: TranslationBundle,
  targetLanguagesInput: string | string[]
): string {
  const normalizedTargetLanguages = normalizeLanguageList(
    Array.isArray(targetLanguagesInput) ? targetLanguagesInput : [targetLanguagesInput]
  );
  if (normalizedTargetLanguages.length === 0) {
    throw new Error('At least one target language code is required.');
  }

  const exportPayload = buildTxtExportContent(bundle, {
    targetLanguages: normalizedTargetLanguages,
    includeExistingTranslations: true,
  });

  // Keep all instructions as TXT comments so the full prompt stays import-safe
  // even if users paste it directly into a file before/after AI translation.
  const isMultiLanguage = normalizedTargetLanguages.length > 1;
  const targetLanguageSummary = normalizedTargetLanguages.join(', ');
  let prompt = `# ChatGPT Task for Figma i18n\n`;
  prompt += `# This payload is the same as Export TXT.\n`;
  if (isMultiLanguage) {
    prompt += `# Translate SOURCE content by filling target columns: ${targetLanguageSummary}.\n`;
  } else {
    prompt += `# Translate SOURCE content into ${targetLanguageSummary} by filling the ${targetLanguageSummary} column.\n`;
  }
  prompt += `# Keep KEY and SOURCE unchanged.\n`;
  prompt += `# Keep row order unchanged. Do not add/remove rows.\n`;
  prompt += `# Preserve placeholders exactly: {{name}}, {name}, %s, %d, $1, HTML tags.\n`;
  prompt += `# Preserve escaped sequences like \\n and \\t.\n`;
  prompt += `# If uncertain, leave target value empty ("").\n`;
  prompt += `# Return only TXT content.\n\n`;
  prompt += exportPayload;

  return prompt;
}

function normalizeLanguageCode(rawCode: string): string {
  return String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10);
}

function normalizeLanguageList(rawCodes: string[]): string[] {
  const uniqueCodes = new Set<string>();
  for (const rawCode of rawCodes) {
    const normalizedCode = normalizeLanguageCode(rawCode);
    if (!normalizedCode) {
      continue;
    }
    uniqueCodes.add(normalizedCode);
  }
  return Array.from(uniqueCodes);
}

function resolveTargetLanguages(options: ChatGPTOptions): string[] {
  const normalizedFromArray = normalizeLanguageList(
    Array.isArray(options.targetLanguages) ? options.targetLanguages : []
  );
  if (normalizedFromArray.length > 0) {
    return normalizedFromArray;
  }
  return normalizeLanguageList([String(options.targetLanguage || '')]);
}

function createScopedBundle(
  sourceBundle: TranslationBundle,
  entries: StringEntry[]
): TranslationBundle {
  return {
    ...sourceBundle,
    generatedAt: new Date().toISOString(),
    entries,
    metadata: {
      ...sourceBundle.metadata,
      totalCount: entries.length,
      translateCount: entries.filter(entry => entry.status === 'translate').length,
      dontTranslateCount: entries.filter(entry => entry.status === 'dont_translate').length,
      needsReviewCount: entries.filter(entry => entry.status === 'needs_review').length,
    },
  };
}
