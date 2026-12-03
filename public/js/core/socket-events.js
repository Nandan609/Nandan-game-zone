// All Socket.IO events from the server that change what the page shows.
socket.on("connect", () => {
  const savedRoom = localStorage.getItem("gameZoneRoomCode");
  const savedPlayer = localStorage.getItem("gameZonePlayerId");
  if (savedRoom && savedPlayer) socket.emit("room:resume", { roomCode: savedRoom, playerId: savedPlayer });
});

socket.on("room:resume-failed", () => {
  localStorage.removeItem("gameZoneRoomCode");
  localStorage.removeItem("gameZonePlayerName");
  room = null;
  showConnect();
  toast("Your previous room is no longer available. Join or create a room.");
});

socket.on("room:joined", r => {
  syncClock(r);
  if (modalKey === "late") closeModal();
  leaveHomeView();
  room = r; chatUI();
  myId = localStorage.getItem("gameZonePlayerId");
  localStorage.setItem("gameZoneRoomCode", r.code);
  const savedName = localStorage.getItem("gameZonePlayerName");
  if (savedName) $("playerName").value = savedName;
  renderJoinRequests();
  if (room.game) renderGame(); else showLobby();
});

socket.on("room:update", r => {
  syncClock(r);
  room = r; chatUI(); syncInvite(); renderJoinRequests();
  if (room.game) {
    if (candy.open) closeCandy();
    if (["full", "invite", "create", "change"].includes(modalKey)) closeModal();
    renderGame();
  } else {
    renderedGame = null;
    stopLocalLoops();
    showLobby();
  }
});

socket.on("app:error", msg => toast(msg));
socket.on("room:notice", d => toast(d.message));

socket.on("room:full", d => {
  if (!room) return;
  closeCandy();
  const i = GAME_INFO[d.game];
  openModal("full", `<div class="m-emoji">🎉</div><h3>All players have joined!</h3><p>${d.size} of ${d.size} players are in for ${i.name} (${sizeLabel(d.game, d.size)}). Are you ready to play?</p><div class="m-names">${room.players.map(p => `<span>${escapeHtml(p.name)}</span>`).join("")}</div><div class="m-actions"><button class="green" onclick="readyNow()">Yes, I'm ready</button><button class="ghost" onclick="closeModal()">Wait a moment</button></div>`);
});
socket.on("game:ended", d => {
  closeCandy();
  openModal("ended", `<div class="m-emoji">🏁</div><h3>Match ended</h3><p>${escapeHtml((d && d.message) || "The match ended.")}</p><div class="m-actions"><button onclick="closeModal()">Back to lobby</button></div>`);
});
socket.on("game:invite-cancelled", d => { if (modalKey === "invite") closeModal(); toast((d && d.message) || "The start was cancelled."); });

// late joiners
socket.on("game:nudged", d => showNudge(d.by));
socket.on("join:waiting", lateWaiting);
socket.on("join:approved", lateApproved);
socket.on("join:denied", d => { if (modalKey === "late") closeModal(); toast((d && d.message) || "You could not join."); });
socket.on("join:request", d => { toast(d.name + " wants to join the match."); });

window.addEventListener("keydown", e => { if (e.key === "Escape" && modalKey && !["invite", "full", "late"].includes(modalKey)) closeModal(); });
