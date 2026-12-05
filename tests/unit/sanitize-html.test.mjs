import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { sanitizeHtml } from '../../utils/sanitizeHtml.js';

describe('sanitizeHtml WebView XSS Sanitizer', () => {
  test('returns empty string for null, undefined, and non-string inputs', () => {
    assert.strictEqual(sanitizeHtml(null), '');
    assert.strictEqual(sanitizeHtml(undefined), '');
    assert.strictEqual(sanitizeHtml(''), '');
    assert.strictEqual(sanitizeHtml(123), '');
    assert.strictEqual(sanitizeHtml({ html: '<b>hi</b>' }), '');
    assert.strictEqual(sanitizeHtml(['<p>hi</p>']), '');
    assert.strictEqual(sanitizeHtml(false), '');
  });

  test('strips dangerous script, iframe, object, embed, svg, math, and style tags', () => {
    assert.strictEqual(sanitizeHtml('<p>Hello</p><script>alert(1)</script><p>World</p>'), '<p>Hello</p><p>World</p>');
    assert.strictEqual(sanitizeHtml('<SCRIPT SRC="https://evil.test/x.js"></SCRIPT>Safe'), 'Safe');
    assert.strictEqual(sanitizeHtml('<iframe src="https://evil.test"></iframe>Text'), 'Text');
    assert.strictEqual(sanitizeHtml('<iframe src="javascript:alert(1)">fallback</iframe>Ok'), 'Ok');
    assert.strictEqual(sanitizeHtml('<object data="x"></object><embed src="y">Clean'), 'Clean');
    assert.strictEqual(sanitizeHtml('<svg onload="alert(1)"><circle /></svg>Done'), 'Done');
    assert.strictEqual(sanitizeHtml('<math><mtext></mtext></math>Math'), 'Math');
    assert.strictEqual(sanitizeHtml('<style>body { display:none; }</style>Visible'), 'Visible');
  });

  test('strips img onerror Capacitor plugin exploit and all inline on* event handlers', () => {
    const capacitorPayload =
      '<img src=x onerror="window.Capacitor.Plugins.AbsAppUpdater.downloadAndInstall({})">Show notes';
    const sanitized = sanitizeHtml(capacitorPayload);
    assert.ok(!sanitized.toLowerCase().includes('<img'), 'img tag should be stripped');
    assert.ok(!sanitized.toLowerCase().includes('onerror'), 'onerror attribute must be stripped');
    assert.ok(!sanitized.includes('Capacitor'), 'Capacitor payload must be stripped');
    assert.ok(sanitized.includes('Show notes'));

    const inlineEvents =
      '<p onclick="alert(1)" onload="evil()" onmouseover=\'steal()\' style="color:red" data-x="1">Hi</p>';
    const cleanInline = sanitizeHtml(inlineEvents);
    assert.strictEqual(cleanInline, '<p>Hi</p>');

    const gtInAttr = sanitizeHtml('<img src=x onerror="if(1>0)alert(1)">Clean');
    assert.strictEqual(gtInAttr, 'Clean');
  });

  test('neutralizes nested script tags and HTML-entity obfuscated javascript URLs', () => {
    assert.strictEqual(sanitizeHtml('<scr<script></script>ipt>alert(1)</script>Safe'), 'Safe');
    assert.strictEqual(sanitizeHtml('<script>unclosed'), '');

    const entityJsHref = sanitizeHtml('<a href="javascript&#58;alert(1)">Trap</a>');
    assert.ok(!entityJsHref.toLowerCase().includes('href='));
    assert.ok(entityJsHref.includes('Trap'));
  });

  test('strips javascript:, data:, and vbscript: href schemes while preserving safe http/https/mailto links', () => {
    const jsHref = sanitizeHtml('<a href="javascript:alert(1)">Click</a>');
    assert.ok(!jsHref.toLowerCase().includes('javascript:'));
    assert.ok(jsHref.includes('Click'));

    const spacedJsHref = sanitizeHtml('<a href="  JaVaScRiPt:alert(1)">Click</a>');
    assert.ok(!spacedJsHref.toLowerCase().includes('javascript:'));

    const dataHref = sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">Data</a>');
    assert.ok(!dataHref.toLowerCase().includes('data:'));

    const httpsLink = sanitizeHtml('<a href="https://example.com/ep?id=1&lang=en" target="_blank">Episode</a>');
    assert.ok(httpsLink.includes('href="https://example.com/ep?id=1&amp;lang=en"') || httpsLink.includes('href="https://example.com/ep?id=1&lang=en"'));
    assert.ok(httpsLink.includes('rel="noopener noreferrer"'));
    assert.ok(httpsLink.includes('>Episode</a>'));

    const httpLink = sanitizeHtml('<a href="http://example.com/feed">Feed</a>');
    assert.ok(httpLink.includes('href="http://example.com/feed"'));
    assert.ok(httpLink.includes('rel="noopener noreferrer"'));

    const mailtoLink = sanitizeHtml('<a href="mailto:host@example.com">Email</a>');
    assert.ok(mailtoLink.includes('href="mailto:host@example.com"'));
    assert.ok(mailtoLink.includes('rel="noopener noreferrer"'));
  });

  test('preserves safe prose and formatting tags', () => {
    const safeHtml =
      '<p>Intro<br><b>bold</b> <i>italic</i> <em>em</em> <strong>strong</strong></p>' +
      '<ul><li>One</li></ul><ol><li>Two</li></ol>' +
      '<blockquote>Quote</blockquote><span>Note</span> <code>const x = 1</code>';
    const result = sanitizeHtml(safeHtml);
    for (const tag of ['<p>', '<br>', '<b>', '<i>', '<em>', '<strong>', '<ul>', '<ol>', '<li>', '<blockquote>', '<span>', '<code>']) {
      assert.ok(result.includes(tag), `Expected safe tag ${tag} to be preserved in: ${result}`);
    }
  });
});
