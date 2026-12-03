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
  games/rps.js tic.js space.js car.js ludo.js cricket.js   rules of each game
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

## Tested / not tested

Tested here: server flows with a mocked Socket.IO (create, early start, late-join approve/deny, full room, change game,
race ticks, leave), the Candy engine with a bot over many levels (no broken boards), and the Candy roadmap, level screens
and lobby / change-game / join-request screens in headless Chromium.
Not tested here: a live `npm install` + real multi-device session, and the 3D cricket (Three.js CDN not reachable here).
Please do a two-device test before publishing.

Note: if any player leaves during a match, the match still ends for everyone (unchanged from v2.5).
