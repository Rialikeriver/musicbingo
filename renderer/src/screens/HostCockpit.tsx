import { useEffect, useRef, useState } from 'react';
import type { Track } from '../../../host/index';
import { mediaUrlFor } from '../../../host/mediaUrl';
import CardsPanel from '../components/CardsPanel';
import { songs } from '../data/fakeData';
import { CatalogManager } from '../CatalogManager';
import { ControlPanel } from '../ControlPanel';
import { PlaybackEngine } from '../../../host/PlaybackEngine';
import { BingoEngine } from '../../../host/BingoEngine';
import type { CustomPattern, WinningPattern } from '../../../host/BingoEngine';
import ThemeToggle from '../components/ThemeToggle';
import { webCatalogApi } from '../webCatalogStore';
import TextPreferences from '../components/TextPreferences';
import { strings } from '../strings';
import { getSessionMediaUrl } from '../sessionMediaUrls';
import { cueMediaStore, type CueAsset, type CueStoreSnapshot } from '../cueMediaStore';

// The host screen's own play state (the engine's PlayState uses 'stopped'; this screen uses 'idle')
type PlaybackState = 'idle' | 'playing' | 'breaking' | 'paused';

const BINGO_PREFS_STORAGE_KEY = 'musicbingo.hostBingoPrefs.v1';

const CALL_OPTIONS = [
  { seconds: 30, label: '0:30' },
  { seconds: 45, label: '0:45' },
  { seconds: 55, label: '0:55' },
  { seconds: 60, label: '1:00' },
  { seconds: 75, label: '1:15' },
  { seconds: 90, label: '1:30' },
];
const BREAK_OPTIONS = [0, 2, 4, 6, 8, 10];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function parseCropSec(val: string | number | undefined, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, val);
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return fallback;
}

function resolvePlayableSrc(track: Track): string | undefined {
  if (track.previewUrl && /^(https?:|blob:|file:|media:\/\/)/i.test(track.previewUrl)) {
    return track.previewUrl;
  }
  const sessionUrl = getSessionMediaUrl(track);
  if (sessionUrl) return sessionUrl;
  if (track.filePath && /^(https?:|blob:|file:|media:\/\/)/i.test(track.filePath)) {
    return track.filePath;
  }
  if (typeof window !== 'undefined' && Boolean(window.catalogApi) && track.filePath) {
    return mediaUrlFor(track.filePath);
  }
  return undefined;
}

function loadSavedBingoPrefs() {
  try {
    const loadedPresets = BingoEngine.loadCustomPatternPresetsFromStorage();
    const raw = window.localStorage.getItem(BINGO_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const validSizes = [3, 4, 5, 6];
      const size = validSizes.includes(Number(parsed.gridSize)) ? Number(parsed.gridSize) : 5;
      const validPatterns: WinningPattern[] = [
        'horizontal',
        'vertical',
        'diagonal',
        'double_line',
        'cross',
        'plus',
        'corners',
        'L',
        'T',
        'blackout',
        'custom',
      ];
      const pat: WinningPattern = validPatterns.includes(parsed.pattern) ? parsed.pattern : 'horizontal';
      const slot: 0 | 1 | 2 =
        parsed.activePresetSlot === 1 || parsed.activePresetSlot === 2 ? parsed.activePresetSlot : 0;
      const grid =
        Array.isArray(parsed.customGrid) && parsed.customGrid.length === size
          ? parsed.customGrid
          : BingoEngine.createEmptyCustomGrid(size);
      const name =
        typeof parsed.presetName === 'string' && parsed.presetName.trim()
          ? parsed.presetName
          : loadedPresets[slot]?.name || `Custom ${slot + 1}`;

      return {
        gridSize: size,
        pattern: pat,
        customGrid: grid,
        activePresetSlot: slot,
        presetName: name,
        savedPresets: loadedPresets,
      };
    }
    return {
      gridSize: 5,
      pattern: 'horizontal' as WinningPattern,
      customGrid: BingoEngine.createEmptyCustomGrid(5),
      activePresetSlot: 0 as 0 | 1 | 2,
      presetName: loadedPresets[0]?.name || 'Custom 1',
      savedPresets: loadedPresets,
    };
  } catch {
    return {
      gridSize: 5,
      pattern: 'horizontal' as WinningPattern,
      customGrid: BingoEngine.createEmptyCustomGrid(5),
      activePresetSlot: 0 as 0 | 1 | 2,
      presetName: 'Custom 1',
      savedPresets: BingoEngine.getCustomPatternPresets(),
    };
  }
}

export default function HostCockpit() {
  const initialPrefs = useRef(loadSavedBingoPrefs()).current;

  const [catalogTracks, setCatalogTracks] = useState<Track[]>([]);
  const trackLookup = useRef(new Map<string, Track>());

  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [calledIds, setCalledIds] = useState<string[]>([]);
  const [callRemainingSec, setCallRemainingSec] = useState<number>(0);
  const [breakRemainingSec, setBreakRemainingSec] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [playbackNotice, setPlaybackNotice] = useState<string>('');

  const [engine] = useState(
    () =>
      new PlaybackEngine({
        getAddress: (id) => {
          const t = trackLookup.current.get(id);
          return t ? resolvePlayableSrc(t) : undefined;
        },
        getTrack: (id) => trackLookup.current.get(id),
      })
  );

  const [callSeconds, setCallSeconds] = useState<number>(engine.getCallDuration());
  const [breakSeconds, setBreakSeconds] = useState<number>(engine.getBreakDuration());
  const [speed, setSpeed] = useState<number>(engine.getPlaybackSpeed());
  const [volume, setVolume] = useState<number>(engine.getVolume());
  const [randomStart, setRandomStart] = useState<boolean>(false);
  const [fadeOut, setFadeOut] = useState<boolean>(true);

  const audioRef = useRef<HTMLAudioElement>(null);
  const loopTimerRef = useRef<number | null>(null);
  // Which bingo result ('win' or 'lose') the TV is showing, so the playback effect does not replace it with the break screen
  const tvResultRef = useRef<'win' | 'lose' | null>(null);
  const queueRef = useRef<string[]>([]);
  const queueIndexRef = useRef<number>(-1);
  const calledIdsRef = useRef<string[]>([]);
  const stateRef = useRef<PlaybackState>('idle');
  const breakRemainingRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  const cropEndRef = useRef<number | null>(null);
  const callRemainingRef = useRef<number>(0);

  const speedRef = useRef(speed);
  const volumeRef = useRef(volume);
  const breakSecondsRef = useRef(breakSeconds);
  const callSecondsRef = useRef(callSeconds);
  const randomStartRef = useRef(randomStart);
  const fadeOutRef = useRef(fadeOut);

  const [cues, setCues] = useState<CueStoreSnapshot>(() => cueMediaStore.getSnapshot());
  const [activeCue, setActiveCue] = useState<{ label: string; asset: CueAsset } | null>(null);
  const [bingoStatus, setBingoStatus] = useState<string>('');
  const cueAudioRef = useRef<HTMLAudioElement>(null);
  const cueVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return cueMediaStore.subscribe(() => {
      setCues(cueMediaStore.getSnapshot());
    });
  }, []);

  const applyLiveVolume = () => {
    const el = audioRef.current;
    if (!el || stateRef.current !== 'playing') return;
    const baseVol = volumeRef.current;
    if (fadeOutRef.current && callRemainingRef.current > 0 && callRemainingRef.current <= 3) {
      el.volume = Math.max(0, Math.min(1, baseVol * (callRemainingRef.current / 3)));
    } else {
      el.volume = Math.max(0, Math.min(1, baseVol));
    }
  };

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    volumeRef.current = volume;
    applyLiveVolume();
    if (cueAudioRef.current) cueAudioRef.current.volume = volume;
    if (cueVideoRef.current) cueVideoRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    breakSecondsRef.current = breakSeconds;
  }, [breakSeconds]);

  useEffect(() => {
    callSecondsRef.current = callSeconds;
  }, [callSeconds]);

  useEffect(() => {
    randomStartRef.current = randomStart;
  }, [randomStart]);

  useEffect(() => {
    fadeOutRef.current = fadeOut;
    applyLiveVolume();
  }, [fadeOut]);

  useEffect(() => {
    if (!window.bingo?.getSettings) return;
    window.bingo
      .getSettings()
      .then((settings) => {
        if (cueMediaStore.getSnapshot().winner) return;
        const vid = settings.media.winnerVideo;
        const aud = settings.media.winnerAudio;
        if (vid) {
          cueMediaStore.setCueExternal('winner', {
            name: vid.split(/[\\/]/).pop() || 'Winner Video',
            src: mediaUrlFor(vid),
            mediaType: 'video',
          });
        } else if (aud) {
          cueMediaStore.setCueExternal('winner', {
            name: aud.split(/[\\/]/).pop() || 'Winner Audio',
            src: mediaUrlFor(aud),
            mediaType: 'audio',
          });
        }
      })
      .catch(() => {});
  }, []);

  const stopCuePlayback = () => {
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

  const triggerCuePlayback = (label: string, asset: CueAsset | null, missingText: string) => {
    if (stateRef.current === 'playing' || stateRef.current === 'breaking') {
      audioRef.current?.pause();
      stateRef.current = 'paused';
      setPlaybackState('paused');
    }

    stopCuePlayback();

    if (!asset || !asset.src) {
      setBingoStatus(missingText);
      return;
    }

    setBingoStatus(`${label} — playing ${asset.name}`);
    setActiveCue({ label, asset });

    if (asset.mediaType === 'audio' && cueAudioRef.current) {
      const el = cueAudioRef.current;
      el.src = asset.src;
      el.volume = volumeRef.current;
      el.currentTime = 0;
      el.play().catch(() => {
        setBingoStatus(`${label} — could not play ${asset.name}. Re-select it in Winner / No Bingo Media.`);
        setActiveCue(null);
      });
    }
  };

  const stopTimerLoop = () => {
    if (loopTimerRef.current !== null) {
      window.clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
  };

  const startBreakOrAdvance = () => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.volume = volumeRef.current;
    }
    cropEndRef.current = null;
    callRemainingRef.current = 0;
    setCallRemainingSec(0);

    const nextIdx = queueIndexRef.current + 1;
    if (nextIdx >= queueRef.current.length) {
      stopTimerLoop();
      stateRef.current = 'idle';
      setPlaybackState('idle');
      setBreakRemainingSec(0);
      setPlaybackNotice('Finished all songs in the call list.');
      return;
    }

    const pauseSec = breakSecondsRef.current;
    if (pauseSec > 0) {
      breakRemainingRef.current = pauseSec;
      stateRef.current = 'breaking';
      setPlaybackState('breaking');
      setBreakRemainingSec(pauseSec);
      setPlaybackNotice(`Break (${pauseSec}s) before next song...`);
    } else {
      playQueueIndex(nextIdx);
    }
  };

  const playQueueIndex = (index: number) => {
    if (index < 0 || index >= queueRef.current.length) return;

    const trackId = queueRef.current[index];
    const track = trackLookup.current.get(trackId);
    if (!track) return;

    queueIndexRef.current = index;
    breakRemainingRef.current = 0;
    setBreakRemainingSec(0);

    if (!calledIdsRef.current.includes(trackId)) {
      calledIdsRef.current = [...calledIdsRef.current, trackId];
      setCalledIds([...calledIdsRef.current]);
    }

    const el = audioRef.current;
    const mediaDur = el && !Number.isNaN(el.duration) && el.duration > 0 ? el.duration : undefined;
    const totalDuration = mediaDur ?? (track.duration || 30);
    const startSec = parseCropSec(track.startTime, 0);
    const endSec = Math.min(totalDuration, parseCropSec(track.endTime, totalDuration));
    const validStart = Math.max(0, Math.min(startSec, Math.max(0, endSec - 0.5)));
    const validEnd = endSec > validStart ? endSec : totalDuration;

    cropEndRef.current = validEnd;

    const clipLen = Math.max(0.5, validEnd - validStart);
    const initialRemaining = Math.min(callSecondsRef.current, clipLen);
    callRemainingRef.current = initialRemaining;
    setCallRemainingSec(initialRemaining);

    const src = resolvePlayableSrc(track);

    if (!el) {
      stateRef.current = 'playing';
      setPlaybackState('playing');
      return;
    }

    el.pause();
    el.playbackRate = speedRef.current;
    el.volume = volumeRef.current;

    if (!src) {
      stateRef.current = 'playing';
      setPlaybackState('playing');
      setPlaybackNotice(
        `Called "${track.title}" — no live audio file in this session. Re-drop it in Create/Edit Catalog or link it in Edit Crop.`
      );
      return;
    }

    setPlaybackNotice(`Playing: ${track.title} (${validStart}s - ${validEnd}s)`);

    const seekAndPlay = () => {
      const actualDur =
        !Number.isNaN(el.duration) && el.duration > 0 ? el.duration : totalDuration;
      const effectiveEnd = Math.min(actualDur, parseCropSec(track.endTime, actualDur));
      const safeEnd = effectiveEnd > validStart ? effectiveEnd : actualDur;
      cropEndRef.current = safeEnd;

      const availableClip = Math.max(0.5, safeEnd - validStart);
      let seekTo = validStart;
      if (randomStartRef.current && availableClip > 1) {
        const span = Math.max(0, availableClip - Math.min(callSecondsRef.current, availableClip));
        seekTo = validStart + Math.random() * span;
      }

      try {
        el.currentTime = seekTo;
      } catch {
        // Ignore seek error before stream is seekable
      }
      el.playbackRate = speedRef.current;

      const leftInClip = Math.max(0, safeEnd - (Number.isNaN(el.currentTime) ? seekTo : el.currentTime));
      const nextRem = Math.min(callSecondsRef.current, leftInClip);
      callRemainingRef.current = nextRem;
      setCallRemainingSec(nextRem);
      applyLiveVolume();

      stateRef.current = 'playing';
      setPlaybackState('playing');
      el.play().catch((err) => {
        console.error('Host audio playback failed:', err);
        setPlaybackNotice(`Could not play "${track.title}" in browser.`);
      });
    };

    if (el.src !== src) {
      el.src = src;
      el.load();
    }

    if (el.readyState >= 1) {
      seekAndPlay();
    } else {
      const onMeta = () => {
        el.removeEventListener('loadedmetadata', onMeta);
        el.removeEventListener('canplay', onMeta);
        seekAndPlay();
      };
      el.addEventListener('loadedmetadata', onMeta);
      el.addEventListener('canplay', onMeta);
    }
  };

  const ensureLoopRunning = () => {
    if (loopTimerRef.current !== null) return;
    const stepMs = 150;
    const stepSec = stepMs / 1000;

    loopTimerRef.current = window.setInterval(() => {
      const currentState = stateRef.current;
      if (currentState === 'idle' || currentState === 'paused') return;

      const rate = speedRef.current;
      elapsedRef.current += stepSec * rate;
      setElapsedSec(elapsedRef.current);

      if (currentState === 'playing') {
        const el = audioRef.current;
        if (el && el.playbackRate !== rate) {
          el.playbackRate = rate;
        }

        const endLimit = cropEndRef.current;
        const currentTime = el && !Number.isNaN(el.currentTime) ? el.currentTime : 0;

        if (endLimit !== null && el && el.src && currentTime >= endLimit) {
          startBreakOrAdvance();
          return;
        }

        const clipLeft =
          endLimit !== null && el && el.src
            ? Math.max(0, endLimit - currentTime)
            : callSecondsRef.current;

        const nextRem = Math.max(0, Math.min(clipLeft, callRemainingRef.current - stepSec * rate));
        callRemainingRef.current = nextRem;
        setCallRemainingSec(nextRem);
        applyLiveVolume();

        if (nextRem <= 0) {
          startBreakOrAdvance();
        }
      } else if (currentState === 'breaking') {
        const nextBreak = Math.max(0, breakRemainingRef.current - stepSec * rate);
        breakRemainingRef.current = nextBreak;
        setBreakRemainingSec(nextBreak);
        if (nextBreak <= 0) {
          playQueueIndex(queueIndexRef.current + 1);
        }
      }
    }, stepMs);
  };

  useEffect(() => {
    return () => {
      stopTimerLoop();
      audioRef.current?.pause();
      stopCuePlayback();
    };
  }, []);

  const [activeView, setActiveView] = useState<'dashboard' | 'catalog' | 'controlPanel'>('dashboard');
  const [selected, setSelected] = useState<string | null>(null);

  const callList = catalogTracks.length > 0 ? catalogTracks : songs.slice(3);

  // Keep trackLookup synced with callList so both catalog tracks and sample tracks work seamlessly
  useEffect(() => {
    const nextMap = new Map<string, Track>();
    // Sample songs have text start times; catalog songs are real Tracks
    for (const t of callList as Track[]) {
      nextMap.set(t.id, {
        ...t,
        previewUrl: t.previewUrl || getSessionMediaUrl(t),
      });
    }
    trackLookup.current = nextMap;
  }, [callList]);

  useEffect(() => {
    if (activeView !== 'dashboard') return;
    const catalog = window.catalogApi ?? webCatalogApi;
    catalog
      .list()
      .then((saved) => {
        const hydrated = saved.map((t) => ({
          ...t,
          previewUrl: getSessionMediaUrl(t) ?? t.previewUrl,
        }));
        setCatalogTracks(hydrated);
      })
      .catch(() => {});
  }, [activeView]);

  const called: Track[] = calledIds
    .map((id) => trackLookup.current.get(id))
    .filter((t): t is Track => Boolean(t));

  const [tab, setTab] = useState<'timers' | 'bingo'>('timers');

  const [gridSize, setGridSize] = useState<number>(initialPrefs.gridSize);
  const [isPatternOpen, setIsPatternOpen] = useState(false);
  const [isTextPrefsOpen, setIsTextPrefsOpen] = useState(false);
  const [pattern, setPattern] = useState<WinningPattern>(initialPrefs.pattern);
  const [customGrid, setCustomGrid] = useState<boolean[][]>(initialPrefs.customGrid);
  const [activePresetSlot, setActivePresetSlot] = useState<0 | 1 | 2>(initialPrefs.activePresetSlot);
  const [presetName, setPresetName] = useState<string>(initialPrefs.presetName);
  const [savedPresets, setSavedPresets] = useState<Array<CustomPattern | null>>(initialPrefs.savedPresets);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        BINGO_PREFS_STORAGE_KEY,
        JSON.stringify({
          gridSize,
          pattern,
          customGrid,
          activePresetSlot,
          presetName,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [gridSize, pattern, customGrid, activePresetSlot, presetName]);

  const handleGridSizeChange = (newSize: number) => {
    setGridSize(newSize);
    setCustomGrid(BingoEngine.createEmptyCustomGrid(newSize));
  };

  const handleSelectPresetSlot = (slotIndex: 0 | 1 | 2) => {
    setActivePresetSlot(slotIndex);
    const existing = BingoEngine.getCustomPatternPreset(slotIndex);
    if (existing && existing.grid.length === gridSize) {
      setCustomGrid(existing.grid);
      setPresetName(existing.name);
    } else {
      setCustomGrid(BingoEngine.createEmptyCustomGrid(gridSize));
      setPresetName(existing?.name || `Custom ${slotIndex + 1}`);
    }
  };

  const handleSavePresetSlot = () => {
    BingoEngine.saveCustomPatternPreset(activePresetSlot, presetName, customGrid);
    setSavedPresets(BingoEngine.getCustomPatternPresets());
  };

  const activeMask =
    pattern === 'custom'
      ? customGrid
      : BingoEngine.generatePatternMask(pattern, gridSize);

  const centerIndex = Math.floor(gridSize / 2);

  const handleCellClick = (r: number, c: number) => {
    if (gridSize % 2 !== 0 && r === centerIndex && c === centerIndex) return;
    if (pattern === 'custom') {
      setCustomGrid(BingoEngine.toggleCustomGridCell(customGrid, r, c));
    }
  };

  const onPlay = () => {
    const el = audioRef.current;
    if (!el) return;

    if (callList.length === 0) {
      setPlaybackNotice('No songs in the call list.');
      return;
    }

    stopCuePlayback();
    el.playbackRate = speedRef.current;
    applyLiveVolume();

    if (stateRef.current === 'paused' && queueIndexRef.current >= 0) {
      if (breakRemainingRef.current > 0) {
        stateRef.current = 'breaking';
        setPlaybackState('breaking');
        setPlaybackNotice('Resuming break...');
      } else {
        stateRef.current = 'playing';
        setPlaybackState('playing');
        setPlaybackNotice('Resumed playback.');
        el.play().catch((err) => {
          console.error('Resume failed:', err);
        });
      }
      ensureLoopRunning();
      return;
    }

    if (stateRef.current === 'playing' || stateRef.current === 'breaking') return;

    const ids = callList.map((t) => t.id);
    const startIdx = selected ? Math.max(0, ids.indexOf(selected)) : 0;

    queueRef.current = ids;
    calledIdsRef.current = [];
    setCalledIds([]);
    elapsedRef.current = 0;
    setElapsedSec(0);
    ensureLoopRunning();
    playQueueIndex(startIdx);
  };

  const onPause = () => {
    if (stateRef.current !== 'playing' && stateRef.current !== 'breaking') return;
    audioRef.current?.pause();
    stateRef.current = 'paused';
    setPlaybackState('paused');
    setPlaybackNotice('Paused.');
  };

  const onNext = () => {
    if (callList.length === 0) return;
    stopCuePlayback();

    const ids = callList.map((t) => t.id);
    if (queueRef.current.length === 0 || queueIndexRef.current < 0) {
      queueRef.current = ids;
      calledIdsRef.current = [];
      setCalledIds([]);
      ensureLoopRunning();
      playQueueIndex(0);
      return;
    }

    const nextIdx = queueIndexRef.current + 1;
    if (nextIdx >= queueRef.current.length) {
      stopTimerLoop();
      audioRef.current?.pause();
      stateRef.current = 'idle';
      setPlaybackState('idle');
      callRemainingRef.current = 0;
      setCallRemainingSec(0);
      setBreakRemainingSec(0);
      setPlaybackNotice('End of call list.');
      return;
    }

    ensureLoopRunning();
    playQueueIndex(nextIdx);
  };

  const onResetGame = () => {
    stopTimerLoop();
    stopCuePlayback();
    engine.stop(); // the engine has no reset(); stop() does the same job (pause, back to the first song)
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    queueRef.current = [];
    queueIndexRef.current = -1;
    calledIdsRef.current = [];
    breakRemainingRef.current = 0;
    elapsedRef.current = 0;
    cropEndRef.current = null;
    callRemainingRef.current = 0;
    stateRef.current = 'idle';
    setPlaybackState('idle');
    setCalledIds([]);
    setCallRemainingSec(0);
    setBreakRemainingSec(0);
    setElapsedSec(0);
    setSelected(null);
    setBingoStatus('');
    setPlaybackNotice('');

    tvResultRef.current = null;
    window.bingo?.setTvMode('break');
  };

  const handleHaveBingo = () => {
    tvResultRef.current = 'win';
    window.bingo?.setTvMode('win');
    const activePatLabel = pattern === 'custom' ? presetName : pattern;
    triggerCuePlayback(
      `Bingo verified! (${activePatLabel})`,
      cues.winner,
      `Bingo verified! (${activePatLabel}) — click "Winner / No Bingo Media" at the top to attach an MP3 or MP4.`
    );
  };

  const handleNoBingo = () => {
    tvResultRef.current = 'lose';
    window.bingo?.setTvMode('lose');
    triggerCuePlayback(
      'No Bingo!',
      cues.loser,
      'No Bingo! — click "Winner / No Bingo Media" at the top to attach an MP3 or MP4.'
    );
  };

    // Keep the TV in step with playback: a song on the TV while a song plays, the break screen otherwise.
  // A bingo result (win or no bingo) stays on the TV until the next song starts or the game is reset.
  useEffect(() => {
    if (playbackState === 'playing') {
      tvResultRef.current = null;
      window.bingo?.setTvMode('song');
    } else if (!tvResultRef.current) {
      window.bingo?.setTvMode('break');
    }
  }, [playbackState]);

  return (
    <div className="host">
      <audio
        ref={audioRef}
        preload="auto"
        style={{ display: 'none' }}
        onTimeUpdate={() => {
          const el = audioRef.current;
          if (!el || stateRef.current !== 'playing') return;
          if (cropEndRef.current !== null && el.currentTime >= cropEndRef.current) {
            startBreakOrAdvance();
          }
        }}
        onEnded={() => {
          if (stateRef.current === 'playing') {
            startBreakOrAdvance();
          }
        }}
      />

      <audio
        ref={cueAudioRef}
        preload="auto"
        style={{ display: 'none' }}
        onEnded={() => setActiveCue(null)}
      />

      <header className="host-top">
        <div className="host-actions">
          <button className="btn green" type="button" onClick={onPlay} disabled={playbackState === 'playing'}>
            ▶ Play
          </button>
          <button
            className="btn"
            type="button"
            onClick={onPause}
            disabled={playbackState !== 'playing' && playbackState !== 'breaking'}
          >
            ⏸ Pause
          </button>
          <button className="btn" type="button" onClick={onNext} disabled={callList.length === 0}>
            Next
          </button>
          <button className="btn" type="button" onClick={onResetGame}>
            {strings.hostCockpit.resetGame}
          </button>
          <button
            className={`btn ${activeView === 'catalog' ? 'green' : ''}`}
            type="button"
            onClick={() => setActiveView(activeView === 'catalog' ? 'dashboard' : 'catalog')}
          >
            {activeView === 'catalog' ? '← Back to Cockpit' : 'Create/Edit Catalog'}
          </button>
          <button className="btn" onClick={() => setIsTextPrefsOpen(true)}>
            {strings.hostCockpit.textPreferences}
          </button>
          <button
            className={`btn ${activeView === 'controlPanel' ? 'green' : ''}`}
            type="button"
            onClick={() => setActiveView(activeView === 'controlPanel' ? 'dashboard' : 'controlPanel')}
          >
            {activeView === 'controlPanel' ? '← Back to Cockpit' : 'Control Panel'}
          </button>
          <CardsPanel />
          <ThemeToggle />
        </div>
      </header>

      {activeView === 'catalog' ? (
        <main style={{ padding: '16px', overflowY: 'auto' }}>
          <CatalogManager />
        </main>
      ) : activeView === 'controlPanel' ? (
        <main style={{ padding: '16px', overflowY: 'auto', gridRow: '2 / 4' }}>
          <ControlPanel />
        </main>
      ) : (
        <>
          <main className="host-lists">
            <section className="panel">
              <h2>{strings.hostCockpit.callList(callList.length)}</h2>
              {playbackNotice && (
                <div className="muted" style={{ fontSize: '12px', marginBottom: '8px' }}>
                  {playbackNotice}
                </div>
              )}
              <ul className="song-list">
                {callList.map((s) => (
                  <li
                    key={s.id}
                    className={`song-row ${selected === s.id ? 'selected' : ''}`}
                    onClick={() => setSelected(s.id)}
                  >
                    <div>
                      <div className="song-title">
                        {s.title} <span className="song-artist">· {s.artist}</span>
                      </div>
                      <div className="song-meta">
                        {strings.hostCockpit.songTimes(s.startTime, s.duration)}
                      </div>
                    </div>
                    {selected === s.id && (
                      <div className="move-btns">
                        <button title={strings.hostCockpit.moveUp}>↑</button>
                        <button title={strings.hostCockpit.moveDown}>↓</button>
                        <button title={strings.hostCockpit.moveToTop} className="red">⤒</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>{strings.hostCockpit.calledItems(called.length)}</h2>
                <span className="muted">{strings.hostCockpit.sortOptions}</span>
              </div>
              <ul className="song-list">
                {called.map((s) => (
                  <li key={s.id} className="song-row called">
                    <div>
                      <div className="song-title">
                        {s.title} <span className="song-artist">· {s.artist}</span>
                      </div>
                      <div className="song-meta">{strings.hostCockpit.played}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </main>

          <footer className="host-bottom">
            <section className="panel">
              <div className="tabs">
                <button className={tab === 'timers' ? 'active' : ''} onClick={() => setTab('timers')}>
                  {strings.hostCockpit.timersTab}
                </button>
                <button className={tab === 'bingo' ? 'active' : ''} onClick={() => setTab('bingo')}>
                  {strings.hostCockpit.bingoTab}
                </button>
              </div>

              {tab === 'timers' ? (
                <div className="form-grid">
                  <label>
                    Call duration{' '}
                    <select
                      value={callSeconds}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setCallSeconds(value);
                        engine.setCallDuration(value);
                      }}
                    >
                      {CALL_OPTIONS.map((o) => (
                        <option key={o.seconds} value={o.seconds}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Break duration{' '}
                    <select
                      value={breakSeconds}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setBreakSeconds(value);
                        engine.setBreakDuration(value);
                      }}
                    >
                      {BREAK_OPTIONS.map((sec) => (
                        <option key={sec} value={sec}>{sec} s</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Play speed{' '}
                    <select
                      value={speed}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        speedRef.current = value;
                        setSpeed(value);
                        engine.setSpeed(value);
                        if (audioRef.current) {
                          audioRef.current.playbackRate = value;
                        }
                      }}
                    >
                      {SPEED_OPTIONS.map((x) => (
                        <option key={x} value={x}>{x.toFixed(2)}x</option>
                      ))}
                    </select>
                  </label>
                  <div className="readouts">
                    <span>{strings.hostCockpit.callTime(formatClock(callRemainingSec))}</span><span>{strings.hostCockpit.breakTime(String(Math.ceil(breakRemainingSec)))}</span><span>{strings.hostCockpit.totalTime(formatClock(elapsedSec))}</span>
                  </div>
                  <label>
                    <input
                      type="checkbox"
                      checked={randomStart}
                      onChange={(e) => {
                        setRandomStart(e.target.checked);
                        engine.setRandomStart(e.target.checked);
                      }}
                    />
                    {' '}Randomize start time
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={fadeOut}
                      onChange={(e) => {
                        fadeOutRef.current = e.target.checked;
                        setFadeOut(e.target.checked);
                        engine.setFadeOut(e.target.checked);
                        applyLiveVolume();
                      }}
                    />
                    {' '}Volume fade out
                  </label>
                  <label className="wide">
                    Volume ({Math.round(volume * 100)}%){' '}
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        volumeRef.current = value;
                        setVolume(value);
                        engine.setVolume(value);
                        applyLiveVolume();
                      }}
                    />
                  </label>
                </div>
              ) : (
                <div className="form-grid">
                  <div className="wide">
                    <strong>{strings.hostCockpit.incomingClaims}</strong>
                    <div className="claim">{strings.hostCockpit.waitingToCheck(397)}</div>
                  </div>
                  <label>
                    Grid Size
                    <select
                      value={gridSize}
                      onChange={(e) => handleGridSizeChange(Number(e.target.value))}
                    >
                      <option value={3}>3 × 3 (9 squares)</option>
                      <option value={4}>4 × 4 (16 squares)</option>
                      <option value={5}>5 × 5 (25 squares)</option>
                      <option value={6}>6 × 6 (36 squares)</option>
                    </select>
                  </label>
                  <button className="btn" type="button" onClick={() => setIsPatternOpen(true)}>
                    Define Bingo pattern ({pattern === 'custom' ? presetName : pattern})
                  </button>
                  <label><input type="checkbox" /> {strings.hostCockpit.showPatternOnTv}</label>
                  <label><input type="checkbox" defaultChecked={gridSize % 2 !== 0} /> Free space</label>

                  {bingoStatus && (
                    <div
                      className="wide"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        fontSize: '12px',
                      }}
                    >
                      <span className="muted">{bingoStatus}</span>
                      {activeCue && (
                        <button
                          type="button"
                          className="btn red"
                          onClick={stopCuePlayback}
                          style={{ fontSize: '11px', padding: '3px 8px' }}
                        >
                          Stop Cue
                        </button>
                      )}
                    </div>
                  )}

                  <div className="wide big-btns">
                    <button className="btn green big" type="button" onClick={handleHaveBingo}>
                      {strings.hostCockpit.weHaveABingo}
                    </button>
                    <button className="btn red big" type="button" onClick={handleNoBingo}>
                      {strings.hostCockpit.noBingo}
                    </button>
                  </div>
                </div>
              )}
            </section>

            <section className="panel">
              <h2>{strings.hostCockpit.audiencePreview}</h2>
              {activeCue?.asset.mediaType === 'video' ? (
                <video
                  ref={cueVideoRef}
                  src={activeCue.asset.src}
                  autoPlay
                  onLoadedMetadata={(e) => {
                    e.currentTarget.volume = volumeRef.current;
                  }}
                  onEnded={() => setActiveCue(null)}
                  style={{ width: '100%', maxHeight: '160px', borderRadius: '6px', background: '#000' }}
                />
              ) : (
                <div className="preview-box">Ycaoekbr</div>
              )}
            </section>
          </footer>
        </>
      )}
      {isTextPrefsOpen && <TextPreferences onClose={() => setIsTextPrefsOpen(false)} />}

      {isPatternOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div style={{ backgroundColor: '#1E293B', padding: '20px', borderRadius: '8px', color: '#fff', width: '340px' }}>
            <h3>Define Pattern ({gridSize}×{gridSize})</h3>
            <select
              value={pattern}
              onChange={(e) => setPattern(e.target.value as WinningPattern)}
              style={{ width: '100%', padding: '8px', margin: '10px 0', backgroundColor: '#0F172A', color: '#fff', border: '1px solid #475569' }}
            >
              <option value="horizontal">Horizontal Line</option>
              <option value="vertical">Vertical Line</option>
              <option value="diagonal">Diagonal (\ or /)</option>
              <option value="double_line">Double Line (2 Lines)</option>
              <option value="cross">Cross (X)</option>
              <option value="plus">Plus (+)</option>
              <option value="corners">4 Corners</option>
              <option value="L">L Shape</option>
              <option value="T">T Shape</option>
              <option value="blackout">Full Blackout</option>
              <option value="custom">Custom Pattern (3 Saved Presets)</option>
            </select>

            {pattern === 'custom' && (
              <div style={{ marginBottom: '10px' }}>
                <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
                  {([0, 1, 2] as const).map((slotIdx) => {
                    const saved = savedPresets[slotIdx];
                    const isSelected = activePresetSlot === slotIdx;
                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => handleSelectPresetSlot(slotIdx)}
                        style={{
                          flex: 1,
                          padding: '6px 4px',
                          fontSize: '11px',
                          borderRadius: '4px',
                          border: isSelected ? '1px solid #10B981' : '1px solid #475569',
                          backgroundColor: isSelected ? '#065F46' : '#0F172A',
                          color: '#fff',
                          cursor: 'pointer'
                        }}
                      >
                        {saved ? saved.name : `Custom ${slotIdx + 1}`}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder={`Custom ${activePresetSlot + 1}`}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      fontSize: '12px',
                      borderRadius: '4px',
                      border: '1px solid #475569',
                      backgroundColor: '#0F172A',
                      color: '#fff'
                    }}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={handleSavePresetSlot}
                    style={{ padding: '6px 10px', fontSize: '12px' }}
                  >
                    Save Preset
                  </button>
                </div>
              </div>
            )}

            <p style={{ fontSize: '12px', color: '#94A3B8', margin: '4px 0 10px 0' }}>
              {pattern === 'custom'
                ? 'Click squares to set/unset your custom pattern, then save to a slot.'
                : 'Pattern mask generated by BingoEngine:'}
            </p>

            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
              gap: '4px',
              margin: '14px 0'
            }}>
              {activeMask.map((row, r) =>
                row.map((active, c) => {
                  const isFree = (gridSize % 2 !== 0 && r === centerIndex && c === centerIndex);
                  const isMarked = isFree || active;
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleCellClick(r, c)}
                      style={{
                        aspectRatio: '1',
                        backgroundColor: isMarked ? '#10B981' : '#334155',
                        border: isFree ? '2px dashed #F59E0B' : '1px solid #475569',
                        borderRadius: '4px',
                        cursor: pattern === 'custom' && !isFree ? 'pointer' : 'default',
                        color: '#fff',
                        fontSize: '9px',
                        fontWeight: 'bold',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {isFree ? 'FREE' : ''}
                    </button>
                  );
                })
              )}
            </div>

            <button className="btn green" style={{ width: '100%' }} type="button" onClick={() => setIsPatternOpen(false)}>
              Apply Pattern
            </button>
          </div>
        </div>
      )}
    </div>
  );
}