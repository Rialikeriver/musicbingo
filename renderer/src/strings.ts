// All the words the app shows on screen, in one place.
// Components use these names (strings.cardFlip.checking) instead of typing the words,
// so adding another language later only means writing a translated copy of this list.
//
// Text with a number or name inside it is a small function, e.g. cardNumber(397) -> "Card #397".
// That lets a translation put the number wherever its grammar needs it.
//
// Not in here on purpose: song and artist names, font names, sample/placeholder data
// (like the sponsor banner and round name), and anything the host types in themselves.
//
// Teammates: add your screen's text in its own section below.

export const strings = {
  // components/CardFlip.tsx
  cardFlip: {
    cardNumber: (n: number) => `Card #${n}`,
    checking: 'Checking…',
    bingo: 'BINGO!',
    noBingo: 'No Bingo', // used when no custom message is passed in
  },

  // components/TextPreferences.tsx
  textPreferences: {
    title: 'Text Preferences',
    fontSize: (px: number) => `Font size: ${px}px`,
    textColour: 'Text colour',
    backgroundColour: 'Background colour',
    font: 'Font',
    showSong: 'Show song title',
    showArtist: 'Show artist',
    scramble: 'Scramble title on TV',
    delay: (seconds: number) => `Delay before title appears: ${seconds}s`,
    noBingoMessage: 'No Bingo message',
    noBingoMessageDefault: 'Sorry, There Is No Bingo Here', // starting text in the box
    nothingShown: '(nothing shown)', // preview text when both checkboxes are off
    reset: 'Reset to defaults',
    close: 'Close',
  },

  // screens/PlayerCard.tsx
  playerCard: {
    appTitle: 'Music Bingo',
    playing: 'Playing',
    cardInfo: (cardId: string, size: number, pattern: string) =>
      `Card #${cardId} · ${size}×${size} · Pattern: ${pattern}`,
    free: 'FREE', // the free space in the middle of the card
    bingoButton: 'Bingo!',
    resultPlaceholder: 'Result message goes here',
    win: (pattern: string) => `🎉 BINGO! Valid ${pattern} pattern!`,
    notYet: (pattern: string) => `❌ Not a valid Bingo yet (${pattern})`,
  },
};
