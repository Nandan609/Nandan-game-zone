// Name-only accounts, shared between devices through the server. MUST load before every other script.
// Names are case sensitive. The logged-in player's data lives in the usual gameZone* keys and is synced to the server.
const Auth = (() => {
  const ACCOUNTS = "gameZoneAccounts", SESSION = "gameZoneSession";
  // settings that belong to the device, not to a player
  const DEVICE = /^(gameZone(Accounts|Session|Theme|Lang|Muted|Vol|Music|Haptics|Calm|Lite|CarLite|Season|RoomCode)$|gameZoneA11y)/;
  const playerKeys = () => Object.keys(localStorage).filter(k => /^(gameZone|gz)/.test(k) && !DEVICE.test(k));
  // the room seat id stays on each device, so two devices with one name do not take each other's seat
  const snapshot = () => Object.fromEntries(playerKeys().filter(k => k !== "gameZonePlayerId").sort().map(k => [k, localStorage.getItem(k)]));
  const load = () => { try { return JSON.parse(localStorage.getItem(ACCOUNTS)) || {}; } catch (e) { return {}; } };
  const save = a => localStorage.setItem(ACCOUNTS, JSON.stringify(a));
  const clean = n => String(n || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18).trim();
  const findLocal = name => Object.entries(load()).find(([, a]) => a.name === name);   // exact, capitals included
  const current = () => load()[localStorage.getItem(SESSION)] || null;
  const wipe = () => playerKeys().forEach(k => localStorage.removeItem(k));
  const OFFLINE = "Cannot reach the server. Check your internet and try again.";

  async function api(route, body) {
    const text = JSON.stringify(body), stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch("/api/account/" + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: text, signal: stop.signal, keepalive: new Blob([text]).size < 60000 });
      return { status: r.status, out: await r.json() };
    } catch (e) { return { status: 0, out: {} }; }
    finally { clearTimeout(timer); }
  }
  function enter(id, name, data) {
    wipe();
    Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
    localStorage.setItem("gameZonePlayerName", name); localStorage.setItem(SESSION, id);
  }
  function remember(id, entry) { const all = load(); all[id] = entry; save(all); }

  async function register(raw) {
    const name = clean(raw);
    if (!name) return "Enter a name.";
    if (findLocal(name)) return "“" + name + "” is already registered. Use Log in.";
    const first = !Object.keys(load()).length;   // the very first account keeps the progress already on this device
    const data = first ? snapshot() : {};
    data.gameZonePlayerName = name;
    const { status, out } = await api("register", { name, data });
    if (status === 409) return "That name is taken. Pick another one, or use Log in if it is yours.";
    if (status !== 200) return OFFLINE;
    const id = "u:" + name;
    remember(id, { name, data: {}, rev: out.rev });
    if (!first) wipe();
    localStorage.setItem("gameZonePlayerName", name); localStorage.setItem(SESSION, id);
    return "";
  }
  async function login(raw) {
    const name = clean(raw);
    if (!name) return "Enter your name.";
    const { status, out } = await api("login", { name });
    const local = findLocal(name), id = local ? local[0] : "u:" + name;
    if (status === 200) {
      // keep a copy if this device had different progress under the same name
      if (local && Object.keys(local[1].data).length) localStorage.setItem("ngzBackup:" + name, JSON.stringify(local[1].data));
      remember(id, { name: out.name, data: {}, rev: out.rev });
      enter(id, out.name, out.data);
      return "";
    }
    // saved on this device only (made before this update, or the server is unreachable)
    if (local) { enter(id, name, local[1].data); return ""; }
    if (status === 404) return "Account not found. Type the name exactly as you registered it, with the same capital and small letters.";
    return OFFLINE;
  }

  const idle = () => (typeof room === "undefined" || !room) && document.body.dataset.screen === "home" &&
    !(typeof modalKey !== "undefined" && modalKey) && !document.body.classList.contains("candy-open") &&
    !document.querySelector(".solo:not(.hidden), .tfi");
  let busy = null, stopped = false;
  // send this device's progress, or take the newer progress saved by another device
  function sync(canReload) {
    if (busy) return busy;
    const id = localStorage.getItem(SESSION), me = current();
    if (!me || stopped) return Promise.resolve();
    busy = (async () => {
      const data = snapshot();
      const { status, out } = await api("sync", { name: me.name, data, rev: me.rev || 0 });
      if (status !== 200 || localStorage.getItem(SESSION) !== id) return;
      if (!out.newer) return remember(id, { ...load()[id], rev: out.rev });
      if (!canReload || !idle()) return;   // never interrupt a game; try again later
      localStorage.setItem("ngzBackup:" + me.name, JSON.stringify(data));
      const seat = localStorage.getItem("gameZonePlayerId");
      remember(id, { ...load()[id], rev: out.rev });
      enter(id, me.name, out.data);
      if (seat) localStorage.setItem("gameZonePlayerId", seat);
      restart();
    })().finally(() => { busy = null; });
    return busy;
  }
  // stop this page writing old in-memory data over another player's, then reload
  function restart(url) {
    stopped = true;
    Storage.prototype.setItem = () => {};
    url ? location.replace(url) : location.reload();
  }
  async function logout() {
    if (busy) await busy;
    await sync(false);
    stopped = true;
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
      <input id="authName" maxlength="18" autocomplete="nickname" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">
      <p class="auth-error" role="alert"></p>
      <button type="submit" class="auth-go"></button>
      <p class="auth-note">Capital and small letters matter. No password, so anyone who knows your exact name can open your account on any device.</p></form>`;
    document.body.appendChild(gate);
    const q = s => gate.querySelector(s), input = q("#authName");
    const paint = () => {
      gate.querySelectorAll("[data-m]").forEach(b => { b.classList.toggle("on", b.dataset.m === mode); b.setAttribute("aria-pressed", b.dataset.m === mode); });
      q(".auth-sub").textContent = mode === "login" ? "Welcome back. Enter your name exactly as you registered it." : "Pick a name to start your own profile.";
      q(".auth-go").textContent = mode === "login" ? "Log in" : "Register and play";
      q(".auth-error").textContent = "";
    };
    gate.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; paint(); input.focus(); });
    q("form").onsubmit = async e => {
      e.preventDefault();
      const go = q(".auth-go");
      if (go.disabled) return;
      go.disabled = true; q(".auth-error").textContent = "Please wait…";
      const error = mode === "login" ? await login(input.value) : await register(input.value);
      go.disabled = false;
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
    addEventListener("load", () => sync(true));
    setInterval(() => sync(false), 8000);
    addEventListener("visibilitychange", () => sync(!document.hidden));
    addEventListener("focus", () => sync(true));
  } else showGate();
  // logged in or out in another tab: follow it
  addEventListener("storage", e => { if (e.key === SESSION) restart(); });

  return { current, logout };
})();

function askLogout() {
  openModal("logout", `<h3>Log out?</h3><p>Your progress is saved to your account. Log in with exactly the same name, on any device, to get it back.</p><div class="m-actions"><button class="red" onclick="doLogout()">Log out</button><button class="ghost" onclick="closeModal()">Stay logged in</button></div>`);
}
function doLogout() {
  if (typeof room !== "undefined" && room) { socket.emit("room:leave"); room = null; }
  setTimeout(Auth.logout, 150);   // give the "leave room" message time to go out
}
