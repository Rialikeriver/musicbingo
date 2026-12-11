import { useEffect, useState } from 'react';
import PlayerCard from './screens/PlayerCard';
import HostCockpit from './screens/HostCockpit';
import AudienceScreen from './screens/AudienceScreen';
import { CueManagerModal } from './CueManagerModal';
import { cueMediaStore, type CueStoreSnapshot } from './cueMediaStore';

// Each screen has its own URL: #/player, #/host, #/audience.
// Later, Electron opens #/host on the laptop and #/audience on the TV,
// and phones load #/player from the QR code.
type Screen = 'player' | 'host' | 'audience';

function readScreen(): Screen {
  const s = window.location.hash.replace('#/', '');
  return s === 'host' || s === 'audience' ? s : 'player';
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(readScreen);
  const [isCueModalOpen, setIsCueModalOpen] = useState(false);
  const [cues, setCues] = useState<CueStoreSnapshot>(() => cueMediaStore.getSnapshot());

  useEffect(() => {
    const onHash = () => setScreen(readScreen());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    return cueMediaStore.subscribe(() => {
      setCues(cueMediaStore.getSnapshot());
    });
  }, []);

  const configuredCount = Number(Boolean(cues.winner)) + Number(Boolean(cues.loser));

  return (
    <>
      {/* Dev-only switcher so we can flip between screens while building.
          Only shown while running "npm run dev", never in the finished app. */}
      {import.meta.env.DEV && (
        <nav className="dev-nav">
          <span>Dev preview:</span>
          {(['player', 'host', 'audience'] as Screen[]).map((s) => (
            <a key={s} href={`#/${s}`} className={screen === s ? 'active' : ''}>
              {s}
            </a>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => setIsCueModalOpen(true)}
            style={{ marginLeft: '8px', padding: '3px 10px', fontSize: '12px' }}
          >
            Winner / No Bingo Media ({configuredCount}/2)
          </button>
        </nav>
      )}

      {screen === 'player' && <PlayerCard />}
      {screen === 'host' && <HostCockpit />}
      {screen === 'audience' && <AudienceScreen />}

      <CueManagerModal
        isOpen={isCueModalOpen}
        onClose={() => setIsCueModalOpen(false)}
      />
    </>
  );
}