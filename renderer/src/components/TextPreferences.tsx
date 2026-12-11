// Pop-up where the host changes how the song title looks on the TV

import { useEffect, useState } from 'react';
import './TextPreferences.css';
import { strings } from '../strings';
import { buildTitle } from '../titleText';
import type { TextSettings } from '../../../host/index';

// Fonts the host can pick. Inter and Outfit are bundled with the app (assets/fonts)
const FONTS = ['Inter', 'Outfit', 'Arial', 'Georgia', 'Impact'];

// Starting values for every setting, used by Reset (and before the saved settings load).
// Keep these matching DEFAULT_SETTINGS.text in host/settings.ts
const DEFAULTS: TextSettings = {
  fontSize: 64,
  textColor: '#ffffff',
  backgroundColor: '#000000',
  fontFamily:'Inter',
  showSong: true,
  showArtist: false,
  scramble: true,
  delaySeconds: 0,
  noBingoMessage: strings.textPreferences.noBingoMessageDefault,
};

interface TextPreferencesProps {
  onClose: () => void; // runs when the host clicks Close
}

export default function TextPreferences({ onClose }: TextPreferencesProps) {
  // All the settings in one object, starting from DEFAULTS until the saved ones load
  const [prefs, setPrefs] = useState<TextSettings>(DEFAULTS);
  const { fontSize, textColor, backgroundColor, fontFamily, showSong, showArtist, scramble, delaySeconds, noBingoMessage } = prefs;

  // When the pop-up opens, load the saved settings
  useEffect(() => {
    window.bingo?.getSettings().then((loaded) => setPrefs(loaded.text));
  }, []);

  // Change one or more settings: update the preview right away, and save them so the TV updates too
  function change(changes: Partial<TextSettings>): void {
    setPrefs((current) => ({ ...current, ...changes }));
    window.bingo?.updateText(changes);
  }

  // Build the preview text from the checkboxes (the same way the TV does)
  const previewText = buildTitle(prefs) || strings.textPreferences.nothingShown;

  // Put every setting back to its default
  function resetToDefaults(): void {
    change(DEFAULTS);
  }
  
  return (
    <div className="prefs-overlay">
      <div className="prefs-box">
        <h3>{strings.textPreferences.title}</h3>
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
          {strings.textPreferences.fontSize(fontSize)}
          <input
            type="range" min={24} max={120}
            value={fontSize}
            onChange={(e) => change({ fontSize: Number(e.target.value) })}
          />
        </label>
        <label className="prefs-row">
          {strings.textPreferences.textColour}
          <input
            type="color"
            value={textColor}
            onChange={(e) => change({ textColor: e.target.value })}
          />
        </label>
        <label className="prefs-row">
          {strings.textPreferences.backgroundColour}
          <input
            type="color"
            value={backgroundColor}
            onChange={(e) => change({ backgroundColor: e.target.value })}
          />
        </label>
        <label className="prefs-row">
          {strings.textPreferences.font}
          <select value={fontFamily} onChange={(e) => change({ fontFamily: e.target.value })}>
            {FONTS.map((font) => (
              <option key={font} value={font}>{font}</option>
            ))}
          </select>
        </label>
        <label className="prefs-row">
          {strings.textPreferences.showSong}
          <input type="checkbox" checked={showSong} onChange={(e) => change({ showSong: e.target.checked })}/>
        </label>
        <label className="prefs-row">
          {strings.textPreferences.showArtist}
          <input type="checkbox" checked={showArtist} onChange={(e) => change({ showArtist: e.target.checked })}/>
        </label>
        <label className="prefs-row">
          {strings.textPreferences.scramble}
          <input type="checkbox" checked={scramble} onChange={(e) => change({ scramble: e.target.checked })}/>
        </label>
        <label className="prefs-row">
          {strings.textPreferences.delay}
          <input
            type="number" min={0} max={30}
            value={delaySeconds}
            onChange={(e) => change({ delaySeconds: Math.min(30, Math.max(0, Math.round(Number(e.target.value) || 0))) })} // kept between 0 and 30
            style={{ width: '64px' }}
          />
        </label>
        <label className="prefs-row">
          {strings.textPreferences.noBingoMessage}
          <input
            type="text"
            value={noBingoMessage}
            maxLength={100}
            onChange={(e) => change({ noBingoMessage: e.target.value })}
            />
        </label>
        <div className="prefs-row">
          <button className="btn" onClick={resetToDefaults}>{strings.textPreferences.reset}</button>
          <button className="btn" onClick={onClose}>{strings.textPreferences.close}</button>
        </div>
      </div>
    </div>
  );
}