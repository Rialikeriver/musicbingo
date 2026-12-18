import { useState, useMemo, useEffect } from 'react';
import { songs } from '../data/fakeData';
import { BingoEngine } from '../../../host/BingoEngine';
import type { WinningPattern } from '../../../host/BingoEngine';
import { strings } from '../strings';

const BINGO_PREFS_STORAGE_KEY = 'musicbingo.hostBingoPrefs.v1';

interface PlayerCardProps {
  gridSize?: number;
  roundPattern?: WinningPattern | 'standard_line';
  customMask?: boolean[][];
  parsedM3UTracks?: string[]; // Parsed "Artist-Title" strings
  calledSongIds?: string[]; // Optional called songs list for called-song verification
  freeSpace?: boolean; // Optional free space flag (defaults to odd grid size behavior)
}

function readHostBingoPrefs() {
  try {
    const raw = window.localStorage.getItem(BINGO_PREFS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as {
      gridSize?: number;
      pattern?: WinningPattern | 'standard_line';
      customGrid?: boolean[][];
    };
  } catch {
    return null;
  }
}

// Player's phone screen (opened from the QR code).
export default function PlayerCard({
  gridSize,
  roundPattern,
  customMask,
  parsedM3UTracks,
  calledSongIds,
  freeSpace,
}: PlayerCardProps) {
  const savedPrefs = useMemo(() => readHostBingoPrefs(), []);

  const effectiveGridSize = useMemo(() => {
    if (typeof gridSize === 'number') return gridSize;
    const savedSize = Number(savedPrefs?.gridSize);
    return [3, 4, 5, 6].includes(savedSize) ? savedSize : 5;
  }, [gridSize, savedPrefs]);

  const effectivePattern: WinningPattern | 'standard_line' = useMemo(() => {
    if (roundPattern) return roundPattern;
    return savedPrefs?.pattern ?? 'standard_line';
  }, [roundPattern, savedPrefs]);

  const effectiveCustomMask: boolean[][] | undefined = useMemo(() => {
    if (customMask) return customMask;
    if (effectivePattern === 'custom' && Array.isArray(savedPrefs?.customGrid)) {
      return savedPrefs.customGrid;
    }
    return undefined;
  }, [customMask, effectivePattern, savedPrefs]);

  const effectiveFreeSpace = freeSpace ?? effectiveGridSize % 2 !== 0;

  // Parsed M3U tracks if provided, otherwise fall back to catalog songs
  const songPool = useMemo(() => {
    if (parsedM3UTracks && parsedM3UTracks.length > 0) {
      return BingoEngine.formatParsedM3UTracks(parsedM3UTracks);
    }
    return songs;
  }, [parsedM3UTracks]);

  // Generate X by X card via BingoEngine (places FREE in the middle for odd sizes)
  const generatedCard = useMemo(() => {
    return BingoEngine.generateCard(
      '397',
      songPool,
      effectiveGridSize,
      'song',
      false,
      effectiveFreeSpace
    );
  }, [songPool, effectiveGridSize, effectiveFreeSpace]);

  // Flatten the 2D grid into 1D arrays to match teammates' cell rendering
  const cells = useMemo(
    () => generatedCard.grid.flat().map((sq) => (sq.isFreeSpace ? strings.playerCard.free : sq.displayValue)),
    [generatedCard]
  );

  const [marked, setMarked] = useState<boolean[]>(() => generatedCard.markedGrid.flat());
  const [resultMsg, setResultMsg] = useState<string>(strings.playerCard.resultPlaceholder);

  // Reset marks when gridSize or playlist changes
  useEffect(() => {
    setMarked(generatedCard.markedGrid.flat());
    setResultMsg(strings.playerCard.resultPlaceholder);
  }, [generatedCard]);

  const toggle = (i: number) => {
    if (cells[i] === strings.playerCard.free) return;
    setMarked((m) => m.map((v, j) => (j === i ? !v : v)));
  };

  const handleBingoClick = () => {
    // Convert flat marked array back into X by X 2D grid for BingoEngine validation
    const marked2D: boolean[][] = [];
    for (let r = 0; r < effectiveGridSize; r++) {
      marked2D.push(marked.slice(r * effectiveGridSize, (r + 1) * effectiveGridSize));
    }

    const hasFree = effectiveFreeSpace && BingoEngine.cardHasFreeSpace(generatedCard);

    if (calledSongIds && calledSongIds.length > 0) {
      const cardWithCurrentMarks = {
        ...generatedCard,
        markedGrid: marked2D,
      };

      const verified = BingoEngine.validateCardWithCalledSongs(
        cardWithCurrentMarks,
        calledSongIds,
        effectivePattern,
        effectiveCustomMask,
        hasFree
      );

      if (verified.isWin) {
        setResultMsg(`🎉 BINGO! Valid ${verified.winningPattern} pattern!`);
      } else if (verified.invalidSquares.length > 0) {
        setResultMsg(
          `❌ Not a valid Bingo yet (${verified.invalidSquares.length} unmarked/unplayed song(s))`
        );
      } else {
        setResultMsg(`❌ Not a valid Bingo yet (${effectivePattern})`);
      }
      return;
    }

    const result = BingoEngine.validateCardAgainstRoundPattern(
      marked2D,
      effectivePattern,
      effectiveCustomMask,
      hasFree
    );

    if (result.isWin) {
      setResultMsg(strings.playerCard.win(result.winningPattern));
    } else {
      setResultMsg(strings.playerCard.notYet(effectivePattern));
    }
  };

  return (
    <div className="player">
      <div className="sponsor-banner">Sponsor banner: $5 wings tonight!</div>

      <header className="player-header">
        <h1>{strings.playerCard.appTitle}</h1>
        <div className="round-status">
          <span>2010's Bingo 2</span>
          <span className="pill playing">{strings.playerCard.playing}</span>
        </div>
        <div className="muted">
          {strings.playerCard.cardInfo(generatedCard.cardId, effectiveGridSize, effectivePattern)}
        </div>
      </header>

      <div
        className="card-grid"
        style={{ gridTemplateColumns: `repeat(${effectiveGridSize}, 1fr)` }}
      >
        {cells.map((title, i) => (
          <button
            key={i}
            type="button"
            className={`cell ${marked[i] ? 'marked' : ''} ${title === strings.playerCard.free ? 'free' : ''}`}
            onClick={() => toggle(i)}
          >
            {title}
          </button>
        ))}
      </div>

      <button type="button" className="bingo-btn" onClick={handleBingoClick}>
        {strings.playerCard.bingoButton}
      </button>

      {/* Host's answer / validation result after a claim */}
      <div className="result-msg">{resultMsg}</div>
    </div>
  );
}