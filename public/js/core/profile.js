// Player profile (avatar, colour, name), local stats, language and settings.
const AVATARS = ["😀","😎","🤠","🥳","🤖","👾","🦊","🐯","🐼","🦁","🐸","🐵","🦄","🐙","🔥","⚡","🌟","🍀","🚀","🎮","🏏","🎲","🏆","👑"];
const AV_COLORS = ["#5b7cff", "#e0475b", "#12a36b", "#f59e0b", "#8a5cff", "#0ea5a4", "#ec4899", "#64748b"];
const readJson = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || "{}")); } catch (e) { return d; } };
let profile = readJson("gameZoneProfile", { avatar: "😀", color: "#5b7cff", skin: "classic" });
let stats = readJson("gameZoneStats", { played: {}, wins: {}, streak: 0, best: 0 });
const profilePayload = () => ({ avatar: profile.avatar, color: profile.color, skin: profile.skin });
const saveProfile = () => localStorage.setItem("gameZoneProfile", JSON.stringify(profile));
function recordResult(game, won) {
  stats.played[game] = (stats.played[game] || 0) + 1;
  if (won) { stats.wins[game] = (stats.wins[game] || 0) + 1; stats.streak++; stats.best = Math.max(stats.best, stats.streak); } else stats.streak = 0;
  localStorage.setItem("gameZoneStats", JSON.stringify(stats)); renderProfileCard();
}
function renderProfileCard() {
  const el = $("profileCard"); if (!el) return;
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  let stars = 0; try { if (typeof candyLoad === "function") stars = Object.values(candyLoad().stars).reduce((a, b) => a + b, 0); } catch (e) {}
  el.innerHTML = `<span class="avatar emo" style="--av:${profile.color}">${profile.avatar}</span><div><b>${escapeHtml(localStorage.getItem("gameZonePlayerName") || "New player")}</b><small>🏆 ${sum(stats.wins)} wins · 🎮 ${sum(stats.played)} played · ⭐ ${stars} candy stars${stats.streak > 1 ? " · 🔥 " + stats.streak + " streak" : ""}</small></div><button class="secondary" onclick="openProfile()">Edit</button>`;
}
function openProfile() {
  const lang = localStorage.getItem("gameZoneLang") || "en", lite = localStorage.getItem("gameZoneLite") === "1";
  openModal("profile", `<div class="m-emoji">${profile.avatar}</div><h3>Your profile</h3>
    <div class="m-label">Avatar</div><div class="av-grid">${AVATARS.map(a => `<button class="${a === profile.avatar ? "on" : ""}" onclick="pickAvatar('${a}')" aria-label="Avatar ${a}">${a}</button>`).join("")}</div>
    <div class="m-label">Colour</div><div class="col-grid">${AV_COLORS.map(c => `<button class="${c === profile.color ? "on" : ""}" style="background:${c}" onclick="pickColor('${c}')" aria-label="Colour ${c}"></button>`).join("")}</div>
    <div class="m-label">Race car style</div><div class="col-grid">${[["classic", "🚗 Classic"], ["sport", "🏎️ Sport"], ["truck", "🚚 Truck"]].map(([k, l]) => `<button class="secondary${profile.skin === k ? " on" : ""}" style="width:auto;border-radius:12px;padding:0 14px;height:40px;border:3px solid ${profile.skin === k ? "var(--amber)" : "transparent"}" onclick="profile.skin='${k}';saveProfile();openProfile()">${l}</button>`).join("")}</div>
    <div class="prof-row"><span>🔊 Sound effects</span><button class="secondary sound-btn${sfx.muted ? " off" : ""}" onclick="sfx.toggle()" aria-label="Toggle sound"></button></div>
    <div class="prof-row"><span>🌙 Calm mode (fewer animations)</span><button class="secondary" onclick="toggleCalm()">${document.body.classList.contains("calm") ? "On" : "Off"}</button></div>
    <div class="prof-row"><span>🏏 Cricket light graphics</span><button class="secondary" onclick="toggleLite()">${lite ? "On" : "Off"}</button></div>
    <div class="prof-row"><span>🌐 Language</span><select onchange="setLang(this.value)"><option value="en"${lang === "en" ? " selected" : ""}>English</option><option value="hi"${lang === "hi" ? " selected" : ""}>हिन्दी</option><option value="te"${lang === "te" ? " selected" : ""}>తెలుగు</option></select></div>
    <div class="m-actions">${canInstall() ? '<button onclick="installApp()">📲 Install app</button>' : ""}<button class="green" onclick="closeModal();renderProfileCard()">Done</button></div>`);
}
function pickAvatar(a) { profile.avatar = a; saveProfile(); openProfile(); }
function pickColor(c) { profile.color = c; saveProfile(); openProfile(); }
function toggleCalm() { const on = document.body.classList.toggle("calm"); localStorage.setItem("gameZoneCalm", on ? "1" : "0"); openProfile(); }
function toggleLite() { localStorage.setItem("gameZoneLite", localStorage.getItem("gameZoneLite") === "1" ? "0" : "1"); toast("Applies the next time Cricket opens."); openProfile(); }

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
