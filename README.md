# LETTER LOOM

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/rushifapratama/word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/rushifapratama/word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Weave words on a loom of letters. Built for [make.fun's Build a Word Game People Want to Play bounty](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

## The game

An 8×8 loom of letter tiles. Swap two touching tiles to spell a real English
word of 3+ letters, across or down. Spelled words are **woven off the loom**:
they clear, score by **word length × letter rarity**, and fresh letters cascade
in from above.

## The twist

- **The loom word.** Every level has a pattern word — LOOM, WEAVE, BRIGHT,
  GOLDEN… — woven into the level. Spell it and take a **+300 loom bonus**.
- **Combos.** Weave words quickly, one after another, and the multiplier climbs
  to ×5. A failed swap (not a word) breaks it.
- **Golden letters** (from level 2) pay double. **Locked tiles** (from level 3)
  can't be swapped at all — weave a word through them to break them.
- **Targets and moves.** Each level has a target score and a move limit. Reach
  the target before the moves run out, or the loom rests.

## How to play

- **Mouse:** click a tile, then click a touching neighbour — or drag across it.
- **Keyboard:** arrow keys move the cursor, Enter selects a tile, arrow keys
  with a tile selected swap it, Esc cancels, P pauses, M mutes.
- **Hint** highlights a weave that works. **Shuffle** re-threads the letters
  for one move.
- Words are checked against a built-in list of common English words — a swap
  that spells nothing swaps straight back, with a shake and a buzz.

## Run it

Static files, no build step, no network:

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `index.html`. Screenshots
are staged with the game's own autopilot: `?shot=start|play|play2|end&seed=N`.

## Files

- `game/index.html` — the page, layout and loom styling
- `game/src/main.js` — controller: state machine, input, levels, combo
- `game/src/board.js` — the grid model: deal, swap, word scan, clear, cascade
- `game/src/words.js` — the word list, letter values and the letter bag
- `game/src/render.js` — DOM board, HUD, woven-words list and feedback
- `game/src/audio.js` — synthesised WebAudio sound effects, mutable
- `game/src/random.js` — seeded RNG so staged games are reproducible
- `game/src/shots.js` — the autopilot that stages screenshots by really playing
- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
