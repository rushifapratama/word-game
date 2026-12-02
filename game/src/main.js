// LETTER LOOM — the game controller: state machine, input, levels, combo,
// the loom-word bonus, and the weave itself (swap -> clear -> cascade).
//
// Loop: title -> play (swap tiles to weave real words, chase the level target
// before the moves run out) -> level up or game over -> play again.
// Mouse: click a tile, then click a neighbour (or drag across it). Keyboard:
// arrows move the cursor, Enter selects, arrows with a selection swap, Esc
// cancels, P pauses, M mutes, R restarts after game over.

import { Board, COLS, ROWS } from './board.js';
import { LOOM_WORDS } from './words.js';
import { makeRng } from './random.js';
import { Renderer } from './render.js';
import { SoundFX } from './audio.js';
import { stageShot } from './shots.js';

const LEVEL_TARGETS = [400, 800, 1300, 1900, 2600];
const LEVEL_MOVES = [20, 22, 24, 26, 28];
const LOOM_BONUS = 300;
const COMBO_WINDOW_MS = 6000;
const MAX_COMBO = 5;

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function targetFor(level) {
  if (level <= LEVEL_TARGETS.length) return LEVEL_TARGETS[level - 1];
  return LEVEL_TARGETS[LEVEL_TARGETS.length - 1] + (level - LEVEL_TARGETS.length) * 700;
}

function movesFor(level) {
  if (level <= LEVEL_MOVES.length) return LEVEL_MOVES[level - 1];
  return LEVEL_MOVES[LEVEL_MOVES.length - 1];
}

export class LetterLoom {
  constructor(doc) {
    this.doc = doc;
    this.renderer = new Renderer(doc);
    this.sound = new SoundFX();
    const params = new URLSearchParams(window.location.search);
    this.seed = Number(params.get('seed') ?? 7) || 7;
    this.fast = params.has('shot');
    this.rng = makeRng(this.seed);
    this.board = new Board(this.rng);
    this.screen = 'title';
    this.score = 0;
    this.level = 1;
    this.levelScore = 0;
    this.target = targetFor(1);
    this.movesLeft = movesFor(1);
    this.combo = 1;
    this.comboMsLeft = 0;
    this.bestWord = null;
    this.wordsFound = [];
    this.loomWord = LOOM_WORDS[0];
    this.loomWoven = false;
    this.selected = null;
    this.cursor = { r: 3, c: 3 };
    this.busy = false;
    this.paused = false;
    this.dragFrom = null;
    this.comboTimer = window.setInterval(() => this.tickCombo(), 100);
    this.attachInput();
    this.newBoard();
    this.showTitle();
    this.renderer.renderHud(this.hudState());
    this.renderer.renderLoomWord(this.loomWord, 0);
    this.renderer.renderWordsList([]);
    // Test and staging hook: the autopilot and the play-test drive the real game here.
    window.__loom = {
      game: this,
      state: () => this.snapshot(),
      start: () => this.startGame(),
      weave: (a, b) => this.weave(a, b),
      autoWeave: () => this.autoWeave(),
    };
    const shot = params.get('shot');
    if (shot) {
      void stageShot(this, shot, this.seed).then(() => {
        window.__loomShotDone = true;
      });
    }
  }

  hudState() {
    return {
      score: this.score,
      level: this.level,
      levelScore: this.levelScore,
      target: this.target,
      movesLeft: this.movesLeft,
      combo: this.combo,
      comboMsLeft: this.comboMsLeft,
      bestWord: this.bestWord,
    };
  }

  snapshot() {
    return {
      screen: this.screen,
      score: this.score,
      level: this.level,
      levelScore: this.levelScore,
      target: this.target,
      movesLeft: this.movesLeft,
      combo: this.combo,
      bestWord: this.bestWord,
      wordsFound: this.wordsFound.map((w) => ({ ...w })),
      loomWord: this.loomWord,
      loomWoven: this.loomWoven,
      letters: this.board.letters(),
    };
  }

  newBoard() {
    this.board.deal();
    this.renderer.renderBoard(this.board, this.viewState());
  }

  viewState(extra = {}) {
    return {
      selected: this.selected,
      cursor: this.screen === 'playing' ? this.cursor : null,
      clearing: null,
      fresh: null,
      ...extra,
    };
  }

  tickCombo() {
    if (this.screen !== 'playing' || this.paused) return;
    if (this.combo > 1) {
      this.comboMsLeft = Math.max(0, this.comboMsLeft - 100);
      if (this.comboMsLeft === 0) {
        this.combo = 1;
        this.renderer.renderHud(this.hudState());
      }
    }
  }

  // ---- screens ----

  showTitle() {
    this.screen = 'title';
    this.renderer.showOverlay(`
      <div class="logo">LETTER LOOM</div>
      <p class="tagline">Weave words. Clear the loom. Beat the target.</p>
      <div class="howto">
        <h2>HOW TO PLAY</h2>
        <ul>
          <li><b>Swap</b> two touching letter tiles to spell a real English word of 3+ letters, across or down.</li>
          <li>Spelled words are <b>woven off the loom</b>: they clear, score by length × letter rarity, and fresh letters cascade in.</li>
          <li><b>Chain words fast</b> to raise your combo — up to ×5.</li>
          <li>Each level has a <b>target score</b> and a <b>move limit</b>. Reach the target before the moves run out.</li>
          <li><b>LOOM WORD:</b> weave the level's pattern word for a +300 bonus. <b>Golden letters</b> pay double. <b>Locked tiles</b> can't be swapped — weave a word through them to break them.</li>
        </ul>
        <p class="controls"><b>Mouse:</b> click a tile, then a neighbour — or drag across. &nbsp; <b>Keyboard:</b> arrows move, Enter selects, arrows swap, Esc cancels, P pauses, M mutes.</p>
      </div>
      <button id="startBtn" class="big-btn">START WEAVING</button>
      <p class="fine">Seed ${this.seed} · No network, no account — just words.</p>
    `);
    const btn = this.doc.getElementById('startBtn');
    if (btn) btn.addEventListener('click', () => this.startGame());
  }

  showGameOver() {
    this.screen = 'over';
    this.sound.gameOver();
    const best = this.bestWord ? `${this.bestWord.word} (+${this.bestWord.points})` : '—';
    this.renderer.showOverlay(`
      <div class="logo small">THE LOOM RESTS</div>
      <p class="tagline">Game over — the moves ran out.</p>
      <div class="final">
        <div class="final-score"><span>FINAL SCORE</span><b>${this.score}</b></div>
        <div class="final-rows">
          <div><span>Level reached</span><b>${this.level}</b></div>
          <div><span>Words woven</span><b>${this.wordsFound.length}</b></div>
          <div><span>Best word</span><b>${best}</b></div>
          <div><span>Loom word ${this.loomWord}</span><b>${this.loomWoven ? 'woven! +300' : 'not woven'}</b></div>
        </div>
      </div>
      <button id="againBtn" class="big-btn">WEAVE AGAIN</button>
      <p class="fine">Press R or click to play again.</p>
    `);
    const btn = this.doc.getElementById('againBtn');
    if (btn) btn.addEventListener('click', () => this.startGame());
  }

  // ---- game flow ----

  startGame() {
    this.sound.ensure();
    this.rng = makeRng(this.seed);
    this.board = new Board(this.rng);
    this.score = 0;
    this.level = 1;
    this.levelScore = 0;
    this.target = targetFor(1);
    this.movesLeft = movesFor(1);
    this.combo = 1;
    this.comboMsLeft = 0;
    this.bestWord = null;
    this.wordsFound = [];
    this.loomWord = LOOM_WORDS[0];
    this.loomWoven = false;
    this.selected = null;
    this.cursor = { r: 3, c: 3 };
    this.busy = false;
    this.paused = false;
    this.screen = 'playing';
    this.board.deal();
    this.renderer.hideOverlay();
    this.renderer.renderBoard(this.board, this.viewState());
    this.renderer.renderHud(this.hudState());
    this.renderer.renderLoomWord(this.loomWord, 0);
    this.renderer.renderWordsList([]);
    this.renderer.setMessage('Swap two touching tiles to weave your first word.');
  }

  levelUp() {
    this.level += 1;
    this.levelScore = 0;
    this.target = targetFor(this.level);
    this.movesLeft = movesFor(this.level);
    this.loomWord = LOOM_WORDS[(this.level - 1) % LOOM_WORDS.length];
    this.loomWoven = false;
    this.board.sprinkle(this.level >= 2 ? 4 : 0, this.level >= 3 ? 3 : 0);
    this.sound.levelUp();
    this.renderer.showBanner(`LEVEL ${this.level} — TARGET ${this.target}`, 'level');
    this.renderer.setMessage(`Level ${this.level}: weave ${this.loomWord} for +300. Target ${this.target} in ${this.movesLeft} moves.`);
    this.renderer.renderLoomWord(this.loomWord, 0);
    this.renderer.renderBoard(this.board, this.viewState());
    this.renderer.renderHud(this.hudState());
  }

  /**
   * One weave: swap two tiles. Returns the points scored, or 0 when the swap
   * wove nothing (and was undone). Drives the whole clear -> cascade -> chain
   * sequence, the combo, the loom bonus, and level / game-over checks.
   */
  async weave(a, b) {
    if (this.screen !== 'playing' || this.busy || this.paused) return 0;
    // A swap attempt always drops the selection, good weave or not — otherwise
    // a failed swap would leave a tile selected and the next arrow key would
    // try to swap from it instead of moving the cursor.
    this.selected = null;
    const firstWords = this.board.trySwap(a, b);
    if (!firstWords) {
      this.combo = 1;
      this.comboMsLeft = 0;
      this.sound.invalid();
      this.renderer.setMessage('Not a word — those tiles swap back. Try another pair.');
      this.renderer.renderHud(this.hudState());
      this.renderer.renderBoard(this.board, this.viewState());
      this.shakeBoard();
      return 0;
    }
    this.busy = true;
    this.sound.swap();
    let gained = 0;
    let chain = 0;
    let words = firstWords;
    let loomHit = false;
    while (words.length > 0) {
      chain += 1;
      const cleared = words.flatMap((w) => w.cells);
      this.renderer.renderBoard(this.board, this.viewState({ clearing: cleared }));
      await sleep(this.fast ? 0 : 240);
      let stepPoints = 0;
      for (const word of words) {
        const pts = word.points * this.combo;
        stepPoints += pts;
        const entry = { word: word.word, points: pts, loom: word.word === this.loomWord };
        this.wordsFound.push(entry);
        if (!this.bestWord || pts > this.bestWord.points) this.bestWord = entry;
        if (word.word === this.loomWord && !this.loomWoven) loomHit = true;
      }
      if (loomHit) {
        stepPoints += LOOM_BONUS;
        this.loomWoven = true;
      }
      if (chain > 1) stepPoints = Math.round(stepPoints * (1 + 0.25 * (chain - 1)));
      gained += stepPoints;
      const shown = words.map((w) => w.word).join(' + ');
      this.renderer.showBanner(`${shown} +${stepPoints}${chain > 1 ? `  · CHAIN x${chain}` : ''}${loomHit ? '  · LOOM BONUS!' : ''}`, loomHit ? 'loom' : '');
      if (loomHit) this.sound.loomBonus();
      else this.sound.weave(words[0].word.length);
      this.board.clearCells(cleared);
      const fresh = this.board.cascade(this.level >= 2 ? 0.05 : 0);
      this.renderer.renderBoard(this.board, this.viewState({ fresh }));
      await sleep(this.fast ? 0 : 200);
      words = this.board.findWords();
    }
    this.score += gained;
    this.levelScore += gained;
    // A scoring weave raises the combo (up to x5); the tick resets it once
    // the combo window lapses, and a failed swap resets it at once.
    this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.comboMsLeft = COMBO_WINDOW_MS;
    this.movesLeft -= 1;
    this.renderer.renderHud(this.hudState());
    this.renderer.renderWordsList(this.wordsFound);
    this.renderer.renderLoomWord(this.loomWord, this.loomWoven ? this.loomWord.length : 0);
    this.renderer.setMessage(gained > 0 ? `Wove ${this.wordsFound[this.wordsFound.length - 1].word} — ${this.movesLeft} moves left.` : '');
    this.busy = false;
    if (this.levelScore >= this.target) {
      this.levelUp();
      return gained;
    }
    if (this.movesLeft <= 0) {
      this.showGameOver();
      return gained;
    }
    if (!this.board.findAnyMove()) {
      this.board.shuffleLetters();
      this.renderer.renderBoard(this.board, this.viewState());
      this.renderer.setMessage('No weaves left — the loom re-threads itself!');
    }
    return gained;
  }

  /** One solver move, for the autopilot and the hint button. */
  async autoWeave() {
    const move = this.board.findAnyMove();
    if (!move) return 0;
    return this.weave(move.a, move.b);
  }

  /** For staging: shorten the game so the end screen arrives after real play. */
  setMovesLeft(n) {
    this.movesLeft = n;
    this.renderer.renderHud(this.hudState());
  }

  shakeBoard() {
    this.boardEl.classList.remove('shake');
    void this.boardEl.offsetWidth;
    this.boardEl.classList.add('shake');
  }

  get boardEl() {
    return this.doc.getElementById('board');
  }

  // ---- input ----

  attachInput() {
    const boardEl = this.doc.getElementById('board');
    boardEl.addEventListener('click', (event) => {
      const tile = event.target.closest('.tile');
      if (!tile || tile.classList.contains('empty')) return;
      this.sound.ensure();
      this.clickTile({ r: Number(tile.dataset.r), c: Number(tile.dataset.c) });
    });
    boardEl.addEventListener('pointerdown', (event) => {
      const tile = event.target.closest('.tile');
      if (!tile || tile.classList.contains('empty')) return;
      this.dragFrom = { r: Number(tile.dataset.r), c: Number(tile.dataset.c) };
    });
    boardEl.addEventListener('pointerup', (event) => {
      const tile = event.target.closest('.tile');
      if (!tile || !this.dragFrom) return;
      const to = { r: Number(tile.dataset.r), c: Number(tile.dataset.c) };
      const from = this.dragFrom;
      this.dragFrom = null;
      if (from.r !== to.r || from.c !== to.c) void this.weave(from, to);
    });
    this.doc.addEventListener('keydown', (event) => {
      if (event.key === 'm' || event.key === 'M') {
        this.sound.muted = !this.sound.muted;
        this.updateMuteButton();
        return;
      }
      if (this.screen === 'title' && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        this.startGame();
        return;
      }
      if (this.screen === 'over' && (event.key === 'r' || event.key === 'R' || event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        this.startGame();
        return;
      }
      if (this.screen !== 'playing') return;
      if (event.key === 'p' || event.key === 'P') {
        this.paused = !this.paused;
        this.renderer.setMessage(this.paused ? 'Paused — press P to keep weaving.' : 'Back to the loom!');
        return;
      }
      if (this.paused) return;
      const dirs = {
        ArrowUp: { r: -1, c: 0 }, ArrowDown: { r: 1, c: 0 },
        ArrowLeft: { r: 0, c: -1 }, ArrowRight: { r: 0, c: 1 },
      };
      const dir = dirs[event.key];
      if (dir) {
        event.preventDefault();
        this.sound.ensure();
        if (this.selected) {
          const to = { r: this.selected.r + dir.r, c: this.selected.c + dir.c };
          if (to.r >= 0 && to.r < ROWS && to.c >= 0 && to.c < COLS) {
            const from = this.selected;
            void this.weave(from, to);
          }
        } else {
          this.cursor = {
            r: Math.max(0, Math.min(ROWS - 1, this.cursor.r + dir.r)),
            c: Math.max(0, Math.min(COLS - 1, this.cursor.c + dir.c)),
          };
          this.renderer.renderBoard(this.board, this.viewState());
        }
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.sound.ensure();
        this.clickTile({ ...this.cursor });
      }
      if (event.key === 'Escape') {
        this.selected = null;
        this.renderer.renderBoard(this.board, this.viewState());
      }
    });
    const muteBtn = this.doc.getElementById('muteBtn');
    if (muteBtn) muteBtn.addEventListener('click', () => {
      this.sound.muted = !this.sound.muted;
      this.updateMuteButton();
    });
    const hintBtn = this.doc.getElementById('hintBtn');
    if (hintBtn) hintBtn.addEventListener('click', () => {
      if (this.screen === 'playing' && !this.busy) {
        const move = this.board.findAnyMove();
        if (move) {
          this.selected = move.a;
          this.cursor = move.b;
          this.renderer.renderBoard(this.board, this.viewState());
          this.renderer.setMessage(`Hint: try swapping the glowing tiles — they weave “${move.words[0].word}”.`);
        } else {
          this.renderer.setMessage('No weave on the board — shuffling the threads…');
          this.board.shuffleLetters();
          this.renderer.renderBoard(this.board, this.viewState());
        }
      }
    });
    const shuffleBtn = this.doc.getElementById('shuffleBtn');
    if (shuffleBtn) shuffleBtn.addEventListener('click', () => {
      if (this.screen === 'playing' && !this.busy && this.movesLeft > 1) {
        this.movesLeft -= 1;
        this.board.shuffleLetters();
        this.renderer.renderBoard(this.board, this.viewState());
        this.renderer.renderHud(this.hudState());
        this.renderer.setMessage('Threads re-shuffled (−1 move).');
      }
    });
  }

  clickTile(pos) {
    if (this.screen !== 'playing' || this.busy || this.paused) return;
    this.cursor = { ...pos };
    if (!this.selected) {
      this.selected = { ...pos };
      this.sound.select();
      this.renderer.renderBoard(this.board, this.viewState());
      return;
    }
    if (this.selected.r === pos.r && this.selected.c === pos.c) {
      this.selected = null;
      this.renderer.renderBoard(this.board, this.viewState());
      return;
    }
    const from = this.selected;
    if (Board.adjacent(from, pos)) {
      void this.weave(from, pos);
    } else {
      this.selected = { ...pos };
      this.sound.select();
      this.renderer.renderBoard(this.board, this.viewState());
    }
  }

  updateMuteButton() {
    const btn = this.doc.getElementById('muteBtn');
    if (btn) btn.textContent = this.sound.muted ? 'SOUND OFF' : 'SOUND ON';
  }
}
