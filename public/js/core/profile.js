// Player profile: avatar, frame, colour, status, level / XP / rank, badges, per-game stats, daily reward, settings.
const AVATARS = ["😀","😎","🤠","🥳","🤖","👾","🦊","🐯","🐼","🦁","🐸","🐵","🦄","🐙","🔥","⚡","🌟","🍀","🚀","🎮","🏏","🎲","🏆","👑"];
const AV_COLORS = ["#5b7cff", "#e0475b", "#12a36b", "#f59e0b", "#8a5cff", "#0ea5a4", "#ec4899", "#64748b"];
const readJson = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || "{}")); } catch (e) { return d; } };
let profile = readJson("gameZoneProfile", { avatar: "😀", color: "#5b7cff", skin: "classic", frame: "none", status: "", fav: "", bonusXp: 0, lastDaily: "", dayStreak: 0, since: 0 });
let stats = readJson("gameZoneStats", { played: {}, wins: {}, streak: 0, best: 0 });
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
const frameOk = f => { const x = FRAMES.find(a => a[0] === f); return !!x && levelInfo().L >= x[2]; };
const saveProfile = () => localStorage.setItem("gameZoneProfile", JSON.stringify(profile));
function recordResult(game, won) {
  const before = levelInfo().L;
  stats.played[game] = (stats.played[game] || 0) + 1;
  if (won) { stats.wins[game] = (stats.wins[game] || 0) + 1; stats.streak++; stats.best = Math.max(stats.best, stats.streak); } else stats.streak = 0;
  localStorage.setItem("gameZoneStats", JSON.stringify(stats)); renderProfileCard();
  const after = levelInfo();
  if (after.L > before) { toast("🎉 Level up! You are now level " + after.L + " · " + after.rank); try { vfx.confetti(120); sfx.play("win"); } catch (e) {} }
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
  ["lvl5", "⭐", "Rising star", "Reach level 5", () => levelInfo().L >= 5]
];

// ---- daily reward ----
const dayKey = d => d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
const dailyReady = () => profile.lastDaily !== dayKey(new Date());
function claimDaily() {
  if (!dailyReady()) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  profile.dayStreak = profile.lastDaily === dayKey(y) ? (profile.dayStreak || 0) + 1 : 1;
  const bonus = 20 + Math.min(profile.dayStreak, 7) * 5;
  profile.lastDaily = dayKey(new Date()); profile.bonusXp = (profile.bonusXp || 0) + bonus; saveProfile();
  toast("🎁 Daily reward +" + bonus + " XP · " + profile.dayStreak + "-day streak"); try { vfx.confetti(60); sfx.play("coin"); } catch (e) {}
  renderProfileCard(); if (modalKey === "profile") paintProfile();
}

function avFrameHtml(big) { const f = frameOk(profile.frame) && profile.frame !== "none" ? " fr-" + profile.frame : ""; return `<span class="avatar emo${f}${big ? " big" : ""}" style="--av:${profile.color}">${profile.avatar}</span>`; }
function renderProfileCard() {
  const el = $("profileCard"); if (!el) return;
  const li = levelInfo(), name = localStorage.getItem("gameZonePlayerName") || $("playerName")?.value || "New player", favInfo = GAME_INFO[profile.fav];
  el.innerHTML = `<div class="pc-top">${avFrameHtml()}<div class="pc-id"><b>${escapeHtml(name)}</b><span class="pc-rank">${li.icon} ${li.rank} · Lv ${li.L}</span>${profile.status ? `<em>“${escapeHtml(profile.status)}”</em>` : ""}</div><button class="secondary" onclick="openProfile()">Profile</button></div>
    <div class="pc-xp" title="${li.xp} XP"><i style="width:${li.pct}%"></i><span>${li.xp - li.a} / ${li.b - li.a} XP to level ${li.L + 1}</span></div>
    <div class="pc-chips"><span>🏆 ${sumObj(stats.wins)}<small>wins</small></span><span>🎮 ${sumObj(stats.played)}<small>played</small></span><span>⭐ ${candyStarsTotal()}<small>candy</small></span><span>🔥 ${stats.streak}<small>streak</small></span>${favInfo ? `<span>${favInfo.emoji}<small>favourite</small></span>` : ""}</div>
    ${dailyReady() ? `<button class="pc-daily" onclick="claimDaily()">🎁 Claim daily reward <b>+${20 + Math.min((profile.dayStreak || 0) + 1, 7) * 5} XP</b></button>` : ""}`;
}

// ---- profile window (tabs) ----
let profTab = "me";
const PROF_TABS = [["me", "👤", "Me"], ["style", "🎨", "Style"], ["stats", "📊", "Stats"], ["badges", "🏅", "Badges"], ["set", "⚙️", "Settings"]];
function profTabBody() {
  const li = levelInfo(), lang = localStorage.getItem("gameZoneLang") || "en", lite = localStorage.getItem("gameZoneLite") === "1";
  if (profTab === "me") {
    const name = localStorage.getItem("gameZonePlayerName") || $("playerName")?.value || "";
    const unlocked = BADGES.filter(b => b[4]()).length, days = Math.max(1, Math.round((Date.now() - profile.since) / 864e5));
    return `<div class="pf-hero">${avFrameHtml(true)}<div><h3>${escapeHtml(name || "Player")}</h3><div class="pc-rank">${li.icon} ${li.rank} · Level ${li.L}</div>${profile.status ? `<em>“${escapeHtml(profile.status)}”</em>` : ""}</div></div>
      <div class="pc-xp big"><i style="width:${li.pct}%"></i><span>${li.xp - li.a} / ${li.b - li.a} XP to level ${li.L + 1}</span></div>
      <div class="pf-grid"><div><b>${sumObj(stats.wins)}</b><small>Wins</small></div><div><b>${sumObj(stats.played)}</b><small>Games</small></div><div><b>${sumObj(stats.played) ? Math.round(sumObj(stats.wins) / sumObj(stats.played) * 100) : 0}%</b><small>Win rate</small></div><div><b>${stats.best}</b><small>Best streak</small></div><div><b>${unlocked}/${BADGES.length}</b><small>Badges</small></div><div><b>${days}d</b><small>Playing</small></div></div>
      <div class="pf-daily ${dailyReady() ? "ready" : ""}"><div><b>🎁 Daily reward</b><small>${dailyReady() ? "Ready to claim! Streak days give more XP." : "Come back tomorrow · " + (profile.dayStreak || 0) + "-day streak"}</small></div>${dailyReady() ? '<button class="green" onclick="claimDaily()">Claim</button>' : '<span class="pf-done">✓ Claimed</span>'}</div>
      <div class="m-actions"><button onclick="shareProfile()">📤 Share my card</button></div>`;
  }
  if (profTab === "style") {
    return `<div class="m-label">Avatar</div><div class="av-grid">${AVATARS.map(a => `<button class="${a === profile.avatar ? "on" : ""}" onclick="pickAvatar('${a}')" aria-label="Avatar ${a}">${a}</button>`).join("")}</div>
      <div class="m-label">Colour</div><div class="col-grid">${AV_COLORS.map(c => `<button class="${c === profile.color ? "on" : ""}" style="background:${c}" onclick="pickColor('${c}')" aria-label="Colour ${c}"></button>`).join("")}</div>
      <div class="m-label">Avatar frame <small>(unlock with levels)</small></div><div class="fr-row">${FRAMES.map(([k, n, lv]) => { const ok = li.L >= lv; return `<button class="fr-pick${k === profile.frame ? " on" : ""}" ${ok ? "" : "disabled"} onclick="pickFrame('${k}')"><span class="avatar emo ${k !== "none" ? "fr-" + k : ""}" style="--av:${profile.color}">${ok ? profile.avatar : "🔒"}</span><small>${ok ? n : "Lv " + lv}</small></button>`; }).join("")}</div>
      <div class="m-label">Status line</div><input id="profStatus" maxlength="30" placeholder="e.g. Ready for one more match" value="${escapeHtml(profile.status || "")}" oninput="setStatus(this.value)">
      <div class="m-label">Favourite game</div><div class="pick-row">${Object.entries(GAME_INFO).map(([g, x]) => `<button class="pick${g === profile.fav ? " on" : ""}" onclick="pickFav('${g}')"><span class="e">${x.emoji}</span>${x.short}</button>`).join("")}</div>`;
  }
  if (profTab === "stats") {
    const rows = Object.entries(GAME_INFO).map(([g, x]) => { const p = stats.played[g] || 0, w = stats.wins[g] || 0, r = p ? Math.round(w / p * 100) : 0; return `<div class="st-row"><span class="e">${x.emoji}</span><div class="st-mid"><b>${x.short}</b><div class="st-bar"><i style="width:${r}%"></i></div></div><div class="st-num"><b>${w}/${p}</b><small>${r}% wins</small></div></div>`; }).join("");
    const stars = candyStarsTotal(), lv = (() => { try { return candyLoad().unlocked; } catch (e) { return 1; } })();
    return `<div class="st-list">${rows}<div class="st-row"><span class="e">🍬</span><div class="st-mid"><b>Candy Crush</b><div class="st-bar candy"><i style="width:${Math.min(100, Math.round(lv / 60 * 100))}%"></i></div></div><div class="st-num"><b>⭐ ${stars}</b><small>level ${lv}/60</small></div></div></div>`;
  }
  if (profTab === "badges") {
    return `<p class="muted small" style="margin:0 0 10px">${BADGES.filter(b => b[4]()).length} of ${BADGES.length} unlocked</p><div class="bd-grid">${BADGES.map(b => { const ok = b[4](); return `<div class="bd${ok ? " on" : ""}"><span>${ok ? b[1] : "🔒"}</span><b>${b[2]}</b><small>${b[3]}</small></div>`; }).join("")}</div>`;
  }
  return `<div class="prof-row"><span>🔊 Sound effects</span><button class="secondary sound-btn${sfx.muted ? " off" : ""}" onclick="sfx.toggle()" aria-label="Toggle sound"></button></div>
    <div class="prof-row"><span>🌙 Calm mode (fewer animations)</span><button class="secondary" onclick="toggleCalm()">${document.body.classList.contains("calm") ? "On" : "Off"}</button></div>
    <div class="prof-row"><span>🎨 Light / dark theme</span><button class="secondary" onclick="toggleTheme();openProfile('set')">Switch</button></div>
    <div class="prof-row"><span>🏏 Cricket light graphics</span><button class="secondary" onclick="toggleLite()">${lite ? "On" : "Off"}</button></div>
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
function pickAvatar(a) { profile.avatar = a; saveProfile(); paintProfile(); }
function pickColor(c) { profile.color = c; saveProfile(); paintProfile(); }
function pickFrame(f) { if (!FRAMES.find(x => x[0] === f) || !frameOk(f)) return; profile.frame = f; saveProfile(); paintProfile(); }
function pickFav(g) { profile.fav = profile.fav === g ? "" : g; saveProfile(); paintProfile(); }
function setStatus(v) { profile.status = v.replace(/[<>]/g, "").slice(0, 30); saveProfile(); }
function toggleCalm() { const on = document.body.classList.toggle("calm"); localStorage.setItem("gameZoneCalm", on ? "1" : "0"); paintProfile(); }
function toggleLite() { localStorage.setItem("gameZoneLite", localStorage.getItem("gameZoneLite") === "1" ? "0" : "1"); toast("Applies the next time Cricket opens."); paintProfile(); }
function askResetStats() {
  openModal("reset", `<div class="m-emoji">🗑️</div><h3>Reset stats?</h3><p>Wins, games played and streaks go back to zero. Candy progress and daily bonus XP stay.</p><div class="m-actions"><button class="red" onclick="resetStats()">Yes, reset</button><button class="ghost" onclick="openProfile('set')">Cancel</button></div>`);
}
function resetStats() { stats = { played: {}, wins: {}, streak: 0, best: 0 }; localStorage.setItem("gameZoneStats", JSON.stringify(stats)); renderProfileCard(); toast("Stats reset."); openProfile("me"); }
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
