// Personalisation: accessories, name colours, win effects, emote packs, profile showcase, shareable result card.

// ---------- shop grids for the extra categories ----------
function extraShopGrid(cat, li) {
  const card = (key, name, prev, lvl, cost, equipped, equipFn, free) => {
    const locked = li.L < lvl, have = !locked && (cost === 0 || free || owns(key)), eq = have && equipped;
    const act = locked ? `<span class="shop-lock">🔒 Level ${lvl}</span>` : eq ? `<span class="shop-eq">✓ ${cat === "emote" ? "Unlocked" : "Equipped"}</span>` : have ? (equipFn ? `<button class="green" onclick="${equipFn}">Equip</button>` : `<span class="shop-eq">✓ Unlocked</span>`) : `<button class="${balance() >= cost ? "buy" : "secondary"}" onclick="buyItem('${key}',${cost})">💎 ${cost}</button>`;
    return `<div class="shop-card${eq ? " eq" : ""}${have ? " own" : ""}${locked ? " locked" : ""}">${prev}<b>${escapeHtml(name)}</b>${act}</div>`;
  };
  if (cat === "acc") {
    const eqIds = accEquipped();
    return ACC_ITEMS.map(a => { const free = typeof seasonFree === "function" && seasonFree(a.id); return card("ac:" + a.id, a.name + (free ? " (free now!)" : ""), `<div class="shop-prev emo g-avatar"><span class="avatar emo mini" style="--av:${profile.color}">${profile.avatar}<i class="acc acc-${a.slot}">${a.emoji}</i></span></div>`, a.lvl, free ? 0 : a.cost, eqIds.includes(a.id), `toggleAcc('${a.id}')`, free).replace("✓ Equipped</span>", `✓ On</span> <button class="ghost" style="min-height:28px;padding:2px 8px;font-size:11px" onclick="toggleAcc('${a.id}')">Remove</button>`); }).join("");
  }
  if (cat === "ncol") return NAME_COLORS.map(([id, n, lvl, cost]) => card("nc:" + id, n, `<div class="shop-prev emo g-avatar"><b class="nc-${id}" style="font-size:18px">Player</b></div>`, lvl, cost, profile.ncol === id, `equipStyle('ncol','${id}')`)).join("");
  if (cat === "winfx") return WIN_FX.map(([id, n, e, lvl, cost]) => card("wf:" + id, n, `<div class="shop-prev emo g-avatar">${e}</div>`, lvl, cost, (profile.winfx || "confetti") === id, `equipStyle('winfx','${id}')`)).join("");
  return EMOTE_PACKS.map(([id, n, e, lvl, cost, list]) => card("em:" + id, n, `<div class="shop-prev emo g-avatar" style="font-size:18px">${list.join(" ")}</div>`, lvl, cost, owns("em:" + id), null)).join("");
}
function toggleAcc(id) {
  const it = ACC_ITEMS.find(a => a.id === id); if (!it || !accOwned(id)) return;
  let list = (profile.acc || []).filter(x => { const o = ACC_ITEMS.find(a => a.id === x); return o && o.slot !== it.slot || x === id; });
  list = list.includes(id) ? list.filter(x => x !== id) : [...list, id];
  profile.acc = list; saveProfile(); renderProfileCard(); paintProfile(); syncProfileToRoom();
}
function equipStyle(kind, val) { profile[kind] = val; saveProfile(); renderProfileCard(); paintProfile(); syncProfileToRoom(); }

// ---------- extra reaction emojis from owned packs ----------
(function () {
  const _ensure = ensureReactBar;
  ensureReactBar = function () {
    _ensure();
    const bar = $("reactBar"); if (!bar) return;
    bar.querySelectorAll(".pack").forEach(b => b.remove());
    EMOTE_PACKS.filter(p => owns("em:" + p[0])).forEach(p => p[5].forEach(e => bar.insertAdjacentHTML("beforeend", `<button class="pack" onclick="sendReact('${e}')" aria-label="React ${e}">${e}</button>`)));
  };
})();
// a pack bought while a room is open shows up straight away
const _buyItem = buyItem;
buyItem = function (id, cost) { _buyItem(id, cost); if (id.startsWith("em:")) { try { ensureReactBar(); } catch (e) {} } };

// ---------- win effects ----------
function burstEmoji(list, n, rise) {
  const box = document.createElement("div"); box.className = "emoji-burst"; box.setAttribute("aria-hidden", "true");
  box.innerHTML = Array.from({ length: n }, (_, i) => `<i style="left:${Math.random() * 100}%;${rise ? `top:${30 + Math.random() * 50}%` : ""};animation-delay:${Math.random() * .7}s;font-size:${18 + Math.random() * 26}px" class="${rise ? "pop" : "fall"}">${list[i % list.length]}</i>`).join("");
  document.body.appendChild(box); setTimeout(() => box.remove(), 3200);
}
function winFx() {
  const fx = profile.winfx || "confetti"; if (fx === "confetti" || !owns("wf:" + fx)) return;
  if (fx === "coins") burstEmoji(["🪙", "💰", "💎"], 34, false);
  else if (fx === "stars") burstEmoji(["⭐", "🌟", "✨"], 34, false);
  else if (fx === "fireworks") burstEmoji(["🎆", "🎇", "✨"], 22, true);
}

// ---------- profile showcase ----------
const RARITY_RANK = { common: 1, rare: 2, epic: 3 };
function showcaseHtml() {
  const fav = GAME_INFO[profile.fav], top = BADGES.filter(b => { try { return b[4](); } catch (e) { return false; } }).sort((a, b) => (RARITY_RANK[b[5] || "common"] || 1) - (RARITY_RANK[a[5] || "common"] || 1)).slice(0, 3);
  const ownedItems = (profile.owned || []).map(k => { const [t, id] = [k.split(":")[0], k.slice(k.indexOf(":") + 1)]; let cost = 0, label = ""; if (t === "ac") { const a = ACC_ITEMS.find(x => x.id === id); if (a) { cost = a.cost; label = a.emoji + " " + a.name; } } else if (t === "car" || t === "rk") { const it = garageItem(t === "car" ? "car" : "rocket", id); if (it) { cost = it[4]; label = it[2] + " " + it[1]; } } else if (t === "bn") { const b = BANNERS.find(x => x[0] === id); if (b) { cost = b[2]; label = "🖼️ " + b[1]; } } return { cost, label }; }).filter(x => x.label).sort((a, b) => b.cost - a.cost)[0];
  return `<div class="m-label">Showcase</div><div class="showcase"><div><small>FAVOURITE</small><b>${fav ? fav.emoji + " " + fav.short : "—"}</b></div><div><small>BEST STREAK</small><b>🔥 ${stats.best}</b></div><div><small>RAREST ITEM</small><b>${ownedItems ? escapeHtml(ownedItems.label) : "—"}</b></div></div>${top.length ? `<div class="showcase-badges">${top.map(b => `<span class="rar-${b[5] || "common"}" title="${escapeHtml(b[3])}">${b[1]} ${escapeHtml(b[2])}</span>`).join("")}</div>` : ""}`;
}

// ---------- shareable cards (pictures made in the browser) ----------
function roundRect(x, X, y, w, h, r) { x.beginPath(); x.moveTo(X + r, y); x.arcTo(X + w, y, X + w, y + h, r); x.arcTo(X + w, y + h, X, y + h, r); x.arcTo(X, y + h, X, y, r); x.arcTo(X, y, X + w, y, r); x.closePath(); }
function cardCanvas(g1, g2) {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1350; const x = c.getContext("2d");
  const bg = x.createLinearGradient(0, 0, 1080, 1350); bg.addColorStop(0, g1); bg.addColorStop(1, g2); x.fillStyle = bg; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = "#ffffff14"; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc((i * 241) % 1080, (i * 389) % 1350, 120 + (i % 4) * 60, 0, 7); x.fill(); }
  const sh = x.createLinearGradient(0, 900, 0, 1350); sh.addColorStop(0, "#00000000"); sh.addColorStop(1, "#000000aa"); x.fillStyle = sh; x.fillRect(0, 900, 1080, 450);
  return [c, x];
}
function cardAvatar(x, cx, cy, r) {
  x.save(); x.beginPath(); x.arc(cx, cy, r + 10, 0, 7); x.fillStyle = "#fff"; x.fill(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = profile.color || "#7c4dff"; x.fill();
  x.font = `${r * 1.1}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(profile.avatar || "😀", cx, cy + r * .06);
  const hat = accEquipped().map(id => ACC_ITEMS.find(a => a.id === id)).find(a => a && a.slot === "hat"); if (hat) { x.font = `${r * .8}px system-ui, "Apple Color Emoji", "Segoe UI Emoji"`; x.fillText(hat.emoji, cx, cy - r * .95); }
  x.restore();
}
function cardFooter(x) { x.textAlign = "center"; x.fillStyle = "#ffffffcc"; x.font = "700 34px system-ui, sans-serif"; x.fillText("NANDAN GAME ZONE", 540, 1240); x.font = "500 28px system-ui, sans-serif"; x.fillStyle = "#ffffffaa"; x.fillText("Play with friends · " + location.host, 540, 1288); }
function canvasBlob(c) { return new Promise(res => c.toBlob(res, "image/png")); }
async function shareImage(c, name, text) {
  const blob = await canvasBlob(c); if (!blob) return toast("Could not make the picture.");
  const file = new File([blob], name, { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("📸 Card saved. Share it from your gallery!");
}
function makeResultCard(info) {
  const gi = GAME_INFO[info.game] || { emoji: "🎮", short: "Game", g1: "#7c3aed", g2: "#2563eb" }, [c, x] = cardCanvas(gi.g1, gi.g2), li = levelInfo();
  x.textAlign = "center"; x.fillStyle = "#fff"; x.font = "220px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'"; x.fillText(gi.emoji, 540, 300);
  x.font = "800 46px system-ui, sans-serif"; x.fillStyle = "#ffffffcc"; x.fillText(gi.short.toUpperCase(), 540, 380);
  x.font = "900 96px system-ui, sans-serif"; x.fillStyle = "#fff"; const t = info.won ? "VICTORY!" : "GOOD GAME"; x.fillText(t, 540, 520);
  x.font = "700 54px system-ui, sans-serif"; x.fillStyle = "#fde68a"; x.fillText(info.place || "", 540, 600);
  cardAvatar(x, 540, 790, 120);
  x.fillStyle = "#fff"; x.font = "800 64px system-ui, sans-serif"; x.fillText((localStorage.getItem("gameZonePlayerName") || "Player").slice(0, 18), 540, 990);
  x.font = "600 38px system-ui, sans-serif"; x.fillStyle = "#ffffffcc"; x.fillText(`${li.icon} ${li.rank} · Level ${li.L}`, 540, 1050);
  roundRect(x, 340, 1085, 400, 90, 45); x.fillStyle = "#fbbf24"; x.fill(); x.fillStyle = "#3b2000"; x.font = "900 48px system-ui, sans-serif"; x.fillText("+" + (info.earned || 0) + " gems", 540, 1150);
  cardFooter(x); return c;
}
function shareResultCard() { const i = window.__lastCardInfo; if (!i) return; shareImage(makeResultCard(i), "my-game-result.png", `I played ${(GAME_INFO[i.game] || {}).short || "a game"} on Nandan Game Zone! ${location.origin}`); }
function makeProfileCard() {
  const [c, x] = cardCanvas("#4c1d95", "#0e7490"), li = levelInfo(), name = (localStorage.getItem("gameZonePlayerName") || "Player").slice(0, 18);
  cardAvatar(x, 540, 250, 130);
  x.textAlign = "center"; x.fillStyle = "#fff"; x.font = "900 72px system-ui, sans-serif"; x.fillText(name, 540, 470);
  x.font = "700 40px system-ui, sans-serif"; x.fillStyle = "#fde68a"; x.fillText(`${li.icon} ${li.rank} · Level ${li.L}`, 540, 535);
  const tiles = [["🏆", sumObj(stats.wins), "WINS"], ["🎮", sumObj(stats.played), "PLAYED"], ["🔥", stats.best, "BEST STREAK"], ["💎", profile.pts || 0, "GEMS EARNED"]];
  tiles.forEach((t, i) => { const bx = 90 + (i % 2) * 470, by = 600 + Math.floor(i / 2) * 170; roundRect(x, bx, by, 430, 140, 28); x.fillStyle = "#ffffff22"; x.fill(); x.fillStyle = "#fff"; x.font = "900 62px system-ui, sans-serif"; x.textAlign = "left"; x.fillText(t[0] + " " + t[1], bx + 28, by + 78); x.font = "700 26px system-ui, sans-serif"; x.fillStyle = "#ffffffaa"; x.fillText(t[2], bx + 30, by + 117); });
  const fav = GAME_INFO[profile.fav]; x.textAlign = "center"; x.fillStyle = "#fff"; x.font = "700 40px system-ui, sans-serif"; x.fillText(fav ? `Favourite: ${fav.emoji} ${fav.short}` : `Badges: ${BADGES.filter(b => { try { return b[4](); } catch (e) { return false; } }).length}/${BADGES.length}`, 540, 1000);
  const badges = BADGES.filter(b => { try { return b[4](); } catch (e) { return false; } }).sort((a, b) => (RARITY_RANK[b[5] || "common"] || 1) - (RARITY_RANK[a[5] || "common"] || 1)).slice(0, 5);
  x.font = "64px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'"; x.fillText(badges.map(b => b[1]).join("  "), 540, 1110);
  cardFooter(x); return c;
}
shareProfile = function () { shareImage(makeProfileCard(), "my-game-zone-card.png", `My Nandan Game Zone card · ${location.origin}`); };

// ---------- result pop-up: share card button + win effect ----------
const _showResult2 = showResult;
showResult = function (r) {
  _showResult2(r);
  try {
    if (r.quiet) return;
    const e = window.__lastEarn || {}, won = !!(r.winners && r.winners.includes(myId)) && !r.draw;
    window.__lastCardInfo = { game: room.game, won, earned: e.earned || 0, place: (e.placeTxt || "").replace(/ · .*/, "") || r.title };
    if (won) winFx();
    const act = document.querySelector("#modalBox .result-box .m-actions");
    if (act && !document.getElementById("cardBtn")) act.insertAdjacentHTML("afterbegin", `<button class="secondary" id="cardBtn" onclick="shareResultCard()">📸 Share result card</button>`);
  } catch (e2) { console.error("result card", e2); }
};
