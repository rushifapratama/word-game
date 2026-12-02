// The loom board: an 8x8 grid of letter tiles, and the rules for weaving words.
//
// A tile is { letter, gold, locked }. A swap of two adjacent tiles is a weave:
// after it, every horizontal or vertical run that spells a real word (3+ letters
// from words.js) is woven off the loom — cleared, scored, and replaced by letters
// cascading down from above. A swap that weaves nothing is undone with a shake.

import { LETTER_BAG, LETTER_POINTS, WORD_SET, WORDS } from './words.js';
import { intBelow, pick, shuffle } from './random.js';

export const COLS = 8;
export const ROWS = 8;
export const MIN_WORD = 3;
export const MAX_WORD = 8;

function makeTile(letter, gold = false, locked = false) {
  return { letter, gold, locked };
}

/** A word found on the board: its text, its tiles, and its base points. */
export function wordPoints(word, cells, board) {
  let sum = 0;
  for (const { r, c } of cells) {
    const tile = board.cellAt(r, c);
    if (!tile) continue;
    let value = LETTER_POINTS[tile.letter] ?? 1;
    if (tile.gold) value *= 2;
    sum += value;
  }
  return sum * word.length;
}

export class Board {
  constructor(rng) {
    this.rng = rng;
    this.grid = [];
    for (let r = 0; r < ROWS; r += 1) {
      this.grid.push(new Array(COLS).fill(null));
    }
  }

  cellAt(r, c) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
    return this.grid[r][c];
  }

  setCell(r, c, tile) {
    this.grid[r][c] = tile;
  }

  /** Draw a fresh letter from the weighted bag. */
  drawLetter() {
    return LETTER_BAG[intBelow(this.rng, LETTER_BAG.length)];
  }

  /**
   * Deal a fresh board. First, plant a few real words on it (so the opening
   * board always has weaves to find), then fill the rest with bag letters, then
   * re-roll any accidental words so the board starts quiet — words are only
   * woven by the player's swaps.
   */
  deal() {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) this.grid[r][c] = null;
    }
    const planted = shuffle(this.rng, WORDS.filter((w) => w.length >= 4 && w.length <= 6)).slice(0, 4);
    let tries = 0;
    for (const word of planted) {
      if (tries > 40) break;
      tries += 1;
      const horizontal = this.rng() < 0.5;
      const r = intBelow(this.rng, horizontal ? ROWS : ROWS - word.length + 1);
      const c = intBelow(this.rng, horizontal ? COLS - word.length + 1 : COLS);
      let free = true;
      for (let i = 0; i < word.length; i += 1) {
        const rr = horizontal ? r : r + i;
        const cc = horizontal ? c + i : c;
        if (this.grid[rr][cc] !== null) { free = false; break; }
      }
      if (!free) continue;
      for (let i = 0; i < word.length; i += 1) {
        const rr = horizontal ? r : r + i;
        const cc = horizontal ? c + i : c;
        this.grid[rr][cc] = makeTile(word[i]);
      }
    }
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (this.grid[r][c] === null) this.grid[r][c] = makeTile(this.drawLetter());
      }
    }
    // Re-roll cells that already spell a word, so the opening board is quiet.
    for (let pass = 0; pass < 12; pass += 1) {
      const found = this.findWords();
      if (found.length === 0) break;
      for (const word of found) {
        for (const { r, c } of word.cells) {
          this.grid[r][c] = makeTile(this.drawLetter());
        }
      }
    }
    return this;
  }

  /** Sprinkle golden tiles (double letter value) and locked tiles. */
  sprinkle(goldenCount, lockedCount) {
    const spots = [];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) spots.push({ r, c });
    }
    shuffle(this.rng, spots);
    let placed = 0;
    for (const { r, c } of spots) {
      if (placed >= goldenCount) break;
      const tile = this.grid[r][c];
      if (tile && !tile.gold && !tile.locked) { tile.gold = true; placed += 1; }
    }
    placed = 0;
    for (const { r, c } of spots) {
      if (placed >= lockedCount) break;
      const tile = this.grid[r][c];
      if (tile && !tile.gold && !tile.locked) { tile.locked = true; placed += 1; }
    }
  }

  /**
   * Find every word on the board: scan each row and column, longest match first,
   * skipping past a word once taken so overlaps resolve to the longest word.
   */
  findWords() {
    const found = [];
    const scanLine = (cells) => {
      const text = cells.map(({ r, c }) => this.grid[r][c]?.letter ?? ' ').join('');
      let s = 0;
      while (s <= cells.length - MIN_WORD) {
        let hit = null;
        for (let len = Math.min(MAX_WORD, cells.length - s); len >= MIN_WORD; len -= 1) {
          const piece = text.slice(s, s + len);
          if (WORD_SET.has(piece)) { hit = { word: piece, len }; break; }
        }
        if (hit) {
          const wordCells = cells.slice(s, s + hit.len);
          found.push({ word: hit.word, cells: wordCells, points: wordPoints(hit.word, wordCells, this) });
          s += hit.len;
        } else {
          s += 1;
        }
      }
    };
    for (let r = 0; r < ROWS; r += 1) {
      scanLine(Array.from({ length: COLS }, (_, c) => ({ r, c })));
    }
    for (let c = 0; c < COLS; c += 1) {
      scanLine(Array.from({ length: ROWS }, (_, r) => ({ r, c })));
    }
    return found;
  }

  /** Swap two cells in place (no validation). */
  swapCells(a, b) {
    const tmp = this.grid[a.r][a.c];
    this.grid[a.r][a.c] = this.grid[b.r][b.c];
    this.grid[b.r][b.c] = tmp;
  }

  static adjacent(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  }

  /**
   * Try a weave: swap two adjacent tiles; if the board then holds a word, keep
   * the swap and return the words, otherwise undo it and return null.
   * Locked tiles can never be swapped.
   */
  trySwap(a, b) {
    if (!Board.adjacent(a, b)) return null;
    const ta = this.cellAt(a.r, a.c);
    const tb = this.cellAt(b.r, b.c);
    if (!ta || !tb || ta.locked || tb.locked) return null;
    this.swapCells(a, b);
    const words = this.findWords();
    if (words.length === 0) {
      this.swapCells(a, b);
      return null;
    }
    return words;
  }

  /** Remove the given cells (woven words) from the board. */
  clearCells(cells) {
    for (const { r, c } of cells) this.grid[r][c] = null;
  }

  /** Let tiles fall to fill gaps, then deal fresh letters in from the top. */
  cascade(goldenChance) {
    const fresh = [];
    for (let c = 0; c < COLS; c += 1) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r -= 1) {
        const tile = this.grid[r][c];
        if (tile) {
          if (write !== r) {
            this.grid[write][c] = tile;
            this.grid[r][c] = null;
          }
          write -= 1;
        }
      }
      for (let r = write; r >= 0; r -= 1) {
        const gold = goldenChance > 0 && this.rng() < goldenChance;
        const tile = makeTile(this.drawLetter(), gold, false);
        this.grid[r][c] = tile;
        fresh.push({ r, c });
      }
    }
    return fresh;
  }

  /**
   * Find any swap that weaves a word, for the autopilot and for the hint that
   * the board is stuck. Returns { a, b, words } or null.
   */
  findAnyMove() {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const a = { r, c };
          const b = { r: r + dr, c: c + dc };
          if (b.r >= ROWS || b.c >= COLS) continue;
          const ta = this.cellAt(a.r, a.c);
          const tb = this.cellAt(b.r, b.c);
          if (!ta || !tb || ta.locked || tb.locked) continue;
          this.swapCells(a, b);
          const words = this.findWords();
          this.swapCells(a, b);
          if (words.length > 0) return { a, b, words };
        }
      }
    }
    return null;
  }

  /** Re-deal the letters (keeps locked tiles where they are) when no weave exists. */
  shuffleLetters() {
    const letters = [];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = this.grid[r][c];
        if (tile && !tile.locked) letters.push(tile.letter);
      }
    }
    shuffle(this.rng, letters);
    let i = 0;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = this.grid[r][c];
        if (tile && !tile.locked) tile.letter = letters[i++];
      }
    }
    for (let pass = 0; pass < 12; pass += 1) {
      const found = this.findWords();
      if (found.length === 0) break;
      for (const word of found) {
        for (const { r, c } of word.cells) {
          const tile = this.grid[r][c];
          if (tile && !tile.locked) tile.letter = this.drawLetter();
        }
      }
    }
  }

  /** Plain letters, for tests and the autopilot. */
  letters() {
    return this.grid.map((row) => row.map((t) => (t ? t.letter : '.')).join(''));
  }
}
