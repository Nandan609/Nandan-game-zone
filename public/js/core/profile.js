// Player profile: avatar, frame, colour, status, level / XP / rank, badges, per-game stats, daily reward, settings.
const AVATARS = ["😀","😎","🤠","🥳","🤖","👾","🦊","🐯","🐼","🦁","🐸","🐵","🦄","🐙","🔥","⚡","🌟","🍀","🚀","🎮","🏏","🎲","🏆","👑"];
const AV_COLORS = ["#5b7cff", "#e0475b", "#12a36b", "#f59e0b", "#8a5cff", "#0ea5a4", "#ec4899", "#64748b"];
const readJson = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || "{}")); } catch (e) { return d; } };
let profile = readJson("gameZoneProfile", { avatar: "😀", color: "#5b7cff", skin: "classic", frame: "none", status: "", fav: "", bonusXp: 0, lastDaily: "", dayStreak: 0, since: 0, points: 0, pointsTotal: 0, owned: {}, title: "", boost: 0 });
let stats = readJson("gameZoneStats", { played: {}, wins: {}, streak: 0, best: 0, pts: {}, recent: [] });
if (!profile.since) { profile.since = Date.now(); localStorage.setItem("gameZoneProfile", JSON.stringify(profile)); }

// ---- levels, ranks, frames ----
const RANKS = [[1, "Rookie", "🥉"], [3, "Challenger", "🥈"], [6, "Pro", "🥇"], [10, "Champion", "🏆"], [15, "Legend", "👑"]];
const FRAMES = [["none", "None", 1], ["gold", "Gold", 2], ["neon", "Neon", 3], ["fire", "Fire", 5], ["rainbow", "Rainbow", 8], ["galaxy", "Galaxy", 12]];
const sumObj = o => Object.values(o).reduce((a, b) => a + b, 0);
function candyStarsTotal() { try { return typeof candyLoad === "function" ? sumObj(candyLoad().stars) : 0; } catch (e) { return 0; } }
const xpTotal = () => sumObj(stats.played) * 10 + sumObj(stats.wins) * 25 + candyStarsTotal() * 5 + (profile.bonusXp || 0);
const xpForLevel = L => 50 * (L - 1) * L;                       // total XP needed to reach level L
function levelInfo() {
  const xp = xpTotal(); let L = 1; while (xp >= xpForLevel(L + 1)) L++;
  const a = xpForLevel(L), b = xpForLevel(L + 1), rank = [...RANKS].reverse().find(r => L >= r[0]);
  return { xp, L, a, b, pct: Math.round((xp - a) / (b - a) * 100), rank: rank[1], icon: rank[2] };
}
const profilePayload = () => { const li = levelInfo(); return { avatar: profile.avatar, color: profile.color, frame: frameOk(profile.frame) ? profile.frame : "none", lvl: li.L, status: profile.status || "" }; };
const frameOk = f => { const x = FRAMES.find(a => a[0] === f); return !!x && (levelInfo().L >= x[2] || owned("frame:" + f)); };
const saveProfile = () => localStorage.setItem("gameZoneProfile", JSON.stringify(profile));
function recordResult(game, won) {
  const before = levelInfo().L;
  stats.played[game] = (stats.played[game] || 0) + 1;
  if (won) { stats.wins[game] = (stats.wins[game] || 0) + 1; stats.streak++; stats.best = Math.max(stats.best, stats.streak); } else stats.streak = 0;
  localStorage.setItem("gameZoneStats", JSON.stringify(stats)); renderProfileCard();
  const after = levelInfo();
  if (after.L > before) { toast("🎉 Level up! You are now level " + after.L + " · " + after.rank); try { vfx.confetti(120); sfx.play("win"); } catch (e) {} }
}

// ---- points, shop and rewards ----
// Points are earned after every game: the better your place, the more you get (the last place gets none).
const POINTS = { 2: [30, 0], 3: [40, 20, 0], 4: [50, 30, 15, 0], 5: [60, 40, 25, 10, 0], 6: [70, 50, 35, 20, 10, 0] };
const TITLES = [["speed", "⚡ Speed Demon", 80], ["cricket", "🏏 Cricket King", 80], ["luck", "🍀 Lucky Charm", 100], ["brain", "🧠 Strategist", 100], ["candy", "🍬 Candy Master", 120], ["owl", "🦉 Night Owl", 60], ["legend", "👑 Legend", 400]];
const PREMIUM_AVATARS = [["🎃", 60], ["🐉", 90], ["🦅", 90], ["🧙", 110], ["🥷", 110], ["👽", 120], ["🦖", 120], ["💎", 200]];
const PREMIUM_COLORS = [["#ff2e93", 50], ["#00e5ff", 50], ["#ffd700", 80], ["#7cff6b", 80]];
const FRAME_COST = { gold: 100, neon: 180, fire: 300, rainbow: 450, galaxy: 700 };
const BOOST_COST = 150;
const owned = id => !!(profile.owned && profile.owned[id]);
function awardRaw(game, base, rank, total, quiet) {
  let boosted = false;
  if (base > 0 && (profile.boost || 0) > 0) { base *= 2; profile.boost--; boosted = true; }
  profile.points = (profile.points || 0) + base; profile.pointsTotal = (profile.pointsTotal || 0) + base;
  stats.pts = stats.pts || {}; stats.pts[game] = (stats.pts[game] || 0) + base;
  if (!quiet) { stats.recent = stats.recent || []; stats.recent.push({ g: game, r: rank || 0, n: total || 0, p: base, w: base > 0, t: Date.now() }); stats.recent = stats.recent.slice(-12); }
  saveProfile(); localStorage.setItem("gameZoneStats", JSON.stringify(stats)); try { renderProfileCard(); } catch (e) {}
  return { pts: base, boosted, rank, total };
}
function awardPoints(game, rank, total, draw) {
  const t = Math.min(6, Math.max(2, total || 2)), tbl = POINTS[t];
  const base = draw ? 10 : (tbl[Math.min(rank, t) - 1] || 0);
  return awardRaw(game, base, rank, t);
}
function buyItem(id, cost) {
  if (id !== "boost" && owned(id)) return toast("You already own this.");
  if ((profile.points || 0) < cost) return toast("You need " + (cost - (profile.points || 0)) + " more points. Win games to earn them!");
  profile.points -= cost;
  if (id === "boost") profile.boost = (profile.boost || 0) + 1; else { profile.owned = profile.owned || {}; profile.owned[id] = 1; }
  saveProfile(); toast("🛍️ Bought! " + (id === "boost" ? "Your next win counts double." : "Find it in the Style tab.")); try { vfx.confetti(50); sfx.play("coin"); } catch (e) {}
  renderProfileCard(); paintProfile();
}
function pickTitle(t) { profile.title = t; saveProfile(); renderProfileCard(); paintProfile(); }

// ---- badges ----
const BADGES = [
  ["first", "🎮", "First steps", "Play your first game", () => sumObj(stats.played) >= 1],
  ["win1", "🥇", "Winner", "Win a game", () => sumObj(stats.wins) >= 1],
  ["streak3", "🔥", "Hat-trick", "Win 3 in a row", () => stats.best >= 3],
  ["streak5", "⚡", "Unstoppable", "Win 5 in a row", () => stats.best >= 5],
  ["play25", "🎯", "Regular", "Play 25 games", () => sumObj(stats.played) >= 25],
  ["win10", "🏆", "Champion", "Win 10 games", () => sumObj(stats.wins) >= 10],
  ["explore", "🧭", "Explorer", "Play 5 different games", () => Object.keys(stats.played).length >= 5],
  ["candy15", "🍬", "Sweet tooth", "Earn 15 Candy stars", () => candyStarsTotal() >= 15],
  ["candy60", "🍭", "Candy master", "Earn 60 Candy stars", () => candyStarsTotal() >= 60],
  ["style", "🎨", "Stylish", "Set a status and a frame", () => !!profile.status && profile.frame !== "none"],
  ["daily7", "📅", "Loyal", "7-day daily streak", () => (profile.dayStreak || 0) >= 7],
  ["lvl5", "⭐", "Rising star", "Reach level 5", () => levelInfo().L >= 5],
  ["pts200", "💎", "Point collector", "Earn 200 points", () => (profile.pointsTotal || 0) >= 200],
  ["pts1000", "💰", "Rich player", "Earn 1000 points", () => (profile.pointsTotal || 0) >= 1000],
  ["shopper", "🛍️", "Shopper", "Buy something in the Shop", () => Object.keys(profile.owned || {}).length >= 1]
];

// ---- daily reward ----
const dayKey = d => d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
const dailyReady = () => profile.lastDaily !== dayKey(new Date());
function claimDaily() {
  if (!dailyReady()) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  profile.dayStreak = profile.lastDaily === dayKey(y) ? (profile.dayStreak || 0) + 1 : 1;
  const bonus = 20 + Math.min(profile.dayStreak, 7) * 5;
  profile.lastDaily = dayKey(new Date()); profile.bonusXp = (profile.bonusXp || 0) + bonus; saveProfile(); const dp = 10 + Math.min(profile.dayStreak, 7) * 2; awardRaw("daily", dp, 0, 0, true);
  toast("🎁 Daily reward +" + bonus + " XP and +" + dp + " 💎 · " + profile.dayStreak + "-day streak"); try { vfx.confetti(60); sfx.play("coin"); } catch (e) {}
  renderProfileCard(); if (modalKey === "profile") paintProfile();
}

function avFrameHtml(big) { const f = frameOk(profile.frame) && profile.frame !== "none" ? " fr-" + profile.frame : ""; return `<span class="avatar emo${f}${big ? " big" : ""}" style="--av:${profile.color}">${profile.avatar}</span>`; }
function renderProfileCard() {
  const el = $("profileCard"); if (!el) return;
  const li = levelInfo(), name = localStorage.getItem("gameZonePlayerName") || $("playerName")?.value || "New player", favInfo = GAME_INFO[profile.fav];
  el.innerHTML = `<div class="pc-top">${avFrameHtml()}<div class="pc-id"><b>${escapeHtml(name)}</b><span class="pc-rank">${li.icon} ${li.rank} · Lv ${li.L}${profile.title ? " · " + titleLabel(profile.title) : ""}</span>${profile.status ? `<em>“${escapeHtml(profile.status)}”</em>` : ""}</div><button class="secondary" onclick="openProfile()">Profile</button></div>
    <div class="pc-xp" title="${li.xp} XP"><i style="width:${li.pct}%"></i><span>${li.xp - li.a} / ${li.b - li.a} XP to level ${li.L + 1}</span></div>
    <div class="pc-chips"><span>🏆 ${sumObj(stats.wins)}<small>wins</small></span><span>🎮 ${sumObj(stats.played)}<small>played</small></span><span>⭐ ${candyStarsTotal()}<small>candy</small></span><span>💎 ${profile.points || 0}<small>points</small></span><span>🔥 ${stats.streak}<small>streak</small></span>${favInfo ? `<span>${favInfo.emoji}<small>favourite</small></span>` : ""}</div>
    ${dailyReady() ? `<button class="pc-daily" onclick="claimDaily()">🎁 Claim daily reward <b>+${20 + Math.min((profile.dayStreak || 0) + 1, 7) * 5} XP</b></button>` : ""}`;
}

// ---- profile window (tabs) ----
let profTab = "me";
const PROF_TABS = [["me", "👤", "Me"], ["style", "🎨", "Style"], ["stats", "📊", "Stats"], ["badges", "🏅", "Badges"], ["shop", "🛍️", "Shop"], ["set", "⚙️", "Settings"]];
const GAME_ACCENT = { cricket: "#22c55e", ludo: "#f97316", car: "#ef4444", space: "#8b5cf6", tic: "#06b6d4", uno: "#eab308", rps: "#ec4899", candy: "#f472b6" };
const ORD = n => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0]);
const accentOf = g => GAME_ACCENT[g] || "#7c4dff";
const titleLabel = id => { const t = TITLES.find(x => x[0] === id); return t ? t[1] : ""; };
const pfxSwitch = (on, fn, icon, label, sub) => `<div class="pfx-set"><span class="pfx-ic">${icon}</span><div><b>${label}</b><small>${sub}</small></div><button type="button" role="switch" aria-checked="${on}" aria-label="${label}" class="pfx-switch${on ? " on" : ""}" onclick="${fn}"><i></i></button></div>`;
const pfxCard = (title, body, extra) => `<section class="pfx-card"><h4>${title}${extra ? `<small>${extra}</small>` : ""}</h4>${body}</section>`;

function profTabBody() {
  const li = levelInfo(), lang = localStorage.getItem("gameZoneLang") || "en", lite = localStorage.getItem("gameZoneLite") === "1";
  const name = localStorage.getItem("gameZonePlayerName") || $("playerName")?.value || "";
  const played = sumObj(stats.played), wins = sumObj(stats.wins), rate = played ? Math.round(wins / played * 100) : 0;
  stats.pts = stats.pts || {}; stats.recent = stats.recent || [];

  if (profTab === "me") {
    const unlocked = BADGES.filter(b => b[4]()).length, days = Math.max(1, Math.round((Date.now() - profile.since) / 864e5));
    const tile = (ic, n, l, a) => `<div class="pfx-tile" style="--a:${a}"><span>${ic}</span><b>${n}</b><small>${l}</small></div>`;
    const recent = stats.recent.length ? stats.recent.slice().reverse().slice(0, 5).map(m => { const gi = GAME_INFO[m.g] || { emoji: m.g === "candy" ? "🍬" : "🎮", short: m.g }; return `<div class="pfx-rec" style="--a:${accentOf(m.g)}"><span class="e">${gi.emoji}</span><div><b>${gi.short}</b><small>${m.n ? ORD(m.r) + " of " + m.n : m.w ? "Level cleared" : "Played"}</small></div><em class="${m.p ? "gain" : ""}">${m.p ? "+" + m.p + " 💎" : "0 💎"}</em></div>`; }).join("") : `<p class="pfx-empty">No matches yet. Play a game and your results show up here.</p>`;
    const dots = Array.from({ length: 7 }, (_, i) => `<i class="${i < Math.min(profile.dayStreak || 0, 7) ? "on" : ""}"></i>`).join("");
    return `<section class="pfx-hero" style="--ac:${profile.color}"><div class="pfx-ring" style="--p:${li.pct}">${avFrameHtml(true)}<span class="pfx-lv">LV ${li.L}</span></div>
        <div class="pfx-id"><h3>${escapeHtml(name || "Player")}</h3><div class="pfx-tags"><span>${li.icon} ${li.rank}</span>${profile.title ? `<span class="gold">${escapeHtml(titleLabel(profile.title))}</span>` : ""}</div>${profile.status ? `<em>“${escapeHtml(profile.status)}”</em>` : ""}</div></section>
      <div class="pfx-xp"><i style="width:${li.pct}%"></i><span>${li.xp - li.a} / ${li.b - li.a} XP to level ${li.L + 1}</span></div>
      <section class="pfx-wallet"><div><small>MY POINTS</small><b>💎 ${profile.points || 0}</b><em>${profile.pointsTotal || 0} earned in total${profile.boost ? ` · ⚡ ×2 boost ready (${profile.boost})` : ""}</em></div><button class="green" onclick="openProfile('shop')">🛍️ Spend</button></section>
      <div class="pfx-tiles">${tile("🏆", wins, "Wins", "#f59e0b")}${tile("🎮", played, "Games", "#6366f1")}${tile("📈", rate + "%", "Win rate", "#10b981")}${tile("🔥", stats.best, "Best streak", "#ef4444")}${tile("🏅", unlocked + "/" + BADGES.length, "Badges", "#ec4899")}${tile("📅", days + "d", "Playing", "#06b6d4")}</div>
      ${pfxCard("Recent matches", recent)}
      <section class="pfx-daily ${dailyReady() ? "ready" : ""}"><div><b>🎁 Daily reward</b><small>${dailyReady() ? "Ready! XP and points, more with a longer streak." : "Come back tomorrow · " + (profile.dayStreak || 0) + "-day streak"}</small><div class="pfx-dots">${dots}</div></div>${dailyReady() ? '<button class="green" onclick="claimDaily()">Claim</button>' : '<span class="pfx-ok">✓ Claimed</span>'}</section>
      <div class="m-actions"><button onclick="shareProfile()">📤 Share my card</button></div>`;
  }

  if (profTab === "style") {
    const av = a => { const ok = !PREMIUM_AVATARS.find(x => x[0] === a) || owned("av:" + a); return `<button class="${a === profile.avatar ? "on" : ""}${ok ? "" : " lock"}" onclick="pickAvatar('${a}')" aria-label="Avatar ${a}">${ok ? a : "🔒"}</button>`; };
    const col = c => { const ok = !PREMIUM_COLORS.find(x => x[0] === c) || owned("col:" + c); return `<button class="${c === profile.color ? "on" : ""}${ok ? "" : " lock"}" style="background:${c}" onclick="pickColor('${c}')" aria-label="Colour ${c}">${ok ? "" : "🔒"}</button>`; };
    const allAv = [...AVATARS, ...PREMIUM_AVATARS.map(x => x[0])], allCol = [...AV_COLORS, ...PREMIUM_COLORS.map(x => x[0])];
    const ownedTitles = TITLES.filter(t => owned("title:" + t[0]));
    return `<section class="pfx-preview" style="--ac:${profile.color}"><div class="pfx-ring sm" style="--p:${li.pct}">${avFrameHtml(true)}</div><div><b>${escapeHtml(name || "Player")}</b><div class="pfx-tags"><span>${li.icon} ${li.rank} · Lv ${li.L}</span>${profile.title ? `<span class="gold">${escapeHtml(titleLabel(profile.title))}</span>` : ""}</div><em>${profile.status ? "“" + escapeHtml(profile.status) + "”" : "Your status line shows here"}</em></div></section>
      ${pfxCard("Avatar", `<div class="av-grid">${allAv.map(av).join("")}</div>`, "🔒 buy in the Shop")}
      ${pfxCard("Colour", `<div class="col-grid">${allCol.map(col).join("")}</div>`)}
      ${pfxCard("Avatar frame", `<div class="fr-row">${FRAMES.map(([k, n, lv]) => { const ok = frameOk(k); return `<button class="fr-pick${k === profile.frame ? " on" : ""}" ${ok ? "" : 'data-lock="1"'} onclick="pickFrame('${k}')"><span class="avatar emo ${k !== "none" ? "fr-" + k : ""}" style="--av:${profile.color}">${ok ? profile.avatar : "🔒"}</span><small>${ok ? n : "Lv " + lv}</small></button>`; }).join("")}</div>`, "unlock with levels or points")}
      ${pfxCard("Title", ownedTitles.length ? `<div class="pfx-chips"><button class="${profile.title ? "" : "on"}" onclick="pickTitle('')">None</button>${ownedTitles.map(t => `<button class="${profile.title === t[0] ? "on" : ""}" onclick="pickTitle('${t[0]}')">${t[1]}</button>`).join("")}</div>` : `<p class="pfx-empty">Buy titles in the Shop, then wear them here.</p>`)}
      ${pfxCard("Status line", `<input id="profStatus" maxlength="30" placeholder="e.g. Ready for one more match" value="${escapeHtml(profile.status || "")}" oninput="setStatus(this.value)">`)}
      ${pfxCard("Favourite game", `<div class="pfx-chips">${Object.entries(GAME_INFO).map(([g, x]) => `<button class="${g === profile.fav ? "on" : ""}" onclick="pickFav('${g}')"><span class="e">${x.emoji}</span> ${x.short}</button>`).join("")}</div>`)}`;
  }

  if (profTab === "stats") {
    const stars = candyStarsTotal(), lv = (() => { try { return candyLoad().unlocked; } catch (e) { return 1; } })();
    const card = (g, ic, name, w, p, extraPts) => { const r = p ? Math.round(w / p * 100) : 0; return `<div class="pfx-game" style="--a:${accentOf(g)}"><div class="pfx-gh"><span class="e">${ic}</span><div><b>${name}</b><small>${p} played · ${w} won · ${p - w} lost</small></div><div class="pfx-pie" style="--p:${r}"><span>${r}%</span></div></div><div class="pfx-bar"><i style="width:${r}%"></i></div><div class="pfx-gf"><span>💎 ${extraPts || 0} points earned</span></div></div>`; };
    const best = Object.entries(stats.played).map(([g, p]) => [g, p ? (stats.wins[g] || 0) / p : 0, p]).filter(x => x[2] >= 1).sort((a, b) => b[1] - a[1])[0];
    return `<section class="pfx-summary"><div class="pfx-pie big" style="--p:${rate}"><span>${rate}%<small>win rate</small></span></div><div class="pfx-sum-grid"><div><b>${wins}</b><small>Wins</small></div><div><b>${played - wins}</b><small>Losses</small></div><div><b>${stats.streak}</b><small>Streak</small></div><div><b>${stats.best}</b><small>Best</small></div></div></section>
      <div class="pfx-hint">${best ? `⭐ Best game: <b>${(GAME_INFO[best[0]] || {}).short || best[0]}</b> (${Math.round(best[1] * 100)}% wins)` : "Play a few games to see your best game here."} · 💎 ${profile.pointsTotal || 0} points earned</div>
      <div class="pfx-games">${Object.entries(GAME_INFO).map(([g, x]) => card(g, x.emoji, x.short, stats.wins[g] || 0, stats.played[g] || 0, stats.pts[g])).join("")}
      <div class="pfx-game" style="--a:${accentOf("candy")}"><div class="pfx-gh"><span class="e">🍬</span><div><b>Candy Crush</b><small>level ${lv} of 60 · ⭐ ${stars} stars</small></div><div class="pfx-pie" style="--p:${Math.min(100, Math.round(lv / 60 * 100))}"><span>${Math.min(100, Math.round(lv / 60 * 100))}%</span></div></div><div class="pfx-bar"><i style="width:${Math.min(100, Math.round(lv / 60 * 100))}%"></i></div><div class="pfx-gf"><span>💎 ${stats.pts.candy || 0} points earned</span></div></div></div>`;
  }

  if (profTab === "badges") {
    const n = BADGES.filter(b => b[4]()).length, pct = Math.round(n / BADGES.length * 100);
    return `<section class="pfx-summary slim"><div><b>${n} / ${BADGES.length}</b><small>badges unlocked</small></div><div class="pfx-bar wide"><i style="width:${pct}%"></i></div></section>
      <div class="bd-grid">${BADGES.map(b => { const ok = b[4](); return `<div class="bd${ok ? " on" : ""}"><span>${ok ? b[1] : "🔒"}</span><b>${b[2]}</b><small>${b[3]}</small></div>`; }).join("")}</div>`;
  }

  if (profTab === "shop") {
    const buyBtn = (id, cost, label) => owned(id) ? `<span class="pfx-own">✓ Owned</span>` : `<button class="${(profile.points || 0) >= cost ? "green" : "secondary"}" onclick="buyItem('${id}',${cost})">💎 ${cost}</button>`;
    const grid = items => `<div class="pfx-shop">${items.join("")}</div>`;
    const it = (ic, name, id, cost, sub) => `<div class="pfx-item${owned(id) ? " own" : ""}"><span class="ic">${ic}</span><b>${name}</b>${sub ? `<small>${sub}</small>` : ""}${buyBtn(id, cost)}</div>`;
    return `<section class="pfx-wallet"><div><small>MY POINTS</small><b>💎 ${profile.points || 0}</b><em>Earn points by winning games</em></div></section>
      ${pfxCard("How you earn points", `<div class="pfx-earn"><div><b>4 players</b><span>🥇 50 · 🥈 30 · 🥉 15 · 4th 0</span></div><div><b>3 players</b><span>🥇 40 · 🥈 20 · 3rd 0</span></div><div><b>2 players</b><span>🥇 30 · 2nd 0 · draw 10</span></div><div><b>Space / Candy</b><span>Score and stars</span></div></div>`)}
      ${pfxCard("⚡ Boost", `<div class="pfx-item boost"><span class="ic">⚡</span><b>Double points</b><small>×2 on your next win. You own ${profile.boost || 0}.</small><button class="${(profile.points || 0) >= BOOST_COST ? "green" : "secondary"}" onclick="buyItem('boost',${BOOST_COST})">💎 ${BOOST_COST}</button></div>`)}
      ${pfxCard("Titles", grid(TITLES.map(t => it(t[1].split(" ")[0], t[1].split(" ").slice(1).join(" "), "title:" + t[0], t[2]))))}
      ${pfxCard("Premium avatars", grid(PREMIUM_AVATARS.map(a => it(a[0], "Avatar", "av:" + a[0], a[1]))))}
      ${pfxCard("Premium colours", grid(PREMIUM_COLORS.map(c => it(`<i class="sw" style="background:${c[0]}"></i>`, "Colour", "col:" + c[0], c[1]))))}
      ${pfxCard("Avatar frames", grid(FRAMES.filter(f => f[0] !== "none").map(f => it(`<span class="avatar emo fr-${f[0]}" style="--av:${profile.color}">${profile.avatar}</span>`, f[1] + " frame", "frame:" + f[0], FRAME_COST[f[0]], "or reach Lv " + f[2]))))}`;
  }

  return `${pfxCard("Sound & looks", pfxSwitch(!sfx.muted, "sfx.toggle();paintProfile()", "🔊", "Sound effects", "Game sounds and music cues") + pfxSwitch(document.documentElement.dataset.theme === "light", "toggleTheme();paintProfile()", "☀️", "Light theme", "Switch between light and dark") + pfxSwitch(document.body.classList.contains("calm"), "toggleCalm()", "🌙", "Calm mode", "Fewer animations, easier on slow phones") + pfxSwitch(lite, "toggleLite()", "🏏", "Cricket light graphics", "Smoother 3D on weaker devices"))}
    ${pfxCard("Language", `<div class="pfx-set"><span class="pfx-ic">🌐</span><div><b>App language</b><small>Home screen text</small></div><select onchange="setLang(this.value)"><option value="en"${lang === "en" ? " selected" : ""}>English</option><option value="hi"${lang === "hi" ? " selected" : ""}>हिन्दी</option><option value="te"${lang === "te" ? " selected" : ""}>తెలుగు</option></select></div>`)}
    ${pfxCard("App & data", `<div class="m-actions">${canInstall() ? '<button onclick="installApp()">📲 Install app</button>' : ""}<button class="ghost" onclick="askResetStats()">🗑️ Reset my stats</button></div>`)}`;
}
// The window frame (tabs + Done button) is built once; switching a tab only swaps the body, so nothing jumps or freezes.
function paintProfile() {
  const tabs = $("pfTabs"), body = $("pfBody");
  if (!tabs || !body) return false;
  tabs.querySelectorAll("button").forEach(b => { const on = b.dataset.tab === profTab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
  const keep = body.scrollTop;
  body.innerHTML = profTabBody();
  body.scrollTop = keep;
  return true;
}
function openProfile(tab) {
  if (typeof tab === "string") {
    const changed = tab !== profTab; profTab = tab;
    if (modalKey === "profile" && paintProfile()) { if (changed) { const b = $("pfBody"); b.scrollTop = 0; $("modalBox").scrollTop = 0; } return; }
  }
  else if (modalKey === "profile" && paintProfile()) return;
  openModal("profile", `<div class="pf-tabs" id="pfTabs" role="tablist">${PROF_TABS.map(t => `<button type="button" role="tab" data-tab="${t[0]}" class="${t[0] === profTab ? "on" : ""}" aria-selected="${t[0] === profTab}" onclick="openProfile('${t[0]}')"><span>${t[1]}</span>${t[2]}</button>`).join("")}</div><div class="pf-body" id="pfBody">${profTabBody()}</div><div class="m-actions pf-done"><button class="green" onclick="closeModal();renderProfileCard()">Done</button></div>`);
  $("modalBox").classList.add("pf-modal");
  $("modalBox").scrollTop = 0;
}
function pickAvatar(a) { if (PREMIUM_AVATARS.find(x => x[0] === a) && !owned("av:" + a)) return toast("🔒 Buy this avatar in the Shop."); profile.avatar = a; saveProfile(); paintProfile(); }
function pickColor(c) { if (PREMIUM_COLORS.find(x => x[0] === c) && !owned("col:" + c)) return toast("🔒 Buy this colour in the Shop."); profile.color = c; saveProfile(); paintProfile(); }
function pickFrame(f) { if (!FRAMES.find(x => x[0] === f)) return; if (!frameOk(f)) return toast("🔒 Reach the level or buy this frame in the Shop.");  profile.frame = f; saveProfile(); paintProfile(); }
function pickFav(g) { profile.fav = profile.fav === g ? "" : g; saveProfile(); paintProfile(); }
function setStatus(v) { profile.status = v.replace(/[<>]/g, "").slice(0, 30); saveProfile(); }
function toggleCalm() { const on = document.body.classList.toggle("calm"); localStorage.setItem("gameZoneCalm", on ? "1" : "0"); paintProfile(); }
function toggleLite() { localStorage.setItem("gameZoneLite", localStorage.getItem("gameZoneLite") === "1" ? "0" : "1"); toast("Applies the next time Cricket opens."); paintProfile(); }
function askResetStats() {
  openModal("reset", `<div class="m-emoji">🗑️</div><h3>Reset stats?</h3><p>Wins, games played and streaks go back to zero. Candy progress and daily bonus XP stay.</p><div class="m-actions"><button class="red" onclick="resetStats()">Yes, reset</button><button class="ghost" onclick="openProfile('set')">Cancel</button></div>`);
}
function resetStats() { stats = { played: {}, wins: {}, streak: 0, best: 0, pts: {}, recent: [] }; localStorage.setItem("gameZoneStats", JSON.stringify(stats)); renderProfileCard(); toast("Stats reset."); openProfile("me"); }
function shareProfile() {
  const li = levelInfo(), name = localStorage.getItem("gameZonePlayerName") || "Player";
  const text = `${profile.avatar} ${name} · ${li.icon} ${li.rank} Lv ${li.L} · 🏆 ${sumObj(stats.wins)} wins · 🎮 ${sumObj(stats.played)} played · ⭐ ${candyStarsTotal()} candy stars. Play with me on Nandan Game Zone! ${location.origin}`;
  if (navigator.share) navigator.share({ title: "My Nandan Game Zone card", text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast("Profile card copied!")).catch(() => toast(text));
}

// ---- languages (main screens) ----
const I18N = {
  en: { hero_title: "Game night, <em>wherever</em> your friends are.", hero_lead: "Start a private room, share the code and play together. Cricket, Ludo, UNO, racing and more, right in your browser.", name_label: "Your name", create_room: "Create a room", or_join: "or join a friend", join: "Join", pill1: "1–6 players", pill2: "No sign-up", pill3: "Works on phones", leave: "Leave", lobby_btn: "← Lobby", restart: "Restart game", privacy: "Privacy", terms: "Terms", report: "Report a problem", down_title: "We can't reach the game server", down_text: "It may be waking up (free hosting sleeps when nobody is playing). Your room is safe and we keep trying." },
  hi: { hero_title: "गेम नाइट, <em>जहाँ भी</em> आपके दोस्त हों।", hero_lead: "प्राइवेट रूम बनाएँ, कोड शेयर करें और साथ खेलें। क्रिकेट, लूडो, UNO, रेसिंग और बहुत कुछ, सीधे आपके ब्राउज़र में।", name_label: "आपका नाम", create_room: "रूम बनाएँ", or_join: "या दोस्त के रूम में जुड़ें", join: "जुड़ें", pill1: "1–6 खिलाड़ी", pill2: "साइन-अप नहीं", pill3: "फ़ोन पर चलता है", leave: "छोड़ें", lobby_btn: "← लॉबी", restart: "गेम फिर शुरू करें", privacy: "गोपनीयता", terms: "शर्तें", report: "समस्या बताएँ", down_title: "गेम सर्वर से संपर्क नहीं हो पा रहा", down_text: "हो सकता है वह जाग रहा हो (मुफ़्त होस्टिंग खाली होने पर सो जाती है)। आपका रूम सुरक्षित है, हम कोशिश करते रहेंगे।" },
  te: { hero_title: "గేమ్ నైట్, మీ స్నేహితులు <em>ఎక్కడ ఉన్నా</em>.", hero_lead: "ప్రైవేట్ రూమ్ సృష్టించండి, కోడ్ షేర్ చేయండి, కలిసి ఆడండి. క్రికెట్, లూడో, UNO, రేసింగ్ మరియు మరిన్ని, నేరుగా మీ బ్రౌజర్‌లో.", name_label: "మీ పేరు", create_room: "రూమ్ సృష్టించండి", or_join: "లేదా స్నేహితుని రూమ్‌లో చేరండి", join: "చేరండి", pill1: "1–6 ఆటగాళ్లు", pill2: "సైన్-అప్ అవసరం లేదు", pill3: "ఫోన్లలో పనిచేస్తుంది", leave: "వదిలి వెళ్ళండి", lobby_btn: "← లాబీ", restart: "గేమ్ మళ్లీ ప్రారంభించండి", privacy: "గోప్యత", terms: "నిబంధనలు", report: "సమస్యను నివేదించండి", down_title: "గేమ్ సర్వర్‌ను చేరుకోలేకపోతున్నాం", down_text: "ఇది నిద్ర నుండి లేస్తుండవచ్చు (ఉచిత హోస్టింగ్ ఎవరూ ఆడకపోతే నిద్రపోతుంది). మీ రూమ్ సురక్షితం, మేము ప్రయత్నిస్తూనే ఉంటాము." }
};
function applyLang() {
  const l = localStorage.getItem("gameZoneLang") || "en", d = I18N[l] || I18N.en;
  document.documentElement.lang = l;
  document.querySelectorAll("[data-i18n]").forEach(el => { const v = d[el.dataset.i18n] || I18N.en[el.dataset.i18n]; if (v) el.innerHTML = v; });
}
function setLang(l) { localStorage.setItem("gameZoneLang", l); applyLang(); }
