# Nandan Game Zone v3

Node.js + Express + Socket.IO multiplayer game site.

## Run

```
npm install
npm start      # http://localhost:3000
```

## Folder structure (one file per game)

```
server.js                    entry point (wires everything)
server/
  core/rooms.js              room state, helpers
  core/lobby.js              create / join / start / change game / late-join approval / leave
  core/chat.js  loop.js      room chat, 20 Hz loop for racing + space
  games/index.js             registry of games
  games/rps.js tic.js space.js car.js ludo.js cricket.js uno.js   rules of each game
public/
  index.html                 markup only
  css/base.css home.css lobby.css chat.css extras.css
  css/games/<game>.css       styles of each game
  js/core/                   state, theme, chat, socket events
  js/pages/home.js lobby.js game-shell.js
  js/games/<game>.js         client code of each game
  js/games/candy/engine.js levels.js ui.js     Candy Crush (rules / 60 levels / screen)
```

Add a game: copy a file in `server/games`, list it in `server/games/index.js`, add `public/js/games/<id>.js`,
a `<script>` tag in `index.html`, an entry in `GAME_INFO` (`js/core/state.js`) and in `drawers` (`js/pages/game-shell.js`).
Optional hooks a server game can export: `tick`, `view` (hide private data), `removePlayer`, `addPlayer`, `hostSkip`.

## What is new in v3

- **Candy Crush on the home page** (card under the sign-in box) and in the lobby. 60 levels on a winding roadmap.
  After a level you always return to the roadmap and choose the next level yourself (no auto-advance).
  Harder and closer to the real game: 9x9 boards in different shapes, jelly (1 and 2 layers), locked candies,
  chocolate that spreads, cherries to drop, striped / wrapped / colour-bomb candies and their combinations,
  multi-goal levels, tighter moves, "super hard" level every 10th, hints after 8 s idle, auto-shuffle.
  Difficulty knobs: `TUNING` at the top of `levels.js`.
- **Home page**: "Find a match" removed; the animated playground and gallery are kept.
- **Change game**: the host gets a "Change game" button in the lobby and in the game screen. Players stay in the room.
  (Changing during a match ends that match.) The new player limit cannot be lower than the players already inside.
- **Host starts early**: the host can start as soon as 2 players are in (button shows "Start with N").
  Others get the "Join game" popup.
- **Late joiners (Ludo, Racing, Space, Cricket)**: while seats are open, a new player can enter the room code.
  The host gets an Allow / Deny card; after approval the player presses "Join game" and enters the running match.
  Tic Tac Toe and Rock Paper Scissors are strictly 2-player.

## v3.1: players leaving, turn timers, host powers, UNO

- **Leaving no longer ends 3+ player matches.** If a player leaves (Leave button, closes the app, or goes offline for 30 s) the
  match continues with the others. Ludo removes their tokens, Racing / Space remove their car / ship, Cricket continues unless a
  whole team is gone, UNO returns their cards to the deck. With 2 players left the other player still wins by walkover.
  Non-host players use **Leave**; only the host can end the match for everyone with the **Lobby** button.
- **Ludo timers** (`TIME` at the top of `server/games/ludo.js`): 20 s to roll, 15 s to pick a token. When time runs out the server
  plays for the player (auto roll, best token: capture > leave yard > reach home > furthest). A player who times out twice in a
  row, or whose phone is offline, gets a 4 s timer so the game never stalls.
- **Host power** (Ludo and UNO): while another player is on turn the host sees **Nudge** (buzzes / beeps / shows a banner on that
  player's phone) and **Skip turn**.
- **UNO** (2 to 6 players, standard 108 cards): numbers, Skip, Reverse (acts as Skip with 2 players), Draw Two, Wild, Wild Draw Four
  (allowed only when you hold no card of the current colour). Draw a card: play it or keep it. Press **UNO!** at one card or any
  other player can **Catch** you (+2 cards). 30 s turn timer (when it runs out you draw a card and lose the turn; away players get 5 s).
  Rounds: the winner scores the points left in the other hands, scores stay on the table until the match ends, host deals the
  next round. Each player only receives their own cards from the server. Late joiners (host approval) get 7 cards.

## Tested / not tested

Tested here: leave-and-continue, Ludo timers / auto-play / host skip, 40+ simulated UNO games (card count stays 108, illegal plays rejected, hands hidden), the UNO screen in headless Chromium; server flows with a mocked Socket.IO (create, early start, late-join approve/deny, full room, change game,
race ticks, leave), the Candy engine with a bot over many levels (no broken boards), and the Candy roadmap, level screens
and lobby / change-game / join-request screens in headless Chromium.
Not tested here: a live `npm install` + real multi-device session, and the 3D cricket (Three.js CDN not reachable here).
Please do a two-device test before publishing.

Note: if any player leaves during a match, the match still ends for everyone (unchanged from v2.5).


---

## v4.0 — what's new

**Play alone or with computers**
- Space Shooter and Car Racing now work with **1 player** (race alone, fly solo).
- The host can add a **computer player** in the lobby for Tic Tac Toe, Rock Paper Scissors, Ludo and UNO. Computers use the same server rules as humans (`server/core/bots.js`). The Tic Tac Toe computer is beatable on purpose.

**Results, rematch, series**
- Every finished game shows one shared result screen: winner, scores or podium, series score, **Rematch** (one tap, same players), **Change game**, **Back to lobby**.
- Stats (wins, games played, streak) and Candy stars show on the home page. Stored on the device, no account needed.

**Host tools and safety**
- Host can **kick** and **mute** players. Rate limits on creating and joining rooms and on chat. Profanity filter on names and chat. "Report a problem" form (saved to `data/reports.jsonl`).
- Invite link (`/?room=CODE`) with QR code and Share button. Opening the link joins the room.
- Emoji reactions during games.

**Reliability**
- Reconnecting bar, offline detection and a friendly "server is down" screen.
- Rooms are saved to `data/rooms.json` every 5 s and restored after a restart (a running match comes back as a lobby). Rooms nobody is in for 15 minutes are removed.
- `/health` endpoint. Private admin page at `/admin?key=YOUR_KEY` (set `ADMIN_KEY`): rooms online, popular games, errors, latest reports.

**Look and feel**
- Animated aurora background, floating sparkles, glass panels, button ripple and shine, card tilt, confetti, floating emoji reactions. **Calm mode** (Profile) or the OS "reduce motion" setting turns effects off.
- Sound effects (dice, cards, win, lose, UNO, crash, countdown) with a mute switch that is remembered, plus vibration on phones.
- Profile: avatar, colour, sound, calm mode, cricket light graphics, language (English / हिन्दी / తెలుగు for the main screens).
- Accessibility: bigger tap targets, UNO colour symbols (▲ ● ■ ◆), skip link, focus rings, reduced motion.
- Landscape and tablet layout tweaks.

**Speed and install**
- Cricket and the 3D engine now load **only when Cricket is opened**.
- Installable app (PWA): manifest, service worker, offline page. Icon shrunk from 2.2 MB to 118 KB.
- Privacy and Terms pages.

**Per game**
- Car Racing: 3-2-1 countdown, position mini-map, swipe or tap left/right to change lanes.
- Ludo: rolling dice animation, tap the dice to roll, dice and capture sounds.
- UNO: recent-plays log, card sounds, colour-blind symbols.
- Candy Crush: 5 lives that refill every 10 minutes, boosters (hammer, +5 moves, shuffle; a 3-star win earns one), sweet bonus for unused moves.
- Cricket: light graphics mode (automatic on low-core phones), how-to card.
- Space Shooter: big fire button on phones, hit and score sounds.

### Hosting checklist
1. Use a plan that does not sleep (Render paid, Railway, or a VPS). Always serve over **HTTPS**.
2. Run with PM2 (`pm2 start ecosystem.config.js`) or Docker (`docker build -t gamezone . && docker run -p 3000:3000 -v gz:/data gamezone`).
3. Mount a persistent disk at `DATA_DIR` so rooms and reports survive restarts.
4. Set `ADMIN_KEY` to enable `/admin`.

### Not built yet
Accounts and Google login (you asked to skip), Redis-based multi-server rooms, Space power-ups and boss waves, Ludo optional rules and "away" badge, UNO house rules (stacking, 7-0, jump-in, challenge), Cricket toss / overs selector / scorecard / bot substitutes, tilt controls and car skins, Rock Paper Scissors best-of series, voice chat, full translation of in-game messages, QR code works only online (uses api.qrserver.com).
