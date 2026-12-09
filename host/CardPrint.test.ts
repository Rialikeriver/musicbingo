// Tests for CardPrint (the printable card pages).
// Run them the same way as the other host tests (see DataLookup.md).
import * as assert from 'assert';
import { CardRegister } from './CardRegister';
import {
  CARDS_PER_PAGE,
  DEFAULT_PRINT_OPTIONS,
  MAX_FOOTER_LENGTH,
  MAX_GAP,
  PRINT_ROOT_ID,
  escapeHtml,
  normalizePrintOptions,
  paginateCards,
  renderAppPrintRules,
  renderCardPages,
  renderPreviewDocument,
  renderPrintStyles,
  squareFontPx,
} from './CardPrint';

const pool = Array.from({ length: 40 }, (_, i) => ({
  id: `s${i + 1}`,
  title: `Title ${i + 1}`,
  artist: `Artist ${i + 1}`,
}));
const count = (text: string, part: string): number => text.split(part).length - 1;

// ---- defaults and options ----
assert.strictEqual(CARDS_PER_PAGE, 2);
assert.deepStrictEqual(DEFAULT_PRINT_OPTIONS, { pageSize: 'letter', gap: 30, footerText: '' });
assert.deepStrictEqual(normalizePrintOptions(), DEFAULT_PRINT_OPTIONS);
assert.deepStrictEqual(normalizePrintOptions({}), DEFAULT_PRINT_OPTIONS);
assert.strictEqual(normalizePrintOptions({ gap: 12.6 }).gap, 13);
assert.strictEqual(normalizePrintOptions({ gap: -5 }).gap, 0);
assert.strictEqual(normalizePrintOptions({ gap: 0 }).gap, 0);
assert.strictEqual(normalizePrintOptions({ gap: 99999 }).gap, MAX_GAP);
assert.strictEqual(normalizePrintOptions({ gap: NaN }).gap, 30);
assert.strictEqual(normalizePrintOptions({ gap: Infinity }).gap, 30);
assert.strictEqual(normalizePrintOptions({ pageSize: 'a4' }).pageSize, 'a4');
assert.strictEqual(normalizePrintOptions({ pageSize: 'huge' as never }).pageSize, 'letter');
assert.strictEqual(normalizePrintOptions({ footerText: '  Thanks   for\nplaying  ' }).footerText, 'Thanks for playing');
assert.strictEqual(normalizePrintOptions({ footerText: 'x'.repeat(500) }).footerText.length, MAX_FOOTER_LENGTH);

// ---- escaping ----
assert.strictEqual(escapeHtml(`<b>"Tom & Jerry's"</b>`), '&lt;b&gt;&quot;Tom &amp; Jerry&#39;s&quot;&lt;/b&gt;');

// ---- pagination ----
const cards = new CardRegister().generate(pool, { count: 5 });
const pages = paginateCards(cards);
assert.deepStrictEqual(pages.map(page => page.length), [2, 2, 1]);
assert.strictEqual(pages[0][0].cardId, '1');
assert.strictEqual(pages[2][0].cardId, '5');
assert.deepStrictEqual(paginateCards([]), []);
assert.throws(() => paginateCards(cards, 0), RangeError);
assert.throws(() => paginateCards(cards, 1.5), RangeError);

// ---- 250 cards make 125 pages, two per page, nothing lost or repeated ----
const all = new CardRegister().generate(pool);
const html = renderCardPages(all);
assert.strictEqual(count(html, '<section class="cp-page">'), 125);
assert.strictEqual(count(html, 'class="cp-card"'), 250);
assert.strictEqual(count(html, 'class="cp-cut"'), 125);
assert.strictEqual(count(html, 'cp-top'), 125);
assert.strictEqual(count(html, 'cp-bottom'), 125);
for (const n of [1, 2, 250]) {
  assert.strictEqual(count(html, `data-card-id="${n}"`), 1);
  assert.strictEqual(count(html, `Card #${n}</div>`), 1);
}
// Card 1 is on top and card 2 is below it on the same page
const firstPage = html.slice(0, html.indexOf('</section>'));
assert.ok(firstPage.indexOf('data-card-id="1"') < firstPage.indexOf('data-card-id="2"'));
assert.ok(firstPage.indexOf('cp-top') < firstPage.indexOf('data-card-id="1"'));
assert.ok(firstPage.indexOf('cp-bottom') < firstPage.indexOf('data-card-id="2"'));

// An odd number of cards leaves the last bottom slot empty but keeps the cut line
const oddHtml = renderCardPages(cards);
assert.strictEqual(count(oddHtml, 'class="cp-card"'), 5);
assert.strictEqual(count(oddHtml, '<section class="cp-page">'), 3);
assert.ok(oddHtml.endsWith('<div class="cp-slot cp-bottom"></div><div class="cp-cut"></div></section>'));
assert.strictEqual(renderCardPages([]), '');

// ---- squares: 24 songs and 1 free square per 5x5 card ----
assert.strictEqual(count(html, 'class="cp-sq cp-free"'), 250);
assert.strictEqual(count(html, '<div class="cp-sq" '), 250 * 24);
const noFreeHtml = renderCardPages(new CardRegister().generate(pool, { count: 3, freeSpace: false }));
assert.strictEqual(count(noFreeHtml, 'cp-free'), 0);
assert.strictEqual(count(noFreeHtml, '<div class="cp-sq" '), 3 * 25);
assert.strictEqual(count(renderCardPages(new CardRegister().generate(pool, { count: 1, size: 3 })), 'repeat(3,1fr)'), 1);

// ---- footer: on every card when set, nowhere when empty ----
assert.strictEqual(count(html, 'cp-footer'), 0);
const footerHtml = renderCardPages(all, { footerText: 'Thanks for playing!' });
assert.strictEqual(count(footerHtml, '<div class="cp-footer">Thanks for playing!</div>'), 250);

// ---- everything printed is escaped ----
const nasty = new CardRegister().generate(
  [...pool.slice(0, 23), { id: 'n1', title: '<script>alert(1)</script> & "Rock"', artist: "O'Brien" }],
  { count: 1, freeSpace: true }
);
const nastyHtml = renderCardPages(nasty, { footerText: '<img src=x onerror=alert(1)>' });
assert.strictEqual(count(nastyHtml, '<script'), 0);
assert.strictEqual(count(nastyHtml, '<img'), 0);
assert.ok(nastyHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Rock&quot;'));
assert.ok(nastyHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));

// ---- gap and page size are in the styles ----
assert.ok(renderPrintStyles().includes('padding: 0.3in 0.4in 15px;'));
assert.ok(renderPrintStyles().includes('padding: 15px 0.4in 0.3in;'));
assert.ok(renderPrintStyles({ gap: 0 }).includes('padding: 0.3in 0.4in 0px;'));
assert.ok(renderPrintStyles({ gap: 50 }).includes('padding: 25px 0.4in 0.3in;'));
assert.ok(renderPrintStyles().includes('@page { size: 8.5in 11in; margin: 0; }'));
assert.ok(renderPrintStyles({ pageSize: 'a4' }).includes('@page { size: 210mm 297mm; margin: 0; }'));
assert.ok(renderPrintStyles().includes('top: 50%'));            // the cut line is in the middle of the page
assert.ok(renderPrintStyles().includes('border-top: 1px dashed #000'));

// ---- black and white only: no colour of any kind in the print styles ----
for (const css of [renderPrintStyles(), renderPrintStyles({ pageSize: 'a4', gap: 80 }), renderAppPrintRules()]) {
  const hexColours = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  for (const colour of hexColours) {
    assert.ok(['#000', '#fff'].includes(colour.toLowerCase()), `unexpected colour ${colour}`);
  }
  assert.strictEqual(/rgb|hsl|gradient|filter/i.test(css), false);
}
assert.ok(renderPrintStyles().includes('print-color-adjust: exact'));

// ---- in-app printing rules ----
const rules = renderAppPrintRules();
assert.ok(rules.includes(`#${PRINT_ROOT_ID} { display: none; }`));
assert.ok(rules.includes(`body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }`));

// ---- preview document ----
const preview = renderPreviewDocument(cards.slice(0, 2), { footerText: 'Hi' });
assert.ok(preview.startsWith('<!DOCTYPE html>'));
assert.strictEqual(count(preview, 'class="cp-card"'), 2);
assert.ok(preview.includes('@page { size: 8.5in 11in'));

// ---- font size gets smaller for long text and big grids, never below 8 ----
assert.strictEqual(squareFontPx('Short', 5), 13);
assert.ok(squareFontPx('A'.repeat(30), 5) < squareFontPx('Short', 5));
assert.ok(squareFontPx('A'.repeat(50), 5) < squareFontPx('A'.repeat(30), 5));
assert.ok(squareFontPx('A'.repeat(70), 5) < squareFontPx('A'.repeat(50), 5));
assert.ok(squareFontPx('Short', 6) < squareFontPx('Short', 5));
assert.ok(squareFontPx('Short', 3) > squareFontPx('Short', 5));
assert.strictEqual(squareFontPx('A'.repeat(500), 6), 8);

console.log('CardPrint: all tests passed');
