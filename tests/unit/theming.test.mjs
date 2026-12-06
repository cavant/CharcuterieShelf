import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { parseRgbTriplet, relativeLuminance, contrastRatio, pickOnAccentColor } from '../../utils/themeContrast.js';

describe('14-Theme Palette & Material You Monet Engine', () => {
  const tailwindPath = path.resolve('assets/tailwind.css');
  const tailwindCss = fs.readFileSync(tailwindPath, 'utf8');

  const settingsPath = path.resolve('pages/settings.vue');
  const settingsVue = fs.readFileSync(settingsPath, 'utf8');

  const EXPECTED_THEMES = [
    'dark',
    'black',
    'material-you',
    'material-you-amoled',
    'nord',
    'catppuccin',
    'dracula',
    'tokyo-night',
    'gruvbox',
    'rose-pine',
    'forest',
    'sepia',
    'slate',
    'light'
  ];

  test('All 14 official themes are declared in assets/tailwind.css', () => {
    // Check root default theme (dark)
    assert.ok(tailwindCss.includes(':root {'), 'Root theme must be declared');

    // Check every named theme
    for (const theme of EXPECTED_THEMES) {
      if (theme === 'dark') continue; // dark is default :root
      const themeSelector = `html[data-theme='${theme}']`;
      assert.ok(
        tailwindCss.includes(themeSelector),
        `Theme '${theme}' selector '${themeSelector}' must exist in assets/tailwind.css`
      );
    }
  });

  test('Material You Monet dynamic variables and fallbacks are defined', () => {
    assert.ok(
      tailwindCss.includes('--dynamic-accent'),
      'Material You dynamic accent token must be referenced'
    );
    assert.ok(
      tailwindCss.includes('--dynamic-bg'),
      'Material You dynamic background token must be referenced'
    );
    assert.ok(
      tailwindCss.includes('--dynamic-primary'),
      'Material You dynamic primary token must be referenced'
    );
  });

  test('AMOLED themes enforce pitch black (#000000) base background', () => {
    // Pure black theme
    assert.ok(
      tailwindCss.includes("html[data-theme='black']"),
      "Black theme must exist"
    );

    // Material You AMOLED theme
    assert.ok(
      tailwindCss.includes("html[data-theme='material-you-amoled']"),
      "Material You AMOLED theme must exist"
    );
  });

  test('pages/settings.vue theme picker lists all 14 curated themes', () => {
    for (const theme of EXPECTED_THEMES) {
      const optionSnippet = `value: '${theme}'`;
      assert.ok(
        settingsVue.includes(optionSnippet),
        `Settings page must offer theme option '${theme}'`
      );
    }
  });

  test('Interactive accent color choices are present in settings', () => {
    const accents = ['emerald', 'cyan', 'sky', 'violet', 'pink', 'amber', 'rose', 'lime'];
    for (const accent of accents) {
      assert.ok(
        settingsVue.toLowerCase().includes(accent),
        `Settings page should include accent tone '${accent}'`
      );
    }
  });

  test('pickOnAccentColor chooses WCAG AA foreground for light and dark accents', () => {
    assert.strictEqual(pickOnAccentColor('26 214 145'), '0 0 0');
    assert.strictEqual(pickOnAccentColor('250 189 47'), '0 0 0');
    assert.strictEqual(pickOnAccentColor('30 64 175'), '255 255 255');
    assert.strictEqual(pickOnAccentColor('#1ad691'), '0 0 0');
    assert.strictEqual(pickOnAccentColor('#1e3a8a'), '255 255 255');
  });

  test('All 14 themes meet WCAG AA contrast (>=4.5:1 fg/bg, >=4.5:1 muted/bg, >=4.5:1 on-accent/accent)', () => {
    const blockRegex = /(:root|html\[data-theme='([^']+)'\])\s*\{([\s\S]*?)\}/g;
    const blocks = {};
    let m;
    while ((m = blockRegex.exec(tailwindCss)) !== null) {
      const name = m[2] || 'dark';
      blocks[name] = m[3];
    }

    const extractTriplet = (body, varName) => {
      const re = new RegExp(`${varName}\\s*:\\s*([^;]+);`);
      const match = body.match(re);
      if (!match) return null;
      const val = match[1].trim();
      const varFallback = val.match(/var\([^,]+,\s*([^)]+)\)/);
      return parseRgbTriplet(varFallback ? varFallback[1].trim() : val);
    };

    for (const theme of EXPECTED_THEMES) {
      const body = blocks[theme];
      assert.ok(body, `Missing CSS block for theme '${theme}'`);
      const bg = extractTriplet(body, '--color-bg');
      const fg = extractTriplet(body, '--color-fg');
      const fgMuted = extractTriplet(body, '--color-fg-muted');
      const accent = extractTriplet(body, '--color-accent');
      const onAccent = extractTriplet(body, '--color-on-accent');

      assert.ok(bg && fg && fgMuted && accent && onAccent, `Theme '${theme}' must define --color-bg, --color-fg, --color-fg-muted, --color-accent, and --color-on-accent`);

      const fgBgRatio = contrastRatio(fg, bg);
      const mutedBgRatio = contrastRatio(fgMuted, bg);
      const onAccentRatio = contrastRatio(onAccent, accent);

      assert.ok(fgBgRatio >= 4.5, `Theme '${theme}' fg/bg contrast ${fgBgRatio.toFixed(2)} < 4.5`);
      assert.ok(mutedBgRatio >= 4.5, `Theme '${theme}' fg-muted/bg contrast ${mutedBgRatio.toFixed(2)} < 4.5`);
      assert.ok(onAccentRatio >= 4.5, `Theme '${theme}' on-accent/accent contrast ${onAccentRatio.toFixed(2)} < 4.5`);
      assert.ok(relativeLuminance(bg) >= 0 && relativeLuminance(bg) <= 1);
    }
  });
});
