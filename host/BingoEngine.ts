// Defining all the verified winning pattern names
export type WinningPattern =
  | 'horizontal'
  | 'vertical'
  | 'diagonal'    // Either \ or /
  | 'double_line' // Any 2 completed lines (Double Bingo)
  | 'corners'     // 4 corners
  | 'L'           // L shape
  | 'T'           // T shape
  | 'blackout'    // Full card
  | 'plus'        // + sign in the middle
  | 'cross'       // X sign (both diagonals)
  | 'custom';     // Custom pattern made by host

// Structure for a custom pattern made by host
export interface CustomPattern {
  name: string;         // Unique names of the custom pattern
  grid: boolean[][];    // 2D grid showing which squares should be marked
}

// Structure for persisting host grid & pattern settings
export interface PersistedBingoSettings {
  gridSize: number;
  pattern: WinningPattern;
  customGrid: boolean[][];
  activePresetSlot: 0 | 1 | 2;
  presetName: string;
  customPatternPresets: Array<CustomPattern | null>;
}

// Structure for a single square on the card
export interface BingoCardSquare {
  id: string;
  songTitle: string;
  artist: string;
  album: string;
  displayValue: string;     // Display for title, artist, album, or scrambled
  isMarked: boolean;        // True if player marked the square
  isFreeSpace: boolean;     // True if it's the middle free space
}

// Structure for a full bingo card
export interface BingoCard {
  cardId: string;               // Unique card id
  grid: BingoCardSquare[][];    // Bingo card grid (X by X)
  markedGrid: boolean[][];      // Bingo card marked grid
}

// Visual style preferences for fonts, sizes, colors
export interface CardStylePreferences {
  fontFamily: string;       // Font style
  fontSize: number;         // Font size
  fontColor: string;        // Font color
  backgroundColor: string;  // Background color
  markedColor: string;      // Color marker
  accentColor: string;      // Accent color
}

// Options for what text appears on the card squares
export type DisplayOption = 'song' | 'artist' | 'album';

// Main engine class for all bingo verifications and calculations
export class BingoEngine {
  // Up to 3 saved custom pattern presets created by the host
  private static customPatternPresets: Array<CustomPattern | null> = [null, null, null];
  private static readonly PRESETS_STORAGE_KEY = 'musicbingo.customPatternPresets.v1';

  // Calculates grid dimensions rounded up to the nearest square
  public static calculateCardMatrixSize(requestedCount: number): { rowsCols: number; totalCards: number } {
    const sqrt = Math.sqrt(requestedCount);
    const rowsCols = Math.ceil(sqrt);
    const totalCards = rowsCols * rowsCols;
    return { rowsCols, totalCards };
  }

  // Converts M3U parsed strings ("Artist-Title") into song objects for generateCard
  public static formatParsedM3UTracks(
    rawTracks: string[]
  ): Array<{ id: string; title: string; artist: string }> {
    return rawTracks.map((entry, index) => {
      const separatorIndex = entry.indexOf('-');
      if (separatorIndex !== -1) {
        const artist = entry.slice(0, separatorIndex).trim();
        const title = entry.slice(separatorIndex + 1).trim();
        return {
          id: `m3u-${index + 1}`,
          title: title || entry.trim(),
          artist: artist || 'Unknown Artist',
        };
      }
      return {
        id: `m3u-${index + 1}`,
        title: entry.trim(),
        artist: 'Unknown Artist',
      };
    });
  }

  // 3 CUSTOM PATTERN PRESETS (Host-created & saved)
  // Saves a custom pattern into slot 0, 1, or 2 and persists to storage if available
  public static saveCustomPatternPreset(
    slotIndex: 0 | 1 | 2,
    name: string,
    grid: boolean[][]
  ): CustomPattern {
    const preset: CustomPattern = {
      name: name.trim() || `Custom ${slotIndex + 1}`,
      grid: grid.map(row => [...row]),
    };
    this.customPatternPresets[slotIndex] = preset;
    this.saveCustomPatternPresetsToStorage(this.customPatternPresets);
    return preset;
  }

  // Retrieves all 3 custom pattern slots
  public static getCustomPatternPresets(): Array<CustomPattern | null> {
    return this.customPatternPresets.map(preset =>
      preset ? { name: preset.name, grid: preset.grid.map(r => [...r]) } : null
    );
  }

  // Replaces all 3 custom pattern slots (e.g., when loading saved settings)
  public static setCustomPatternPresets(presets: Array<CustomPattern | null>): void {
    const normalized: Array<CustomPattern | null> = [null, null, null];
    for (let i = 0; i < 3; i++) {
      const item = presets[i];
      if (item && Array.isArray(item.grid)) {
        normalized[i] = {
          name: item.name || `Custom ${i + 1}`,
          grid: item.grid.map(r => [...r]),
        };
      }
    }
    this.customPatternPresets = normalized;
    this.saveCustomPatternPresetsToStorage(this.customPatternPresets);
  }

  // Retrieves a specific saved custom pattern preset (slot 0, 1, or 2)
  public static getCustomPatternPreset(slotIndex: 0 | 1 | 2): CustomPattern | null {
    const preset = this.customPatternPresets[slotIndex];
    if (!preset) return null;
    return {
      name: preset.name,
      grid: preset.grid.map(row => [...row]),
    };
  }

  // Clears a saved custom pattern slot
  public static clearCustomPatternPreset(slotIndex: 0 | 1 | 2): void {
    this.customPatternPresets[slotIndex] = null;
    this.saveCustomPatternPresetsToStorage(this.customPatternPresets);
  }

  // Saves the 3 custom pattern presets to localStorage when running in a browser/renderer environment
  public static saveCustomPatternPresetsToStorage(presets: Array<CustomPattern | null>): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(this.PRESETS_STORAGE_KEY, JSON.stringify(presets));
      }
    } catch {
      // Ignore storage quota or restricted environment errors
    }
  }

  // Loads saved custom pattern presets from localStorage if present
  public static loadCustomPatternPresetsFromStorage(): Array<CustomPattern | null> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(this.PRESETS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const normalized: Array<CustomPattern | null> = [null, null, null];
            for (let i = 0; i < 3; i++) {
              const item = parsed[i];
              if (item && Array.isArray(item.grid)) {
                normalized[i] = {
                  name: String(item.name || `Custom ${i + 1}`),
                  grid: item.grid.map((row: unknown) =>
                    Array.isArray(row) ? row.map(cell => Boolean(cell)) : []
                  ),
                };
              }
            }
            this.customPatternPresets = normalized;
          }
        }
      }
    } catch {
      // Ignore malformed JSON or restricted storage errors
    }
    return this.getCustomPatternPresets();
  }

  // Builds a true/false pattern grid mask
  public static generatePatternMask(pattern: WinningPattern, size: number = 5, customGrid?: boolean[][]): boolean[][] {
    let grid: boolean[][] = Array(size).fill(false).map(() => Array(size).fill(false));

    // Checks which pattern was chosen
    switch (pattern) {
      case 'vertical': // Vertical pattern (middle column)
        for (let r = 0; r < size; r++) grid[r][Math.floor(size / 2)] = true;
        break;
      case 'L': // L pattern (left column + bottom row)
        for (let r = 0; r < size; r++) grid[r][0] = true;
        for (let c = 0; c < size; c++) grid[size - 1][c] = true;
        break;
      case 'T': // T pattern (top row + center column)
        for (let c = 0; c < size; c++) grid[0][c] = true;
        for (let r = 0; r < size; r++) grid[r][Math.floor(size / 2)] = true;
        break;
      case 'custom': // Custom pattern chosen by host
        if (customGrid && customGrid.length === size) return customGrid.map(r => [...r]);
        break;
      case 'horizontal': // Horizontal pattern (middle row)
        for (let c = 0; c < size; c++) grid[Math.floor(size / 2)][c] = true;
        break;
      case 'diagonal': // Top-left to bottom-right diagonal (\) for single mask preview
        for (let i = 0; i < size; i++) {
          grid[i][i] = true;
        }
        break;
      case 'double_line': // Preview mask shows two lines (top row + left column)
        for (let c = 0; c < size; c++) grid[0][c] = true;
        for (let r = 0; r < size; r++) grid[r][0] = true;
        break;
      case 'cross': // X pattern (both diagonals)
        for (let i = 0; i < size; i++) {
          grid[i][i] = true;
          grid[i][size - 1 - i] = true;
        }
        break;
      case 'plus': // + pattern (middle row and column)
        for (let i = 0; i < size; i++) {
          grid[Math.floor(size / 2)][i] = true;
          grid[i][Math.floor(size / 2)] = true;
        }
        break;
      case 'corners': // Corner patterns
        grid[0][0] = true;
        grid[0][size - 1] = true;
        grid[size - 1][0] = true;
        grid[size - 1][size - 1] = true;
        break;
      case 'blackout': // Full house pattern
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            grid[r][c] = true;
          }
        }
        break;
    }
    return grid;
  }

  // Compares the player's marked squares against a pattern mask
  public static validateBingo(markedGrid: boolean[][], patternMask: boolean[][], freeSpace: boolean = true): boolean {
    const size = markedGrid.length;
    const centerIndex = Math.floor(size / 2);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        // Center free space is always marked on odd-sized grids (unless free space is off)
        const isFree = (freeSpace && size % 2 !== 0 && r === centerIndex && c === centerIndex);
        const cellMarked = isFree || markedGrid[r][c];

        if (patternMask[r][c] && !cellMarked) {
          return false; // Required pattern square is missing
        }
      }
    }
    return true;      // Required pattern squares were marked
  }

  // HOST PATTERN VERIFICATION
  // Primary checker used when a player claims bingo
  public static validateCardAgainstRoundPattern(
    markedGrid: boolean[][],
    selectedPattern: WinningPattern | 'standard_line',
    customMask?: boolean[][],
    freeSpace: boolean = true
  ): { isWin: boolean; winningPattern: string } {
    const size = markedGrid.length;
    const centerIndex = Math.floor(size / 2);

    // Ensure center free space is always true on odd-sized grids (unless free space is off)
    const evaluatedGrid = markedGrid.map((row, r) =>
      row.map((val, c) => (freeSpace && size % 2 !== 0 && r === centerIndex && c === centerIndex ? true : val))
    );

    // If host allows any standard line (horizontal, vertical, diagonal)
    if (selectedPattern === 'standard_line') {
      const isLineWin = this.validateAnyStandardLine(evaluatedGrid, freeSpace);
      return { isWin: isLineWin, winningPattern: 'standard_line' };
    }

    // Double Bingo: requires at least 2 completed lines (rows, columns, or diagonals)
    if (selectedPattern === 'double_line') {
      const completedLines = this.countCompletedLines(evaluatedGrid);
      return { isWin: completedLines >= 2, winningPattern: 'double_line' };
    }

    // If host selected horizontal, check if ANY horizontal row is completely filled
    if (selectedPattern === 'horizontal') {
      for (let r = 0; r < size; r++) {
        if (evaluatedGrid[r].every(val => val)) {
          return { isWin: true, winningPattern: 'horizontal' };
        }
      }
      return { isWin: false, winningPattern: 'horizontal' };
    }

    // If host selected vertical, check if ANY vertical column is completely filled
    if (selectedPattern === 'vertical') {
      for (let c = 0; c < size; c++) {
        let fullCol = true;
        for (let r = 0; r < size; r++) {
          if (!evaluatedGrid[r][c]) {
            fullCol = false;
            break;
          }
        }
        if (fullCol) {
          return { isWin: true, winningPattern: 'vertical' };
        }
      }
      return { isWin: false, winningPattern: 'vertical' };
    }

    // If host selected diagonal, either \ or / is a win
    if (selectedPattern === 'diagonal') {
      let diag1 = true; // \
      let diag2 = true; // /
      for (let i = 0; i < size; i++) {
        if (!evaluatedGrid[i][i]) diag1 = false;
        if (!evaluatedGrid[i][size - 1 - i]) diag2 = false;
      }
      const isWin = diag1 || diag2;
      return { isWin, winningPattern: 'diagonal' };
    }

    // For fixed shape patterns (T, corners, L, blackout, plus, cross, custom)
    const mask = this.generatePatternMask(selectedPattern as WinningPattern, size, customMask);
    const isWin = this.validateBingo(evaluatedGrid, mask, freeSpace);
    return { isWin, winningPattern: selectedPattern };
  }

  // CALLED-SONG VERIFICATION
  // Cross-checks a player's marked squares against the songs actually called by the host
  public static validateCardWithCalledSongs(
    card: BingoCard,
    calledSongIds: string[],
    selectedPattern: WinningPattern | 'standard_line',
    customMask?: boolean[][],
    freeSpace: boolean = this.cardHasFreeSpace(card)
  ): {
    isWin: boolean;
    winningPattern: string;
    invalidSquares: Array<{ row: number; col: number; songTitle: string }>;
  } {
    const calledSet = new Set(calledSongIds.map(id => id.trim().toLowerCase()));
    const invalidSquares: Array<{ row: number; col: number; songTitle: string }> = [];

    // Build a verified grid where a square only counts if its song was actually called
    const verifiedGrid: boolean[][] = card.grid.map((row, r) =>
      row.map((sq, c) => {
        if (sq.isFreeSpace && freeSpace) return true;
        if (!card.markedGrid[r][c]) return false;

        const wasCalled =
          calledSet.has(sq.id.trim().toLowerCase()) ||
          calledSet.has(sq.songTitle.trim().toLowerCase());

        if (!wasCalled) {
          invalidSquares.push({ row: r, col: c, songTitle: sq.songTitle });
        }
        return wasCalled;
      })
    );

    const result = this.validateCardAgainstRoundPattern(
      verifiedGrid,
      selectedPattern,
      customMask,
      freeSpace
    );

    return {
      isWin: result.isWin,
      winningPattern: result.winningPattern,
      invalidSquares,
    };
  }

  // Counts total completed rows, columns, and diagonals on an evaluated grid (used for Double Line)
  public static countCompletedLines(evaluatedGrid: boolean[][]): number {
    const size = evaluatedGrid.length;
    let lines = 0;

    // Horizontal rows
    for (let r = 0; r < size; r++) {
      if (evaluatedGrid[r].every(val => val)) lines++;
    }

    // Vertical columns
    for (let c = 0; c < size; c++) {
      let fullCol = true;
      for (let r = 0; r < size; r++) {
        if (!evaluatedGrid[r][c]) {
          fullCol = false;
          break;
        }
      }
      if (fullCol) lines++;
    }

    // Diagonal 1 (\)
    let diag1 = true;
    for (let i = 0; i < size; i++) {
      if (!evaluatedGrid[i][i]) {
        diag1 = false;
        break;
      }
    }
    if (diag1) lines++;

    // Diagonal 2 (/)
    let diag2 = true;
    for (let i = 0; i < size; i++) {
      if (!evaluatedGrid[i][size - 1 - i]) {
        diag2 = false;
        break;
      }
    }
    if (diag2) lines++;

    return lines;
  }

  // Helper verifying if any single row, column or diagonal is filled
  public static validateAnyStandardLine(markedGrid: boolean[][], freeSpace: boolean = true): boolean {
    const size = markedGrid.length;
    const centerIndex = Math.floor(size / 2);

    const evaluatedGrid = markedGrid.map((row, r) =>
      row.map((val, c) => (freeSpace && size % 2 !== 0 && r === centerIndex && c === centerIndex ? true : val))
    );

    return this.countCompletedLines(evaluatedGrid) >= 1;
  }

  // CUSTOM PATTERN CREATOR
  // Creates an empty size x size grid for the custom pattern builder
  public static createEmptyCustomGrid(size: number = 5): boolean[][] {
    return Array(size).fill(false).map(() => Array(size).fill(false));
  }

  // Taps on a square: toggles true/false, a second tap resets it
  public static toggleCustomGridCell(grid: boolean[][], row: number, col: number): boolean[][] {
    const updated = grid.map(r => [...r]);
    if (row >= 0 && row < updated.length && col >= 0 && col < updated[row].length) {
      updated[row][col] = !updated[row][col];
    }
    return updated;
  }

  // CARD GENERATOR & DISPLAY OPTIONS
  // Resolves the display text based on host settings
  public static resolveSquareDisplayValue(
    item: { title: string; artist: string; album?: string },
    displayOption: DisplayOption
  ): string {
    switch (displayOption) {
      case 'artist':
        return item.artist && item.artist.trim() !== '' ? item.artist : item.title;
      case 'album':
        return item.album && item.album.trim() !== '' ? item.album : item.title;
      case 'song':
      default:
        return item.title;
    }
  }

  // Generates a unique X by X card for players with selected display options
  // freeSpace: false leaves the middle square as a normal song square
  public static generateCard(
    cardId: string,
    songPool: Array<{ id: string; title: string; artist: string; album?: string }>,
    size: number = 5,
    displayOption: DisplayOption = 'song',
    scrambleOnPlayerSide: boolean = false,
    freeSpace: boolean = true
  ): BingoCard {
    const shuffled = this.shuffled(songPool);
    const grid: BingoCardSquare[][] = [];
    const markedGrid: boolean[][] = [];
    const centerIndex = Math.floor(size / 2);

    let songIdx = 0;

    for (let r = 0; r < size; r++) {
      const rowSquares: BingoCardSquare[] = [];
      const rowMarked: boolean[] = [];

      for (let c = 0; c < size; c++) {
        const isFree = (freeSpace && size % 2 !== 0 && r === centerIndex && c === centerIndex);

        if (isFree) {
          rowSquares.push({
            id: 'FREE_SPACE',
            songTitle: 'FREE SPACE',
            artist: '',
            album: '',
            displayValue: '★ FREE ★',
            isMarked: true,
            isFreeSpace: true,
          });
          rowMarked.push(true);
        } else {
          const item = shuffled[songIdx % shuffled.length];
          songIdx++;

          const rawText = this.resolveSquareDisplayValue(item, displayOption);
          const finalDisplay = scrambleOnPlayerSide ? this.scrambleText(rawText) : rawText;

          rowSquares.push({
            id: item.id,
            songTitle: item.title,
            artist: item.artist,
            album: item.album || '',
            displayValue: finalDisplay,
            isMarked: false,
            isFreeSpace: false,
          });
          rowMarked.push(false);
        }
      }
      grid.push(rowSquares);
      markedGrid.push(rowMarked);
    }

    return { cardId, grid, markedGrid };
  }

  // Fair random order (Fisher-Yates). Sorting with a random comparator is biased:
  // songs near the start of the list end up on more cards than songs near the end.
  private static shuffled<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // True if the card has a free space square (used to pass the right freeSpace value to the validators)
  public static cardHasFreeSpace(card: BingoCard): boolean {
    return card.grid.some(row => row.some(square => square.isFreeSpace));
  }

  // Scrambles word characters for hint mode while preserving spaces
  public static scrambleText(text: string): string {
    return text
      .split(' ')
      .map(word => {
        const chars = word.split('');
        for (let i = chars.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [chars[i], chars[j]] = [chars[j], chars[i]];
        }
        return chars.join('');
      })
      .join(' ');
  }

  // Default theme style for low-light bar environments
  public static getDefaultStyle(): CardStylePreferences {
    return {
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 15,
      fontColor: '#FFFFFF',
      backgroundColor: '#0F172A',
      markedColor: '#10B981',
      accentColor: '#F43F5E'
    };
  }

  // Converts the style configuration into a CSS-compatible style dictionary without requiring React imports
  public static getGridContainerStyle(style: CardStylePreferences): Record<string, string | number> {
    return {
      fontFamily: style.fontFamily,
      fontSize: `${style.fontSize}px`,
      color: style.fontColor,
      backgroundColor: style.backgroundColor
    };
  }

  // Returns cell-specific CSS styles for marked and unmarked squares
  public static getSquareStyle(isMarked: boolean, style: CardStylePreferences): Record<string, string | number> {
    return {
      color: style.fontColor,
      backgroundColor: isMarked ? style.markedColor : 'transparent',
      borderColor: style.accentColor,
      fontSize: `${style.fontSize}px`
    };
  }
}

export default BingoEngine;