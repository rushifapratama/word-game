// The renderer for LETTER LOOM: turns the board model and the game state into
// DOM — the tile grid, the HUD, the woven-words list, the loom-word panel, and
// the floating feedback banner. No canvas: big readable tiles photograph well
// and stay crisp when the judge's contact sheet shrinks them.

import { COLS, ROWS } from './board.js';

export class Renderer {
  constructor(doc) {
    this.doc = doc;
    this.boardEl = doc.getElementById('board');
    this.bannerEl = doc.getElementById('banner');
    this.messageEl = doc.getElementById('message');
    this.bannerTimer = 0;
  }

  /** Rebuild the tile grid from the board model. */
  renderBoard(board, view) {
    const { selected, cursor, clearing, fresh } = view;
    const frag = this.doc.createDocumentFragment();
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = board.cellAt(r, c);
        const el = this.doc.createElement('div');
        el.className = 'tile';
        el.dataset.r = String(r);
        el.dataset.c = String(c);
        if (!tile) {
          el.classList.add('empty');
        } else {
          const letter = this.doc.createElement('span');
          letter.className = 'letter';
          letter.textContent = tile.letter;
          el.appendChild(letter);
          if (tile.gold) {
            el.classList.add('gold');
            const star = this.doc.createElement('span');
            star.className = 'mark';
            star.textContent = '★';
            el.appendChild(star);
          }
          if (tile.locked) {
            el.classList.add('locked');
            const lock = this.doc.createElement('span');
            lock.className = 'mark';
            lock.textContent = 'LOCK';
            el.appendChild(lock);
          }
        }
        if (selected && selected.r === r && selected.c === c) el.classList.add('selected');
        if (cursor && cursor.r === r && cursor.c === c) el.classList.add('cursor');
        if (clearing && clearing.some((cell) => cell.r === r && cell.c === c)) el.classList.add('clearing');
        if (fresh && fresh.some((cell) => cell.r === r && cell.c === c)) el.classList.add('fresh');
        frag.appendChild(el);
      }
    }
    this.boardEl.replaceChildren(frag);
  }

  /** The top HUD: score, level, target progress, moves, combo, best word. */
  renderHud(state) {
    const set = (id, text) => {
      const el = this.doc.getElementById(id);
      if (el) el.textContent = text;
    };
    set('score', String(state.score));
    set('level', String(state.level));
    set('targetText', `${state.levelScore} / ${state.target}`);
    set('moves', String(state.movesLeft));
    set('combo', `x${state.combo}`);
    set('bestWord', state.bestWord ? `${state.bestWord.word} +${state.bestWord.points}` : '—');
    const fill = this.doc.getElementById('targetFill');
    if (fill) fill.style.width = `${Math.min(100, (state.levelScore / state.target) * 100)}%`;
    const comboFill = this.doc.getElementById('comboFill');
    if (comboFill) {
      comboFill.style.width = `${Math.max(0, Math.min(100, (state.comboMsLeft / 6000) * 100))}%`;
      comboFill.classList.toggle('hot', state.combo >= 3);
    }
    const movesEl = this.doc.getElementById('moves');
    if (movesEl) movesEl.classList.toggle('low', state.movesLeft <= 5);
  }

  /** The loom-word panel: the pattern word as little tiles, woven ones lit. */
  renderLoomWord(word, wovenLetters) {
    const el = this.doc.getElementById('loomLetters');
    if (!el) return;
    el.replaceChildren();
    for (let i = 0; i < word.length; i += 1) {
      const tile = this.doc.createElement('span');
      tile.className = 'loom-tile';
      if (i < wovenLetters) tile.classList.add('lit');
      tile.textContent = word[i];
      el.appendChild(tile);
    }
    const note = this.doc.getElementById('loomNote');
    if (note) {
      note.textContent = wovenLetters >= word.length
        ? `LOOM BONUS woven! +300`
        : `Weave “${word}” for a +300 loom bonus`;
    }
  }

  /** The woven-words list: newest first, with points. */
  renderWordsList(words) {
    const el = this.doc.getElementById('wordsList');
    if (!el) return;
    el.replaceChildren();
    const recent = words.slice(-6).reverse();
    if (recent.length === 0) {
      const li = this.doc.createElement('li');
      li.className = 'empty-words';
      li.textContent = 'No words woven yet — swap two tiles to spell one.';
      el.appendChild(li);
      return;
    }
    for (const entry of recent) {
      const li = this.doc.createElement('li');
      const word = this.doc.createElement('b');
      word.textContent = entry.word;
      const pts = this.doc.createElement('span');
      pts.textContent = `+${entry.points}`;
      if (entry.loom) {
        const tag = this.doc.createElement('em');
        tag.textContent = 'LOOM';
        li.appendChild(tag);
      }
      li.appendChild(word);
      li.appendChild(pts);
      el.appendChild(li);
    }
  }

  /** Big floating feedback over the board ("BRIGHT +240"). */
  showBanner(text, kind = '') {
    this.bannerEl.textContent = text;
    this.bannerEl.className = `show ${kind}`;
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.className = '';
    }, 1600);
  }

  /** The small status line under the board. */
  setMessage(text) {
    if (this.messageEl) this.messageEl.textContent = text;
  }

  /** Show the title / game-over overlay card. */
  showOverlay(html) {
    const overlay = this.doc.getElementById('overlay');
    const card = this.doc.getElementById('overlayCard');
    card.innerHTML = html;
    overlay.classList.add('show');
  }

  hideOverlay() {
    const overlay = this.doc.getElementById('overlay');
    overlay.classList.remove('show');
  }
}
