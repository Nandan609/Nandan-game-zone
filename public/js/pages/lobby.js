// Lobby: seats, ready check, start (host can start with fewer players), change game, late-join approval.
function showLobby() {
  if (homeView) return chatUI();
  $("connect").classList.add("hidden");
  $("game").classList.add("hidden");
  $("lobby").classList.remove("hidden");
  $("leaveBtn").hidden = false; $("roomChipCode").textContent = room ? room.code : ""; $("roomChip").classList.remove("hidden");
  document.body.dataset.screen = "lobby"; chatUI();
  renderLobby();
}

function renderLobby() {
  if (!room || !room.target) return;
  if (!room.target.game) return renderLobbyNoGame();
  const t = room.target, i = GAME_INFO[t.game], n = room.players.length, full = n >= t.size, isHost = room.hostId === myId;
  const me = room.players.find(p => p.id === myId), canStart = n >= room.minStart;
  $("roomCodeLabel").textContent = room.code;
  $("lobbyGame").innerHTML = `<div class="gc-art" style="--g1:${i.g1};--g2:${i.g2}">${i.emoji}</div><div style="flex:1;min-width:0"><h3>${i.name}</h3><p>${sizeLabel(t.game, t.size)} · up to ${t.size} players · Private room</p></div>${isHost ? '<button class="secondary change-btn" onclick="openChangeGame()">⇄ Change game</button>' : ""}`;
  const avc = ["#5b7cff", "#e0475b", "#12a36b", "#f59e0b", "#8a5cff", "#0ea5a4"];
  let h = "";
  for (let k = 0; k < t.size; k++) {
    const p = room.players[k];
    h += p
      ? `<div class="seat">${avatarHtml(p, k)}<span class="p-name${ncl(p)}">${escapeHtml(p.name)}${p.id === myId ? " (you)" : ""}</span>${p.connected === false ? '<span class="badge warn">Reconnecting</span>' : ""}<span class="badge${p.id === room.hostId ? " host" : ""}">${p.id === room.hostId ? "👑 Host" : p.ready ? "✓ Ready" : "Not ready"}</span>${p.muted ? '<span class="badge warn">muted</span>' : ""}${seatActions(p)}</div>`
      : `<div class="seat empty"><span class="avatar ghostav">?</span><span class="p-name">${k < room.minStart ? "Waiting for player" : "Open seat (optional)"}<span class="dots-anim"></span></span></div>`;
  }
  $("seats").innerHTML = h;
  renderLobbyExtras();
  $("seatBar").style.width = (n / t.size * 100) + "%";
  $("seatText").textContent = n + " / " + t.size + " joined";
  const needMin = room.minStart - n, more = t.size - n;
  $("hostHint").textContent = !canStart
    ? "Waiting for " + needMin + " more player" + (needMin > 1 ? "s" : "") + " to start. Share the room code " + room.code + "."
    : full
      ? (isHost ? "Everyone is here. Press Start when you are ready." : "Everyone is here. Waiting for the host to start.")
      : (isHost
          ? n + " players are in. You can start now, or wait for " + more + " more. Players who join later need your approval."
          : "Waiting for the host to start (" + more + " seat" + (more > 1 ? "s" : "") + " still open).");
  $("readyRow").innerHTML = canStart && room.phase === "lobby" ? `<button class="${me && me.ready ? "green" : "secondary"}" onclick="toggleReady()">${me && me.ready ? "✓ Ready · tap to undo" : "I'm ready"}</button>` : "";
  $("waitCard").classList.toggle("hidden", full);
  candyPromo();
  updateStartButton();
}

function seatRow(p, k) {
  return `<div class="seat">${avatarHtml(p, k)}<span class="p-name${ncl(p)}">${escapeHtml(p.name)}${p.id === myId ? " (you)" : ""}${lvlChip(p)}</span>${p.connected === false ? '<span class="badge warn">Reconnecting</span>' : ""}<span class="badge${p.id === room.hostId ? " host" : ""}">${p.id === room.hostId ? "👑 Host" : "Joined"}</span>${p.muted ? '<span class="badge warn">muted</span>' : ""}${seatActions(p)}</div>`;
}
// No game yet: the host sees the game picker, everybody else sees who is here.
function renderLobbyNoGame() {
  const isHost = room.hostId === myId, n = room.players.length, t = room.target;
  $("roomCodeLabel").textContent = room.code;
  $("lobbyGame").innerHTML = isHost
    ? `<div class="choose-box"><div class="cg-head"><span class="cg-ic">🎮</span><div><h3>Choose a game</h3><p>Pick what the room will play. Friends can keep joining while you decide.</p></div></div><div class="cg-grid">${Object.entries(GAME_INFO).map(([g, x]) => `<button class="cg-card" style="--g1:${x.g1};--g2:${x.g2}" onclick="chooseGame('${g}')"><span class="e">${x.emoji}</span><b>${x.short}</b><small>${playersLabel(x)}</small></button>`).join("")}</div></div>`
    : `<div class="choose-wait"><span class="emo spin-slow">🎮</span><div><h3>The host is choosing a game…</h3><p>It will show up here as soon as they pick one.</p></div></div>`;
  $("seats").innerHTML = room.players.map(seatRow).join("") + `<div class="seat empty"><span class="avatar ghostav">?</span><span class="p-name">Waiting for friends<span class="dots-anim"></span></span></div>`;
  renderLobbyExtras();
  $("seatBar").style.width = (n / t.size * 100) + "%";
  $("seatText").textContent = n + " joined";
  $("hostHint").textContent = isHost ? (n < 2 ? "Share the room code " + room.code + " with friends, then choose a game." : "Everyone here? Choose a game to continue.") : "Waiting for the host to choose a game. Room code " + room.code + ".";
  $("readyRow").innerHTML = "";
  $("waitCard").classList.remove("hidden");
  candyPromo();
  updateStartButton();
  if (isHost && pendingPick && !modalKey) { const g = pendingPick; pendingPick = null; chooseGame(g); }
}
const lvlChip = p => p.lvl > 1 ? `<small class="lvl-chip">Lv ${p.lvl}</small>` : "";
function chooseGame(g) {
  if (!room || room.hostId !== myId) return;
  changeSel.game = g;
  const ok = GAME_INFO[g].sizes.filter(s => s >= room.players.length);
  changeSel.size = ok.length ? ok[ok.length - 1] : GAME_INFO[g].sizes[GAME_INFO[g].sizes.length - 1];
  renderChangeGame();
}

function updateStartButton() {
  if (!room || !room.target) return;
  if (!room.target.game) {
    const btn = $("startGameBtn"), isHost = room.hostId === myId;
    $("selectedGameText").textContent = "No game chosen yet";
    btn.className = "green"; btn.dataset.act = isHost ? "choose" : ""; btn.disabled = !isHost;
    btn.textContent = isHost ? "🎮 Choose a game" : "Waiting for host…";
    $("startHint").textContent = isHost ? "Pick a game to continue." : "The host is picking.";
    return;
  }
  const t = room.target, n = room.players.length, isHost = room.hostId === myId, btn = $("startGameBtn"), hint = $("startHint");
  const canStart = n >= room.minStart;
  $("selectedGameText").textContent = GAME_INFO[t.game].name + " · " + n + "/" + t.size + " players";
  if (room.phase === "invite" && room.invite) {
    const acc = room.invite.accepted.length, mine = room.invite.accepted.includes(myId);
    if (isHost) { btn.textContent = "Cancel"; btn.className = "red"; btn.disabled = false; btn.dataset.act = "cancel"; hint.textContent = "Waiting for players to join (" + acc + "/" + n + ")…"; }
    else if (!mine) { btn.textContent = "Join game"; btn.className = "green"; btn.disabled = false; btn.dataset.act = "join"; hint.textContent = "The host started the game."; }
    else { btn.textContent = "Joined ✓"; btn.className = "green"; btn.disabled = true; btn.dataset.act = ""; hint.textContent = "Waiting for others (" + acc + "/" + n + ")…"; }
    return;
  }
  btn.className = "green"; btn.textContent = n < t.size && canStart ? "Start with " + n : "Start game"; btn.dataset.act = "start"; btn.disabled = !(isHost && canStart);
  hint.textContent = !canStart ? "Need " + (room.minStart - n) + " more player" + (room.minStart - n > 1 ? "s" : "") + "." : isHost ? (n < t.size ? "You can start now." : "Everyone is here. Press Start.") : "Waiting for the host to start.";
}
function lobbyAction() {
  const a = $("startGameBtn").dataset.act;
  if (a === "choose") openChangeGame();
  else if (a === "start") socket.emit("game:start");
  else if (a === "join") socket.emit("game:join");
  else if (a === "cancel") socket.emit("game:cancel-start");
}
function toggleReady() { const me = room && room.players.find(p => p.id === myId); socket.emit("room:ready", !(me && me.ready)); }
function readyNow() { socket.emit("room:ready", true); closeModal(); }
function joinGameNow() { socket.emit("game:join"); closeModal(); }
function declineGame() { socket.emit("game:decline"); closeModal(); }

function syncInvite() {
  const need = room && room.phase === "invite" && room.invite && room.hostId !== myId && !room.invite.accepted.includes(myId);
  if (need) {
    if (modalKey !== "invite") {
      closeCandy();
      const host = room.players.find(p => p.id === room.hostId), i = GAME_INFO[room.target.game];
      openModal("invite", `<div class="m-emoji">${i.emoji}</div><h3>${escapeHtml(host ? host.name : "The host")} started ${i.name}!</h3><p>${room.players.length} player${room.players.length > 1 ? "s are" : " is"} in. Do you want to join the game?</p><div class="m-actions"><button class="green" onclick="joinGameNow()">Join game</button><button class="ghost" onclick="declineGame()">Not yet</button></div>`);
    }
  } else if (modalKey === "invite") closeModal();
}

function backToLobby() {
  if (!room || !room.game) return;
  const multi = room.players.length >= 3, host = room.hostId === myId;
  if (multi && !host) {
    openModal("back", `<div class="m-emoji">🚪</div><h3>Leave the match?</h3><p>The others will keep playing without you.</p><div class="m-actions"><button class="red" onclick="closeModal();leaveRoom()">Yes, leave</button><button class="ghost" onclick="closeModal()">Keep playing</button></div>`);
    return;
  }
  openModal("back", `<div class="m-emoji">🚪</div><h3>${multi ? "End the match for everyone?" : "Go back to the lobby?"}</h3><p>${multi ? "As host you can end it for all players. Players can also leave on their own and the rest keep playing." : "This ends the match for both players."}</p><div class="m-actions"><button class="red" onclick="confirmBackToLobby()">Yes, end the match</button><button class="ghost" onclick="closeModal()">Keep playing</button></div>`);
}
function confirmBackToLobby() { closeModal(); socket.emit("game:back-to-lobby"); }

// ---- host: change the game without leaving the room ----
const changeSel = { game: null, size: null };
function openChangeGame() {
  if (!room || room.hostId !== myId) return;
  if (!room.target.game) { chooseGame("cricket"); return; }
  changeSel.game = room.target.game; changeSel.size = room.target.size;
  renderChangeGame();
}
function renderChangeGame() {
  const i = GAME_INFO[changeSel.game], n = room.players.length;
  const sizes = i.sizes.filter(s => s >= n);
  if (!sizes.includes(changeSel.size)) changeSel.size = sizes[0];
  const sel = { game: changeSel.game, size: changeSel.size };
  const fixed = i.sizes.length ? i : i;
  const blocked = sizes.length === 0;
  const first = !room.target.game;
  openModal("change", `<div class="m-emoji">${first ? "🎮" : "⇄"}</div><h3>${first ? "Choose a game" : "Change game"}</h3><p>${room.game ? "The current match will end. " : ""}Everyone stays in this room. ${n} player${n > 1 ? "s are" : " is"} here now.</p>
    <div class="m-label">Game</div><div class="pick-row">${Object.entries(GAME_INFO).map(([g, x]) => `<button class="pick${g === changeSel.game ? " on" : ""}" ${Math.max(...x.sizes) < n ? "disabled" : ""} onclick="changePickGame('${g}')"><span class="e">${x.emoji}</span>${x.short}</button>`).join("")}</div>
    <div class="m-label">Players (maximum)</div><div class="pick-row">${i.sizes.map(s => `<button class="pick${s === changeSel.size ? " on" : ""}" ${s < n ? "disabled" : ""} onclick="changePickSize(${s})"><b style="font:800 20px var(--disp)">${s}</b><small>${i.mode ? i.mode[s] : "players"}</small></button>`).join("")}</div>
    <div class="m-actions"><button class="green" ${blocked ? "disabled" : ""} onclick="confirmChangeGame()">${first ? "Play" : "Switch to"} ${i.short} · up to ${changeSel.size}</button><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
}
function changePickGame(g) { changeSel.game = g; const n = room.players.length; const ok = GAME_INFO[g].sizes.filter(s => s >= n); changeSel.size = ok.includes(changeSel.size) ? changeSel.size : ok[ok.length - 1]; renderChangeGame(); }
function changePickSize(s) { changeSel.size = s; renderChangeGame(); }
function confirmChangeGame() {
  closeModal();
  socket.emit("room:change-game", { game: changeSel.game, size: changeSel.size });
}

// ---- host: approve players who join after the match started ----
function renderJoinRequests() {
  const box = $("reqStack"); if (!box) return;
  const waiting = room && room.hostId === myId ? (room.pending || []).filter(p => p.status === "waiting") : [];
  const approved = room && room.hostId === myId ? (room.pending || []).filter(p => p.status === "approved") : [];
  box.innerHTML = waiting.map(p => `<div class="req-card"><div class="req-ic">🙋</div><div class="req-body"><b>${escapeHtml(p.name)}</b> wants to join the match<small>Allow them to jump into the running game?</small></div><div class="req-act"><button class="green" onclick="decideJoin('${p.id}',true)">Allow</button><button class="ghost" onclick="decideJoin('${p.id}',false)">Deny</button></div></div>`).join("")
    + approved.map(p => `<div class="req-card ok"><div class="req-ic">✅</div><div class="req-body"><b>${escapeHtml(p.name)}</b> was allowed<small>Waiting for them to press Join game…</small></div></div>`).join("");
  box.hidden = !box.innerHTML;
}
function decideJoin(id, allow) { socket.emit("join:decide", { id, allow }); }

// ---- late joiner (not yet in the room) ----
function lateWaiting(d) {
  openModal("late", `<div class="m-emoji spin-slow">⏳</div><h3>Waiting for approval</h3><p>The match in room <b>${d.code}</b> already started. Asking ${escapeHtml(d.hostName)} to let you in…</p><div class="m-actions"><button class="ghost" onclick="lateCancel()">Cancel</button></div>`);
}
function lateApproved(d) {
  openModal("late", `<div class="m-emoji">🎉</div><h3>The host let you in!</h3><p>${escapeHtml(d.name)} is running. Press Join game to jump in.</p><div class="m-actions"><button class="green" onclick="lateEnter()">Join game</button><button class="ghost" onclick="lateCancel()">Not now</button></div>`);
}
function lateEnter() { socket.emit("join:enter"); }
function lateCancel() { socket.emit("join:cancel"); closeModal(); }
