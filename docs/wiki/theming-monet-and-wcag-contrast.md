---
name: Theming, Material You Monet, and WCAG Contrast
description: How CharcuterieShelf enforces WCAG AA contrast across all 14 themes, custom accents, and Android 12+ dynamic wallpaper colors.
confidence: high
provenance: Verified in utils/themeContrast.js, assets/tailwind.css, tailwind.config.js, plugins/init.client.js, and tests/unit/theming.test.mjs.
---

# Theming, Material You Monet & WCAG Contrast

- **14 Curated Palettes:** `dark` (`:root`), `black`, `material-you`, `material-you-amoled`, `nord`, `catppuccin`, `dracula`, `tokyo-night`, `gruvbox`, `rose-pine`, `forest`, `sepia`, `slate`, and `light` in `assets/tailwind.css`.
- **Dynamic `--color-on-accent`:** `utils/themeContrast.js` computes WCAG 2.1 relative luminance and contrast ratio (`pickOnAccentColor()`), choosing `'0 0 0'` or `'255 255 255'` for maximum contrast on any theme accent, user-picked custom accent, or Android 12+ Monet wallpaper color injected in `plugins/init.client.js`.
- **Automated Regression Gate:** `tests/unit/theming.test.mjs` parses every theme block in `assets/tailwind.css` and asserts `>= 4.5:1` contrast for `--color-fg` vs `--color-bg`, `--color-fg-muted` vs `--color-bg`, and `--color-on-accent` vs `--color-accent`.
- **Touch Targets:** Interactive icon buttons and controls enforce `>= 44px` (`48dp` on Android widgets and primary controls).
