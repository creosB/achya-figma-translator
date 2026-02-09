import type { TranslationBundle, StringEntry } from '../types';

/**
 * Export Markdown checklist format
 */
export function handleExportMarkdown(bundle: TranslationBundle): void {
  let content = `# Figma Translation Checklist\n\n`;
  content += `**Generated:** ${bundle.generatedAt}\n\n`;

  // Group by page
  const byPage = new Map<string, StringEntry[]>();
  for (const entry of bundle.entries) {
    if (!byPage.has(entry.pageName)) {
      byPage.set(entry.pageName, []);
    }
    byPage.get(entry.pageName)!.push(entry);
  }

  for (const [pageName, entries] of byPage) {
    content += `## ${pageName}\n\n`;
    for (const entry of entries) {
      const statusLabel =
        entry.status === 'translate'
          ? '[TODO]'
          : entry.status === 'dont_translate'
            ? '[SKIP]'
            : '[REVIEW]';
      content += `- [ ] ${statusLabel} \`${entry.key}\`: ${entry.sourceText}\n`;
    }
    content += '\n';
  }

  figma.ui.postMessage({
    type: 'exportReady',
    format: 'md',
    data: content,
    filename: `translations_${bundle.sourceLanguage}.md`,
  });
}
