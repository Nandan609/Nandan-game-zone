// Home page: hero (create / join), Candy Crush card, animated playground, gallery.
let homeView = false;

function leaveHomeView() {
  homeView = false;
  if ($("resumeBar")) { $("resumeBar").classList.add("hidden"); $("joinForm").classList.remove("hidden"); }
}
// The brand logo goes home without leaving the room ("Back to my room" button appears).
function goHome(e) {
  if (e) e.preventDefault();
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  if (room) {
    homeView = true;
    $("connect").classList.remove("hidden");
    $("lobby").classList.add("hidden");
    $("game").classList.add("hidden");
    $("resumeBar").classList.remove("hidden");
    $("joinForm").classList.add("hidden");
    $("resumeCode").textContent = room.code;
    document.body.dataset.screen = "home";
    chatUI();
  } else showConnect();
  window.scrollTo({ top: 0, behavior: "smooth" });
  return false;
}
function resumeRoom() {
  leaveHomeView();
  if (room?.game) renderGame(); else showLobby();
  window.scrollTo({ top: 0 });
}

function showConnect() {
  leaveHomeView(); document.body.dataset.screen = "home"; setTimeout(chatUI, 0);
  $("connect").classList.remove("hidden");
  $("lobby").classList.add("hidden");
  $("game").classList.add("hidden");
  $("leaveBtn").hidden = true; $("roomChip").classList.add("hidden");
  candyPromo();
}

function needName() {
  if (!$("playerName").value.trim()) {
    toast("Enter your name first."); $("playerName").focus();
    $("playerName").scrollIntoView({ block: "center", behavior: "smooth" });
    return false;
  }
  return true;
}

function joinRoom() {
  if (!socket.connected) return toast("Connecting to server. Try again.");
  if (!needName()) return;
  savePlayerName();
  socket.emit("room:join", { name: playerName(), code: $("roomCode").value, playerId: myId, ...playerProfile() });
}

// ---- create a room ----
const createSel = { game: "cricket", size: 4 };
function openCreate() {
  if (!socket.connected) return toast("Connecting to server. Try again.");
  if (!needName()) return;
  renderCreate();
}
function pickRows(sel, prefix) {
  const i = GAME_INFO[sel.game];
  if (!i.sizes.includes(sel.size)) sel.size = i.sizes[i.sizes.length - 1];
  return `<div class="m-label">Game</div><div class="pick-row">${Object.entries(GAME_INFO).map(([g, x]) => `<button class="pick${g === sel.game ? " on" : ""}" onclick="${prefix}PickGame('${g}')"><span class="e">${x.emoji}</span>${x.short}</button>`).join("")}</div>
    <div class="m-label">Players (maximum)</div><div class="pick-row">${i.sizes.map(n => `<button class="pick${n === sel.size ? " on" : ""}" onclick="${prefix}PickSize(${n})"><b style="font:800 20px var(--disp)">${n}</b><small>${i.mode ? i.mode[n] : "players"}</small></button>`).join("")}</div>`;
}
function renderCreate() {
  const i = GAME_INFO[createSel.game];
  const min = (createSel.game === "car" || createSel.game === "space") ? 1 : 2;
  openModal("create", `<div class="m-emoji">🎮</div><h3>Create a room</h3><p>Pick a game and the maximum number of players. ${min === 1 ? "Racing and Space Shooter can be played solo or with friends." : "You can start when at least two players are in."} You can change the game later.</p>
    ${pickRows(createSel, "create")}
    <div class="m-actions"><button class="green" onclick="createRoom()">Create ${i.short} room · up to ${createSel.size}</button><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
}
function createPickGame(g) { createSel.game = g; renderCreate(); }
function createPickSize(n) { createSel.size = n; renderCreate(); }
function createRoom() {
  closeModal(); savePlayerName();
  socket.emit("room:create", { name: playerName(), playerId: myId, game: createSel.game, size: createSel.size, ...playerProfile() });
}

function leaveRoom() {
  socket.emit("room:leave");
  closeModal(); closeCandy(); renderJoinRequests();
  leaveHomeView(); document.body.dataset.screen = "home"; setTimeout(chatUI, 0);
  localStorage.removeItem("gameZoneRoomCode");
  room = null; currentGame = null; renderedGame = null;
  stopLocalLoops();
  $("connect").classList.remove("hidden");
  $("lobby").classList.add("hidden");
  $("game").classList.add("hidden");
  $("leaveBtn").hidden = true; $("roomChip").classList.add("hidden");
  $("playerName").value = localStorage.getItem("gameZonePlayerName") || ""; $("roomCode").value = "";
}

function shareRoom() {
  if (!room) return;
  const inviteUrl = new URL(location.href);
  inviteUrl.searchParams.set("room", room.code);
  const text = "Join my Nandan Game Zone room with code " + room.code;
  if (navigator.share) navigator.share({ title: "Nandan Game Zone", text, url: inviteUrl.href }).catch(() => {});
  else navigator.clipboard?.writeText(inviteUrl.href).then(() => toast("Invite link copied!")).catch(() => copyRoomCode());
}
function copyRoomCode() {
  if (!room) return;
  navigator.clipboard?.writeText(room.code).then(() => toast("Room code copied!")).catch(() => toast("Room code: " + room.code));
}
