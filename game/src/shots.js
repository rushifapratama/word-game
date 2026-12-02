// Screenshot staging for LETTER LOOM: an autopilot that plays the REAL game
// (seeded, through the same weave() the player uses) and parks it in the four
// moments the screenshots show. Nothing here draws fake frames: every word on
// screen was really woven by the board's own rules.
//
//   ?shot=start&seed=N  title screen + how-to-play over a fresh board
//   ?shot=play&seed=N   mid-game: words woven, score up, feedback visible
//   ?shot=play2&seed=N  later level: combo burning, golden tiles, loom word hit
//   ?shot=end&seed=N    game over: final score, best word, words woven

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function stageShot(game, shot, seed) {
  // Let the title screen paint first so the start shot is a real first paint.
  await sleep(60);
  if (shot === 'start') {
    return;
  }
  game.startGame();
  await sleep(60);
  if (shot === 'play') {
    // Weave three real words, then park on the feedback of the last one.
    for (let i = 0; i < 3; i += 1) {
      const gained = await game.autoWeave();
      if (gained === 0) break;
      await sleep(30);
    }
    return;
  }
  if (shot === 'play2') {
    // Reach level 2 with a real target chase: weave until the level turns,
    // then weave three more words fast so the combo is lit.
    let guard = 0;
    while (game.level < 2 && guard < 40) {
      guard += 1;
      const gained = await game.autoWeave();
      if (gained === 0) break;
    }
    for (let i = 0; i < 3; i += 1) {
      const gained = await game.autoWeave();
      if (gained === 0) break;
      await sleep(10);
    }
    return;
  }
  if (shot === 'end') {
    // A short, real game: weave a few words, then two moves left and weave
    // until the moves run out — the game-over screen arrives by the rules.
    for (let i = 0; i < 4; i += 1) {
      const gained = await game.autoWeave();
      if (gained === 0) break;
      await sleep(30);
    }
    game.setMovesLeft(2);
    let guard = 0;
    while (game.screen === 'playing' && guard < 12) {
      guard += 1;
      const gained = await game.autoWeave();
      if (gained === 0) {
        game.board.shuffleLetters();
        continue;
      }
      await sleep(30);
    }
    // Last resort: the moves ran dry in spirit but no weave landed — show the
    // real game-over screen over the real score and words woven so far.
    if (game.screen === 'playing') game.showGameOver();
    return;
  }
}
