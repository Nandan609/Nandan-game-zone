// All Socket.IO events from the server that change what the page shows.
socket.on("connect", () => {
  const savedRoom = sessionStorage.getItem("gameZoneRoomCode");   // survives refresh, cleared when the tab closes
  const savedPlayer = localStorage.getItem("gameZonePlayerId");
  if (savedRoom && savedPlayer) socket.emit("room:resume", { roomCode: savedRoom, playerId: savedPlayer });
});

socket.on("room:resume-failed", () => {
  document.documentElement.classList.remove("restoring");
  sessionStorage.removeItem("gameZoneRoomCode");
  localStorage.removeItem("gameZonePlayerName");
  room = null;
  showConnect();
  toast("Your previous room is no longer available. Join or create a room.");
});

socket.on("room:joined", r => {
  syncClock(r);
  if (modalKey === "late") closeModal();
  document.documentElement.classList.remove("restoring");
  leaveHomeView();
  room = r; chatUI();
  myId = localStorage.getItem("gameZonePlayerId");
  sessionStorage.setItem("gameZoneRoomCode", r.code);
  const savedName = localStorage.getItem("gameZonePlayerName");
  if (savedName) $("playerName").value = savedName;
  renderJoinRequests();
  if (room.game) renderGame(); else showLobby();
});

socket.on("room:update", r => {
  // Updates already on their way when Leave was pressed must not pull us back in.
  if (!room || r.code !== room.code) return;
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

// "Everyone has joined" is shown once per full lobby, only to players who still need to confirm.
let lastFullKey = "";
socket.on("room:full", d => {
  if (!room) return;
  const key = room.code + ":" + d.game + ":" + d.size + ":" + room.players.map(p => p.id).sort().join(",");
  if (key === lastFullKey) return;
  lastFullKey = key;
  const me = room.players.find(p => p.id === myId), i = GAME_INFO[d.game];
  if (!me || me.ready || me.id === room.hostId) { toast("All " + d.size + " players are here. " + (room.hostId === myId ? "Press Start when you are ready." : "Waiting for the host to start.")); return; }
  if (modalKey) return;
  closeCandy();
  openModal("full", `<div class="m-emoji">🎉</div><h3>Everyone has joined</h3><p>${d.size} of ${d.size} players are in for ${i.name} (${sizeLabel(d.game, d.size)}). Tap Ready so the host can start.</p><div class="m-names">${room.players.map(p => `<span>${escapeHtml(p.name)}</span>`).join("")}</div><div class="m-actions"><button class="green" onclick="readyNow()">✓ I'm ready</button><button class="ghost" onclick="closeModal()">Not yet</button></div>`);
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

// ---- inactivity and closing the site ----
const IDLE_WARN = 4 * 60000;
let lastInput = Date.now(), lastPing = 0, idleWarned = false;
function markActive() {
  lastInput = Date.now(); idleWarned = false;
  if (room && lastInput - lastPing > 5000) { lastPing = lastInput; socket.emit("room:activity"); }
}
["pointerdown", "pointermove", "keydown", "touchstart", "wheel"].forEach(t => addEventListener(t, markActive, { passive: true, capture: true }));
setInterval(() => {
  if (room && !spectating && !idleWarned && Date.now() - lastInput > IDLE_WARN) { idleWarned = true; toast("Still there? Tap anywhere to stay in the room."); }
}, 5000);
socket.on("room:joined", markActive);
socket.on("room:idle", d => { leaveRoom(); toast(d.message); });
addEventListener("pagehide", () => { if (room) socket.emit("room:closing"); });
