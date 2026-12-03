# Nandan Game Zone

Node.js + Express + Socket.IO multiplayer game website. Supports up to four players per room.

## Games included

- Rock Paper Scissors
- Tic Tac Toe
- Co-op Space Shooter
- Car Racing
- Ludo
- Cricket 3D (2-player 1v1 or 4-player 2v2)

Existing room creation/joining, room codes, host permissions, player identities, reconnect window, and game navigation are retained.

## Cricket 3D update

The Cricket game uses Three.js in the browser and the existing Socket.IO server for shared match state.

### Included gameplay

- Procedurally generated 3D cricket ground, central pitch, creases, wickets, boundary, multi-tier stands, crowd instances and floodlight towers.
- Low-poly 3D player characters for bowler, batter, wicketkeeper, umpire and fielders, plus three animated boundary cheer squad characters.
- Continuous player idle/limb movement, bowler run-up and arm action, batting swing, fielder chase response, ball flight, spin/swing offsets, bounce arcs and stadium camera ball-follow.
- Three camera positions: Bowling, Batting and Stadium.
- Seven delivery selections: Fast, Off Spin, Leg Spin, Swing, Yorker, Bouncer and Good Length.
- Pace, line and length selectors.
- Batting shot controls: Defend, Straight, Cover Drive, Pull, Loft and Back Foot.
- Shot power and timing grade input; WASD/arrow movement and keyboard shot shortcuts on desktop, with touch movement buttons on mobile.
- 2 overs (12 legal balls) per innings, runs, wickets, target, innings switching, match result, wides, no-balls, catches, bowled, LBW and run-outs.
- Server-authoritative outcome calculation and shared scoreboard updates.
- Team names are host-editable. Team assignment follows room join order: first half of players are Team 1, second half are Team 2.

### Important implementation notes

- Player models are procedural low-poly Three.js meshes generated in code. They are not imported motion-capture characters or externally rigged skeletal animation assets.
- The batting timing control is a player-selected timing skill input; the server uses it with delivery pace/style, shot type and power to calculate the result. This is not a frame-perfect bat/ball collision simulator.
- Cricket scoring and innings state are calculated on the server. The browser renders the ball flight and animations from the server's resulting match state.
- The 3D renderer is loaded from the Three.js r128 CDN URL in `public/index.html`. Players need internet access for that script to load. The rest of the site continues to serve through the Node server.
- Match rooms are held in server memory. A server restart clears active rooms.

## Run locally on Windows

1. Install Node.js LTS (includes npm).
2. Extract this ZIP.
3. Open the extracted `Nandan-game-zone` folder in VS Code or PowerShell.
4. Install dependencies:

   ```powershell
   npm install
   ```

5. Start the server:

   ```powershell
   npm start
   ```

6. Open `http://localhost:3000`.
7. For multiplayer, open the site in two or four separate browser sessions/devices and join the same room using its six-character room code.
8. Select Cricket in the lobby. Cricket requires exactly two or four connected players.

## Deploy on Render

1. Push the complete project folder to a GitHub repository.
2. In Render, create a **Web Service** and connect the repository.
3. Set:
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
4. Deploy. Render supplies the `PORT` environment variable; the server listens on it.
5. Open the Render URL in two or four separate browser sessions to test multiplayer.

## Room controls and reconnects

- Only the host can start/restart a game or return everyone to the lobby.
- Any player can leave the room.
- A player can reconnect after a refresh during the 30-second reconnect grace period, provided the room is still active.
- Rooms are in-memory and are not persistent across service restarts or instance replacement. Persistent matchmaking requires a database/shared session store.

## Verification status

The updated `server.js` and the inline browser JavaScript were checked with Node.js syntax validation. The ZIP was not run through a live browser/WebGL multiplayer session in this environment. Dependency installation timed out, so a live server startup, two-/four-client match, camera interaction, mobile-device test and Render deployment are **not claimed as completed**. Please perform the run steps above and test with real devices/browsers before public release.

## Cricket 3D v2 (mobile realism upgrade)

- Textured mowed outfield, worn pitch, 30-yard circle, rope, sponsor boards, sky gradient and a full stadium bowl with crowd texture and floodlights.
- Better player models: helmet, pads, gloves, caps, proper bat. Bowler runs up and bowls with a real over-arm action; batter takes a side-on stance and swings along the shot direction.
- Ball physics: release from the hand, pitch-length bounce (yorker/full/good/bouncer), swing and spin, ball trail, ground shadow, rolling and lofted shots.
- Fielders chase the ball, catchers put their hands up, stumps and bails break on a bowled dismissal.
- Big FOUR / SIX / WICKET call-outs, cheering crowd, camera shake, synthesized bat/crowd sounds and phone vibration.
- Mobile: **swipe on the field to bat** (up = straight, up-fast = loft, right = cover, left = pull, down = defend, diagonal-down = back foot; swipe length/speed sets power). Buttons still work.
- TV view (behind bowler) is now the default; Batter and Stadium views auto-follow the ball.
- One shared WebGL context is reused between balls (prevents mobile "too many contexts" crashes). Server logic is unchanged.
- Not tested in a live browser in this environment: please test on a real phone.

## v2.3 · New UI and TV-style cricket

- Whole site redesigned: sticky top bar with room chip, hero with create/join card, game showcase, avatar player list, featured Cricket card, sticky Start bar, toast messages. Mobile-first, safe-area aware, 16px inputs (no iOS zoom), 44px+ touch targets.
- Cricket screen is now a broadcast layout: TV scoreboard bar (teams, score-wickets, overs, batter/bowler, run rate, last-6-ball dots), camera switch, LIVE badge and a full-screen button (tries landscape on Android).
- Live timing meter for the batter: the needle crosses the green zone exactly when the ball reaches you; the shot you press is graded from where the needle is (green = PERFECT, yellow = GOOD, red = POOR). Swipe on the field or use the on-screen shot buttons.
- Bowler gets a delivery chip row plus a big BOWL button; pace, line, length, power and footwork are in "More controls".
- Kits: blue vs yellow with jersey numbers, red umpire, horizontal mowing stripes, worn pitch ends, yellow landing ring on the pitch, higher TV camera behind the bowler.
- Not run in a real browser here. Please test on a phone and a desktop before publishing.

## v2.4

- Home page: animated playground (driving cars, bouncing cricket ball, tumbling dice, rocket, floating X/O) plus a picture gallery with no game text. Brand logo goes to the home page without leaving your room ("Back to my room" button).
- Light and dark mode (top-right button, remembers choice, follows system on first visit).
- Cricket card now matches the other game cards. Each team names itself (`cricket:team-name`): you name your team, the opposite team names theirs.
- Tic Tac Toe: X is blue, O is orange, filled boxes take the colour.
- Ludo: one consistent red (tokens, home, lane, goal, scoreboard).
- Car racing: cars use real track positions and touch the finish line; cars never overlap (the rear car moves to a free lane, or is held behind the car in front).
- Room chat: 💬 button bottom-right, emoji tray, unread badge, last 80 messages kept per room (`chat:send`, `chat:sync`, `chat:msg`).

## v2.5 · Room types, ready check, join-game invite, Candy Crush

- Every room is created for **one game and one player count**. Player counts are set in `GAME_RULES` (top of `server.js`) and `GAME_INFO` (in `public/index.html`):

  | Game | Players |
  |---|---|
  | Cricket | 2 (1v1), 3 (2v1), 4 (2v2), 5 (3v2), 6 (3v3) |
  | Ludo | 2, 3, 4 |
  | Car Racing | 4 |
  | Space Shooter | 2, 3, 4 |
  | Tic Tac Toe | 2 |
  | Rock Paper Scissors | 2 |

- Home page: **Find a match** (quick match into a public room for that game and size) or **Create a room** (private, with code). Join by code still works.
- When the room is full everyone gets an "All players have joined" popup and can mark themselves ready.
- The host presses **Start game**; every other player then gets a **Join game** popup. The match begins only when everyone has joined (60 s timeout, host can cancel, anyone can decline).
- Any player can press **Lobby** during a match, and if anyone leaves, the match ends for everyone with a message (2-player games: "You win by walkover").
- While seats are empty, players can play **Candy Crush**: 30 levels (score, collect and jelly goals), striped candies from 4-matches, colour bombs from 5-matches, stars and saved progress.
- Ludo board: centre colours now match the lanes (left red, top blue, right green, bottom yellow), each lane has 5 coloured cells, the old red goal box is gone and finished tokens sit in their colour's triangle. Start cells are coloured.

## v2.6

- **Candy Crush** is available on the home page and in the lobby. A winding **roadmap** of 40 levels opens after every level; you pick the next level yourself (nothing auto-advances). Levels are harder: 5-6 colours, tighter moves, shaped boards with blocked corners, jelly and double jelly, cherries that must drop to the bottom, collect goals and mixed goals. Progress is saved on the device.
- "Find a match" was removed from the home page (animations, Candy Crush card and gallery stay). Create-room and join-by-code remain.
- **Change game**: the host can switch the room to another game/size in the lobby (`room:change-game`) without leaving. Players already in the room stay.
- **Start early**: the host can start with fewer than the maximum (minimum 2). Room size is now the *maximum*.
- **Join mid-match with approval** (Cricket, Ludo, Car Racing, Space Shooter): a player who arrives after the start waits and watches. The host gets an Allow / Deny popup; once allowed, the player presses **Join game** and enters the running match (Ludo gets the next free colour, Cricket joins the smaller team, Car starts from the line, Space Shooter joins the team). Tic Tac Toe and Rock Paper Scissors cannot be joined late.
