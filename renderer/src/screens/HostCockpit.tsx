import { useEffect, useRef, useState } from 'react';
import type { Track } from '../../../host/index';
import CardsPanel from '../components/CardsPanel';
import { rounds, songs } from '../data/fakeData';
import { CatalogManager } from '../CatalogManager';
import { ControlPanel } from '../ControlPanel';
import { PlaybackEngine } from '../../../host/PlaybackEngine';
import { BingoEngine } from '../../../host/BingoEngine';
import type { CustomPattern, WinningPattern } from '../../../host/BingoEngine';
import ThemeToggle from '../components/ThemeToggle';
import { webCatalogApi } from '../webCatalogStore';
import TextPreferences from '../components/TextPreferences';
import { strings } from '../strings';

const BINGO_PREFS_STORAGE_KEY = 'musicbingo.hostBingoPrefs.v1';

// Choices for the Timers & Volume controls. Call and break are in seconds.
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

// Host's laptop screen: the "cockpit" from the legacy walkthrough.
export default function HostCockpit() {
  const initialPrefs = useRef(loadSavedBingoPrefs()).current;

  // The engine plays catalog songs; trackLookup lets it find each song's file.
  const [catalogTracks, setCatalogTracks] = useState<Track[]>([]);
  const trackLookup = useRef(new Map<string, Track>());
  const [engine] = useState(() => new PlaybackEngine({
    getAddress: (id) => trackLookup.current.get(id)?.filePath,
    getTrack: (id) => trackLookup.current.get(id),
  }));
  const audioRef = useRef<HTMLAudioElement>(null);
  const [activeView, setActiveView] = useState<'dashboard' | 'catalog' | 'controlPanel'>('dashboard');
  useEffect(() => {
    if (activeView !== 'dashboard') return;
    const catalog = window.catalogApi ?? webCatalogApi;
    catalog.list()
      .then((saved) => {
        trackLookup.current = new Map(saved.map((t) => [t.id, t]));
        setCatalogTracks(saved);
      })
      .catch(() => {});
  }, [activeView]);
  // Saved catalog songs make up the call list when there are any; otherwise the sample songs show.
  const callList = catalogTracks.length > 0 ? catalogTracks : songs.slice(3);
  const called = songs.slice(0, 3);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<'timers' | 'bingo'>('timers');
  // Grid size & Pattern dialog state (persisted across sessions)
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

  const activeMask = pattern === 'custom'
    ? customGrid
    : BingoEngine.generatePatternMask(pattern, gridSize);

  const centerIndex = Math.floor(gridSize / 2);

  const handleCellClick = (r: number, c: number) => {
    if (gridSize % 2 !== 0 && r === centerIndex && c === centerIndex) return;
    if (pattern === 'custom') {
      setCustomGrid(BingoEngine.toggleCustomGridCell(customGrid, r, c));
    }
  };

  const [callSeconds, setCallSeconds] = useState(engine.getCallDuration());
  const [breakSeconds, setBreakSeconds] = useState(engine.getBreakDuration());
  const [speed, setSpeed] = useState(engine.getPlaybackSpeed());
  const [volume, setVolume] = useState(engine.getVolume());
  const [randomStart, setRandomStart] = useState(false);
  const [fadeOut, setFadeOut] = useState(true);

  // Play starts the call list, or resumes it after a pause. Ignored while a song or break is running.
  const onPlay = () => {
    const el = audioRef.current;
    if (!el) return;
    const state = engine.getState();
    if (state === 'playing' || state === 'breaking') return;
    engine.start(catalogTracks.map((t) => t.id), el);
  };
  return (
    <div className="host">
      <audio ref={audioRef} preload="auto" style={{ display: 'none' }} />
      {/* Top bar */}
      <header className="host-top">
        <select defaultValue={rounds[1]}>
          {rounds.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <div className="host-actions">
          <button className="btn green" onClick={onPlay}>▶ Play</button>
          <button className="btn" onClick={() => engine.pause()}>⏸ Pause</button>
          <button className="btn" onClick={() => engine.next()}>Next</button>
          <button className="btn">{strings.hostCockpit.resetGame}</button>
          <button 
            className={`btn ${activeView === 'catalog' ? 'green' : ''}`} 
            onClick={() => setActiveView(activeView === 'catalog' ? 'dashboard' : 'catalog')}
          >
            {activeView === 'catalog' ? '← Back to Cockpit' : 'Create/Edit Catalog'}
          </button>
          <button className="btn" onClick={() => setIsTextPrefsOpen(true)}>
            {strings.hostCockpit.textPreferences}
          </button>
          <button
            className={`btn ${activeView === 'controlPanel' ? 'green' : ''}`}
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
          {/* Middle: call list + called items */}
          <main className="host-lists">
            <section className="panel">
              <h2>{strings.hostCockpit.callList(callList.length)}</h2>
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
                    {/* Move buttons only show for the selected song */}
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

          {/* Bottom: tabs + audience preview */}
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
                        setSpeed(value);
                        engine.setSpeed(value);
                      }}
                    >
                      {SPEED_OPTIONS.map((x) => (
                        <option key={x} value={x}>{x.toFixed(2)}x</option>
                      ))}
                    </select>
                  </label>
                  <div className="readouts">
                    <span>{strings.hostCockpit.callTime('0:08')}</span><span>{strings.hostCockpit.breakTime('0')}</span><span>{strings.hostCockpit.totalTime('0:46')}</span>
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
                        setFadeOut(e.target.checked);
                        engine.setFadeOut(e.target.checked);
                      }}
                    />
                    {' '}Volume fade out
                  </label>
                  <label className="wide">
                    Volume{' '}
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setVolume(value);
                        engine.setVolume(value);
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
                  <div className="wide big-btns">
                    <button className="btn green big">{strings.hostCockpit.weHaveABingo}</button>
                    <button className="btn red big">{strings.hostCockpit.noBingo}</button>
                  </div>
                </div>
              )}
            </section>

            <section className="panel">
              <h2>{strings.hostCockpit.audiencePreview}</h2>
              <div className="preview-box">Ycaoekbr</div>
            </section>
          </footer>
        </>
      )}
      {isTextPrefsOpen && <TextPreferences onClose={() => setIsTextPrefsOpen(false)} />}

      {/* Pattern Modal from BingoEngine */}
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

            {/* X by X Grid Mask from BingoEngine */}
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

            <button className="btn green" style={{ width: '100%' }} onClick={() => setIsPatternOpen(false)}>
              Apply Pattern
            </button>
          </div>
        </div>
      )}
    </div>
  );
}