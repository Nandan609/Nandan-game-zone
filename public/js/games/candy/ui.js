// Candy Crush screen: level roadmap, board rendering, animations, result popup.
// Rules live in engine.js, level designs in levels.js. This file only draws and handles input.
const CANDY_EMOJI = ["🍬", "🍭", "🍩", "🍪", "🍓", "🍇"];
const CANDY_NAMES = ["pink candies", "orange lollipops", "donuts", "cookies", "strawberries", "grapes"];
const CANDY_COUNT = CandyLevels.COUNT;
const CANDY_CHAPTERS = ["Sugar Meadow", "Lollipop Hills", "Chocolate River", "Jelly Mountains", "Cookie Canyon", "Rainbow Peak"];
const candy = { open: false, game: null, cfg: null, sel: null, busy: false, over: false, down: null, save: null, hintTimer: null, hintCells: null, pendingFocus: null };
const candySleep = ms => new Promise(r => setTimeout(r, ms));

function candyLoad() {
  try {
    const s = JSON.parse(localStorage.getItem("gameZoneCandy") || "null");
    if (s && s.unlocked) { s.unlocked = Math.min(CANDY_COUNT, s.unlocked); s.stars = s.stars || {}; return s; }
  } catch (e) {}
  return { unlocked: 1, stars: {} };
}
function candyStore() { try { localStorage.setItem("gameZoneCandy", JSON.stringify(candy.save)); } catch (e) {} }
candy.save = candyLoad();

// ---------- open / close ----------
function openCandy() {
  candy.open = true; candy.save = candyLoad();
  $("candy").classList.remove("hidden"); document.body.classList.add("candy-open");
  if (candy.game && !candy.over && candy.cfg) candyShowPlay(); else candyShowMap();
}
function closeCandy() {
  candy.open = false; candy.busy = false; candyClearHint();
  $("candy").classList.add("hidden"); document.body.classList.remove("candy-open");
  candyPromo();
}

// ---------- roadmap ----------
function candyShowMap(focus) {
  candyClearHint();
  candy.game = null; candy.cfg = null; candy.over = false;
  $("candyPlay").classList.add("hidden"); $("candyResult").classList.add("hidden"); $("candyMap").classList.remove("hidden");
  candy.save = candyLoad();
  const total = Object.values(candy.save.stars).reduce((a, b) => a + b, 0);
  candyChapter(focus || candy.save.unlocked);
  const STEP = 92, TOP = 120, height = TOP + CANDY_COUNT * STEP + 60;
  const pos = n => ({ x: 50 + 30 * Math.sin((n - 1) * 0.95), y: height - 90 - (n - 1) * STEP });
  let path = "";
  for (let n = 1; n <= CANDY_COUNT; n++) {
    const p = pos(n);
    path += (n === 1 ? "M" : "L") + (p.x * 3.2).toFixed(1) + " " + (p.y + 28) + " ";
  }
  let nodes = "", banners = "";
  for (let n = 1; n <= CANDY_COUNT; n++) {
    const p = pos(n), locked = n > candy.save.unlocked, st = candy.save.stars[n] || 0;
    const cfg = CandyLevels.get(n);
    const icon = cfg.goals.length > 1 ? "⭐" : ({ jelly: "🧊", drop: "🍒", choc: "🍫", lock: "🔒", color: "🎯", score: "🏆" }[cfg.goals[0].type]);
    nodes += `<button class="rm-node${locked ? " lock" : st ? " done" : " cur"}${n === candy.save.unlocked ? " now" : ""}${cfg.hard ? " hard" : ""}${focus && n === focus ? " fresh" : ""}" id="rm${n}" style="left:${p.x}%;top:${p.y}px;--i:${CANDY_COUNT - n}" ${locked ? "disabled" : ""} onclick="candyStart(${n})" aria-label="Level ${n}${locked ? " locked" : ""}"><b>${locked ? "🔒" : n}</b>${locked ? "" : `<span>${"★".repeat(st)}${"☆".repeat(3 - st)}</span>`}<i>${icon}</i>${cfg.hard ? '<em>🔥</em>' : ""}</button>`;
    if ((n - 1) % 10 === 0) banners += `<div class="rm-banner" style="top:${p.y + 76}px"><span>${CANDY_CHAPTERS[Math.floor((n - 1) / 10) % CANDY_CHAPTERS.length]}</span></div>`;
  }
  $("candyMap").innerHTML = `<div class="cm-head"><h2>Candy Crush levels</h2><p class="muted">⭐ ${total} stars · Level ${candy.save.unlocked} of ${CANDY_COUNT} unlocked. Tap a level to play it.</p></div>
    <div class="rm" style="height:${height}px"><svg class="rm-path" viewBox="0 0 320 ${height}" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>${banners}${nodes}</div>`;
  $("candyHint").textContent = "Pick a level";
  const target = $("rm" + (focus || candy.save.unlocked));
  if (target) setTimeout(() => target.scrollIntoView({ block: "center" }), 30);
}

// ---------- playing ----------
function candyStart(n) {
  if (n > candy.save.unlocked) return;
  candyClearHint();
  candy.cfg = CandyLevels.get(n);
  candy.game = new CandyEngine.Game(candy.cfg);
  candy.sel = null; candy.busy = false; candy.over = false;
  candyShowPlay(true);
}
function candyChapter(n) { $("candy").dataset.chap = Math.floor((n - 1) / 10) % 6; }
function candyShowPlay(intro) {
  candyChapter(candy.cfg.n);
  $("candyMap").classList.add("hidden"); $("candyResult").classList.add("hidden"); $("candyPlay").classList.remove("hidden");
  $("candyHint").textContent = "Level " + candy.cfg.n;
  $("candy").scrollTop = 0;
  candyRender();
  candyScheduleHint();
  const box = $("candyIntro");
  if (intro) {
    box.innerHTML = `<div class="ci-box"><small>LEVEL ${candy.cfg.n}${candy.cfg.hard ? " · 🔥 SUPER HARD" : ""}</small><h3>${CandyLevels.describe(candy.cfg)}</h3><p>${candy.cfg.moves} moves · ${candy.cfg.colors} flavours</p><p style="font-size:12px;margin-top:-6px">4 in a line = ⚡ striped · 2×2 square, L or T = 🎁 wrapped · 5 in a line = 🌈 colour bomb</p><button onclick="candyHideIntro()">Let's go</button></div>`;
    box.classList.remove("hidden");
  } else box.classList.add("hidden");
}
function candyHideIntro() { $("candyIntro").classList.add("hidden"); candyScheduleHint(); }

function candyGoalChips() {
  return candy.game.progress().map(p => {
    let icon = p.icon, txt;
    if (p.type === "color") { icon = CANDY_EMOJI[p.color]; txt = p.cur + "/" + p.target; }
    else if (p.type === "score") txt = p.cur + "/" + p.target;
    else if (p.type === "jelly") txt = p.left + " left";
    else if (p.type === "choc") txt = p.left + " left";
    else txt = p.cur + "/" + p.target;
    return `<span class="gchip${p.done ? " done" : ""}"><i>${icon}</i><b>${p.done ? "✓" : txt}</b></span>`;
  }).join("");
}
function candyRender(pop) {
  const G = candy.game, g = G.g;
  $("cLevel").textContent = candy.cfg.n; $("cMoves").textContent = Math.max(0, G.moves); $("cScore").textContent = G.score;
  $("cMoves").parentElement.classList.toggle("low", G.moves <= 5);
  $("cGoals").innerHTML = candyGoalChips();
  // Fast render: the 81 board cells are created once per level and only the cells that really changed are touched.
  // (Rebuilding the whole board with innerHTML on every step made the game lag and replayed every animation.)
  const board = $("candyBoard");
  if (candy.boardOf !== G) {
    board.innerHTML = '<div class="cc"></div>'.repeat(81);
    candy.cells = [...board.children].map(el => ({ el, sig: null }));
    candy.boardOf = G;
  }
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const slot = candy.cells[r * 9 + c];
    if (!G.mask[r][c]) { if (slot.sig !== "hole") { slot.sig = "hole"; slot.el.className = "cc hole"; slot.el.innerHTML = ""; } continue; }
    const cell = g[r][c], k = r + "," + c, sel = candy.sel && candy.sel[0] === r && candy.sel[1] === c;
    const jl = G.jelly ? G.jelly[r][c] : 0;
    let cls = "", ch = "", style = "";
    if (cell) {
      cls = "ct";
      if (cell.t === -2) { cls += " tc"; ch = ""; }
      else if (cell.t === -3) { cls += " ti"; ch = "🍒"; }
      else if (cell.t === -1) { cls += " tb sp-b"; ch = "🌈"; }
      else { cls += " t" + cell.t + (cell.s ? " sp-" + cell.s : ""); ch = CANDY_EMOJI[cell.t]; }
      if (cell.l > 0) cls += " lk" + cell.l;
      if (sel) cls += " sel";
      if (pop && pop.has(k)) cls += " pop";
      const sw = candy.swapAnim && candy.swapAnim[k]; if (sw) cls += " sw";
      if (cell.f > 0) cls += " fall";
      if (candy.hintCells && candy.hintCells.some(([hr, hc]) => hr === r && hc === c)) cls += " hint";
      style = `--f:${cell.f || 0};--d:${(r * 3 + c * 5) % 9}${sw ? `;--sx:${sw[0]};--sy:${sw[1]}` : ""}`;
    }
    const sig = jl + "|" + cls + "|" + ch + "|" + style;
    if (slot.sig === sig) continue;
    slot.sig = sig;
    slot.el.className = "cc" + (jl ? " j" + jl : "");
    slot.el.innerHTML = cell ? `<div class="${cls}" data-r="${r}" data-c="${c}" style="${style}"><i>${ch}</i></div>` : "";
  }
  if (pop && pop.size) candyBurst(pop);
  g.forEach(row => row.forEach(cell => { if (cell) cell.f = 0; }));
}

function candyTile(e) { const t = e.target.closest(".ct"); return t ? [Number(t.dataset.r), Number(t.dataset.c)] : null; }
function candyInit() {
  const b = $("candyBoard");
  b.addEventListener("pointerdown", e => { const t = candyTile(e); candy.down = t ? { t, x: e.clientX, y: e.clientY } : null; });
  b.addEventListener("pointerup", e => {
    const d = candy.down; candy.down = null;
    if (!d || candy.busy || candy.over || !candy.game) return;
    candyClearHint();
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 16) {
      const [r, c] = d.t, to = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
      candy.sel = null; candySwap(d.t, to);
    } else if (candy.sel && Math.abs(candy.sel[0] - d.t[0]) + Math.abs(candy.sel[1] - d.t[1]) === 1) {
      const a = candy.sel; candy.sel = null; candySwap(a, d.t);
    } else { candy.sel = candy.sel && candy.sel[0] === d.t[0] && candy.sel[1] === d.t[1] ? null : d.t; candyRender(); candyScheduleHint(); }
  });
}

function candyShake() {
  const b = $("candyBoard"); b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 300);
}
function candyBanner(text) {
  const el = $("candyBanner"); el.textContent = text; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
}
async function candySwap(a, b) {
  const G = candy.game;
  if (!G.valid(a, b)) { candyRender(); if (G.cell(b[0], b[1])) candyShake(); candyScheduleHint(); return; }
  candy.busy = true;
  G.swap(a, b);
  const slide = (p, q) => ({ [p[0] + "," + p[1]]: [q[1] - p[1], q[0] - p[0]] });   // tile now at p came from q
  candy.swapAnim = { ...slide(b, a), ...slide(a, b) };
  let res = G.specialSwap(a, b) || G.matchStep([a, b]);
  if (!res) {
    candyRender(); await candySleep(150); G.swap(a, b);
    candy.swapAnim = { ...slide(a, b), ...slide(b, a) }; candyRender(); candy.swapAnim = null; candyShake();
    candy.busy = false; candyScheduleHint(); return;
  }
  G.moves--; G.moveChoc = 0;
  candyRender(); candy.swapAnim = null; await candySleep(130);
  let combo = 0;
  while (res && combo < 60) {
    combo++;
    const made = [...res.spawn.values()].map(x => x.s);
    if (made.includes("b")) candyBanner("Colour Bomb! 🌈");
    else if (made.includes("w")) candyBanner("Wrapped Candy! 🎁");
    else if (made.includes("h") || made.includes("v")) candyBanner("Striped Candy! ⚡");
    else if (res.combo) candyBanner("COMBO! 💥");
    else if (combo === 2) candyBanner("Sweet!");
    else if (combo === 3) candyBanner("Tasty!");
    else if (combo === 4) candyBanner("Delicious!");
    else if (combo >= 5) candyBanner("Divine! 🌟");
    const score0 = G.score;
    candyRender(res.clear); await candySleep(res.combo ? 300 : 210);
    G.commit(res, combo);
    if (G.score > score0) candyFloat("+" + (G.score - score0), combo);
    candyRender(); await candySleep(250);
    res = G.matchStep(null);
  }
  const spread = G.endMove();
  if (spread) { candyRender(); toast("The chocolate is spreading! Clear some next to a match."); await candySleep(250); }
  if (!G.hasMoves() && !G.isWin() && G.moves > 0) { G.shuffle(); candyRender(); toast("No moves left, so the board was shuffled."); }
  candyRender();
  candyFinish();
  candy.busy = false;
  if (!candy.over) candyScheduleHint();
}

// ---------- hints ----------
function candyClearHint() { clearTimeout(candy.hintTimer); candy.hintTimer = null; if (candy.hintCells) { candy.hintCells = null; document.querySelectorAll(".ct.hint").forEach(el => el.classList.remove("hint")); } }
function candyScheduleHint() {
  clearTimeout(candy.hintTimer);
  if (!candy.game || candy.over) return;
  candy.hintTimer = setTimeout(() => {
    if (!candy.open || candy.busy || candy.over || !candy.game) return;
    const m = candy.game.findMove();
    if (m) { candy.hintCells = m; candyRender(); }
  }, 8000);
}

// ---------- end of level ----------
function candyFinish() {
  const G = candy.game, n = candy.cfg.n;
  if (G.isWin()) {
    candy.over = true;
    const stars = G.stars(), firstTime = !(candy.save.stars[n] > 0);
    if (typeof awardCandy === "function") awardCandy(n, stars, firstTime);
    candy.save.stars[n] = Math.max(candy.save.stars[n] || 0, stars);
    const before = candy.save.unlocked;
    candy.save.unlocked = Math.min(CANDY_COUNT, Math.max(candy.save.unlocked, n + 1));
    candy.pendingFocus = candy.save.unlocked > before ? candy.save.unlocked : n;
    candyStore();
    setTimeout(() => candyResult(true, stars), 450);
  } else if (G.moves <= 0) {
    candy.over = true; candy.pendingFocus = n;
    setTimeout(() => candyResult(false, 0), 450);
  }
}
// After a level the player is always sent back to the roadmap and chooses the next level themselves.
function candyResult(win, stars) {
  sfx.play(win ? "win" : "lose"); if (win) vfx.confetti(stars * 50);
  const n = candy.cfg.n, G = candy.game;
  $("candyResult").innerHTML = `<div class="cr-box"><div class="cr-emoji">${win ? "🎉" : "😵"}</div><h2>${win ? "Level " + n + " complete!" : "Out of moves"}</h2>${win ? `<div class="cr-stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</div><p class="muted">Score ${G.score}${n < CANDY_COUNT && candy.save.unlocked > n ? " · Level " + (n + 1) + " unlocked!" : ""}</p>` : '<p class="muted">So close. Try again!</p>'}<div class="cr-actions"><button class="green" onclick="candyShowMap(candy.pendingFocus)">🗺️ Back to levels</button><button class="secondary" onclick="candyStart(${n})">↻ ${win ? "Replay" : "Try again"}</button></div></div>`;
  $("candyResult").classList.remove("hidden");
}

// ---------- progress shown on home and lobby ----------
function candyPromo() {
  const s = candyLoad();
  const total = Object.values(s.stars).reduce((a, b) => a + b, 0);
  const a = $("candyPromoLevel"); if (a) a.textContent = "Level " + s.unlocked;
  const b = $("homeCandyLevel"); if (b) b.textContent = s.unlocked > 1 || total ? "Continue · Level " + s.unlocked : "Play · Level 1";
  const c = $("homeCandyStars"); if (c) c.textContent = "⭐ " + total + " · " + CANDY_COUNT + " levels";
}
// ---------- glass effects: particle burst, floating score, animated background ----------
const CANDY_COLORS = ["#ff6b81", "#ffa94d", "#c08a6b", "#b97cf3", "#ffd43b", "#4dd4a3"];
function candyFxLayer() {
  let l = $("candyFx");
  if (!l) { l = document.createElement("div"); l.id = "candyFx"; l.className = "candy-fx"; $("candyBoard").parentNode.appendChild(l); }
  return l;
}
function candyBurst(pop) {
  if (!candy.game || document.body.classList.contains("calm")) return;
  const l = candyFxLayer(), g = candy.game.g; let sx = 0, sy = 0, n = 0, made = 0;
  pop.forEach(k => {
    const [r, c] = k.split(",").map(Number), cell = g[r] && g[r][c]; sx += c; sy += r; n++;
    const col = cell && cell.t >= 0 ? CANDY_COLORS[cell.t] : "#ffffff", cx = (c + .5) / 9 * 100, cy = (r + .5) / 9 * 100;
    for (let i = 0; i < 3 && made < 45; i++, made++) {
      const a = Math.random() * 6.283, d = 18 + Math.random() * 34, p = document.createElement("span");
      p.className = "cfx-p"; p.style.cssText = `left:${cx}%;top:${cy}%;--c:${col};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
      p.addEventListener("animationend", () => p.remove()); l.appendChild(p);
    }
  });
  if (n) candy.centroid = [(sx / n + .5) / 9 * 100, (sy / n + .5) / 9 * 100];
}
function candyFloat(text, combo) {
  if (!candy.centroid) return;
  const el = document.createElement("span"); el.className = "cfx-float" + (combo > 2 ? " big" : "");
  el.textContent = text; el.style.left = candy.centroid[0] + "%"; el.style.top = candy.centroid[1] + "%";
  el.addEventListener("animationend", () => el.remove()); candyFxLayer().appendChild(el);
}
function candyBg() {
  const c = $("candy"); if (!c || c.querySelector(".candy-bg")) return;
  const d = document.createElement("div"); d.className = "candy-bg"; d.innerHTML = "<i></i><i></i><i></i><i></i><i></i><b>🍬</b><b>🍭</b><b>🍩</b><b>🍓</b><b>🍇</b><b>🍪</b>"; c.prepend(d);
}
candyBg(); candyInit(); candyPromo();
