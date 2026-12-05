import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { sanitizeHtml, parseEpisodeDescription } from '../../utils/sanitizeHtml.js';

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

  test('handles out-of-range numeric HTML entities without throwing RangeError', () => {
    const outOfRangeDec = sanitizeHtml('<a href="https://example.com/&#9999999;">Link</a>');
    assert.ok(outOfRangeDec.includes('href="https://example.com/'));

    const outOfRangeHex = sanitizeHtml('<a href="&#xdeadbeef;javascript:alert(1)">Hex</a>');
    assert.ok(!outOfRangeHex.toLowerCase().includes('href='));

    const zeroEntity = sanitizeHtml('<a href="java&#0;script:alert(1)">Zero</a>');
    assert.ok(!zeroEntity.toLowerCase().includes('href='));
  });

  test('parseEpisodeDescription preserves time-marker links and plain timestamps without mutating URLs', () => {
    const html =
      '<p>Chapters: <a href="#01:23" onclick="alert(1)"><img src=x onerror="alert(2)"><b>01:23</b></a>, ' +
      'plus watch <a href="https://example.com/video?t=12:34">intro 02:00</a> and listen at 1:02:03.</p>' +
      '<script>alert(9)</script>';

    const result = parseEpisodeDescription(html);
    assert.ok(!result.includes('<script>'));
    assert.ok(!result.includes('<img'));
    assert.ok(!result.includes('onclick'));
    assert.ok(!result.includes('onerror'));
    assert.ok(
      result.includes('<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="83"><b>01:23</b></span>'),
      `Expected #01:23 anchor to convert to .time-marker span: ${result}`
    );
    assert.ok(
      result.includes('href="https://example.com/video?t=12:34"'),
      `Expected external URL timestamp t=12:34 inside href to stay intact: ${result}`
    );
    assert.ok(
      result.includes('<a href="https://example.com/video?t=12:34" rel="noopener noreferrer">intro 02:00</a>'),
      `Expected external link text to remain untouched inside <a>: ${result}`
    );
    assert.ok(
      result.includes('<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="3723">1:02:03</span>'),
      `Expected HH:MM:SS timestamp 1:02:03 to convert: ${result}`
    );
  });

  test('parseEpisodeDescription prevents attribute breakout when href contains unescaped > and <', () => {
    const payload = '<a href="https://example.com/?x=>01:23<img src=x onerror=alert(1)>">Click</a>';
    const result = parseEpisodeDescription(payload, (s) => s);
    assert.strictEqual(result, payload);
    assert.ok(!result.includes('data-time'), 'Must not inject time-marker span inside quoted href attribute');
    assert.ok(!result.includes('<span class="time-marker'), 'Must not break out of href attribute');

    const withFragmentAndGtAttr =
      '<a title="jump>now" href="#01:23"><b>01:23</b></a> and <a href="https://example.com/?a=>02:00">Link</a> at 03:00';
    const cleanResult = parseEpisodeDescription(withFragmentAndGtAttr);
    assert.ok(
      cleanResult.includes('<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="83"><b>01:23</b></span>'),
      `Expected fragment link with > in prior attribute to convert cleanly: ${cleanResult}`
    );
    assert.ok(
      cleanResult.includes('<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="180">03:00</span>'),
      `Expected text node timestamp after quoted > href to convert: ${cleanResult}`
    );
    assert.ok(!cleanResult.includes('data-time="120"'), 'Must not convert 02:00 inside href');
  });

  test('parseEpisodeDescription prevents differential-parsing attribute breakout with stray quotes', () => {
    const html5MockSanitizer = (raw) =>
      raw.replace(/\s+foo"/gi, '').replace(/\s+title=foo"/gi, '');

    const attrNameQuotePayload =
      '<a foo" href="https://example.com/?x=><a href=\'#01:23\'>01:23</a><img src=x onerror=alert(1)>">Click</a>';
    const res1 = parseEpisodeDescription(attrNameQuotePayload, html5MockSanitizer);
    assert.ok(!res1.includes('class="time-marker'), `Must not expand .time-marker inside href: ${res1}`);
    assert.ok(!res1.includes('data-time='), `Must not inject data-time inside href: ${res1}`);
    assert.ok(res1.endsWith('>Click</a>'), `Must keep <img...> trapped inside href attribute: ${res1}`);

    const unquotedAttrQuotePayload =
      '<a title=foo" href="https://example.com/?x=>01:23<img src=x onerror=alert(1)>">Click</a>';
    const res2 = parseEpisodeDescription(unquotedAttrQuotePayload, html5MockSanitizer);
    assert.ok(!res2.includes('class="time-marker'), `Must not inject .time-marker inside href: ${res2}`);
    assert.ok(!res2.includes('data-time='), `Must not inject data-time inside href: ${res2}`);
    assert.ok(res2.endsWith('>Click</a>'), `Must keep <img...> trapped inside href attribute: ${res2}`);

    const defaultSanitizerAttrBreakout =
      '<a foo" href="https://example.com/?x=><a href=\'#01:23\'>01:23</a><img src=x onerror=alert(1)>">Click 04:00</a>';
    const res3 = parseEpisodeDescription(defaultSanitizerAttrBreakout);
    assert.ok(!res3.includes('<img'), `Default sanitizer must keep <img escaped inside href: ${res3}`);
    assert.ok(!res3.includes('data-time'), `Must not convert #01:23 inside href: ${res3}`);
    assert.ok(!res3.includes('class="time-marker'), `Must not inject .time-marker inside href or external <a>: ${res3}`);
    assert.ok(res3.endsWith('>Click 04:00</a>'), `External link must remain intact: ${res3}`);
    assert.ok(res3.includes('rel="noopener noreferrer"'), `External link must receive rel="noopener noreferrer": ${res3}`);

    const literalPlaceholderCheck = sanitizeHtml('<a href="#01:23">01:23</a>');
    assert.ok(!literalPlaceholderCheck.includes('href="#01:23"'), 'Default sanitizeHtml must still strip # fragment hrefs');
  });

  test('strips javascript:, data:, and vbscript: href schemes while preserving safe http/https/mailto links', () => {
    const jsHref = sanitizeHtml('<a href="javascript:alert(1)">Click</a>');
    assert.ok(!jsHref.toLowerCase().includes('javascript:'));
    assert.ok(jsHref.includes('Click'));

    const spacedJsHref = sanitizeHtml('<a href="  JaVaScRiPt:alert(1)">Click</a>');
    assert.ok(!spacedJsHref.toLowerCase().includes('javascript:'));

    const dataHref = sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">Data</a>');
    assert.ok(!dataHref.toLowerCase().includes('data:'));

    const vbsHref = sanitizeHtml('<a href="vbscript:msgbox(1)">VBS</a>');
    assert.ok(!vbsHref.toLowerCase().includes('vbscript:'));
    assert.ok(!vbsHref.toLowerCase().includes('href='));
    assert.ok(vbsHref.includes('VBS'));

    const firstWins = sanitizeHtml('<a href="javascript:alert(1)" href="https://safe.test">Dup</a>');
    assert.ok(!firstWins.toLowerCase().includes('href='), 'HTML5 first-wins must reject duplicate href bypass');

    const safeTarget = sanitizeHtml('<a href="https://example.com" target="_top">BadTarget</a>');
    assert.ok(!safeTarget.includes('target='), 'Non-_blank target must be stripped');
    assert.ok(safeTarget.includes('rel="noopener noreferrer"'));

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
