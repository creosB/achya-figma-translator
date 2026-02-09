# Achya: Figma Translator

<p align="center">
  <img src="src/assets/logo.png" alt="Achya Logo" />
</p>

Achya: Figma Translator helps you extract UI text from Figma, translate it quickly, and apply validated results back to your design.

[![Figma](https://github.com/creosB/creosB/blob/main/assets/Figma%20Community.svg)](https://www.figma.com/community/plugin/1602500612875796442)
[![sponsor](https://www.buymeacoffee.com/assets/img/custom_images/orange_img.png)](https://www.buymeacoffee.com/creos)

## Overview

Achya is designed for fast localization workflows inside Figma:

- Scan text from selection, current page, or full document.
- Export in practical formats for AI tools or translators.
- Import translated content with validation before apply.
- Apply safely in place or on duplicated pages.

## Features

- Smart text scanning with configurable filters
- Translation status workflow (`translate`, `dont_translate`, `needs_review`)
- Canvas Editor for side-by-side translation editing
- ChatGPT deep-link flow for fast AI translation
- Export formats:
  - TXT (AI-optimized key/value)
  - JSON (full and flat)
  - Markdown checklist
  - Structured Doc format
- Import validation:
  - matched keys
  - unmatched keys
  - empty values
  - parse errors
- Safe apply modes:
  - in-place
  - duplicate page
- Placeholder preservation for tokens like `{name}`, `%s`, `$1`

For full technical details, see `FEATURES.md` and `TXT_FORMAT.md`.

## Screenshots

Here are some screenshots showcasing the key features of Achya:

- ![Text Scanning Interface](images/section%201.png)  
  Smart text scanning with configurable filters

- ![Translation Status Workflow](images/section%202.png)  
  Translation status workflow with `translate`, `dont_translate`, and `needs_review` options

- ![Canvas Editor](images/section%203.png)  
  Canvas Editor for side-by-side translation editing

- ![Export Formats](images/section%204.png)  
  Export in multiple formats including TXT, JSON, Markdown, and Doc

- ![Import and Apply](images/section%205.png)  
  Import validation and safe apply modes (in-place or duplicate page)

## Installation

1. Install dependencies:

```bash
npm install
```

2. Build the plugin:

```bash
npm run build
```

3. Load into Figma Desktop:
- Open Figma Desktop.
- Go to `Plugins -> Development -> Import plugin from manifest`.
- Select `manifest.json`.

## Usage

1. Scan text in your chosen scope.
2. Translate:
- directly in Canvas Editor, or
- via TXT export and AI translation.
3. Import translated content.
4. Validate results.
5. Apply to current page or a duplicated page.

## Development

| Command | Description |
| --- | --- |
| `npm run build` | Validate + production build |
| `npm run build --release` | Validate + production build + release ZIP |
| `npm run build:release` | Alias for release build + ZIP |
| `npm run build:dev` | Development build |
| `npm run build:prod` | Production build (minified) |
| `npm run release:zip` | Create release ZIP from current build |
| `npm run watch` | Watch and rebuild code |
| `npm run validate` | Lint + typecheck + format check |
| `npm run test` | Build + TXT/import flow tests |
| `npm run clean` | Remove generated `dist/` |

## License

---
Please contact us first before sharing or publishing modified versions.
---

This work is licensed under the
[Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-nc-sa/4.0/).

[![CC BY-NC-SA 4.0](https://licensebuttons.net/l/by-nc-sa/4.0/88x31.png)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
