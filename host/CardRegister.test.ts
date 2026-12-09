// Tests for CardRegister and the free-space toggle in BingoEngine.
// Run them the same way as the other host tests (see DataLookup.md).
import * as assert from 'assert';
import { BingoEngine } from './BingoEngine';
import { CardRegister, DEFAULT_CARD_COUNT, normalizeCardId } from './CardRegister';

// 30 songs: enough for the 24 song squares on a 5x5 card
const pool = Array.from({ length: 30 }, (_, i) => ({
  id: `s${i + 1}`,
  title: `Title ${i + 1}`,
  artist: `Artist ${i + 1}`,
}));

// ---- BingoEngine.generateCard: free space toggle ----

// The old call (five arguments) still puts a free square in the middle
const oldStyle = BingoEngine.generateCard('397', pool, 5, 'song', false);
assert.strictEqual(oldStyle.cardId, '397');
assert.strictEqual(oldStyle.grid[2][2].isFreeSpace, true);
assert.strictEqual(oldStyle.markedGrid[2][2], true);
assert.strictEqual(BingoEngine.cardHasFreeSpace(oldStyle), true);

// Free space off: the middle is a normal song square and is not marked
const noFree = BingoEngine.generateCard('1', pool, 5, 'song', false, false);
assert.strictEqual(noFree.grid[2][2].isFreeSpace, false);
assert.strictEqual(noFree.grid[2][2].id !== 'FREE_SPACE', true);
assert.strictEqual(noFree.markedGrid[2][2], false);
assert.strictEqual(noFree.markedGrid.flat().every(v => v === false), true);
assert.strictEqual(BingoEngine.cardHasFreeSpace(noFree), false);

// Even sizes never have a free square
const even = BingoEngine.generateCard('1', pool, 4);
assert.strictEqual(BingoEngine.cardHasFreeSpace(even), false);

// ---- BingoEngine validation with free space off ----

// Middle row marked except the centre square
const middleRowNoCentre = Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 5 }, (_, c) => r === 2 && c !== 2)
);
// With the free space (default) the centre counts, so this is a horizontal win
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(middleRowNoCentre, 'horizontal').isWin, true);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(middleRowNoCentre, 'standard_line').isWin, true);
// With the free space off, the player must mark the centre too
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(middleRowNoCentre, 'horizontal', undefined, false).isWin, false);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(middleRowNoCentre, 'standard_line', undefined, false).isWin, false);
// Marking the centre makes it a win again
const middleRowFull = middleRowNoCentre.map(row => [...row]);
middleRowFull[2][2] = true;
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(middleRowFull, 'horizontal', undefined, false).isWin, true);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(middleRowFull, 'standard_line', undefined, false).isWin, true);

// Shape patterns: blackout missing only the centre
const allButCentre = Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 5 }, (_, c) => !(r === 2 && c === 2))
);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(allButCentre, 'blackout').isWin, true);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(allButCentre, 'blackout', undefined, false).isWin, false);
const blackoutMask = BingoEngine.generatePatternMask('blackout', 5);
assert.strictEqual(BingoEngine.validateBingo(allButCentre, blackoutMask), true);
assert.strictEqual(BingoEngine.validateBingo(allButCentre, blackoutMask, false), false);

// Patterns that skip the centre are not affected by the toggle
const corners = BingoEngine.generatePatternMask('corners', 5);
const cornersMarked = Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 5 }, (_, c) => (r === 0 || r === 4) && (c === 0 || c === 4))
);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(cornersMarked, 'corners').isWin, true);
assert.strictEqual(BingoEngine.validateCardAgainstRoundPattern(cornersMarked, 'corners', undefined, false).isWin, true);
assert.strictEqual(BingoEngine.validateBingo(cornersMarked, corners, false), true);

// ---- normalizeCardId ----
assert.strictEqual(normalizeCardId(397), '397');
assert.strictEqual(normalizeCardId('397'), '397');
assert.strictEqual(normalizeCardId(' #397 '), '397');
assert.strictEqual(normalizeCardId('0397'), '397');
assert.strictEqual(normalizeCardId('0'), '0');
assert.strictEqual(normalizeCardId('abc'), 'abc');

// ---- CardRegister ----
assert.strictEqual(DEFAULT_CARD_COUNT, 250);

const register = new CardRegister();
assert.strictEqual(register.size(), 0);
assert.strictEqual(register.lookup(1), undefined);

// Default round: 250 cards numbered 1 to 250
const made = register.generate(pool);
assert.strictEqual(made.length, 250);
assert.strictEqual(register.size(), 250);
assert.deepStrictEqual(made.map(c => c.cardId).slice(0, 3), ['1', '2', '3']);
assert.strictEqual(made[249].cardId, '250');
assert.strictEqual(new Set(made.map(c => c.cardId)).size, 250);

// Lookup by number, in the different ways someone might type it
assert.strictEqual(register.lookup(1)?.cardId, '1');
assert.strictEqual(register.lookup(250)?.cardId, '250');
assert.strictEqual(register.lookup('250')?.cardId, '250');
assert.strictEqual(register.lookup('#7')?.cardId, '7');
assert.strictEqual(register.lookup(' 007 ')?.cardId, '7');
assert.strictEqual(register.has(100), true);
assert.strictEqual(register.lookup(251), undefined);
assert.strictEqual(register.lookup(0), undefined);
assert.strictEqual(register.lookup(-1), undefined);
assert.strictEqual(register.lookup(1.5), undefined);
assert.strictEqual(register.lookup(''), undefined);
assert.strictEqual(register.lookup('abc'), undefined);
assert.strictEqual(register.has(251), false);

// The registered card is the same object the generator returned
assert.strictEqual(register.lookup(42), made[41]);

// Every default card is 5x5 with a free middle square and 24 song squares
for (const card of made) {
  assert.strictEqual(card.grid.length, 5);
  assert.strictEqual(card.grid[2][2].isFreeSpace, true);
  assert.strictEqual(card.grid.flat().filter(s => !s.isFreeSpace).length, 24);
}

// Options: count, size, free space off
const small = new CardRegister();
const noFreeCards = small.generate(pool, { count: 5, freeSpace: false });
assert.strictEqual(noFreeCards.length, 5);
assert.strictEqual(small.size(), 5);
assert.strictEqual(noFreeCards.every(c => !BingoEngine.cardHasFreeSpace(c)), true);
assert.strictEqual(noFreeCards.every(c => c.grid.flat().every(s => !s.isFreeSpace)), true);

const threeByThree = new CardRegister().generate(pool, { count: 2, size: 3 });
assert.strictEqual(threeByThree[0].grid.length, 3);
assert.strictEqual(BingoEngine.cardHasFreeSpace(threeByThree[0]), true);

// Display option is passed through to the squares
const artistCards = new CardRegister().generate(pool, { count: 1, displayOption: 'artist' });
const firstSong = artistCards[0].grid.flat().find(s => !s.isFreeSpace)!;
assert.strictEqual(firstSong.displayValue, firstSong.artist);

// Making a new set replaces the old one, numbering starts again at 1
register.generate(pool, { count: 3 });
assert.strictEqual(register.size(), 3);
assert.strictEqual(register.lookup(4), undefined);
assert.strictEqual(register.lookup(3)?.cardId, '3');

// Bad settings are rejected and leave the register as it was
assert.throws(() => register.generate(pool, { count: 0 }), RangeError);
assert.throws(() => register.generate(pool, { count: -5 }), RangeError);
assert.throws(() => register.generate(pool, { count: 2.5 }), RangeError);
assert.throws(() => register.generate(pool, { count: NaN }), RangeError);
assert.throws(() => register.generate([], { count: 3 }), /empty song list/);
assert.strictEqual(register.size(), 3);

// add() and clear()
const extra = BingoEngine.generateCard('99', pool);
register.add(extra);
assert.strictEqual(register.lookup('99'), extra);
assert.throws(() => register.add(BingoEngine.generateCard('99', pool)), /already registered/);
assert.throws(() => register.add(BingoEngine.generateCard('#99', pool)), /already registered/);
assert.strictEqual(register.all().length, 4);
register.clear();
assert.strictEqual(register.size(), 0);
assert.deepStrictEqual(register.all(), []);

// ---- Fair shuffle: every song should be about equally likely to land on a card ----
// (A random-comparator sort made early songs appear ~28% more often than late ones.)
const bigPool = Array.from({ length: 100 }, (_, i) => ({ id: `b${i}`, title: `B ${i}`, artist: `A ${i}` }));
const appearances = new Map<string, number>(bigPool.map(song => [song.id, 0]));
for (let k = 0; k < 2000; k++) {
  for (const square of BingoEngine.generateCard(String(k), bigPool).grid.flat()) {
    if (!square.isFreeSpace) appearances.set(square.id, appearances.get(square.id)! + 1);
  }
}
const expected = (2000 * 24) / 100;
const groupRatio = (from: number, to: number): number =>
  bigPool.slice(from, to).reduce((sum, song) => sum + appearances.get(song.id)!, 0) / (to - from) / expected;
assert.ok(Math.abs(groupRatio(0, 10) - 1) < 0.08, `first songs ratio ${groupRatio(0, 10)}`);
assert.ok(Math.abs(groupRatio(45, 55) - 1) < 0.08, `middle songs ratio ${groupRatio(45, 55)}`);
assert.ok(Math.abs(groupRatio(90, 100) - 1) < 0.08, `last songs ratio ${groupRatio(90, 100)}`);

// ---- No song appears twice on one card ----
for (const card of new CardRegister().generate(bigPool, { count: 50 })) {
  const ids = card.grid.flat().filter(s => !s.isFreeSpace).map(s => s.id);
  assert.strictEqual(new Set(ids).size, ids.length);
}

// ---- Enough different songs are needed to fill a card ----
const songsOf = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, title: `X ${i}`, artist: 'A' }));
assert.throws(() => new CardRegister().generate(songsOf(23), { count: 1 }), /needs at least 24 different songs, but only 23/);
assert.strictEqual(new CardRegister().generate(songsOf(24), { count: 2 }).length, 2);
// Without a free space the same card needs 25
assert.throws(() => new CardRegister().generate(songsOf(24), { count: 1, freeSpace: false }), /needs at least 25/);
assert.strictEqual(new CardRegister().generate(songsOf(25), { count: 2, freeSpace: false }).length, 2);
// A 6x6 card has no free square, so it needs 36
assert.throws(() => new CardRegister().generate(songsOf(35), { count: 1, size: 6 }), /needs at least 36/);
// The same song listed twice only counts once
const repeated = [...songsOf(20), ...songsOf(20)];
assert.throws(() => new CardRegister().generate(repeated, { count: 1 }), /only 20 were given/);
const dupes = [...songsOf(30), ...songsOf(30)];
for (const card of new CardRegister().generate(dupes, { count: 20 })) {
  const ids = card.grid.flat().filter(s => !s.isFreeSpace).map(s => s.id);
  assert.strictEqual(new Set(ids).size, 24);
}

// ---- Card size must be a whole number of at least 3 ----
for (const badSize of [0, 1, 2, 2.5, -3, NaN]) {
  assert.throws(() => new CardRegister().generate(pool, { count: 1, size: badSize }), RangeError);
}
assert.strictEqual(new CardRegister().generate(pool, { count: 1, size: 3 })[0].grid.length, 3);

// ---- Saving and restoring the cards (so printed cards can still be found after a restart) ----
const sameCards = (a: CardRegister, b: CardRegister): void => assert.deepStrictEqual(a.all(), b.all());

// Default round: 250 cards survive a trip through JSON text exactly
const original = new CardRegister();
original.generate(pool);
const text = JSON.stringify(original.toSaved());
const copy = new CardRegister();
copy.restore(JSON.parse(text));
assert.strictEqual(copy.size(), 250);
sameCards(original, copy);
assert.strictEqual(copy.lookup(250)?.cardId, '250');
assert.strictEqual(copy.lookup('#42')?.grid[2][2].isFreeSpace, true);
assert.ok(text.length < 400_000, `250 saved cards are ${text.length} characters`);

// Other kinds of cards: no free space, artist text on the squares, other sizes
for (const options of [{ freeSpace: false }, { displayOption: 'artist' as const }, { size: 3 }, { size: 6 }, { count: 1 }]) {
  const a = new CardRegister();
  a.generate(songsOf(40), { count: 20, ...options });
  const b = new CardRegister();
  b.restore(JSON.parse(JSON.stringify(a.toSaved())));
  sameCards(a, b);
}

// 1000 big cards stay small enough to keep in the app's storage (limit is about 5 MB)
const bigSongs = Array.from({ length: 60 }, (_, i) => ({
  id: `track-${i + 1}-0123456789abcdef`,
  title: `A fairly long song title, number ${i + 1}`,
  artist: `Artist ${i + 1}`,
  album: `Album ${i + 1}`,
}));
const biggest = new CardRegister();
biggest.generate(bigSongs, { count: 1000, size: 6 });
assert.ok(JSON.stringify(biggest.toSaved()).length < 1_500_000);

// Restoring an empty list empties the register; restoring replaces what was there
const emptied = new CardRegister();
emptied.generate(pool, { count: 3 });
emptied.restore({ version: 1, songs: [], cards: [] });
assert.strictEqual(emptied.size(), 0);
emptied.restore(original.toSaved());
assert.strictEqual(emptied.size(), 250);

// Damaged or unexpected data is refused and the register is left as it was
const savedSource = new CardRegister();
savedSource.generate(pool, { count: 2 });
const goodSaved = JSON.parse(JSON.stringify(savedSource.toSaved()));
const knownSong: string = goodSaved.songs[0][0];
const damaged: unknown[] = [
  null, undefined, 42, 'cards', [], {},
  { ...goodSaved, version: 2 },
  { ...goodSaved, songs: 'x' },
  { ...goodSaved, cards: {} },
  { ...goodSaved, songs: [['only-one-field']] },
  { ...goodSaved, songs: [['a', 'b', 'c', 5]] },
  { ...goodSaved, cards: [{ id: 7, rows: goodSaved.cards[0].rows }] },
  { ...goodSaved, cards: [{ id: '1', rows: [] }] },
  { ...goodSaved, cards: [{ id: '1', rows: 'x' }] },
  { ...goodSaved, cards: [{ id: '1', rows: [['s1', 's2'], ['s3']] }] },
  { ...goodSaved, cards: [{ id: '1', rows: [['no-such-song', null], [null, null]] }] },
  { ...goodSaved, cards: [{ id: '1', rows: [[[knownSong, 5], null], [null, null]] }] },
  { ...goodSaved, cards: [goodSaved.cards[0], goodSaved.cards[0]] },
  { ...goodSaved, cards: [goodSaved.cards[0], { ...goodSaved.cards[1], id: '#1' }] },
];
const keeper = new CardRegister();
keeper.generate(pool, { count: 4 });
const before = JSON.stringify(keeper.all());
for (const bad of damaged) {
  assert.throws(() => keeper.restore(bad));
  assert.strictEqual(JSON.stringify(keeper.all()), before);
}

console.log('CardRegister: all tests passed');
