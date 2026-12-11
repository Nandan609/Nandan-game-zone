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
  socket.emit("room:join", { name: playerName(), code: $("roomCode").value, playerId: myId, ...profilePayload() });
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
  const min = 2;
  openModal("create", `<div class="m-emoji">🎮</div><h3>Create a room</h3><p>Pick a game and the maximum number of players. As host you can start as soon as ${min} players are in, and you can change the game later.</p>
    ${pickRows(createSel, "create")}
    <div class="m-actions"><button class="green" onclick="createRoom()">Create ${i.short} room · up to ${createSel.size}</button><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
}
function createPickGame(g) { createSel.game = g; renderCreate(); }
function createPickSize(n) { createSel.size = n; renderCreate(); }
function createRoom() {
  closeModal(); savePlayerName();
  socket.emit("room:create", { name: playerName(), playerId: myId, game: createSel.game, size: createSel.size, ...profilePayload() });
}

function leaveRoom() {
  socket.emit("room:leave");
  closeModal(); closeCandy(); renderJoinRequests();
  leaveHomeView(); document.body.dataset.screen = "home"; setTimeout(chatUI, 0);
  sessionStorage.removeItem("gameZoneRoomCode");
  document.documentElement.classList.remove("restoring");
  localStorage.removeItem("gameZonePlayerName");
  room = null; currentGame = null; renderedGame = null;
  stopLocalLoops();
  $("connect").classList.remove("hidden");
  $("lobby").classList.add("hidden");
  $("game").classList.add("hidden");
  $("leaveBtn").hidden = true; $("roomChip").classList.add("hidden");
  $("playerName").value = ""; $("roomCode").value = "";
}

function shareRoom() {
  if (!room) return;
  const text = "Join my Nandan Game Zone room with code " + room.code;
  if (navigator.share) navigator.share({ title: "Nandan Game Zone", text, url: location.href }).catch(() => {});
  else copyRoomCode();
}
function copyRoomCode() {
  if (!room) return;
  navigator.clipboard?.writeText(room.code).then(() => toast("Room code copied!")).catch(() => toast("Room code: " + room.code));
}

// ---- Game library (home page): one cover card per game, built from GAME_INFO ----
const LIB_TAGS = {
  cricket: ["3D stadium", "Teams"],
  ludo: ["Classic", "Vs bots"],
  car: ["Solo or race", "Fast"],
  space: ["Co-op", "Solo OK"],
  tic: ["Quick", "Vs bot"],
  uno: ["Cards", "Vs bots"],
  rps: ["10 seconds", "Vs bot"]
};
function playersLabel(i) { const a = Math.min(...i.sizes), b = Math.max(...i.sizes); return a === b ? a + " players" : a + "–" + b + " players"; }
function renderLibrary() {
  const box = $("gameLibrary"); if (!box) return;
  box.innerHTML = Object.entries(GAME_INFO).map(([g, i], k) =>
    `<div class="lib-card${""}" data-game="${g}" role="button" tabindex="0" style="--g1:${i.g1};--g2:${i.g2}" onclick="quickCreate('${g}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();quickCreate('${g}')}" aria-label="Create a ${i.name} room">
      <span class="lib-go">PLAY ▶</span>
      <div class="lib-art"><span class="lib-emoji" aria-hidden="true">${i.emoji}</span></div>
      <div class="lib-body"><h3>${i.name}</h3><p>${i.desc}</p><div class="lib-tags"><i>👥 ${playersLabel(i)}</i>${(LIB_TAGS[g] || []).map(t => `<i>${t}</i>`).join("")}</div></div>
    </div>`).join("") + candyLibCard();
}
// Candy Crush is a solo overlay (not a room game), so it gets its own card at the end of the library.
function candyLibCard() {
  return `<div class="lib-card" data-game="candy" role="button" tabindex="0" style="--g1:#ff4fa3;--g2:#8a5cff" onclick="openCandy()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openCandy()}" aria-label="Play Candy Crush">
      <span class="lib-go">PLAY ▶</span>
      <div class="lib-art"><span class="lib-emoji" aria-hidden="true">🍬</span></div>
      <div class="lib-body"><h3>Candy Crush</h3><p>60 levels of match-3 puzzles. Play solo, no room needed.</p><div class="lib-tags"><i>👤 1 player</i><i>60 levels</i><i>Puzzle</i></div></div>
    </div>`;
}
// Tapping a game card opens the create-room dialog with that game already selected.
function quickCreate(g) { createSel.game = g; openCreate(); }
renderLibrary();
