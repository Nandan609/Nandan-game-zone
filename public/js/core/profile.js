// Player profile: avatar, frame, colour, status, level / XP / rank, badges, per-game stats, daily reward, settings.
const AVATARS = ["😀","😎","🤠","🥳","🤖","👾","🦊","🐯","🐼","🦁","🐸","🐵","🦄","🐙","🔥","⚡","🌟","🍀","🚀","🎮","🏏","🎲","🏆","👑"];
const AV_COLORS = ["#5b7cff", "#e0475b", "#12a36b", "#f59e0b", "#8a5cff", "#0ea5a4", "#ec4899", "#64748b"];
const readJson = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || "{}")); } catch (e) { return d; } };
let profile = readJson("gameZoneProfile", { avatar: "😀", color: "#5b7cff", skin: "classic", frame: "none", status: "", fav: "", bonusXp: 0, lastDaily: "", dayStreak: 0, since: 0, pts: 0, spent: 0, owned: [], banner: "", title: "", history: [], gpts: {} });
let stats = readJson("gameZoneStats", { played: {}, wins: {}, streak: 0, best: 0 });
if (!profile.since) { profile.since = Date.now(); localStorage.setItem("gameZoneProfile", JSON.stringify(profile)); }

// ---- levels, ranks, frames ----
const RANKS = [[1, "Rookie", "🥉"], [3, "Challenger", "🥈"], [6, "Pro", "🥇"], [10, "Champion", "🏆"], [15, "Legend", "👑"]];
const FRAMES = [["none", "None", 1], ["gold", "Gold", 2], ["neon", "Neon", 3], ["fire", "Fire", 5], ["rainbow", "Rainbow", 8], ["galaxy", "Galaxy", 12]];
const sumObj = o => Object.values(o).reduce((a, b) => a + b, 0);
function candyStarsTotal() { try { return typeof candyLoad === "function" ? sumObj(candyLoad().stars) : 0; } catch (e) { return 0; } }
const xpTotal = () => sumObj(stats.played) * 10 + sumObj(stats.wins) * 25 + candyStarsTotal() * 5 + (profile.bonusXp || 0) + Math.floor((profile.pts || 0) / 5);
const xpForLevel = L => 50 * (L - 1) * L;                       // total XP needed to reach level L
function levelInfo() {
  const xp = xpTotal(); let L = 1; while (xp >= xpForLevel(L + 1)) L++;
  const a = xpForLevel(L), b = xpForLevel(L + 1), rank = [...RANKS].reverse().find(r => L >= r[0]);
  return { xp, L, a, b, pct: Math.round((xp - a) / (b - a) * 100), rank: rank[1], icon: rank[2] };
}
const profilePayload = () => { const li = levelInfo(); return { avatar: profile.avatar, color: profile.color, frame: frameOk(profile.frame) ? profile.frame : "none", lvl: li.L, status: profile.status || "" }; };
const frameOk = f => { const x = FRAMES.find(a => a[0] === f); return !!x && levelInfo().L >= x[2]; };
const saveProfile = () => localStorage.setItem("gameZoneProfile", JSON.stringify(profile));
// ---- points: 1st place earns the most, 2nd and 3rd less, the last place earns nothing ----
const balance = () => Math.max(0, (profile.pts || 0) - (profile.spent || 0));
// n = number of players/racers, place = 1..n. 2 players: 100 / 0. 3: 100 / 50 / 0. 4: 100 / 67 / 33 / 0. 6: 100 / 80 / 60 / 40 / 20 / 0.
function placePoints(place, n) { if (n <= 1) return 50; if (place >= n) return 0; return Math.round(100 * (n - place) / (n - 1)); }
const ORDW = ["1st", "2nd", "3rd", "4th", "5th", "6th"];
function awardPoints(amount, game, label) {
  amount = Math.max(0, Math.round(amount)); if (!amount) return 0;
  profile.pts = (profile.pts || 0) + amount;
  profile.gpts = profile.gpts || {}; profile.gpts[game] = (profile.gpts[game] || 0) + amount;
  profile.history = [{ g: game, t: label || "", p: amount, at: Date.now() }, ...(profile.history || [])].slice(0, 12);
  saveProfile(); return amount;
}
function recordResult(game, won, place, n, pointsOverride) {
  const before = levelInfo().L;
  stats.played[game] = (stats.played[game] || 0) + 1;
  if (won) { stats.wins[game] = (stats.wins[game] || 0) + 1; stats.streak++; stats.best = Math.max(stats.best, stats.streak); } else stats.streak = 0;
  localStorage.setItem("gameZoneStats", JSON.stringify(stats));
  const pts = pointsOverride !== undefined ? pointsOverride : placePoints(place || (won ? 1 : n || 2), n || 2);
  const label = pointsOverride !== undefined ? "" : (n > 1 ? ORDW[(place || 1) - 1] + " of " + n : "Solo");
  const got = awardPoints(pts, game, label);
  renderProfileCard();
  const after = levelInfo();
  if (after.L > before) { toast("🎉 Level up! You are now level " + after.L + " · " + after.rank); try { vfx.confetti(120); sfx.play("win"); } catch (e) {} }
  return got;
}
// Candy Crush: points for finishing a level (more for stars, a little for replays)
function awardCandy(level, stars, firstTime) {
  const got = awardPoints(firstTime ? 30 + stars * 15 : 5 + stars * 3, "candy", "Level " + level + " · " + stars + "★");
  if (got) setTimeout(() => toast("💎 +" + got + " points"), 900);
  renderProfileCard();
}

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
  ["pts500", "💎", "Point collector", "Earn 500 points", () => (profile.pts || 0) >= 500],
  ["pts2500", "💠", "Point tycoon", "Earn 2500 points", () => (profile.pts || 0) >= 2500],
  ["shop", "🛍️", "Shopper", "Buy a reward", () => (profile.owned || []).length >= 1]
];

// ---- daily reward ----
const dayKey = d => d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
const dailyReady = () => profile.lastDaily !== dayKey(new Date());
function claimDaily() {
  if (!dailyReady()) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  profile.dayStreak = profile.lastDaily === dayKey(y) ? (profile.dayStreak || 0) + 1 : 1;
  const bonus = 20 + Math.min(profile.dayStreak, 7) * 5;
  profile.lastDaily = dayKey(new Date()); profile.bonusXp = (profile.bonusXp || 0) + bonus; awardPoints(bonus, "daily", "Daily reward"); saveProfile();
  toast("🎁 Daily reward +" + bonus + " XP & +" + bonus + " points · " + profile.dayStreak + "-day streak"); try { vfx.confetti(60); sfx.play("coin"); } catch (e) {}
  renderProfileCard(); if (modalKey === "profile") paintProfile();
}

// ---- rewards you can buy with points ----
const BANNERS = [["", "Classic", 0, "linear-gradient(135deg,#3b2a8f,#1d6f9c)"], ["sunset", "Sunset", 150, "linear-gradient(135deg,#ff7a18,#e11d74 55%,#6a2cff)"], ["aurora", "Aurora", 250, "linear-gradient(135deg,#00e5a8,#1b8cff 50%,#9b5cff)"], ["midnight", "Midnight", 250, "linear-gradient(135deg,#050816,#1b1f5e 55%,#5b2a9c)"], ["lava", "Lava", 400, "linear-gradient(135deg,#2b0b0b,#ff3d00 55%,#ffd84a)"], ["galaxy", "Galaxy", 600, "radial-gradient(circle at 20% 20%,#ff5cf0,transparent 40%),radial-gradient(circle at 80% 70%,#22d3ee,transparent 45%),#0b0626"]];
const TITLES = [["Rookie", 0], ["Speed Demon", 200], ["Cricket King", 200], ["Ludo Master", 200], ["Card Shark", 200], ["Space Ace", 200], ["Candy Crusher", 200], ["Zone Legend", 800]];
const PREMIUM_AVATARS = ["🐉", "🦅", "💎", "🛸", "🧿", "🎩"];
const owns = id => (profile.owned || []).includes(id);
function buyItem(id, cost) {
  if (owns(id)) return;
  if (balance() < cost) { toast("Not enough points. Win games to earn more!"); return; }
  profile.spent = (profile.spent || 0) + cost; (profile.owned = profile.owned || []).push(id); saveProfile();
  toast("🛍️ Unlocked! Tap Equip to use it."); try { vfx.confetti(70); sfx.play("coin"); } catch (e) {}
  renderProfileCard(); paintProfile();
}
function equipItem(kind, val) { profile[kind] = val; saveProfile(); renderProfileCard(); paintProfile(); }
const bannerCss = id => (BANNERS.find(b => b[0] === id) || BANNERS[0])[3];
const isPremiumAvatar = a => PREMIUM_AVATARS.includes(a);
function avatarOk() { if (isPremiumAvatar(profile.avatar) && !owns("av:" + profile.avatar)) { profile.avatar = "😀"; saveProfile(); } }

function avFrameHtml(big) { const f = frameOk(profile.frame) && profile.frame !== "none" ? " fr-" + profile.frame : ""; return `<span class="avatar emo${f}${big ? " big" : ""}" style="--av:${profile.color}">${profile.avatar}</span>`; }
const myTitle = () => (profile.title && owns("ti:" + profile.title)) || profile.title === "Rookie" ? profile.title : "";
const myBanner = () => (profile.banner && owns("bn:" + profile.banner) ? profile.banner : "");
function levelRing(li, size) {
  const r = size / 2 - 6, c = 2 * Math.PI * r, off = c * (1 - li.pct / 100);
  return `<svg class="lv-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs><linearGradient id="lvg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset=".5" stop-color="#7c4dff"/><stop offset="1" stop-color="#ff2e93"/></linearGradient></defs><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="lv-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="lv-fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="lv-num"><small>LEVEL</small><b>${li.L}</b></div>`;
}
function renderProfileCard() {
  const el = $("profileCard"); if (!el) return;
  avatarOk();
  const li = levelInfo(), name = localStorage.getItem("gameZonePlayerName") || $("playerName")?.value || "New player", favInfo = GAME_INFO[profile.fav], bn = myBanner(), ti = myTitle();
  el.style.setProperty("--bn", bannerCss(bn));
  el.innerHTML = `<div class="pc-banner"></div><div class="pc-top">${avFrameHtml()}<div class="pc-id"><b>${escapeHtml(name)}</b><span class="pc-rank">${li.icon} ${li.rank} · Lv ${li.L}</span>${ti ? `<span class="pc-title">${escapeHtml(ti)}</span>` : ""}${profile.status ? `<em>“${escapeHtml(profile.status)}”</em>` : ""}</div><button class="secondary" onclick="openProfile()">Profile</button></div>
    <div class="pc-xp" title="${li.xp} XP"><i style="width:${li.pct}%"></i><span>${li.xp - li.a} / ${li.b - li.a} XP to level ${li.L + 1}</span></div>
    <div class="pc-chips"><span class="pts">💎 ${balance()}<small>points</small></span><span>🏆 ${sumObj(stats.wins)}<small>wins</small></span><span>🎮 ${sumObj(stats.played)}<small>played</small></span><span>⭐ ${candyStarsTotal()}<small>candy</small></span><span>🔥 ${stats.streak}<small>streak</small></span>${favInfo ? `<span>${favInfo.emoji}<small>favourite</small></span>` : ""}</div>
    ${dailyReady() ? `<button class="pc-daily" onclick="claimDaily()">🎁 Claim daily reward <b>+${20 + Math.min((profile.dayStreak || 0) + 1, 7) * 5} XP & points</b></button>` : ""}`;
}

// ---- profile window (tabs) ----
let profTab = "me";
const PROF_TABS = [["me", "👤", "Me"], ["style", "🎨", "Style"], ["stats", "📊", "Stats"], ["badges", "🏅", "Badges"], ["shop", "🛍️", "Rewards"], ["set", "⚙️", "Settings"]];
const switchRow = (icon, label, sub, on, fn) => `<div class="sw-row"><div class="sw-ic">${icon}</div><div class="sw-tx"><b>${label}</b><small>${sub}</small></div><button type="button" class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" onclick="${fn}"><i></i></button></div>`;
function shopCard(kind, id, name, cost, preview, current) {
  const key = (kind === "banner" ? "bn:" : kind === "title" ? "ti:" : "av:") + id, have = cost === 0 || owns(key), eq = current === id;
  return `<div class="shop-card${eq ? " eq" : ""}${have ? " own" : ""}">${preview}<b>${escapeHtml(name)}</b>${have ? (eq ? '<span class="shop-eq">✓ Equipped</span>' : `<button class="green" onclick="equipItem('${kind === "banner" ? "banner" : kind === "title" ? "title" : "avatar"}','${id}')">Equip</button>`) : `<button class="${balance() >= cost ? "buy" : "secondary"}" onclick="buyItem('${key}',${cost})">💎 ${cost}</button>`}</div>`;
}
function profTabBody() {
  avatarOk();
  const li = levelInfo(), lang = localStorage.getItem("gameZoneLang") || "en", lite = localStorage.getItem("gameZoneLite") === "1", calm = document.body.classList.contains("calm");
  const wins = sumObj(stats.wins), played = sumObj(stats.played), rate = played ? Math.round(wins / played * 100) : 0;
  if (profTab === "me") {
    const name = localStorage.getItem("gameZonePlayerName") || $("playerName")?.value || "";
    const unlocked = BADGES.filter(b => b[4]()).length, days = Math.max(1, Math.round((Date.now() - profile.since) / 864e5));
    const bn = myBanner(), ti = myTitle();
    const hist = (profile.history || []).slice(0, 5).map(h => { const gi = GAME_INFO[h.g]; return `<div class="hs-row"><span class="e">${gi ? gi.emoji : h.g === "candy" ? "🍬" : "🎁"}</span><div><b>${gi ? gi.short : h.g === "candy" ? "Candy Crush" : "Bonus"}</b><small>${escapeHtml(h.t || "")}</small></div><em>+${h.p}</em></div>`; }).join("");
    return `<div class="pf-banner" style="--bn:${bannerCss(bn)}"><div class="pf-ava">${avFrameHtml(true)}</div><div class="pf-who"><h3>${escapeHtml(name || "Player")}</h3>${ti ? `<span class="pc-title">${escapeHtml(ti)}</span>` : ""}<div class="pc-rank">${li.icon} ${li.rank}</div>${profile.status ? `<em>“${escapeHtml(profile.status)}”</em>` : ""}</div><div class="lv-wrap">${levelRing(li, 86)}</div></div>
      <div class="pc-xp big"><i style="width:${li.pct}%"></i><span>${li.xp - li.a} / ${li.b - li.a} XP to level ${li.L + 1}</span></div>
      <div class="pf-pts"><div><small>POINTS</small><b>💎 ${balance()}</b></div><div><small>EARNED</small><b>${profile.pts || 0}</b></div><button class="green" onclick="openProfile('shop')">Spend 🛍️</button></div>
      <div class="pf-grid"><div><i>🏆</i><b>${wins}</b><small>Wins</small></div><div><i>🎮</i><b>${played}</b><small>Games</small></div><div><i>📈</i><b>${rate}%</b><small>Win rate</small></div><div><i>🔥</i><b>${stats.best}</b><small>Best streak</small></div><div><i>🏅</i><b>${unlocked}/${BADGES.length}</b><small>Badges</small></div><div><i>📅</i><b>${days}d</b><small>Playing</small></div></div>
      ${hist ? `<div class="m-label">Recent points</div><div class="hs-list">${hist}</div>` : `<p class="muted small pf-tip">Win games to earn points: 1st place earns the most, 2nd and 3rd less, last place earns none.</p>`}
      <div class="pf-daily ${dailyReady() ? "ready" : ""}"><div><b>🎁 Daily reward</b><small>${dailyReady() ? "Ready to claim! Streak days give more." : "Come back tomorrow · " + (profile.dayStreak || 0) + "-day streak"}</small></div>${dailyReady() ? '<button class="green" onclick="claimDaily()">Claim</button>' : '<span class="pf-done">✓ Claimed</span>'}</div>
      <div class="m-actions"><button onclick="shareProfile()">📤 Share my card</button></div>`;
  }
  if (profTab === "style") {
    const avs = AVATARS.concat(PREMIUM_AVATARS);
    return `<div class="pf-preview" style="--bn:${bannerCss(myBanner())}">${avFrameHtml(true)}<div><b>${escapeHtml(localStorage.getItem("gameZonePlayerName") || "Player")}</b><small>${profile.status ? "“" + escapeHtml(profile.status) + "”" : "Your look, live preview"}</small></div></div>
      <div class="m-label">Avatar <small>(💎 ones come from Rewards)</small></div><div class="av-grid">${avs.map(a => { const lock = isPremiumAvatar(a) && !owns("av:" + a); return `<button class="${a === profile.avatar ? "on" : ""}${lock ? " lk" : ""}" ${lock ? "disabled" : ""} onclick="pickAvatar('${a}')" aria-label="Avatar ${a}">${lock ? "🔒" : a}</button>`; }).join("")}</div>
      <div class="m-label">Colour</div><div class="col-grid">${AV_COLORS.map(c => `<button class="${c === profile.color ? "on" : ""}" style="background:${c}" onclick="pickColor('${c}')" aria-label="Colour ${c}"></button>`).join("")}</div>
      <div class="m-label">Avatar frame <small>(unlock with levels)</small></div><div class="fr-row">${FRAMES.map(([k, n, lv]) => { const ok = li.L >= lv; return `<button class="fr-pick${k === profile.frame ? " on" : ""}" ${ok ? "" : "disabled"} onclick="pickFrame('${k}')"><span class="avatar emo ${k !== "none" ? "fr-" + k : ""}" style="--av:${profile.color}">${ok ? profile.avatar : "🔒"}</span><small>${ok ? n : "Lv " + lv}</small></button>`; }).join("")}</div>
      <div class="m-label">Status line</div><input id="profStatus" maxlength="30" placeholder="e.g. Ready for one more match" value="${escapeHtml(profile.status || "")}" oninput="setStatus(this.value)">
      <div class="m-label">Favourite game</div><div class="pick-row">${Object.entries(GAME_INFO).map(([g, x]) => `<button class="pick${g === profile.fav ? " on" : ""}" onclick="pickFav('${g}')"><span class="e">${x.emoji}</span>${x.short}</button>`).join("")}</div>`;
  }
  if (profTab === "stats") {
    const cards = Object.entries(GAME_INFO).map(([g, x]) => { const p = stats.played[g] || 0, w = stats.wins[g] || 0, r = p ? Math.round(w / p * 100) : 0, gp = (profile.gpts || {})[g] || 0; return `<div class="gs-card"><div class="gs-ring" style="--p:${r}"><span>${x.emoji}</span></div><b>${x.short}</b><small>${w} wins · ${p} played</small><em>${r}% · 💎 ${gp}</em></div>`; }).join("");
    const stars = candyStarsTotal(), lv = (() => { try { return candyLoad().unlocked; } catch (e) { return 1; } })(), cp = (profile.gpts || {}).candy || 0;
    return `<div class="stat-hero"><div><b>${wins}</b><small>Total wins</small></div><div><b>${rate}%</b><small>Win rate</small></div><div><b>${profile.pts || 0}</b><small>Points earned</small></div></div>
      <div class="gs-grid">${cards}<div class="gs-card candy"><div class="gs-ring" style="--p:${Math.min(100, Math.round(lv / 60 * 100))}"><span>🍬</span></div><b>Candy</b><small>⭐ ${stars} · level ${lv}/60</small><em>💎 ${cp}</em></div></div>`;
  }
  if (profTab === "badges") {
    const done = BADGES.filter(b => b[4]()).length;
    return `<div class="bd-head"><b>${done} / ${BADGES.length}</b><div class="st-bar"><i style="width:${Math.round(done / BADGES.length * 100)}%"></i></div></div><div class="bd-grid">${BADGES.map(b => { const ok = b[4](); return `<div class="bd${ok ? " on" : ""}"><span>${ok ? b[1] : "🔒"}</span><b>${b[2]}</b><small>${b[3]}</small></div>`; }).join("")}</div>`;
  }
  if (profTab === "shop") {
    return `<div class="shop-bal"><div><small>YOUR POINTS</small><b>💎 ${balance()}</b></div><p>Earn points by winning. 1st place earns the most, 2nd and 3rd less, last place earns none.</p></div>
      <div class="m-label">Profile banners</div><div class="shop-grid">${BANNERS.map(b => shopCard("banner", b[0], b[1], b[2], `<div class="shop-prev" style="background:${b[3]}"></div>`, profile.banner || "")).join("")}</div>
      <div class="m-label">Titles</div><div class="shop-grid">${TITLES.map(t => shopCard("title", t[0], t[0], t[1], `<div class="shop-prev title">🏷️</div>`, profile.title || "")).join("")}</div>
      <div class="m-label">Premium avatars</div><div class="shop-grid">${PREMIUM_AVATARS.map(a => shopCard("avatar", a, "Avatar", 120, `<div class="shop-prev emo">${a}</div>`, profile.avatar)).join("")}</div>`;
  }
  return `<div class="sw-list">${switchRow("🔊", "Sound effects", "Game sounds and music cues", !sfx.muted, "sfx.toggle();paintProfile()")}${switchRow("🌙", "Calm mode", "Fewer animations, smoother on slow phones", calm, "toggleCalm()")}${switchRow("🏏", "Cricket light graphics", "Applies the next time Cricket opens", lite, "toggleLite()")}${switchRow("🎨", "Light theme", "Switch between light and dark", document.documentElement.dataset.theme === "light", "toggleTheme();openProfile('set')")}</div>
    <div class="prof-row"><span>🌐 Language</span><select onchange="setLang(this.value)"><option value="en"${lang === "en" ? " selected" : ""}>English</option><option value="hi"${lang === "hi" ? " selected" : ""}>हिन्दी</option><option value="te"${lang === "te" ? " selected" : ""}>తెలుగు</option></select></div>
    <div class="m-actions">${canInstall() ? '<button onclick="installApp()">📲 Install app</button>' : ""}<button class="ghost" onclick="askResetStats()">Reset my stats</button></div>`;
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
function pickAvatar(a) { if (isPremiumAvatar(a) && !owns("av:" + a)) return; profile.avatar = a; saveProfile(); paintProfile(); }
function pickColor(c) { profile.color = c; saveProfile(); paintProfile(); }
function pickFrame(f) { if (!FRAMES.find(x => x[0] === f) || !frameOk(f)) return; profile.frame = f; saveProfile(); paintProfile(); }
function pickFav(g) { profile.fav = profile.fav === g ? "" : g; saveProfile(); paintProfile(); }
function setStatus(v) { profile.status = v.replace(/[<>]/g, "").slice(0, 30); saveProfile(); }
function toggleCalm() { const on = document.body.classList.toggle("calm"); localStorage.setItem("gameZoneCalm", on ? "1" : "0"); paintProfile(); }
function toggleLite() { localStorage.setItem("gameZoneLite", localStorage.getItem("gameZoneLite") === "1" ? "0" : "1"); toast("Applies the next time Cricket opens."); paintProfile(); }
function askResetStats() {
  openModal("reset", `<div class="m-emoji">🗑️</div><h3>Reset stats?</h3><p>Wins, games played and streaks go back to zero. Points, rewards, Candy progress and daily bonus XP stay.</p><div class="m-actions"><button class="red" onclick="resetStats()">Yes, reset</button><button class="ghost" onclick="openProfile('set')">Cancel</button></div>`);
}
function resetStats() { stats = { played: {}, wins: {}, streak: 0, best: 0 }; localStorage.setItem("gameZoneStats", JSON.stringify(stats)); renderProfileCard(); toast("Stats reset."); openProfile("me"); }
function shareProfile() {
  const li = levelInfo(), name = localStorage.getItem("gameZonePlayerName") || "Player";
  const text = `${profile.avatar} ${name} · ${li.icon} ${li.rank} Lv ${li.L} · 🏆 ${sumObj(stats.wins)} wins · 💎 ${profile.pts || 0} points · 🎮 ${sumObj(stats.played)} played · ⭐ ${candyStarsTotal()} candy stars. Play with me on Nandan Game Zone! ${location.origin}`;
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
