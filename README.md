# Nandan Game Zone - Updated

## Included games
- Rock Paper Scissors: each player can change their choice until all players have submitted; results are revealed together.
- Tic Tac Toe: server-enforced turns, two active players, spectators, and shared winner state.
- Co-op Space Shooter.
- Car Racing: 3000 metre race, start/finish markers, hold-to-accelerate and brake controls, lane changes, traffic obstacles and collision penalties.
- Ludo: 2-4 players, red/blue/green/yellow colors, four tokens per player, dice rolls, animated square-by-square movement, captures with a hand/kick effect, safe squares, exact roll to finish, and extra turns on a six or capture.
- Cricket Championship: exactly 2 players (1v1) or 4 players (2v2), custom team names, two 12-ball overs per innings, batting shot direction and power, fast/off-spin/leg-spin/swing/yorker bowling, adjustable pace, three camera views, score/wicket tracking, and match result.

## Run locally on Windows
1. Extract the ZIP.
2. Open the extracted `Nandan-game-zone-updated` folder in VS Code.
3. Open Terminal in VS Code.
4. Run:
   ```bash
   npm install
   npm start
   ```
5. Open `http://localhost:3000` in your browser.
6. For multiplayer testing, open the URL in two or more browsers/devices and join using the room code.
7. For Cricket, use exactly 2 or 4 players. Players are assigned to teams in room-join order (first half = Team 1, second half = Team 2). The host can rename both teams at the start.

## Deploy on Render
- Build command: `npm install`
- Start command: `npm start`
- Make sure the Render service is connected to the GitHub repository and branch where these updated files are pushed.

## Room controls
- Only the host can start a game, restart it, or return everyone to the room lobby.
- Any player can use LEAVE ROOM to exit. The host role moves to another player if the host leaves.
- Players can rejoin after a refresh during the 30-second reconnect window.

Note: The game state is stored in server memory. Rooms are cleared if the Render service restarts or sleeps; persistent rooms would require a database or shared session store.


## Cricket 3D simulation update
- Replaced the emoji/flat cricket field with a real-time Three.js 3D scene.
- Added a circular outfield, central pitch, creases, wickets, tiered stadium stands, floodlights, bowler, batter, umpire and fielders.
- Bowling, batting and stadium camera buttons now select distinct 3D camera positions. This also fixes the old camera-view conditional that referenced the wrong variable.
- A bowling action animates the ball travelling from the bowler to the batter; a batting action animates the ball flight toward the outfield.
- The existing multiplayer server remains authoritative for innings, runs, wickets, bowling styles and batting outcomes.
- Three.js is loaded from cdnjs, so browsers need internet access to load the 3D renderer.
