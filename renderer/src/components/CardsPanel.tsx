import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Track } from '../../../host/index';
import type { BingoCard } from '../../../host/BingoEngine';
import { DEFAULT_CARD_COUNT } from '../../../host/CardRegister';
import { MAX_FOOTER_LENGTH, MAX_GAP, normalizePrintOptions, renderPreviewDocument } from '../../../host/CardPrint';
import type { PageSize } from '../../../host/CardPrint';
import { cardRegister, loadPrintSettings, loadSavedCards, saveCards, savePrintSettings } from '../cardRegisterStore';
import { clearPrintCopy, printCards } from '../printCards';
import { webCatalogApi } from '../webCatalogStore';
import './CardsPanel.css';

const MAX_CARDS = 1000;

type Message = { kind: 'ok' | 'error'; text: string };

// A "Cards" button for the host screen. It opens a window for making the round's cards
// (numbered, saved), printing them two per page, and looking a card up by its number.
// It keeps its own state, so the host screen only needs <CardsPanel />.
export default function CardsPanel() {
  const [open, setOpen] = useState(false);
  const [songs, setSongs] = useState<Track[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [version, setVersion] = useState(0); // bumped when the cards change, to refresh the preview

  // Making cards
  const [countText, setCountText] = useState(String(DEFAULT_CARD_COUNT));
  const [size, setSize] = useState(5);
  const [freeSpace, setFreeSpace] = useState(true);
  const [confirmReplace, setConfirmReplace] = useState(false);

  // Printing
  const [initial] = useState(loadPrintSettings);
  const [footerText, setFooterText] = useState(initial.footerText);
  const [gapText, setGapText] = useState(String(initial.gap));
  const [pageSize, setPageSize] = useState<PageSize>(initial.pageSize);
  const [showPreview, setShowPreview] = useState(false);

  // Finding a card
  const [lookupText, setLookupText] = useState('');
  const [found, setFound] = useState<BingoCard | null | undefined>(undefined); // undefined = not searched yet

  const [message, setMessage] = useState<Message | null>(null);

  const printOptions = useMemo(
    () =>
      normalizePrintOptions({
        footerText,
        gap: gapText.trim() === '' ? undefined : Number(gapText),
        pageSize,
      }),
    [footerText, gapText, pageSize]
  );

  useEffect(() => savePrintSettings(printOptions), [printOptions]);

  // When the window opens: load the saved cards and the current catalog songs
  useEffect(() => {
    if (!open) return;
    loadSavedCards();
    setSavedCount(cardRegister.size());
    let stillOpen = true;
    (window.catalogApi ?? webCatalogApi)
      .list()
      .then((tracks) => stillOpen && setSongs(tracks))
      .catch(() => stillOpen && setSongs([]));
    return () => {
      stillOpen = false;
    };
  }, [open]);

  // Close with the Escape key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Remove any leftover hidden print copy if this component goes away
  useEffect(() => clearPrintCopy, []);

  const hasFreeSquare = freeSpace && size % 2 !== 0;
  const songsNeeded = size * size - (hasFreeSquare ? 1 : 0);
  const songsAvailable = new Set(songs.map((song) => song.id)).size;

  const previewHtml = useMemo(
    () => (showPreview ? renderPreviewDocument(cardRegister.all().slice(0, 4), printOptions) : ''),
    // version makes the preview refresh after the cards change
    [showPreview, printOptions, version]
  );

  const makeCards = () => {
    const count = Number(countText);
    if (!Number.isInteger(count) || count < 1 || count > MAX_CARDS) {
      setMessage({ kind: 'error', text: `Enter a whole number of cards from 1 to ${MAX_CARDS}.` });
      return;
    }
    // Making new cards replaces the saved ones (which may already be printed), so ask once
    if (cardRegister.size() > 0 && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    try {
      cardRegister.generate(songs, { count, size, freeSpace });
    } catch (err) {
      setConfirmReplace(false);
      setMessage({ kind: 'error', text: (err as Error).message });
      return;
    }
    const saveProblem = saveCards();
    setConfirmReplace(false);
    setSavedCount(cardRegister.size());
    setVersion((v) => v + 1);
    setFound(undefined);
    setMessage(
      saveProblem
        ? { kind: 'error', text: saveProblem }
        : { kind: 'ok', text: `Made ${count} cards, numbered 1 to ${count}, and saved them.` }
    );
  };

  const print = () => {
    const cards = cardRegister.all();
    if (cards.length === 0) {
      setMessage({ kind: 'error', text: 'Make the cards first.' });
      return;
    }
    savePrintSettings(printOptions);
    printCards(cards, printOptions);
  };

  const findCard = () => {
    setFound(cardRegister.lookup(lookupText) ?? null);
  };

  return (
    <>
      <button className="btn" type="button" onClick={() => setOpen(true)}>
        Cards
      </button>

      {open &&
        createPortal(
          <div className="cards-overlay" onClick={() => setOpen(false)}>
            <div
              className="cards-box"
              role="dialog"
              aria-modal="true"
              aria-label="Bingo cards"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="cards-head">
                <h2>Bingo cards</h2>
                <button className="btn" type="button" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>

              <p className="cards-status">
                {savedCount > 0
                  ? `${savedCount} cards saved (numbers 1 to ${savedCount}).`
                  : 'No cards made yet.'}
              </p>

              {message && <p className={`cards-message ${message.kind}`}>{message.text}</p>}

              <section>
                <h3>1. Make the cards</h3>
                <div className="cards-row">
                  <label>
                    How many cards
                    <input
                      type="number"
                      min={1}
                      max={MAX_CARDS}
                      value={countText}
                      onChange={(e) => {
                        setCountText(e.target.value);
                        setConfirmReplace(false);
                      }}
                    />
                  </label>
                  <label>
                    Grid size
                    <select
                      value={size}
                      onChange={(e) => {
                        setSize(Number(e.target.value));
                        setConfirmReplace(false);
                      }}
                    >
                      {[3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} × {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cards-check">
                    <input
                      type="checkbox"
                      checked={freeSpace}
                      disabled={size % 2 === 0}
                      onChange={(e) => {
                        setFreeSpace(e.target.checked);
                        setConfirmReplace(false);
                      }}
                    />
                    Free space in the middle
                  </label>
                </div>
                {size % 2 === 0 && <p className="cards-note">Even-sized cards have no middle square, so no free space.</p>}
                <p className="cards-note">
                  Songs in the catalog: {songsAvailable}. A {size}×{size} card needs at least {songsNeeded} different songs.
                </p>
                <button className={`btn ${confirmReplace ? 'red' : 'green'}`} type="button" onClick={makeCards}>
                  {confirmReplace
                    ? `Replace the ${savedCount} saved cards? Click again to confirm`
                    : savedCount > 0
                      ? 'Make new cards (replaces the saved ones)'
                      : 'Make cards'}
                </button>
              </section>

              <section>
                <h3>2. Print (two cards per page, black and white)</h3>
                <div className="cards-row">
                  <label className="cards-wide">
                    Footer text on every card
                    <input
                      type="text"
                      maxLength={MAX_FOOTER_LENGTH}
                      value={footerText}
                      placeholder="For example: Thanks for playing!"
                      onChange={(e) => setFooterText(e.target.value)}
                    />
                  </label>
                  <label>
                    Gap between cards (px)
                    <input
                      type="number"
                      min={0}
                      max={MAX_GAP}
                      value={gapText}
                      onChange={(e) => setGapText(e.target.value)}
                    />
                  </label>
                  <label>
                    Paper
                    <select value={pageSize} onChange={(e) => setPageSize(e.target.value as PageSize)}>
                      <option value="letter">Letter</option>
                      <option value="a4">A4</option>
                    </select>
                  </label>
                </div>
                <div className="cards-row">
                  <button className="btn" type="button" disabled={savedCount === 0} onClick={() => setShowPreview((v) => !v)}>
                    {showPreview ? 'Hide preview' : 'Preview first pages'}
                  </button>
                  <button className="btn green" type="button" disabled={savedCount === 0} onClick={print}>
                    Print all {savedCount} cards
                  </button>
                </div>
                {showPreview && savedCount > 0 && (
                  <iframe className="cards-preview" title="Card preview" sandbox="" srcDoc={previewHtml} />
                )}
              </section>

              <section>
                <h3>3. Find a card by its number</h3>
                <form
                  className="cards-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    findCard();
                  }}
                >
                  <label>
                    Card number
                    <input
                      type="text"
                      inputMode="numeric"
                      value={lookupText}
                      placeholder="For example: 397"
                      onChange={(e) => {
                        setLookupText(e.target.value);
                        setFound(undefined);
                      }}
                    />
                  </label>
                  <button className="btn" type="submit" disabled={lookupText.trim() === ''}>
                    Find
                  </button>
                </form>
                {found === null && <p className="cards-message error">No card with that number.</p>}
                {found && (
                  <div>
                    <p className="cards-note">
                      Card #{found.cardId} · {found.grid.length}×{found.grid.length}
                    </p>
                    <div className="cards-found" style={{ gridTemplateColumns: `repeat(${found.grid.length}, 1fr)` }}>
                      {found.grid.flat().map((square, i) => (
                        <div key={i} className={square.isFreeSpace ? 'cards-found-sq free' : 'cards-found-sq'}>
                          {square.isFreeSpace ? 'FREE' : square.displayValue}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
