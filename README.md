# Mini Golf

**Status: Finished (v1.1, December 2026).** Playable on desktop and phones, installable, plays offline.

A top-down mini golf game with eighteen holes, each with its own shape: a front nine through a meadow and a back nine in the snow. Pull back from the ball, aim and putt it into the cup in as few strokes as you can. The holes have bumpers, sand, water, a hill, a mound and a spinning gate, and the back nine adds slick ice and pipes that carry the ball across the course. A computer golfer checks that every hole can be finished within par.

**Play:** https://zach-shirley.github.io/mini-golf/

![Mini Golf: a white ball on a striped green with two ponds, a dotted aim arrow and a red flag on the cup](docs/screenshot.png)

## How to play

- Press anywhere, pull back away from where you want the ball to go, and let go to putt. The further you pull, the harder the hit; the dotted arrow and the power bar show it.
- Keyboard: **← →** aim (hold Shift for fine aim), **↑ ↓** power, **Space** putts.
- Sink the ball in as few strokes as you can. Par is a good score for each hole. Hole 1 shows the pull-back as a moving picture, and each new thing (sand, water, ice, a pipe) gets one line on the first hole that has it (`src/notes.ts`).
- Bumpers bounce the ball hard. Sand slows it. Water costs a stroke and puts the ball back where you hit from. Arrows on the grass show slopes.
- A ball rolling too fast skips over the cup. After 8 strokes you pick up and move on.
- Play the front nine or the back nine for a round score (the best round of each is saved), or practise any single hole. A round in progress is saved, so you can continue it later. Esc or P pauses.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5621
npm test
npm run build      # base "/"
BASE_PATH=/play/mini-golf/ npm run build   # or: npx vite build --base=/play/mini-golf/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`.

## How it works

Vite and TypeScript with no runtime dependencies, drawn on a 2D canvas.

- `src/engine.ts` holds the holes and the physics.
  - A hole is a wall outline plus optional inner walls, islands, bumpers, zones (sand, water, slopes, a mound) and a spinning bar. `src/shape.ts` makes the curves: rounded corners, arcs, bending lanes, and soft ovals for ponds and bunkers. `src/scenery.ts` plants the trees and flowers around the course.
  - The ball steps at a fixed 240 times a second, with rolling friction, bounces off walls, extra kick from bumpers, and the spinning bar's own motion.
  - It drops into the cup only when it's slow enough.
- `simulate` plays out a whole shot. The bot golfer (`bestShot`) tries 180 directions × 11 powers and takes the shot that ends nearest the cup, measured as walking distance around the walls on a grid.
- `src/main.ts` draws the course and handles the pull-back aiming, keyboard aiming, the scorecard and saving.

All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): a sunny original tune in F major with plucked strings, a soft flute and a round bass, plus the putt, wall knocks, bumper boings, splashes and the cup rattle. The live site is built and published to GitHub Pages by `.github/workflows/pages.yml` (tests, then a build with base path `/mini-golf/`). `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (38 tests, one of them for each hole):
  - every hole has its tee and cup inside the walls;
  - a gentle straight putt drops in, and a very hard one rolls over the cup;
  - the ball bounces off walls and stays inside;
  - sand slows it much more than grass;
  - water ends the shot;
  - a slope moves a resting ball;
  - bumpers send it back faster;
  - score names;
  - on every one of the 18 holes, the bot finishes within par.
- Setting the pars: `PAR_CHECK=1 npm test` runs a slower check. A bot whose every shot is a little off (about ±2° and ±6% power, like a careful player) plays each hole 6 times, and its average must be within ¾ of a stroke of par.
- Headless Chromium (Playwright):
  - how-to, menu and every hole at 1280×720, plus phone sizes 390×844 and 844×390;
  - a keyboard putt;
  - pause, and Space doesn't unpause;
  - a full 9-hole round played with real pull-back mouse drags, with the scorecard, best round and per-hole bests saved;
  - the service worker registers;
  - no console errors.
- A separate AI play-test of the live game played full rounds by mouse, touch and keys, and fired 55 random shots without the ball ever escaping. Fixed in v1.1:
  - pausing in the moment after sinking froze the hole (the move to the next hole now finishes when you resume);
  - quick key taps were ignored (each tap now nudges the aim or power);
  - on a landscape phone the tall holes were tiny, so they now turn sideways to fill the screen.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- Eighteen holes, the same each time.
- The aim arrow shows direction and power but not the path, so bank shots are judged by eye.
- No gamepad support.
- Getting through the spinner gate is partly about timing.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Mini golf is a familiar genre. This game's own pieces are the nine hole designs, the bot that sets and checks par, the pull-back controls and the music.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, art, holes, bot golfer, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
