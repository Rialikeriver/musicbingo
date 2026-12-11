// CardPrint: turns bingo cards into printable pages.
// Two cards per page (one on top, one below) with a dashed cut line between them,
// black and white only, optional footer text and a set gap between the two cards.
// It only builds text (HTML and CSS), so it can be tested without a browser.
import type { BingoCard, BingoCardSquare } from './BingoEngine';

export type PageSize = 'letter' | 'a4';

export interface PrintOptions {
  pageSize: PageSize;   // paper size (default letter)
  gap: number;          // space between the two cards on a page, in CSS pixels (default 30)
  footerText: string;   // printed at the bottom of every card (default none)
}

export const CARDS_PER_PAGE = 2;
export const MAX_GAP = 150;
export const MAX_FOOTER_LENGTH = 120;

// The id of the hidden element the app prints from
export const PRINT_ROOT_ID = 'card-print-root';

export const DEFAULT_PRINT_OPTIONS: PrintOptions = { pageSize: 'letter', gap: 30, footerText: '' };

const PAGES: Record<PageSize, { size: string; width: string; height: string }> = {
  letter: { size: '8.5in 11in', width: '8.5in', height: '11in' },
  a4: { size: '210mm 297mm', width: '210mm', height: '297mm' },
};

// Fills in missing settings and keeps odd values in a safe range
export function normalizePrintOptions(options: Partial<PrintOptions> = {}): PrintOptions {
  const pageSize: PageSize = options.pageSize === 'a4' ? 'a4' : 'letter';
  const gap =
    typeof options.gap === 'number' && Number.isFinite(options.gap)
      ? Math.min(MAX_GAP, Math.max(0, Math.round(options.gap)))
      : DEFAULT_PRINT_OPTIONS.gap;
  const footerText = String(options.footerText ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_FOOTER_LENGTH);
  return { pageSize, gap, footerText };
}

// Song titles contain characters like & and <, so everything printed is escaped
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Splits the cards into pages of two (the last page may hold one)
export function paginateCards(cards: BingoCard[], perPage: number = CARDS_PER_PAGE): BingoCard[][] {
  if (!Number.isInteger(perPage) || perPage < 1) {
    throw new RangeError(`Cards per page must be a whole number of at least 1, got ${perPage}`);
  }
  const pages: BingoCard[][] = [];
  for (let i = 0; i < cards.length; i += perPage) {
    pages.push(cards.slice(i, i + perPage));
  }
  return pages;
}

// Font size in pixels for a square: smaller for bigger grids and longer text
export function squareFontPx(text: string, gridSize: number): number {
  const base = gridSize <= 4 ? 15 : gridSize === 5 ? 13 : 11;
  const reduction = text.length > 60 ? 4 : text.length > 40 ? 3 : text.length > 25 ? 2 : 0;
  return Math.max(8, base - reduction);
}

function renderSquare(square: BingoCardSquare, gridSize: number): string {
  if (square.isFreeSpace) {
    return '<div class="cp-sq cp-free">FREE</div>';
  }
  const text = square.displayValue;
  return `<div class="cp-sq" style="font-size:${squareFontPx(text, gridSize)}px">${escapeHtml(text)}</div>`;
}

function renderCard(card: BingoCard, options: PrintOptions): string {
  const size = card.grid.length;
  const squares = card.grid.flat().map(square => renderSquare(square, size)).join('');
  const footer = options.footerText ? `<div class="cp-footer">${escapeHtml(options.footerText)}</div>` : '';
  return (
    `<div class="cp-card" data-card-id="${escapeHtml(card.cardId)}">` +
    `<div class="cp-title">Card #${escapeHtml(card.cardId)}</div>` +
    `<div class="cp-grid" style="grid-template-columns:repeat(${size},1fr)">${squares}</div>` +
    footer +
    '</div>'
  );
}

// The HTML for every page. The bottom slot stays empty on a last page with one card.
export function renderCardPages(cards: BingoCard[], options: Partial<PrintOptions> = {}): string {
  const settings = normalizePrintOptions(options);
  return paginateCards(cards)
    .map(([top, bottom]) =>
      '<section class="cp-page">' +
      `<div class="cp-slot cp-top">${renderCard(top, settings)}</div>` +
      `<div class="cp-slot cp-bottom">${bottom ? renderCard(bottom, settings) : ''}</div>` +
      '<div class="cp-cut"></div>' +
      '</section>'
    )
    .join('');
}

// The CSS for the pages. Only black and white are used.
export function renderPrintStyles(options: Partial<PrintOptions> = {}): string {
  const { pageSize, gap } = normalizePrintOptions(options);
  const page = PAGES[pageSize];
  const half = gap / 2;
  return [
    `@page { size: ${page.size}; margin: 0; }`,
    // The page is 2px shorter than the paper so it never spills onto an extra blank page
    `.cp-page { box-sizing: border-box; position: relative; width: ${page.width}; height: calc(${page.height} - 2px);` +
      ' display: flex; flex-direction: column; overflow: hidden; background: #fff; color: #000;' +
      ' font-family: Arial, Helvetica, sans-serif; break-after: page; page-break-after: always;' +
      ' -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
    '.cp-page:last-child { break-after: auto; page-break-after: auto; }',
    '.cp-slot { box-sizing: border-box; flex: 1 1 50%; min-height: 0; display: flex; }',
    `.cp-top { padding: 0.3in 0.4in ${half}px; }`,
    `.cp-bottom { padding: ${half}px 0.4in 0.3in; }`,
    '.cp-card { box-sizing: border-box; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column;' +
      ' border: 2px solid #000; background: #fff; }',
    '.cp-title { text-align: center; font-weight: 700; font-size: 18px; padding: 4px 0; border-bottom: 2px solid #000; }',
    '.cp-grid { flex: 1; min-height: 0; display: grid; grid-auto-rows: 1fr; }',
    '.cp-sq { box-sizing: border-box; min-width: 0; min-height: 0; display: flex; align-items: center;' +
      ' justify-content: center; text-align: center; padding: 3px; border: 1px solid #000; line-height: 1.15;' +
      ' overflow: hidden; overflow-wrap: anywhere; }',
    '.cp-free { font-weight: 700; font-size: 20px; letter-spacing: 0.1em; }',
    '.cp-footer { text-align: center; font-size: 12px; padding: 4px 6px; border-top: 2px solid #000; }',
    '.cp-cut { position: absolute; left: 0; right: 0; top: 50%; border-top: 1px dashed #000; }',
  ].join('\n');
}

// Extra rules for printing from inside the app: show only the cards and hide everything else
export function renderAppPrintRules(): string {
  return [
    `@media screen { #${PRINT_ROOT_ID} { display: none; } }`,
    '@media print {',
    `  body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }`,
    '  html, body { display: block !important; height: auto !important; margin: 0 !important; padding: 0 !important;' +
      ' overflow: visible !important; background: #fff !important; }',
    `  #${PRINT_ROOT_ID} { display: block !important; }`,
    '}',
  ].join('\n');
}

// A complete page for the on-screen preview (shows the pages as sheets of paper)
export function renderPreviewDocument(cards: BingoCard[], options: Partial<PrintOptions> = {}): string {
  const settings = normalizePrintOptions(options);
  return (
    '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Card preview</title><style>' +
    renderPrintStyles(settings) +
    '\n@media screen { body { margin: 0; padding: 12px 0; background: #777; }' +
    ' .cp-page { margin: 0 auto 12px; box-shadow: 0 0 6px rgba(0, 0, 0, 0.5); } }' +
    '</style></head><body>' +
    renderCardPages(cards, settings) +
    '</body></html>'
  );
}
