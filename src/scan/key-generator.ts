/**
 * Generate a content-based key for text
 * Same text content = same key = translate once, apply everywhere
 */
export function generateKey(_node: TextNode, text: string): string {
  // Create a readable, content-based key (no node ID = same text always groups together)
  // Extract meaningful text (max 30 chars, cleaned)
  const textPart = text
    .slice(0, 30)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  // If text part is empty or too short, use a hash of the full text
  if (!textPart || textPart.length < 2) {
    // Simple hash for very short or special character texts
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash << 5) - hash + text.charCodeAt(i);
      hash = hash & hash;
    }
    return `text_${Math.abs(hash).toString(16).slice(0, 6)}`;
  }

  // For longer text, add a short hash to differentiate similar prefixes
  // e.g., "Welcome to our..." and "Welcome to the..." would be different
  if (text.length > 30) {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash << 5) - hash + text.charCodeAt(i);
      hash = hash & hash;
    }
    return `${textPart}_${Math.abs(hash).toString(16).slice(0, 4)}`;
  }

  // Short text: just use the cleaned text as key
  return textPart;
}
