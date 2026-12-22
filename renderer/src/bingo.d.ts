// Tells TypeScript what window.bingo (from host/preload.ts) looks like.
// It only exists inside the Electron app, not in a normal browser, so it is optional (?).
import type { ControlPanelSettings, ControlPanelOptions, MediaSettingKey, DisplayInfo, TextSettings } from '../../host/index';
declare global {
  interface Window {
    bingo?: {
      sendToAudience: (text: string) => void;
      onAudienceText: (callback: (text: string) => void) => void;
      setTvMode: (mode: 'break' | 'song' | 'check' | 'win' | 'lose') => void;
      onTvMode: (callback: (mode: 'break' | 'song' | 'check' | 'win' | 'lose') => void) => () => void;
      getSettings: () => Promise<ControlPanelSettings>;
      chooseFile: (key: MediaSettingKey) => Promise<ControlPanelSettings>;
      addBanners: () => Promise<ControlPanelSettings>;
      removeBanner: (bannerPath: string) => Promise<ControlPanelSettings>;
      updateOptions: (changes: ControlPanelOptions) => Promise<ControlPanelSettings>;
      updateText: (changes: Partial<TextSettings>) => Promise<ControlPanelSettings>;
      onSettingsChanged: (callback: (settings: ControlPanelSettings) => void) => () => void;
      listDisplays: () => Promise<DisplayInfo[]>;
      onDisplaysChanged: (callback: (displays: DisplayInfo[]) => void) => () => void;
      showCommercialNow: () => Promise<void>;
      onCommercialShow: (callback: (commercial: { image: string; durationSeconds: number }) => void) => () => void;
    };
  }
}

export {};