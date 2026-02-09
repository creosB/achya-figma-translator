// Extract placeholders from text
export function extractPlaceholders(text: string): string[] {
  const placeholders: string[] = [];

  // Match {name}, {{name}}, %s, %d, $1, $name patterns
  const patterns = [
    /\{\{?\w+\}?\}/g, // {name}, {{name}}
    /%[sdif]/g, // %s, %d, %i, %f
    /\$\d+/g, // $1, $2, etc.
    /\$\w+/g, // $name
    /<\w+[^>]*>/g, // HTML-like tags <b>, <br>, etc.
  ];

  for (const pattern of patterns) {
    const matches = text.match(pattern);
    if (matches) {
      placeholders.push(...matches);
    }
  }

  return [...new Set(placeholders)];
}

// Validate that all placeholders from source exist in target
export function validatePlaceholders(
  source: string,
  target: string
): {
  valid: boolean;
  missing: string[];
  extra: string[];
} {
  const sourcePlaceholders = extractPlaceholders(source);
  const targetPlaceholders = extractPlaceholders(target);

  const missing = sourcePlaceholders.filter(p => !targetPlaceholders.includes(p));
  const extra = targetPlaceholders.filter(p => !sourcePlaceholders.includes(p));

  return {
    valid: missing.length === 0,
    missing,
    extra,
  };
}

// Generate checksum for entry
export function generateChecksum(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return hash.toString(16);
}
