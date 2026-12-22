import CardFlip from '../components/CardFlip';
import { useEffect, useRef, useState } from 'react';
import type { ControlPanelSettings } from '../../../host/index';
import { mediaUrl } from '../media';
import { strings } from '../strings';
import { buildTitle } from '../titleText';

// TV / projector screen. No host controls ever appear here.
// The mode buttons are dev-only, to preview each state.
type Mode = 'break' | 'song' | 'check' | 'win' | 'lose';

export default function AudienceScreen() {
  const [mode, setMode] = useState<Mode>('break');
  const [settings, setSettings] = useState<ControlPanelSettings | null>(null);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [commercialImage, setCommercialImage] = useState<string | null>(null); // showing now, or null
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [titleVisible, setTitleVisible] = useState(false); // false while waiting for the Text Preferences delay

  // Load the Control Panel settings, and update them live whenever the host changes something
  useEffect(() => {
    window.bingo?.getSettings().then(setSettings);
    return window.bingo?.onSettingsChanged(setSettings);
  }, []);

  // When the engine says "show the commercial": show it, then hide it after its seconds
  useEffect(() => {
    const stopListening = window.bingo?.onCommercialShow(({ image, durationSeconds }) => {
      setCommercialImage(image);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setCommercialImage(null), durationSeconds * 1000);
    });
    return () => {
      stopListening?.();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

    // When the host window says which screen to show, switch to it
  useEffect(() => {
    return window.bingo?.onTvMode(setMode);
  }, []);
  
  const logo = settings?.branding.venueLogo ?? null;
  const banners = settings?.branding.sponsorBanners ?? [];
  const seconds = settings?.branding.bannerIntervalSeconds ?? 10;
  const bannerKey = banners.join('|'); // changes when a banner is added or removed

  // Show the next sponsor banner every few seconds
  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => {
      setBannerIndex((i) => (i + 1) % banners.length);
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [bannerKey, banners.length, seconds]);

  const currentBanner = banners.length > 0 ? banners[bannerIndex % banners.length] : null;

  // Song title, styled by Text Preferences (outside the app, fall back to a scrambled song title)
  const text = settings?.text;
  const titleText = buildTitle(text ?? { showSong: true, showArtist: false, scramble: true });
  const titleStyle = text && {
    fontSize: `${text.fontSize}px`,
    color: text.textColor,
    backgroundColor: text.backgroundColor,
    fontFamily: `${text.fontFamily}, sans-serif`,
  };
  const delaySeconds = text?.delaySeconds ?? 0;

  // When a song starts, hide the title, then show it after the delay
  useEffect(() => {
    if (mode !== 'song') return;
    setTitleVisible(false);
    const timer = setTimeout(() => setTitleVisible(true), delaySeconds * 1000);
    return () => clearTimeout(timer);
  }, [mode, delaySeconds]);

  // The check view stays on screen for all three modes, so switching
  // from "check" to "win" or "lose" plays the flip animation.
  const result = mode === 'win' ? 'winner' : mode === 'lose' ? 'no-bingo' : 'checking';
  const isChecking = mode === 'check' || mode === 'win' || mode === 'lose';

  return (
    <div className="audience">
      {import.meta.env.DEV && (
        <div className="dev-modes">
          {(['break', 'song', 'check', 'win', 'lose'] as Mode[]).map((m) => (
            <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>
              {m}
            </button>
          ))}
        </div>
      )}

      {mode === 'break' && (
        <div className="aud-break">
          <div className="logo-box" style={logo ? { border: 'none', position: 'relative', minHeight: 0 } : undefined}>
            {logo ? (
              <img src={mediaUrl(logo)} alt="Venue logo" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
            ) : (
              'Venue / host logo image'
            )}
          </div>
          <div className="qr-box">
            <div className="qr-placeholder">QR</div>
            <p>{strings.audienceScreen.scanForCard}</p>
          </div>
          <div className="aud-status">{strings.audienceScreen.roundStatus("2010's Bingo 2")}</div>
          <div className="sponsor-strip" style={currentBanner ? { padding: 0, height: '160px', position: 'relative' } : undefined}>
            {currentBanner ? (
              <img src={mediaUrl(currentBanner)} alt="Sponsor banner" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
            ) : (
              'Sponsor banner rotation'
            )}
          </div>
        </div>
      )}

      {mode === 'song' && (
        <div className="aud-song">
          {/* Hidden (but keeping its space) during the delay; not shown at all if song and artist are both off */}
          {titleText && (
            <div className="title-bar" style={{ ...titleStyle, visibility: titleVisible ? 'visible' : 'hidden' }}>
              {titleText}
            </div>
          )}
          <div className="video-box">{strings.audienceScreen.videoPlaceholder}</div>
        </div>
      )}

      {isChecking && (
        <div className="aud-check">
          <h1>{strings.audienceScreen.checkingCard(397)}</h1>
          {/* Flip settings come from the Control Panel's "Card check" section */}
          <CardFlip
            cardNumber={397}
            result={result}
            animated={settings?.cardFlip.animated}
            flipWait={settings?.cardFlip.flipWait}
            lastFlipWait={settings?.cardFlip.lastFlipWait}
            noBingoSound={settings?.cardFlip.noBingoSound}
            noBingoMessage={text?.noBingoMessage}
          />
        </div>
      )}

      {/* The commercial covers the whole TV screen while it is showing */}
      {commercialImage && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 10, background: 'black' }}>
          <img src={mediaUrl(commercialImage)} alt="Commercial" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
      )}

      {/* The commercial covers the whole TV screen while it is showing */}
      {commercialImage && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 10, background: 'black' }}>
          <img src={mediaUrl(commercialImage)} alt="Commercial" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
      )}
    </div>
  );
}