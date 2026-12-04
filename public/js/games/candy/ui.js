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
  return { unlocked: 1, stars: {}, lives: 5, lifeAt: Date.now() };
}
function candyRefreshLives() {
  const now = Date.now(), interval = 30 * 60 * 1000;
  candy.save.lives = Math.min(5, Number.isFinite(candy.save.lives) ? candy.save.lives : 5);
  candy.save.lifeAt = Number(candy.save.lifeAt) || now;
  if (candy.save.lives < 5) {
    const gained = Math.floor((now - candy.save.lifeAt) / interval);
    if (gained > 0) { candy.save.lives = Math.min(5, candy.save.lives + gained); candy.save.lifeAt += gained * interval; }
  } else candy.save.lifeAt = now;
  candyStore();
  return candy.save.lives;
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
    nodes += `<button class="rm-node${locked ? " lock" : st ? " done" : " cur"}${n === candy.save.unlocked ? " now" : ""}${cfg.hard ? " hard" : ""}${focus && n === focus ? " fresh" : ""}" id="rm${n}" style="left:${p.x}%;top:${p.y}px" ${locked ? "disabled" : ""} onclick="candyStart(${n})" aria-label="Level ${n}${locked ? " locked" : ""}"><b>${locked ? "🔒" : n}</b>${locked ? "" : `<span>${"★".repeat(st)}${"☆".repeat(3 - st)}</span>`}<i>${icon}</i>${cfg.hard ? '<em>🔥</em>' : ""}</button>`;
    if ((n - 1) % 10 === 0) banners += `<div class="rm-banner" style="top:${p.y + 76}px"><span>${CANDY_CHAPTERS[Math.floor((n - 1) / 10) % CANDY_CHAPTERS.length]}</span></div>`;
  }
  $("candyMap").innerHTML = `<div class="cm-head"><h2>Candy Crush levels</h2><p class="muted">⭐ ${total} stars · Level ${candy.save.unlocked} of ${CANDY_COUNT} unlocked. Tap a level to play it.</p></div>
    <div class="rm" style="height:${height}px"><svg class="rm-path" viewBox="0 0 320 ${height}" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>${banners}${nodes}</div>`;
  const lives = candyRefreshLives();
  $("candyHint").textContent = "❤️ " + lives + "/5 lives · 1 life every 30 min";
  const target = $("rm" + (focus || candy.save.unlocked));
  if (target) setTimeout(() => target.scrollIntoView({ block: "center" }), 30);
}

// ---------- playing ----------
function candyStart(n) {
  if (n > candy.save.unlocked) return;
  candyClearHint();
  if (candyRefreshLives() <= 0) {
    const wait = Math.max(1, Math.ceil((30 * 60 * 1000 - (Date.now() - candy.save.lifeAt)) / 60000));
    toast("No lives left. Your next life returns in about " + wait + " min.");
    candyShowMap(n); return;
  }
  candy.save.lives--;
  if (candy.save.lives < 5 && !candy.save.lifeAt) candy.save.lifeAt = Date.now();
  candyStore();
  candy.cfg = CandyLevels.get(n);
  candy.game = new CandyEngine.Game(candy.cfg);
  candy.sel = null; candy.busy = false; candy.over = false;
  candyShowPlay(true);
}
function candyShowPlay(intro) {
  $("candyMap").classList.add("hidden"); $("candyResult").classList.add("hidden"); $("candyPlay").classList.remove("hidden");
  $("candyHint").textContent = "Level " + candy.cfg.n;
  $("candy").scrollTop = 0;
  candyRender();
  candyScheduleHint();
  const box = $("candyIntro");
  if (intro) {
    box.innerHTML = `<div class="ci-box"><small>LEVEL ${candy.cfg.n}${candy.cfg.hard ? " · 🔥 SUPER HARD" : ""}</small><h3>${CandyLevels.describe(candy.cfg)}</h3><p>${candy.cfg.moves} moves · ${candy.cfg.colors} flavours</p><button onclick="candyHideIntro()">Let's go</button></div>`;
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
  let h = "";
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    if (!G.mask[r][c]) { h += '<div class="cc hole"></div>'; continue; }
    const cell = g[r][c], k = r + "," + c, sel = candy.sel && candy.sel[0] === r && candy.sel[1] === c;
    const jl = G.jelly ? G.jelly[r][c] : 0;
    let inner = "";
    if (cell) {
      let cls = "ct", ch;
      if (cell.t === -2) { cls += " tc"; ch = ""; }
      else if (cell.t === -3) { cls += " ti"; ch = "🍒"; }
      else if (cell.t === -1) { cls += " tb sp-b"; ch = "🌈"; }
      else { cls += " t" + cell.t + (cell.s ? " sp-" + cell.s : ""); ch = CANDY_EMOJI[cell.t]; }
      if (cell.l > 0) cls += " lk" + cell.l;
      if (sel) cls += " sel";
      if (pop && pop.has(k)) cls += " pop";
      if (candy.hintCells && candy.hintCells.some(([hr, hc]) => hr === r && hc === c)) cls += " hint";
      inner = `<div class="${cls}" data-r="${r}" data-c="${c}" style="--f:${cell.f || 0}">${ch}</div>`;
    }
    h += `<div class="cc${jl ? " j" + jl : ""}">${inner}</div>`;
  }
  $("candyBoard").innerHTML = h;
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
  let res = G.specialSwap(a, b) || G.matchStep([a, b]);
  if (!res) {
    candyRender(); await candySleep(160); G.swap(a, b); candyRender(); candyShake();
    candy.busy = false; candyScheduleHint(); return;
  }
  G.moves--; G.moveChoc = 0;
  let combo = 0;
  while (res && combo < 60) {
    combo++;
    if (res.combo) candyBanner("COMBO! 💥");
    else if (combo === 2) candyBanner("Sweet!");
    else if (combo === 3) candyBanner("Tasty!");
    else if (combo === 4) candyBanner("Delicious!");
    else if (combo >= 5) candyBanner("Divine! 🌟");
    candyRender(res.clear); await candySleep(res.combo ? 380 : 260);
    G.commit(res, combo);
    candyRender(); await candySleep(330);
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

function candyUseBooster(type) {
  if (!candy.game || candy.busy || candy.over) return;
  if (type === "moves") { candy.game.moves += 5; candyRender(); candyBanner("+5 MOVES! ⚡"); }
  if (type === "shuffle") { candy.game.shuffle(); candyRender(); candyBanner("BOARD SHUFFLED! 🔀"); }
  playUiSound(type === "moves" ? "match" : "dice");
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
    const stars = G.stars();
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
candyInit(); candyPromo();
