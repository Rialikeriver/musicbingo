import { useState, useMemo, useEffect, useRef } from 'react';
import { songs } from '../data/fakeData';
import { BingoEngine } from '../../../host/BingoEngine';
import type { WinningPattern } from '../../../host/BingoEngine';
import { strings } from '../strings';

const BINGO_PREFS_STORAGE_KEY = 'musicbingo.hostBingoPrefs.v1';
import { cueMediaStore, type CueAsset } from '../cueMediaStore';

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

  const [winnerCue, setWinnerCue] = useState<CueAsset | null>(() => cueMediaStore.getSnapshot().winner);
  const [loserCue, setLoserCue] = useState<CueAsset | null>(() => cueMediaStore.getSnapshot().loser);
  const [activeCue, setActiveCue] = useState<CueAsset | null>(null);

  const cueAudioRef = useRef<HTMLAudioElement>(null);
  const cueVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const syncCues = () => {
      const snap = cueMediaStore.getSnapshot();
      setWinnerCue(snap.winner);
      setLoserCue(snap.loser);
    };
    syncCues();
    return cueMediaStore.subscribe(syncCues);
  }, []);

  // Reset marks when gridSize or playlist changes
  useEffect(() => {
    setMarked(generatedCard.markedGrid.flat());
    setResultMsg(strings.playerCard.resultPlaceholder);
  }, [generatedCard]);

  const stopCue = () => {
    if (cueAudioRef.current) {
      cueAudioRef.current.pause();
      cueAudioRef.current.currentTime = 0;
    }
    if (cueVideoRef.current) {
      cueVideoRef.current.pause();
      cueVideoRef.current.currentTime = 0;
    }
    setActiveCue(null);
  };

  useEffect(() => {
    return () => {
      stopCue();
    };
  }, []);

  const playCueAsset = (asset: CueAsset | null, baseMessage: string) => {
    stopCue();

    if (!asset || !asset.src || !/^(https?:|blob:|file:|media:\/\/)/i.test(asset.src)) {
      setResultMsg(baseMessage);
      return;
    }

    setActiveCue(asset);
    setResultMsg(`${baseMessage} (${asset.name})`);

    if (asset.mediaType === 'audio') {
      const audio = cueAudioRef.current;
      if (!audio) return;
      audio.pause();
      audio.muted = false;
      audio.volume = 0.85;
      audio.src = asset.src;
      audio.currentTime = 0;
      audio.play().catch((err) => {
        console.error('Player audio cue failed:', err);
        setResultMsg(`${baseMessage} — audio playback blocked in browser.`);
        setActiveCue(null);
      });
    } else if (asset.mediaType === 'video') {
      window.setTimeout(() => {
        const video = cueVideoRef.current;
        if (!video) return;
        video.pause();
        video.muted = false;
        video.volume = 0.85;
        video.src = asset.src;
        video.currentTime = 0;
        video.play().catch((err) => {
          console.error('Player video cue failed:', err);
          setResultMsg(`${baseMessage} — video playback blocked in browser.`);
          setActiveCue(null);
        });
      }, 0);
    }
  };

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
        setResultMsg(strings.playerCard.notYet(effectivePattern));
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
      playCueAsset(winnerCue, strings.playerCard.win(result.winningPattern));
    } else {
      playCueAsset(loserCue, strings.playerCard.notYet(effectivePattern));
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

      <audio
        ref={cueAudioRef}
        preload="auto"
        style={{ display: 'none' }}
        onEnded={() => setActiveCue(null)}
      />

      {activeCue?.mediaType === 'video' && (
        <div style={{ margin: '8px 0' }}>
          <video
            ref={cueVideoRef}
            playsInline
            controls
            onEnded={() => setActiveCue(null)}
            style={{ width: '100%', maxHeight: '200px', borderRadius: '8px', background: '#000' }}
          />
        </div>
      )}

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

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button type="button" className="bingo-btn" onClick={handleBingoClick}>
          {strings.playerCard.bingoButton}
        </button>
        {activeCue && (
          <button type="button" className="btn red" onClick={stopCue}>
            Stop
          </button>
        )}
      </div>

      {/* Host's answer / validation result after a claim */}
      <div className="result-msg">{resultMsg}</div>
    </div>
  );
}