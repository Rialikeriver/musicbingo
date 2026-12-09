// The card register the app uses, kept in the browser's storage so printed cards
// can still be found after the app is closed and opened again.
import { CardRegister } from '../../host/CardRegister';
import { DEFAULT_PRINT_OPTIONS, normalizePrintOptions } from '../../host/CardPrint';
import type { PrintOptions } from '../../host/CardPrint';

const CARDS_KEY = 'musicbingo.cards.v1';
const PRINT_KEY = 'musicbingo.cardPrint.v1';

export const cardRegister = new CardRegister();
let loaded = false;

// Loads the saved cards once, the first time they are needed.
// Damaged saved data is ignored (the register stays empty).
export function loadSavedCards(): void {
  if (loaded) return;
  loaded = true;
  try {
    const text = window.localStorage.getItem(CARDS_KEY);
    if (text) cardRegister.restore(JSON.parse(text));
  } catch (err) {
    console.warn('Saved cards could not be read and were ignored:', err);
  }
}

// Saves the cards. Returns a message if saving did not work, or null if it did.
export function saveCards(): string | null {
  try {
    window.localStorage.setItem(CARDS_KEY, JSON.stringify(cardRegister.toSaved()));
    return null;
  } catch (err) {
    return `The cards could not be saved (${(err as Error).message}). They will be lost when the app closes.`;
  }
}

// The print settings the host used last time (or the defaults)
export function loadPrintSettings(): PrintOptions {
  try {
    const text = window.localStorage.getItem(PRINT_KEY);
    return text ? normalizePrintOptions(JSON.parse(text)) : { ...DEFAULT_PRINT_OPTIONS };
  } catch {
    return { ...DEFAULT_PRINT_OPTIONS };
  }
}

export function savePrintSettings(options: PrintOptions): void {
  try {
    window.localStorage.setItem(PRINT_KEY, JSON.stringify(options));
  } catch {
    // Not being able to remember the print settings is not worth showing an error for
  }
}
