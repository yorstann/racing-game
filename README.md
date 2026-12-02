# racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/yorstann/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/yorstann/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Senja Circuit** — a sunset coastal circuit racer. Race 3 laps around a seaside track as the sun drops into the sea, against three AI rivals (Rani, Bimo, Sari). Top-down canvas racing with a spline circuit, kerbs and a checkered start/finish line, lap counter, speedometer, live position, best-lap timing, a track minimap, skid marks, dust and sparks, and synthesized WebAudio engine and skid sounds. No network requests, no build step — plain static files.

## Run it

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

Or open `game/index.html` from any static server. `main.ts` hands the game in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.

## Controls

- **Arrows / WASD** — drive (up accelerate, down brake/reverse, left/right steer)
- **Mouse** — click the menu buttons (Start Race, Resume, Restart, Race Again)
- **P / Esc** — pause · **R** — restart · **M** — mute · **Enter** — start / confirm

## The race

- 3 laps, countdown start, checkered finish line, results table with total and best-lap times
- 3 AI drivers with their own pace, cornering and rubber-banding
- Off-track sand and grass slow you down; the ribbon edge is a wall with a thud
- Lap times, best lap (saved locally), current/last/best display and a live minimap

---

<sub>Entered on [make.fun](https://make.fun/?ref=2qd39n6s&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
