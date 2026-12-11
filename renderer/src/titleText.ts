// Builds the song title line for the TV, used by both the TV and the Text Preferences preview,
// so the two always match.
//
// For now it uses a sample song: nothing sends the real "now playing" song to the TV yet.
// When playback does, pass the real song and artist in here instead.

import { BingoEngine } from '../../host/BingoEngine';

export const SAMPLE_SONG = 'Rockabye';
export const SAMPLE_ARTIST = 'Clean Bandit';

// Scrambled once when the file loads, so it doesn't reshuffle on every redraw
const SCRAMBLED_SONG = BingoEngine.scrambleText(SAMPLE_SONG);
const SCRAMBLED_ARTIST = BingoEngine.scrambleText(SAMPLE_ARTIST);

// The title from the Text Preferences choices, e.g. "Rockabye - Clean Bandit". Empty if both are turned off.
export function buildTitle(choices: { showSong: boolean; showArtist: boolean; scramble: boolean }): string {
  const parts: string[] = [];
  if (choices.showSong) parts.push(choices.scramble ? SCRAMBLED_SONG : SAMPLE_SONG);
  if (choices.showArtist) parts.push(choices.scramble ? SCRAMBLED_ARTIST : SAMPLE_ARTIST);
  return parts.join(' - ');
}
