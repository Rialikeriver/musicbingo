// the main file with the most common variables we will all need access to 
export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  filePath: string;
  previewUrl?: string;
  startTime: number; // in seconds (for cropping/randomization)
  endTime: number;
  duration: number;
}

export interface GameConfig {
  callDuration: number; // seconds per song call
  breakDuration: number; // seconds between songs
  playSpeed: number;
  fadeOutDuration: number;
  commercialIntervalSeconds: number;
  watermarkText: string;
}

export type WinningPattern = 'horizontal' | 'vertical' | 'diagonal' | 'corners' | 'L' | 'T' | 'X' | 'custom';

export interface CustomPattern {
  name: string;
  grid: boolean[][];
}


// Text Preferences: how the song title looks on the TV (Hoang)
export interface TextSettings {
  fontSize: number;         // in px, 24 to 120
  textColor: string;        // e.g. '#ffffff'
  backgroundColor: string;  // e.g. '#000000'
  fontFamily: string;       // e.g. 'Inter'
  showSong: boolean;
  showArtist: boolean;
  scramble: boolean;        // scramble the title on the TV
  delaySeconds: number;     // wait before the title appears, 0 to 30
  noBingoMessage: string;   // shown on the card flip when a card isn't a winner
}

// Control Panel settings (owned by the Control Panel / Task 3)
export interface ControlPanelSettings {
  media: {
    winnerVideo: string | null;
    winnerAudio: string | null;
    backgroundMusic: string | null;
  };
  branding: {
    venueLogo: string | null;
    sponsorBanners: string[];
    bannerIntervalSeconds: number;
  };
  display: {
    audienceDisplayId: number | null;
    fullscreen: boolean;
  };
  commercial: {
    image: string | null;     // path to the copied GIF or PNG
    enabled: boolean;         // show it automatically on a timer
    intervalMinutes: number;  // how often, e.g. every 15 minutes
    durationSeconds: number;  // how long it stays on the TV each time
  };
  cardFlip: {
    animated: boolean;        // false = the result shows instantly, no dings or flip
    flipWait: number;         // seconds between the 3 dings
    lastFlipWait: number;     // how long the final flip takes, in seconds
    noBingoSound: boolean;    // false = a card that isn't a winner stays silent
  };
  text: TextSettings;
}


// The Control Panel settings that hold one chosen file
export type MediaSettingKey = 'venueLogo' | 'winnerVideo' | 'winnerAudio' | 'backgroundMusic' | 'commercialImage';


export interface ControlPanelOptions {
  bannerIntervalSeconds?: number;
  fullscreen?: boolean;
  audienceDisplayId?: number | null; // null = automatic
  commercialEnabled?: boolean;
  commercialIntervalMinutes?: number;
  commercialDurationSeconds?: number;
  cardFlipAnimated?: boolean;
  cardFlipWait?: number;
  cardLastFlipWait?: number;
  cardNoBingoSound?: boolean;
}

// One connected screen, as shown in the Control Panel's "Show on" list
export interface DisplayInfo {
  id: number;
  label: string;      // e.g. "Screen 2 – 1920 × 1080"
  isPrimary: boolean; // true for the laptop's own screen
}