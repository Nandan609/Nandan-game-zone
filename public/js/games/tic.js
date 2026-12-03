// Tic Tac Toe
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

// TIC TAC TOE
function renderTic(s) {
  const active = s.active
    .map(id => room.players.find(p => p.id === id))
    .filter(Boolean);

  const mine = s.active.indexOf(myId);
  const myTurn = mine === s.turn &&
    s.winner === null &&
    !s.draw;

  $("gameContent").innerHTML = `
    <p>
      ${active.map((p, i) =>
        `<span class="mark ${i === 0 ? "x" : "o"}">${i === 0 ? "X" : "O"}</span> ${escapeHtml(p.name)}`
      ).join(" &nbsp; | &nbsp; ")}
    </p>

    <p>
      ${s.winner !== null
        ? (s.winnerId === myId ? "You won this match!" : (room.players.find(p => p.id === s.winnerId)?.name || "Opponent") + " won this match!")
        : s.draw ? "Match drawn!" : mine < 0
          ? "You are watching this match."
          : myTurn ? "Your turn!" : "Waiting for opponent..."}
    </p>

    <div id="ticBoard">
      ${s.board.map((v, i) => `
        <button class="tic ${v === "X" ? "x" : v === "O" ? "o" : ""}"
          ${v || !myTurn ? "disabled" : ""}
          onclick="ticMove(${i})">
          ${v || ""}
        </button>
      `).join("")}
    </div>

    <p>
      ${room.players
        .filter(p => !s.active.includes(p.id))
        .map(p => escapeHtml(p.name) + " is watching")
        .join(" · ")}
    </p>

    ${(s.winner !== null || s.draw) ? `
      <h2>${escapeHtml(s.message)}</h2>

      ${room.hostId === myId
        ? '<button onclick="rotateTic()">NEXT MATCH / REMATCH</button>'
        : "Waiting for host..."}
    ` : ""}
  `;
}

function ticMove(i) {
  socket.emit("tic:move", i);
}

function rotateTic() {
  socket.emit("game:reset");
}
