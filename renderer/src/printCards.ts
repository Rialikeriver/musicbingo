// Prints bingo cards from inside the app.
// The cards are added to the page in a hidden block. While printing, everything else
// on the page is hidden, so the printout holds only the cards.
import { PRINT_ROOT_ID, renderAppPrintRules, renderCardPages, renderPrintStyles } from '../../host/CardPrint';
import type { PrintOptions } from '../../host/CardPrint';
import type { BingoCard } from '../../host/BingoEngine';

const STYLE_ID = 'card-print-style';

// Removes the hidden print copy, if one is still on the page
export function clearPrintCopy(): void {
  document.getElementById(STYLE_ID)?.remove();
  document.getElementById(PRINT_ROOT_ID)?.remove();
}

// Opens the print dialog with only the cards on the page
export function printCards(cards: BingoCard[], options: Partial<PrintOptions>): void {
  clearPrintCopy();

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `${renderPrintStyles(options)}\n${renderAppPrintRules()}`;

  const root = document.createElement('div');
  root.id = PRINT_ROOT_ID;
  root.innerHTML = renderCardPages(cards, options);

  document.head.appendChild(style);
  document.body.appendChild(root);
  window.addEventListener('afterprint', clearPrintCopy, { once: true });
  window.print();
}
