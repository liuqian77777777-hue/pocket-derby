# Pocket Derby

5v5 street soccer game — entry for the [make.fun bounty `best-soccer-game-20261207-1600`](https://make.fun/bounty/best-soccer-game-20261207-1600).

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Ember Foxes (orange) vs Azure Waves (blue). 90-second matches, top-down 2D canvas, zero network requests — open `game/index.html` in a desktop browser and play.

## Controls

- Move: WASD / arrow keys (controls the highlighted player, gold YOU ring)
- Sprint: Shift (drains stamina; below 25 you get tired)
- Pass: left-click / J
- Shoot: Space / K / right-click
- Pause: P / Esc — Start: Enter

AI teammates, AI opponents and an AI keeper. Throw-ins, goal kicks, corners, goal celebrations and full time included. Sound effects are synthesized with WebAudio — no audio files.

## Run it

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` into `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (kit file, unmodified).

## License

MIT
