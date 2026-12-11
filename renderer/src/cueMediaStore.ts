export type CueKind = 'winner' | 'loser';
export type CueMediaType = 'audio' | 'video';

export interface CueAsset {
  name: string;
  src: string;
  mediaType: CueMediaType;
}

export interface CueStoreSnapshot {
  winner: CueAsset | null;
  loser: CueAsset | null;
}

const STORAGE_KEY = 'music_bingo_cue_meta_v1';

let state: CueStoreSnapshot = {
  winner: null,
  loser: null,
};

// Load saved file names/types so the UI remembers what was picked in this session
try {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<CueStoreSnapshot>;
    if (parsed.winner?.src) state.winner = parsed.winner;
    if (parsed.loser?.src) state.loser = parsed.loser;
  }
} catch {
  // Ignore storage errors
}

const listeners = new Set<() => void>();

// Inside cueMediaStore.ts
function notify(): void {
    try {
      const metaOnly: Partial<CueStoreSnapshot> = {
        winner: state.winner ? { name: state.winner.name, src: '', mediaType: state.winner.mediaType } : null,
        loser: state.loser ? { name: state.loser.name, src: '', mediaType: state.loser.mediaType } : null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(metaOnly));
    } catch {
      // Ignore storage errors
    }
    listeners.forEach((fn) => fn());
  }
  

export function isVideoFile(file: File): boolean {
  return (
    file.type.startsWith('video/') ||
    /\.(mp4|webm|mov|mkv)$/i.test(file.name.trim())
  );
}

export function isAudioFile(file: File): boolean {
  return (
    file.type.startsWith('audio/') ||
    /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name.trim())
  );
}

export const cueMediaStore = {
  getSnapshot(): CueStoreSnapshot {
    return state;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /**
   * Sets either an audio OR a video cue for 'winner' or 'loser'.
   * Strictly replaces any previous audio or video on that slot so they never coexist or collide.
   */
  setCueFromFile(kind: CueKind, file: File): CueAsset | null {
    const video = isVideoFile(file);
    const audio = !video && isAudioFile(file);
    if (!video && !audio) return null;

    const prev = state[kind];
    if (prev?.src && prev.src.startsWith('blob:')) {
      URL.revokeObjectURL(prev.src);
    }

    const asset: CueAsset = {
      name: file.name,
      src: URL.createObjectURL(file),
      mediaType: video ? 'video' : 'audio',
    };

    state = {
      ...state,
      [kind]: asset,
    };
    notify();
    return asset;
  },

  setCueExternal(kind: CueKind, asset: CueAsset | null): void {
    if (state[kind]?.src === asset?.src) return;
    state = {
      ...state,
      [kind]: asset,
    };
    notify();
  },

  clearCue(kind: CueKind): void {
    const prev = state[kind];
    if (prev?.src && prev.src.startsWith('blob:')) {
      URL.revokeObjectURL(prev.src);
    }
    state = {
      ...state,
      [kind]: null,
    };
    notify();
  },
};