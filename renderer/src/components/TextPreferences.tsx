// Pop-up where the host changes how the song title looks on the TV

import { useState } from 'react';
import './TextPreferences.css';
import { BingoEngine } from '../../../host/BingoEngine';

// Fonts the host can pick. Inter and Outfit are bundled with the app (assets/fonts)
const FONTS = ['Inter', 'Outfit', 'Arial', 'Georgia', 'Impact'];

// Example song for the preview. Scrambled once when the file loads, so it doesn't reshuffle on every redraw
const SAMPLE_SONG = 'Rockabye';
const SAMPLE_ARTIST = 'Clean Bandit';
const SCRAMBLED_SONG = BingoEngine.scrambleText(SAMPLE_SONG);
const SCRAMBLED_ARTIST = BingoEngine.scrambleText(SAMPLE_ARTIST);

// Starting values for every setting. used when the pop-up opens and by Reset.
const DEFAULTS = {
  fontSize: 64,
  textColor: '#ffffff',
  backgroundColor: '#000000',
  fontFamily:'Inter',
  showSong: true,
  showArtist: false,
  scramble: true,
  delaySeconds: 0,
  noBingoMessage: 'Sorry, There Is No Bingo Here',
};

interface TextPreferencesProps {
  onClose: () => void; // runs when the host clicks Close
}

export default function TextPreferences({ onClose }: TextPreferencesProps) {
  // One piece of state per setting, starting from DEFAULTS
  const [fontSize, setFontSize] = useState(DEFAULTS.fontSize);
  const [textColor, setTextColor] = useState(DEFAULTS.textColor);
  const [backgroundColor, setBackgroundColor] = useState(DEFAULTS.backgroundColor);
  const [fontFamily, setFontFamily] = useState(DEFAULTS.fontFamily);
  const [showSong, setShowSong] = useState(DEFAULTS.showSong);
  const [showArtist, setShowArtist] = useState(DEFAULTS.showArtist);
  const [scramble, setScramble] = useState(DEFAULTS.scramble);
  const [delaySeconds, setDelaySeconds] = useState(DEFAULTS.delaySeconds);
  const [noBingoMessage, setNoBingoMessage] = useState(DEFAULTS.noBingoMessage);

  // Build the preview text from the checkboxes
  const parts: string[] = [];
  if (showSong) parts.push(scramble ? SCRAMBLED_SONG : SAMPLE_SONG);
  if (showArtist) parts.push(scramble ? SCRAMBLED_ARTIST : SAMPLE_ARTIST);
  const previewText = parts.length > 0 ? parts.join(' - ') : '(nothing shown)';
  
  // Put every setting back to its default
  function resetToDefaults(): void {
    setFontSize(DEFAULTS.fontSize);
    setTextColor(DEFAULTS.textColor);
    setBackgroundColor(DEFAULTS.backgroundColor);
    setFontFamily(DEFAULTS.fontFamily);
    setShowSong(DEFAULTS.showSong);
    setShowArtist(DEFAULTS.showArtist);
    setScramble(DEFAULTS.scramble);
    setDelaySeconds(DEFAULTS.delaySeconds);
    setNoBingoMessage(DEFAULTS.noBingoMessage);
  }
  
  return (
    <div className="prefs-overlay">
      <div className="prefs-box">
        <h3>Text Preferences</h3>
         {/* Live preview: a mini copy of the TV title bar */}
        <div
          className="prefs-preview"
          style={{
            fontSize: `${fontSize}px`,
            color: textColor,
            backgroundColor: backgroundColor,
            fontFamily: `${fontFamily}, sans-serif`,
          }}
        >
          {previewText}
        </div>
        <label className="prefs-row">
          Font size: {fontSize}px
          <input
            type="range" min={24} max={120}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
          />
        </label>
        <label className="prefs-row">
          Text colour
          <input
            type="color"
            value={textColor}
            onChange={(e) => setTextColor(e.target.value)}
          />
        </label>
        <label className="prefs-row">
          Background colour
          <input
            type="color"
            value={backgroundColor}
            onChange={(e) => setBackgroundColor(e.target.value)}
          />
        </label>
        <label className="prefs-row">
          Font
          <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
            {FONTS.map((font) => (
              <option key={font} value={font}>{font}</option>
            ))}
          </select>
        </label>
        <label className="prefs-row">
          Show song title
          <input type="checkbox" checked={showSong} onChange={(e) => setShowSong(e.target.checked)}/>
        </label>
        <label className="prefs-row">
          Show artist
          <input type="checkbox" checked={showArtist} onChange={(e) => setShowArtist(e.target.checked)}/>
        </label>
        <label className="prefs-row">
          Scramble title on TV
          <input type="checkbox" checked={scramble} onChange={(e) => setScramble(e.target.checked)}/>
        </label>
        <label>
          Delay before title appears: {delaySeconds}s
          <input
          type="number" min={0} max={30}
          value={delaySeconds}
          onChange={(e) => setDelaySeconds(Number(e.target.value))}
            />
        </label>
        <label className="prefs-row">
          No Bingo message
          <input
            type="text"
            value={noBingoMessage}
            onChange={(e) => setNoBingoMessage(e.target.value)}
            />
        </label>
        <div className="prefs-row">
          <button className="btn" onClick={resetToDefaults}>Reset to defaults</button>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}