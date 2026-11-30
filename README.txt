# Game Zone Multiplayer (up to 4 players)

## What is included
- Private 6-character room codes; maximum 4 connected players in a room.
- Rock Paper Scissors: all room members choose simultaneously.
- Tic Tac Toe: two players play while the other room members watch. Host can restart/rotate a match.
- Co-op Space Shooter: all room members control their own ship and share the enemy wave.
- Car Racing: up to four players race at the same time.
- The server owns the shared game state, so everyone sees the same match.

## Run on your Windows PC
1. Install Node.js LTS from https://nodejs.org/ if it is not installed.
2. Extract this ZIP file.
3. Open the extracted `GameZone_Multiplayer` folder in VS Code.
4. Open Terminal in VS Code.
5. Run:
   ```bash
   npm install
   npm start
   ```
6. Open `http://localhost:3000` in your browser.
7. Create a room and share the six-character code.

## Let friends on the same Wi-Fi join
1. Find your computer's local IPv4 address in Command Prompt using `ipconfig`.
2. On your computer, open `http://localhost:3000`.
3. Friends connected to the same Wi-Fi open `http://YOUR-IPV4:3000` (replace with your actual IPv4 address).
4. One person creates a room; the others enter the room code.

Allow Node.js through Windows Firewall on a private network if Windows asks.

## Play with friends over the internet
`localhost` is only your own computer, and a private Wi-Fi IP usually works only on the same local network. To play from different homes, deploy this Node.js project to a host that supports persistent Node.js WebSocket connections (for example, Render or Railway), then share the deployed HTTPS website URL. Keep the service running while playing. Do not use a static-only host for this project because Socket.IO needs a running server.

## Notes
- A room supports up to four people total, including the host.
- Tic Tac Toe is inherently a two-player board game; additional room members are spectators for that match.
- This is a starter multiplayer project. Rooms are held in server memory and are cleared if the server restarts. It is intended for private friend groups, not public competitive matchmaking.


IMPORTANT MULTIPLAYER ROOM FLOW
1. Host creates a room and shares the 6-character code.
2. Friends must join before the host selects a game.
3. The host selects a game; all connected players switch to that game.
4. Once a game has started, this starter version blocks new players from joining that room. Create a new room for late arrivals.

This version fixes the host screen not switching from the lobby to the selected game after the server broadcasts the room update.
