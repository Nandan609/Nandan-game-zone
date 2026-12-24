// Name-only accounts, saved on this device. MUST load before every other script.
// The logged-in player's data lives in the usual gameZone* keys; logging out packs it away under their name.
const Auth = (() => {
  const ACCOUNTS = "gameZoneAccounts", SESSION = "gameZoneSession";
  // settings that belong to the device, not to a player
  const DEVICE = /^(gameZone(Accounts|Session|Theme|Lang|Muted|Vol|Music|Haptics|Calm|Lite|CarLite|Season|RoomCode)$|gameZoneA11y)/;
  const playerKeys = () => Object.keys(localStorage).filter(k => /^(gameZone|gz)/.test(k) && !DEVICE.test(k));
  const load = () => { try { return JSON.parse(localStorage.getItem(ACCOUNTS)) || {}; } catch (e) { return {}; } };
  const save = a => localStorage.setItem(ACCOUNTS, JSON.stringify(a));
  const clean = n => String(n || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18).trim();
  const idOf = n => "u:" + n.toLowerCase();
  const current = () => load()[localStorage.getItem(SESSION)] || null;
  const wipe = () => playerKeys().forEach(k => localStorage.removeItem(k));

  function register(raw) {
    const name = clean(raw), all = load(), id = idOf(name);
    if (!name) return "Enter a name.";
    if (all[id]) return "“" + all[id].name + "” is already registered here. Use Log in.";
    if (Object.keys(all).length) wipe();   // the very first account keeps the progress already on this device
    all[id] = { name, data: {} }; save(all);
    localStorage.setItem("gameZonePlayerName", name); localStorage.setItem(SESSION, id);
    return "";
  }
  function login(raw) {
    const name = clean(raw), id = idOf(name), acc = load()[id];
    if (!name) return "Enter your name.";
    if (!acc) return "No player called “" + name + "” on this device. Choose New player to register.";
    wipe();
    Object.entries(acc.data).forEach(([k, v]) => localStorage.setItem(k, v));
    localStorage.setItem("gameZonePlayerName", acc.name); localStorage.setItem(SESSION, id);
    return "";
  }
  // stop this page writing old in-memory data over another player's, then reload
  function restart(url) {
    Storage.prototype.setItem = () => {};
    url ? location.replace(url) : location.reload();
  }
  function logout() {
    const all = load(), id = localStorage.getItem(SESSION);
    if (all[id]) { all[id].data = Object.fromEntries(playerKeys().map(k => [k, localStorage.getItem(k)])); save(all); }
    wipe(); localStorage.removeItem(SESSION); sessionStorage.removeItem("gameZoneRoomCode");
    restart();
  }

  function showGate() {
    const invite = new URLSearchParams(location.search).get("room");
    if (invite) sessionStorage.setItem("gzInvite", invite.replace(/[^a-z0-9]/gi, "").slice(0, 6));
    document.documentElement.classList.add("logged-out");
    document.documentElement.classList.remove("restoring");
    sessionStorage.removeItem("gameZoneRoomCode");
    let mode = Object.keys(load()).length ? "login" : "register";
    const gate = document.createElement("div"); gate.className = "auth";
    gate.innerHTML = `<form class="auth-card" novalidate>
      <div class="auth-logo" aria-hidden="true">N</div><h1>Nandan Game Zone</h1><p class="auth-sub"></p>
      <div class="auth-tabs"><button type="button" data-m="login">Log in</button><button type="button" data-m="register">New player</button></div>
      <label for="authName">Your name</label>
      <input id="authName" maxlength="18" autocomplete="nickname" enterkeyhint="go">
      <p class="auth-error" role="alert"></p>
      <button type="submit" class="auth-go"></button>
      <p class="auth-note">No password needed. Your progress is saved on this device under your name, so anyone using this device can open it by typing that name.</p></form>`;
    document.body.appendChild(gate);
    const q = s => gate.querySelector(s), input = q("#authName");
    const paint = () => {
      gate.querySelectorAll("[data-m]").forEach(b => { b.classList.toggle("on", b.dataset.m === mode); b.setAttribute("aria-pressed", b.dataset.m === mode); });
      q(".auth-sub").textContent = mode === "login" ? "Welcome back. Enter the name you registered." : "Pick a name to start your own profile.";
      q(".auth-go").textContent = mode === "login" ? "Log in" : "Register and play";
      q(".auth-error").textContent = "";
    };
    gate.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; paint(); input.focus(); });
    q("form").onsubmit = e => {
      e.preventDefault();
      const error = mode === "login" ? login(input.value) : register(input.value);
      if (error) { q(".auth-error").textContent = error; return; }
      const code = sessionStorage.getItem("gzInvite"); sessionStorage.removeItem("gzInvite");
      restart(code ? "/?room=" + code : "");
    };
    if (mode === "register") input.value = localStorage.getItem("gameZonePlayerName") || "";
    paint();
  }

  const me = current();
  if (me) {
    localStorage.setItem("gameZonePlayerName", me.name);
    document.getElementById("playerName").value = me.name;
    document.getElementById("signedName").textContent = me.name;
  } else showGate();
  // logged in or out in another tab: follow it
  addEventListener("storage", e => { if (e.key === SESSION) restart(); });

  return { current, logout };
})();

function askLogout() {
  openModal("logout", `<h3>Log out?</h3><p>Your profile and progress stay saved on this device. Log in with the same name to get them back.</p><div class="m-actions"><button class="red" onclick="doLogout()">Log out</button><button class="ghost" onclick="closeModal()">Stay logged in</button></div>`);
}
function doLogout() {
  if (typeof room !== "undefined" && room) { socket.emit("room:leave"); room = null; }
  setTimeout(Auth.logout, 150);   // give the "leave room" message time to go out
}
