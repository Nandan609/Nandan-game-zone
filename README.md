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

## v4.1 — the rest of the list

**House rules (host picks them in the lobby)**
- **Ludo:** need-a-6-to-start on/off, double-six bonus (second six in a row moves 12 steps), team mode for 4 players (opposite corners are partners, no capturing partners, team wins together). "😴 away" badge for players who time out or disconnect.
- **UNO:** stack +2 on +2 and +4 on +4, 7-0 swap (7 swaps with the player holding the fewest cards, 0 passes every hand along), jump-in with an identical card out of turn, challenge Wild Draw Four (wrong challenge: you draw 6; correct challenge: the player draws 4).
- **Cricket:** overs selector (2, 5, 10, 20), automatic toss, scorecard with ball-by-ball history (📋 button). If a player leaves and a team runs out, a **computer substitute** takes over. Cricket can also be played against the computer.

**Games**
- **Space Shooter:** power-ups (⚡ rapid triple shot, 🛡️ shield, ❤️ extra life), three boss waves with their own bullets, shared team score and a "best team score" kept on the device.
- **Rock Paper Scissors:** match series (single round, best of 3, best of 5) with a running score and a match-winner screen.
- **Car Racing:** car styles (Classic, Sport, Truck) and your profile colour on the track, plus 📱 **tilt steering** (iPhones ask for motion permission).

**Rooms**
- **Spectator mode:** type a room code and press "Watch a room". Spectators see the public view (no hidden hands) and can leave any time. Up to 20 per room.
- **Voice chat:** 🎙️ button in every game (peer to peer WebRTC, the server only relays handshakes). Long-press the button to mute. Needs HTTPS and works best with up to 4 to 5 people.

### Test notes
Server logic was tested with simulated sockets (solo games, computers, rematch, moderation, rate limits, persistence, all house rules, cricket substitute, space bosses, spectators, voice relay). Screens were tested in a simulated browser. **Not tested on real devices:** voice chat audio, tilt steering, sound, vibration, the installable app, and the 3D cricket on low-end phones.

### Still not built
- Accounts and Google login (you asked to skip).
- Rooms shared across several servers (needs Redis). A single server is fine for friends and small crowds.
- Full translation of in-game messages (the main screens are translated into Hindi and Telugu).
- A computer player for Car Racing, Space Shooter and Candy Crush (they are solo-friendly instead).


## Update: Cricket fielding + DRS, Candy Crush power candies

**Cricket**
- Fielders no longer stand still: before the ball they shadow the batter (shift with his footwork, creep in as the bowler runs up). After the shot the nearest fielder chases (yellow ring), the others back up, and he dives to stop the ball. On a four the ball beats him to the rope; on a six he can only watch it.
- The bowler takes return catches (caught and bowled) and stops straight shots; the keeper or bowler takes the throw at the stumps.
- Run outs are shown clearly: fielder throws, bails fly, "BATTER DIVES FOR THE CREASE", "BAT IS GROUNDED - SAFE". Batters can switch on RISKY RUN (button or key `R`) to dive for an extra run, with a higher run-out chance.
- The umpire signals four, six, out, wide and no-ball (arm signals plus a "UMPIRE" badge).
- DRS: when a batter is given out (LBW, caught, caught and bowled, run out) the batting team gets a 9 second REVIEW button (key `V`), 2 reviews per team. The third-umpire panel shows ball tracking / snicko / run-out view with the verdict; overturned decisions bring the batter back and keep the review, upheld ones cost a review. The hidden verdict is decided on the server and never sent to clients.

**Candy Crush**
- A solid 2x2 square of one colour is now a real match (swapping into it is a valid move) and creates a wrapped candy. 4 in a line = striped, L / T = wrapped, 5 in a line = colour bomb (banners announce each).
- Scoring is much slower: 20 points per candy, cascade bonus only +15% per step (max x1.6), smaller special/booster bonuses. Level score targets and move counts were retuned so a level takes real effort (tune `TUNING` in `levels.js`).

---

## v4.2 — what's new

- **Choose the game inside the room.** "Create a room" now only asks for your name. The host lands in the lobby, sees a **Choose a game** panel and picks the game (and player limit) there. Friends can join while the host decides; they see "The host is choosing a game…". Tapping a game card on the home page opens the room with that game's picker ready. Server: a room starts with `target = { game: null, size: 6 }` (`openTarget()` in `server/core/rooms.js`).
- **Profile card**: level / XP / rank (Rookie → Legend), animated avatar frames (unlocked by level), status line, favourite game, daily reward with streak, per-game stats and win rate, 12 badges, share card, reset stats, tabs for Me / Style / Stats / Badges / Settings. Level, frame and status show to other players in the lobby.
- **Car Racing**: new perspective road engine with real bends, S-curves, hairpin U-turns and hills. Ten roads with their own sky, kerbs, ground and roadside (`CAR_THEMES` in `js/games/car.js`). The road is generated by `public/js/games/car-track.js`, shared by browser and server. **Grip rule:** take a bend faster than its safe speed and the car slides and slows, so brake before sharp corners (signs show the safe speed). Mini-map of the real track, speedometer, skid smoke, crash shake, hazard lights on stopped traffic.
- **Space Shooter**: new look with detailed rockets, scout / fighter / bomber enemies, mothership boss, parallax planets and nebulae, explosions. New: **Nova bomb** (charges as you kill, press NOVA or B), drag-to-fly with auto-fire, hold-to-move keys, enemy fighters that shoot, three zones, hearts / charge cards for every pilot.
- **Candy Crush**: glass UI with glossy gem tiles, frosted board and HUD, tile swap animation, particle bursts, floating score, animated chapter backgrounds, glowing roadmap. Calm mode turns the extra motion off.

## Latest update

- **Full screen** button (⛶) in every game and in Candy Crush, with an "Exit full screen" button while it is on.
- **Car racing**: you steer yourself (one swipe = one lane, taps do not steer, cars never move sideways on their own).
  Turn warning popups and road signs removed. The **host's vehicle is used by everyone**, computer racers included.
- **Cricket**: the batter must hit while the ball is within reach (the bar shows the ball approaching). If it goes past, it is a dot ball.
- **Points**: 1st place earns the most, 2nd and 3rd less, last place earns none (2 players 100/0, 3 players 100/50/0, 4 players 100/67/33/0).
  Candy levels, daily rewards, draws and co-op missions pay points too. Spend them in Profile > Rewards (banners, titles, premium avatars).
- **Profile** redesigned: level ring, banners, stat rings, rewards shop, switches.
- **Candy Crush** is much lighter: only changed cells are redrawn, heavy blur and animation effects removed, quicker cascades.

## Update 3

- **Full screen** now opens only the game card (not the whole page); an exit button shows inside it.
- **Car**: collisions only count when vehicles really touch (no touch while sliding between lanes), and the car never sways or steers on its own on bends.
- **Cricket**: one neat call-out at a time; the umpire is larger and the camera cuts to him for FOUR, SIX, OUT, WIDE, NO BALL and DRS.
  **Manual running**: after a hit into the gap press RUN (R) for every run and DIVE (F) for a tight one. With two human batters both must press RUN. Late or greedy runs can end in a run out.
- **Gems and rewards**: gems come from wins (1st most, last none), Candy levels, daily rewards and level-ups. Spend them in Profile > Rewards:
  vehicles (Jeep, Muscle, Super), car/rocket colours, rocket skins (Falcon, Phoenix, Stealth, Nova), avatars, banners and titles.
  Levels also unlock vehicles, rockets and avatars for free, and every level-up pays bonus gems.
- **Profile** redesigned again (hero banner, level ring, stat rings, shop categories).

- **Car performance**: picture quality matches the screen and lowers itself on slow devices, far-away detail is simplified, cars glide between server updates instead of jumping, page effects pause during games, and Settings has a "Car smooth mode" switch.

## Update 4: the big feature drop

1. **First impression:** intro splash with tips, live "players online" strip, trending game, game of the day (2x gems), player of the day, seasonal themes (Christmas, New Year, Republic Day, Holi, IPL, Independence Day, Halloween, Diwali).
2. **Fun and return:** daily and weekly missions, daily lucky spin wheel (bonus spin for finishing all missions), free monthly season pass (20 tiers), achievements with pop-ups, leaderboards (today / week / all time, per game, no login), win-streak gem bonus.
3. **Friends:** tournament mode (3 / 5 / 7 rounds with a champion), quick-chat phrases, WhatsApp invite and offline QR code, match rating.
4. **Games:** cricket live commentary and Man of the Match, car nitro boost, new Quick Quiz game (5 topics, solo or multiplayer).
5. **Polish:** volume slider, background music, vibration switch, loading screens with tips, smooth screen changes, large text, colour-blind and high-contrast modes, more Hindi and Telugu.
6. **Personalisation:** avatar hats, glasses and effects, name colours, win effects, emote packs, profile showcase, shareable result and profile card pictures.
7. **Trust and reliability:** report and block players, stronger profanity filter (also names), reconnect screen that keeps your seat, "waking up the server" page that keeps trying.

Server data (leaderboard, reports) is stored in `data/` (set `DATA_DIR` to change). On hosts with a temporary disk the leaderboard resets when the server restarts.

## Accounts on any device

Name-only accounts are saved in `DATA_DIR/accounts.json`. Login is case sensitive. Use a host with a persistent disk, or accounts are lost on restart.
