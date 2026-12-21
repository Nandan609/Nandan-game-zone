// Engagement layer: intro splash, live zone stats, game of the day, seasonal themes.
// (Missions, spin wheel, season pass, leaderboards are added further down in this file.)

// ---------- device id (for leaderboards, no account needed) ----------
const deviceId = (() => { let d = localStorage.getItem("gameZoneDeviceId"); if (!d) { d = "d" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem("gameZoneDeviceId", d); } return d; })();

// ---------- game of the day ----------
const GOTD_LIST = ["cricket", "car", "ludo", "quiz", "space", "uno", "tic", "rps"];
function dayNumber(d = new Date()) { return Math.floor((d.getTime() + 5.5 * 3600e3) / 864e5); }
function gotdGame() { return GOTD_LIST[dayNumber() % GOTD_LIST.length]; }
const isGotd = g => g === gotdGame();

// ---------- seasonal themes ----------
const SEASONS = [
  { id: "christmas", name: "Christmas", emoji: "🎄", a: "#e11d48", b: "#16a34a", fall: ["❄️", "❄️", "🎄", "⭐"], m: 12, d1: 15, d2: 26, msg: "Merry Christmas! Santa hat is free for everyone." },
  { id: "newyear", name: "New Year", emoji: "🎆", a: "#f59e0b", b: "#8b5cf6", fall: ["✨", "🎆", "🎉", "⭐"], m: 12, d1: 27, m2: 1, d2: 3, msg: "Happy New Year! Fresh start, fresh high scores." },
  { id: "republic", name: "Republic Day", emoji: "🇮🇳", a: "#ff9933", b: "#138808", fall: ["🇮🇳", "✨", "🧡", "💚"], m: 1, d1: 22, d2: 26, msg: "Happy Republic Day! Jai Hind." },
  { id: "holi", name: "Holi", emoji: "🎨", a: "#ec4899", b: "#22d3ee", fall: ["🎨", "💜", "💛", "🩷"], m: 3, d1: 18, d2: 24, msg: "Happy Holi! Play with colours." },
  { id: "ipl", name: "IPL season", emoji: "🏏", a: "#2563eb", b: "#f59e0b", fall: ["🏏", "🏆", "🔥", "⭐"], m: 3, d1: 25, m2: 5, d2: 31, msg: "IPL season! Cricket is the game of the day more often." },
  { id: "independence", name: "Independence Day", emoji: "🇮🇳", a: "#ff9933", b: "#138808", fall: ["🇮🇳", "✨", "🕊️", "💚"], m: 8, d1: 12, d2: 15, msg: "Happy Independence Day! Jai Hind." },
  { id: "halloween", name: "Halloween", emoji: "🎃", a: "#f97316", b: "#7c3aed", fall: ["🎃", "👻", "🦇", "🕸️"], m: 10, d1: 25, d2: 31, msg: "Spooky season! Beware of the ghost cars." },
  { id: "diwali", name: "Diwali", emoji: "🪔", a: "#f59e0b", b: "#ef4444", fall: ["🪔", "✨", "🎆", "🧡"], yr: { 2026: [11, 3, 11, 10], 2027: [10, 26, 11, 2], 2028: [10, 14, 10, 21] }, msg: "Happy Diwali! Light up the leaderboard." }
];
function seasonNow(date = new Date()) {
  const y = date.getFullYear(), md = (date.getMonth() + 1) * 100 + date.getDate();
  for (const s of SEASONS) {
    let a, b;
    if (s.yr) { const r = s.yr[y]; if (!r) continue; a = r[0] * 100 + r[1]; b = r[2] * 100 + r[3]; }
    else { a = s.m * 100 + s.d1; b = (s.m2 || s.m) * 100 + s.d2; }
    if (a <= b ? (md >= a && md <= b) : (md >= a || md <= b)) return s;
  }
  return null;
}
const seasonOn = () => localStorage.getItem("gameZoneSeason") !== "0";
function applySeason() {
  const s = seasonOn() ? seasonNow() : null, b = document.body;
  b.dataset.season = s ? s.id : "";
  b.style.setProperty("--sa", s ? s.a : ""); b.style.setProperty("--sb", s ? s.b : "");
  let fx = document.getElementById("seasonFx");
  if (!s) { if (fx) fx.remove(); return; }
  if (!fx) { fx = document.createElement("div"); fx.id = "seasonFx"; fx.setAttribute("aria-hidden", "true"); document.body.appendChild(fx); }
  fx.innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 73) % 100}%;animation-delay:${-(i * 1.7) % 12}s;animation-duration:${9 + (i % 5) * 2}s;font-size:${14 + (i % 4) * 5}px">${s.fall[i % s.fall.length]}</i>`).join("");
}
const seasonFree = item => { const s = seasonOn() && seasonNow(); return !!(s && s.id === "christmas" && item === "santa"); };

// ---------- live strip (online now, trending, game of the day, player of the day) ----------
let zone = null;
function renderLive() {
  const el = document.getElementById("liveStrip"); if (!el) return;
  const g = GAME_INFO[gotdGame()], s = seasonOn() ? seasonNow() : null, t = zone && zone.trending && GAME_INFO[zone.trending];
  const chips = [];
  chips.push(`<span class="lv-chip live"><i class="lv-dot"></i><b>${zone ? Math.max(1, zone.online) : "…"}</b> ${tt("live_online")}${zone && zone.inRooms ? ` · ${zone.inRooms} ${tt("live_playing")}` : ""}</span>`);
  chips.push(`<button class="lv-chip gotd" onclick="quickCreate('${gotdGame()}')" title="Double gems on this game all day"><span>⭐</span> ${tt("live_gotd")}: <b>${g.emoji} ${g.short}</b> <em>${tt("live_gems2x")}</em></button>`);
  if (t && zone.trending !== gotdGame()) chips.push(`<button class="lv-chip hot" onclick="quickCreate('${zone.trending}')"><span>🔥</span> ${tt("live_trending")}: <b>${t.emoji} ${t.short}</b></button>`);
  if (zone && zone.pod) chips.push(`<button class="lv-chip pod" onclick="openLeaderboard('day')"><span>👑</span> ${tt("live_pod")}: <b>${escapeHtml(zone.pod.avatar + " " + zone.pod.name)}</b> <em>${zone.pod.gems} 💎</em></button>`);
  if (s) chips.push(`<span class="lv-chip season"><span>${s.emoji}</span> ${escapeHtml(s.msg)}</span>`);
  el.innerHTML = chips.join("");
}
function decorateLibrary() {
  document.querySelectorAll("#gameLibrary .lib-card .lib-badge").forEach(b => b.remove());
  const add = (g, cls, txt) => { const c = document.querySelector(`#gameLibrary .lib-card[data-game="${g}"]`); if (c) c.insertAdjacentHTML("afterbegin", `<span class="lib-badge ${cls}">${txt}</span>`); };
  if (zone && zone.trending) add(zone.trending, "hot", "🔥 TRENDING");
  add(gotdGame(), "gotd", "⭐ 2× GEMS TODAY");
}
function onZone(z) { zone = z; renderLive(); decorateLibrary(); }
const _renderLibrary = renderLibrary;
renderLibrary = function () { _renderLibrary(); decorateLibrary(); };   // keep the badges after the library is redrawn
socket.on("zone:stats", onZone);
fetch("/api/zone", { cache: "no-store" }).then(r => r.json()).then(onZone).catch(() => renderLive());

// ---------- intro splash (once per visit) ----------
(function splash() {
  const el = document.getElementById("splash"); if (!el) return;
  const skip = sessionStorage.getItem("gzSplash") || document.documentElement.classList.contains("restoring") || matchMedia("(prefers-reduced-motion: reduce)").matches || document.body.classList.contains("calm");
  if (skip) { el.remove(); return; }
  sessionStorage.setItem("gzSplash", "1");
  const hide = () => { el.classList.add("out"); setTimeout(() => el.remove(), 600); };
  setTimeout(hide, 1700);
  el.addEventListener("click", hide);
  try { setTimeout(() => sfx.play("coin"), 500); } catch (e) {}
})();

applySeason(); renderLive(); decorateLibrary();

// =====================================================================
// STAGE 2: missions, lucky spin, season pass, achievements, leaderboard, streak bonus
// =====================================================================
const istDay = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
function weekId(t = Date.now()) { const d = new Date(t + 5.5 * 3600e3), dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow); return d.toISOString().slice(0, 10); }
const eng = (() => { let o = {}; try { o = JSON.parse(localStorage.getItem("gameZoneEngage") || "{}"); } catch (e) {} return Object.assign({ day: "", m: [], wk: "", wm: [], spinDay: "", bonusSpin: 0, spins: 0, mdone: 0, season: "", sxp: 0, sclaimed: [], seenBadges: null }, o); })();
const saveEng = () => { try { localStorage.setItem("gameZoneEngage", JSON.stringify(eng)); } catch (e) {} };

// ---- missions ----
const M_DAILY = [
  { id: "play3", t: () => "Play 3 games", goal: 3, gems: 30, add: r => 1 },
  { id: "win2", t: () => "Win 2 games", goal: 2, gems: 45, add: r => r.won ? 1 : 0 },
  { id: "gotd", t: () => `Play 2 ${GAME_INFO[gotdGame()].short} games (2× gems!)`, goal: 2, gems: 40, add: r => r.game === gotdGame() ? 1 : 0 },
  { id: "gems100", t: () => "Earn 100 gems", goal: 100, gems: 40, add: r => r.gems || 0 },
  { id: "diff3", t: () => "Play 3 different games", goal: 3, gems: 50, add: (r, m) => { m.set = m.set || []; if (!r.candy && !m.set.includes(r.game)) { m.set.push(r.game); return 1; } return 0; } },
  { id: "candy2", t: () => "Clear 2 Candy Crush levels", goal: 2, gems: 35, add: r => r.candy ? 1 : 0 }
];
const M_WEEK = [
  { id: "w_win8", t: () => "Win 8 games this week", goal: 8, gems: 150, add: r => r.won ? 1 : 0 },
  { id: "w_gems", t: () => "Earn 600 gems this week", goal: 600, gems: 180, add: r => r.gems || 0 },
  { id: "w_diff", t: () => "Play 5 different games this week", goal: 5, gems: 120, add: (r, m) => { m.set = m.set || []; if (!r.candy && !m.set.includes(r.game)) { m.set.push(r.game); return 1; } return 0; } }
];
function ensureMissions() {
  const d = istDay(), w = weekId();
  if (eng.day !== d) { const n = dayNumber(), pick = [0, 2, 4].map(k => M_DAILY[(n + k) % M_DAILY.length].id); eng.day = d; eng.m = [...new Set(pick)].map(id => ({ id, p: 0, c: false })); saveEng(); }
  if (eng.wk !== w) { eng.wk = w; eng.wm = M_WEEK.map(x => ({ id: x.id, p: 0, c: false })); saveEng(); }
}
const mDef = id => M_DAILY.find(x => x.id === id) || M_WEEK.find(x => x.id === id);
function engTrack(ev) {
  try {
    ensureMissions();
    let fresh = 0;
    for (const m of [...eng.m, ...eng.wm]) { const def = mDef(m.id); if (!def || m.c) continue; const before = m.p; m.p = Math.min(def.goal, m.p + (def.add(ev, m) || 0)); if (before < def.goal && m.p >= def.goal) { fresh++; toast("🎯 Mission complete: " + def.t() + " — claim your gems in the Daily hub"); } }
    saveEng(); renderHubBar();
    if (fresh) try { sfx.play("coin"); } catch (e) {}
  } catch (e) { console.error("missions", e); }
}
function claimMission(kind, i) {
  ensureMissions();
  const m = (kind === "w" ? eng.wm : eng.m)[i], def = m && mDef(m.id);
  if (!m || m.c || !def || m.p < def.goal) return;
  m.c = true; eng.mdone++; awardPoints(def.gems, "mission", "Mission");
  toast("💎 +" + def.gems + " gems"); try { vfx.confetti(60); sfx.play("coin"); } catch (e) {}
  if (kind !== "w" && eng.m.every(x => x.c)) { eng.bonusSpin++; toast("🎡 All daily missions done! Bonus spin unlocked."); }
  saveEng(); renderProfileCard(); renderHub(); renderHubBar(); checkAchievements();
}

// ---- lucky spin ----
const WHEEL = [{ l: "20", g: 20, w: 18 }, { l: "50", g: 50, w: 14 }, { l: "30", g: 30, w: 18 }, { l: "100", g: 100, w: 8 }, { l: "25", g: 25, w: 16 }, { l: "75", g: 75, w: 10 }, { l: "150", g: 150, w: 4 }, { l: "🎁", g: 0, w: 2, jackpot: true }];
const spinReady = () => eng.spinDay !== istDay() || eng.bonusSpin > 0;
function jackpotPool() {
  const pool = [];
  try { BANNERS.filter(b => b[2] > 0).forEach(b => pool.push({ key: "bn:" + b[0], label: b[1] + " banner" })); TITLES.filter(t => t[1] > 0).forEach(t => pool.push({ key: "ti:" + t[0], label: "“" + t[0] + "” title" })); GARAGE.color.forEach(c => pool.push({ key: "co:" + c[0], label: c[1] + " colour" })); if (typeof ACC_ITEMS !== "undefined") ACC_ITEMS.filter(a => a.cost > 0).forEach(a => pool.push({ key: "ac:" + a.id, label: a.name })); } catch (e) {}
  return pool.filter(p => !owns(p.key));
}
let spinning = false;
function doSpin() {
  if (spinning || !spinReady()) return;
  spinning = true;
  if (eng.spinDay === istDay() && eng.bonusSpin > 0) eng.bonusSpin--; else eng.spinDay = istDay();
  eng.spins++;
  const total = WHEEL.reduce((a, b) => a + b.w, 0); let r = Math.random() * total, idx = 0;
  for (; idx < WHEEL.length; idx++) { r -= WHEEL[idx].w; if (r <= 0) break; }
  idx = Math.min(idx, WHEEL.length - 1);
  const slice = 360 / WHEEL.length, target = 360 * 6 + (360 - (idx * slice + slice / 2)), prize = WHEEL[idx];
  let msg = "";
  if (prize.jackpot) { const pool = jackpotPool(); if (pool.length) { const it = pool[Math.floor(Math.random() * pool.length)]; (profile.owned = profile.owned || []).push(it.key); saveProfile(); msg = "🎁 JACKPOT! You won " + it.label + "!"; } else { awardPoints(300, "spin", "Lucky spin"); msg = "🎁 JACKPOT! +300 gems!"; } }
  else { awardPoints(prize.g, "spin", "Lucky spin"); msg = "💎 You won " + prize.g + " gems!"; }
  saveEng();
  const wheel = document.getElementById("wheelDisc"); if (wheel) { wheel.style.transition = "transform 4.4s cubic-bezier(.12,.7,.1,1)"; wheel.style.transform = `rotate(${target}deg)`; }
  const tick = setInterval(() => { try { sfx.play("click"); } catch (e) {} }, 220);
  setTimeout(() => { clearInterval(tick); spinning = false; try { vfx.confetti(prize.jackpot ? 200 : 90); sfx.play("win"); } catch (e) {} const res = document.getElementById("spinResult"); if (res) res.textContent = msg; toast(msg); renderProfileCard(); renderHubBar(); checkAchievements(); setTimeout(renderHub, 1600); }, 4600);
}
function wheelHtml() {
  const n = WHEEL.length, cols = ["#7c4dff", "#ff2e93", "#22d3ee", "#f59e0b", "#10b981", "#ef4444", "#3b82f6", "#fbbf24"];
  const grad = WHEEL.map((_, i) => `${cols[i % cols.length]} ${i * 100 / n}% ${(i + 1) * 100 / n}%`).join(",");
  const labels = WHEEL.map((w, i) => `<span style="transform:rotate(${i * 360 / n + 360 / n / 2}deg) translateY(-92px)">${w.l}</span>`).join("");
  return `<div class="wheel-wrap"><div class="wheel-pin">▼</div><div class="wheel-disc" id="wheelDisc" style="background:conic-gradient(${grad})">${labels}<i class="wheel-hub">🎡</i></div></div>`;
}

// ---- season pass (free) ----
const SEASON_TIERS = 20, SEASON_XP = 120;
const SEASON_ITEMS = { 4: ["co:#00e5ff", "🎨", "Cyan blaze colour"], 8: ["bn:aurora", "🖼️", "Aurora banner"], 12: ["ti:Speed Demon", "🏷️", "Speed Demon title"], 16: ["rk:falcon", "🛩️", "Falcon rocket"], 20: ["car:super", "🏁", "Super car"] };
const seasonKey = () => istDay().slice(0, 7);
const SEASON_NAMES = ["Winter Rush", "Love & Lanes", "Colour Splash", "Summer Sprint", "Monsoon Mayhem", "Rain Riders", "Thunder Cup", "Freedom Run", "Harvest Cup", "Spooky Speedway", "Festival of Lights", "Winter Rush"];
function ensureSeason() { const k = seasonKey(); if (eng.season !== k) { eng.season = k; eng.sxp = 0; eng.sclaimed = []; saveEng(); } }
function seasonXp(n) { ensureSeason(); eng.sxp += Math.max(0, Math.round(n)); saveEng(); }
const seasonTier = () => Math.min(SEASON_TIERS, Math.floor(eng.sxp / SEASON_XP));
const tierGems = t => 15 + t * 5;
function claimTier(t) {
  ensureSeason(); if (t > seasonTier() || eng.sclaimed.includes(t)) return;
  eng.sclaimed.push(t); awardPoints(tierGems(t), "season", "Season tier " + t);
  const it = SEASON_ITEMS[t]; if (it && !owns(it[0])) { (profile.owned = profile.owned || []).push(it[0]); saveProfile(); }
  saveEng(); toast("🎫 Tier " + t + " claimed: +" + tierGems(t) + " gems" + (it ? " + " + it[2] : "")); try { vfx.confetti(it ? 140 : 60); sfx.play("win"); } catch (e) {}
  renderProfileCard(); renderHub(); renderHubBar(); checkAchievements();
}

// ---- achievements with pop-ups ----
BADGES.push(
  ["win10", "🏆", "Champion", "Win 10 games", () => sumObj(stats.wins) >= 10, "rare"],
  ["win50", "👑", "Legend", "Win 50 games", () => sumObj(stats.wins) >= 50, "epic"],
  ["cwin", "🏏", "Cricket star", "Win a cricket match", () => (stats.wins.cricket || 0) >= 1, "common"],
  ["rwin", "🏎️", "Speed demon", "Win a race", () => (stats.wins.car || 0) >= 1, "common"],
  ["lwin", "🎲", "Ludo master", "Win a Ludo game", () => (stats.wins.ludo || 0) >= 1, "common"],
  ["uwin", "🃏", "Card shark", "Win an UNO game", () => (stats.wins.uno || 0) >= 1, "common"],
  ["swin", "🚀", "Space ace", "Finish a Space mission", () => (stats.wins.space || 0) >= 1, "common"],
  ["daily7", "📅", "Regular", "Claim the daily reward 7 days in a row", () => (profile.dayStreak || 0) >= 7, "rare"],
  ["lucky", "🎡", "Lucky spinner", "Spin the lucky wheel", () => eng.spins >= 1, "common"],
  ["mm10", "🎯", "Mission master", "Complete 10 missions", () => eng.mdone >= 10, "rare"],
  ["spass", "🎫", "Pass holder", "Claim a season pass reward", () => eng.sclaimed.length >= 1, "common"],
  ["spass20", "🌟", "Season champion", "Reach tier 20 of the season pass", () => eng.sclaimed.includes(20), "epic"],
  ["allg", "🌍", "All-rounder", "Win in 4 different games", () => Object.values(stats.wins).filter(v => v > 0).length >= 4, "epic"]
);
let achQueue = [];
function checkAchievements() {
  try {
    const now = BADGES.filter(b => { try { return b[4](); } catch (e) { return false; } }).map(b => b[0]);
    if (!Array.isArray(eng.seenBadges)) { eng.seenBadges = now; saveEng(); return; }   // first run: do not flood existing players
    const fresh = now.filter(id => !eng.seenBadges.includes(id));
    if (!fresh.length) return;
    eng.seenBadges = now; saveEng();
    fresh.forEach(id => { const b = BADGES.find(x => x[0] === id); achQueue.push(b); awardPoints(20, "achv", "Achievement"); });
    showAchievement();
  } catch (e) { console.error("achv", e); }
}
let achBusy = false;
function showAchievement() {
  if (achBusy || !achQueue.length) return;
  achBusy = true; const b = achQueue.shift();
  const el = document.createElement("div"); el.className = "achv-pop rar-" + (b[5] || "common");
  el.innerHTML = `<span class="achv-ic">${b[1]}</span><div><small>ACHIEVEMENT UNLOCKED · +20 💎</small><b>${escapeHtml(b[2])}</b><em>${escapeHtml(b[3])}</em></div>`;
  document.body.appendChild(el); try { sfx.play("win"); vfx.confetti(50); sfx.haptic([40, 40, 80]); } catch (e) {}
  setTimeout(() => el.classList.add("out"), 3600); setTimeout(() => { el.remove(); achBusy = false; showAchievement(); }, 4100);
}

// ---- streak bonus + leaderboard submit are called from recordResult/awardCandy in profile.js ----
function submitScore(game, gems, won) { try { socket.emit("lb:submit", { device: deviceId, name: localStorage.getItem("gameZonePlayerName") || "Player", avatar: profile.avatar, game, gems, won: !!won }); } catch (e) {} }

// ---- leaderboard window ----
let lbPeriod = "week", lbGame = "all";
function openLeaderboard(period, game) {
  if (period) lbPeriod = period; if (game) lbGame = game;
  const games = [["all", "🌍", "All"], ...Object.entries(GAME_INFO).map(([k, v]) => [k, v.emoji, v.short])];
  openModal("lb", `<div class="hub-head"><h3>🏆 ${tt("lb_title")}</h3><button class="ghost hub-x" onclick="closeModal()">✕</button></div>
    <div class="pf-tabs lb-tabs">${[["day", tt("lb_day")], ["week", tt("lb_week")], ["all", tt("lb_all")]].map(([k, l]) => `<button class="${k === lbPeriod ? "on" : ""}" onclick="openLeaderboard('${k}')">${l}</button>`).join("")}</div>
    <div class="lb-games">${games.map(([k, e, n]) => `<button class="${k === lbGame ? "on" : ""}" onclick="openLeaderboard(null,'${k}')">${e} ${n}</button>`).join("")}</div>
    <div id="lbBody" class="lb-body"><p class="muted small" style="text-align:center">Loading…</p></div>`);
  $("modalBox").classList.add("hub-modal");
  socket.emit("lb:get", { period: lbPeriod, game: lbGame, device: deviceId }, r => {
    const box = document.getElementById("lbBody"); if (!box || modalKey !== "lb") return;
    if (!r || !r.top.length) { box.innerHTML = `<div class="hub-empty">🏁<p>No scores yet. Win a game and be the first on the board!</p></div>`; return; }
    box.innerHTML = r.top.map(x => `<div class="lb-row${x.me ? " me" : ""}${x.rank <= 3 ? " top" + x.rank : ""}"><span class="lb-rank">${["🥇", "🥈", "🥉"][x.rank - 1] || x.rank}</span><span class="lb-av">${escapeHtml(x.avatar)}</span><b>${escapeHtml(x.name)}${x.me ? " (you)" : ""}</b><small>${x.wins} wins</small><em>${x.gems} 💎</em></div>`).join("") + (r.me && r.me.rank > 20 ? `<div class="lb-row me"><span class="lb-rank">${r.me.rank}</span><span class="lb-av">${escapeHtml(r.me.avatar)}</span><b>${escapeHtml(r.me.name)} (you)</b><small>${r.me.wins} wins</small><em>${r.me.gems} 💎</em></div>` : "") + `<p class="muted small" style="text-align:center;margin-top:10px">${r.total} players ranked · scores come from this site only</p>`;
  });
}

// ---- Daily hub window ----
let hubTab = "missions";
function openHub(tab) { if (tab) hubTab = tab; ensureMissions(); ensureSeason(); if (modalKey === "hub" && renderHub()) return; openModal("hub", `<div class="hub-head"><h3>🎯 ${tt("hub_title")}</h3><button class="ghost hub-x" onclick="closeModal()">✕</button></div><div class="pf-tabs hub-tabs" id="hubTabs"></div><div id="hubBody" class="hub-body"></div>`); $("modalBox").classList.add("hub-modal"); renderHub(); }
function renderHub() {
  const tabs = document.getElementById("hubTabs"), body = document.getElementById("hubBody"); if (!tabs || !body || modalKey !== "hub") return false;
  ensureMissions(); ensureSeason();
  const claimable = eng.m.concat(eng.wm).filter(m => !m.c && mDef(m.id) && m.p >= mDef(m.id).goal).length;
  tabs.innerHTML = [["missions", "🎯", tt("hub_missions"), claimable], ["spin", "🎡", tt("hub_spin"), spinReady() ? 1 : 0], ["season", "🎫", tt("hub_season"), 0]].map(([k, e, n, dot]) => `<button class="${k === hubTab ? "on" : ""}" onclick="openHub('${k}')"><span>${e}</span>${n}${dot ? `<i class="dot">!</i>` : ""}</button>`).join("");
  if (hubTab === "missions") {
    const row = (kind, m, i) => { const d = mDef(m.id); if (!d) return ""; const pct = Math.min(100, Math.round(m.p / d.goal * 100)), done = m.p >= d.goal; return `<div class="ms-row${m.c ? " claimed" : done ? " ready" : ""}"><div class="ms-t"><b>${escapeHtml(d.t())}</b><div class="ms-bar"><i style="width:${pct}%"></i></div><small>${Math.min(m.p, d.goal)} / ${d.goal}</small></div>${m.c ? '<span class="ms-done">✓</span>' : done ? `<button class="green" onclick="claimMission('${kind}',${i})">💎 ${d.gems}</button>` : `<span class="ms-rw">💎 ${d.gems}</span>`}</div>`; };
    const left = Math.max(0, 24 - new Date(Date.now() + 5.5 * 3600e3).getUTCHours());
    body.innerHTML = `<div class="m-label">${tt("daily_missions")} <small>· resets in about ${left}h</small></div>${eng.m.map((m, i) => row("d", m, i)).join("")}${eng.m.every(x => x.c) ? '<p class="muted small">All done! You earned a bonus spin 🎡</p>' : '<p class="muted small">Finish all 3 for a bonus spin of the lucky wheel.</p>'}<div class="m-label">${tt("weekly_missions")}</div>${eng.wm.map((m, i) => row("w", m, i)).join("")}`;
  } else if (hubTab === "spin") {
    body.innerHTML = `<div class="spin-box">${wheelHtml()}<p id="spinResult" class="spin-res">${spinReady() ? "Spin the wheel for free gems or a rare item!" : "You already spun today. Come back tomorrow, or finish all daily missions for a bonus spin."}</p><button class="${spinReady() ? "green" : "secondary"} block" ${spinReady() && !spinning ? "" : "disabled"} onclick="doSpin()">${spinReady() ? "🎡 " + tt("spin_now") + (eng.bonusSpin ? " (" + eng.bonusSpin + " bonus)" : "") : "Come back tomorrow"}</button><small class="muted">Prizes: 20 to 150 gems, and a 2% chance at a rare item.</small></div>`;
  } else {
    const tier = seasonTier(), into = eng.sxp - Math.min(eng.sxp, tier * SEASON_XP), pct = tier >= SEASON_TIERS ? 100 : Math.round((eng.sxp % SEASON_XP) / SEASON_XP * 100);
    body.innerHTML = `<div class="sp-head"><div><small>SEASON PASS · FREE</small><b>${SEASON_NAMES[new Date().getMonth()]}</b></div><div class="sp-tier"><small>TIER</small><b>${tier}</b></div></div><div class="pc-xp big"><i style="width:${pct}%"></i><span>${tier >= SEASON_TIERS ? "Max tier reached!" : (eng.sxp % SEASON_XP) + " / " + SEASON_XP + " XP to tier " + (tier + 1)}</span></div><p class="muted small">Every gem you earn adds season XP. A new season starts every month.</p>
      <div class="sp-grid">${Array.from({ length: SEASON_TIERS }, (_, i) => { const t = i + 1, got = eng.sclaimed.includes(t), can = t <= tier && !got, it = SEASON_ITEMS[t]; return `<div class="sp-tier-card${got ? " got" : can ? " can" : ""}${it ? " big" : ""}"><small>TIER ${t}</small><span class="sp-ic">${it ? it[1] : "💎"}</span><b>${it ? escapeHtml(it[2]) : "+" + tierGems(t)}</b>${it ? `<em>+${tierGems(t)} 💎</em>` : ""}${got ? '<i class="sp-ok">✓</i>' : can ? `<button class="green" onclick="claimTier(${t})">Claim</button>` : '<i class="sp-lock">🔒</i>'}</div>`; }).join("")}</div>`;
  }
  return true;
}

// ---- home buttons ----
function renderHubBar() {
  const el = document.getElementById("hubBar"); if (!el) return;
  try { ensureMissions(); ensureSeason(); } catch (e) {}
  const claimable = eng.m.concat(eng.wm).filter(m => !m.c && mDef(m.id) && m.p >= mDef(m.id).goal).length, tier = seasonTier(), canTier = Array.from({ length: tier }, (_, i) => i + 1).some(t => !eng.sclaimed.includes(t));
  el.innerHTML = `<button onclick="openHub('missions')"><span>🎯</span>${tt("hub_missions")}${claimable ? `<i class="dot">${claimable}</i>` : ""}</button><button onclick="openHub('spin')"><span>🎡</span>${tt("hub_spin")}${spinReady() ? '<i class="dot">!</i>' : ""}</button><button onclick="openHub('season')"><span>🎫</span>${tt("hub_season")} ${tier}${canTier ? '<i class="dot">!</i>' : ""}</button><button onclick="openLeaderboard()"><span>🏆</span>${tt("hub_ranks")}</button>`;
}
const _renderProfileCard = renderProfileCard;
renderProfileCard = function () { _renderProfileCard(); renderHubBar(); checkAchievements(); };
renderHubBar(); checkAchievements();
