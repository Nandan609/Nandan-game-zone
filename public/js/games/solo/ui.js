(() => {
  const root = document.createElement("div"); root.className = "solo hidden"; root.setAttribute("role", "dialog"); document.body.appendChild(root);
  const q = s => root.querySelector(s), snd = n => { try { sfx.play(n); } catch (e) {} };
  const full = v => su.vals.filter((x, i) => x === v && su.solution[i] === v).length >= su.b * su.b;   // every place for v is filled
  const clock = t => (t / 60 | 0) + ":" + String(t % 60).padStart(2, "0");
  const LV = ["Easy", "Medium", "Hard"], BEST = "gameZoneBlockBest";
  let mode = null, su = null, bl = null, paused = false, drag = null;
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const saveSu = () => { const { P, ...s } = su; keep("gameZoneSudoku", { ...s, undo: s.undo.slice(-50) }); };
  function restore() {
    const s = read("gameZoneSudoku"), b = read("gameZoneBlocks");
    if (!su && s && (s.b === 2 || s.b === 3) && s.vals?.length === s.b ** 4) su = { ...s, P: s.vals.map((_, i) => Sudoku.peers(i, s.b)) };
    if (!bl && b && b.g?.length === 64 && b.tray?.length === 3) bl = b;
  }
  const best = () => +localStorage.getItem(BEST) || 0;
  const records = () => { const r = read("gameZoneSoloRecords") || {}; r.sudoku ||= {}; r.blocks ||= []; return r; };
  const today = () => new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" });
  function recordSudoku(s) {
    const r = records(), k = s.b + "-" + s.level, o = r.sudoku[k];
    s.record = !o || s.t < o.best;
    r.sudoku[k] = { solved: (o?.solved || 0) + 1, total: (o?.total || 0) + s.t, best: s.record ? s.t : o.best, miss: s.record ? s.miss : o.miss, date: s.record ? today() : o.date };
    keep("gameZoneSoloRecords", r);
  }
  function recordBlocks() {
    if (!bl.score || bl.saved) return; bl.saved = true;
    const r = records(); r.blocks = [...r.blocks, { score: bl.score, date: today() }].sort((a, b) => b.score - a.score).slice(0, 5); keep("gameZoneSoloRecords", r);
  }
  const table = (head, rows) => `<div class="rec"><h3>Your records</h3>${rows.length ? `<table><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>${rows.map(c => `<tr>${c.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</table>` : "<p>Finish a game to set your first record.</p>"}</div>`;
  const sudokuTable = () => table(["Level", "Best", "Average", "Mistakes", "Solved", "Date"], Object.entries(records().sudoku).sort().map(([k, o]) => { const [b, l] = k.split("-"); return [`${b * b}×${b * b} ${LV[l]}`, clock(o.best), clock(Math.round(o.total / o.solved)), o.miss, o.solved, o.date]; }));
  const blocksTable = () => table(["Rank", "Score", "Date"], records().blocks.map((o, i) => [i + 1, o.score, o.date]));
  function reward(game, won, gems) {   // no streak reset for solo games
    stats.played[game] = (stats.played[game] || 0) + 1; if (won) stats.wins[game] = (stats.wins[game] || 0) + 1;
    localStorage.setItem("gameZoneStats", JSON.stringify(stats));
    const got = awardPoints(gems, game, won ? "Solved" : "Run finished");
    try { engTrack({ game, won, gems: got }); submitScore(game, got, won); renderProfileCard(); } catch (e) {}
  }
  const btn = (act, label, on) => `<button type="button" data-a="${act}" class="${on ? "on" : ""}">${label}</button>`;
  const shell = (title, body) => { root.className = "solo " + mode; root.setAttribute("aria-label", title); root.innerHTML = `<div class="solo-in"><header>${btn("back", "Back")}<h2>${title}</h2>${btn("sound", sfx.muted ? "Sound off" : "Sound on")}</header>${body}</div>`; };
  const over = (title, text, label, act) => `<div class="veil"><h3>${title}</h3><p>${text}</p>${btn(act, label)}</div>`;

  // ----- Sudoku -----
  function newSudoku(b = su ? su.b : 3, level = su ? su.level : 0) {
    const s = Sudoku.make(b, level);
    su = { ...s, b, level, paused: false, vals: s.puzzle.slice(), notes: s.puzzle.map(() => []), undo: [], sel: s.puzzle.indexOf(0), miss: 0, hints: 3, t: 0, pencil: false, done: false }; drawSudoku();
  }
  function drawSudoku() {
    saveSu();
    const s = su, n = s.b * s.b, sv = s.vals[s.sel];
    const cells = s.vals.map((v, i) => {
      const c = ["c", s.puzzle[i] ? "given" : "", i === s.sel ? "sel" : s.P[s.sel].includes(i) ? "peer" : "", v && v === sv ? "same" : "", v && v !== s.solution[i] ? "bad" : "", i % s.b === s.b - 1 && i % n !== n - 1 ? "br" : "", (i / n | 0) % s.b === s.b - 1 && i < n * (n - 1) ? "bb" : "", i % n === n - 1 ? "lc" : "", i >= n * (n - 1) ? "lr" : ""].join(" ");
      return `<button type="button" data-i="${i}" class="${c}" aria-label="Row ${(i / n | 0) + 1} column ${i % n + 1} ${v || "empty"}">${v || `<small>${s.notes[i].join(" ")}</small>`}</button>`;
    }).join("");
    const rec = records().sudoku[s.b + "-" + s.level], off = s.done || s.paused ? "disabled" : "";
    const key = (act, label, on) => `<button type="button" data-a="${act}" class="${on ? "on" : ""}" ${off}>${label}</button>`;
    shell("Sudoku", `<div class="opts"><div class="seg">${btn("b2", "4×4", s.b === 2)}${btn("b3", "9×9", s.b === 3)}</div><div class="seg">${LV.map((l, k) => btn("l" + k, l, s.level === k)).join("")}</div></div>
      <div class="status-row"><p class="hud"><span>Time <b id="suT">${clock(s.t)}</b></span><span>Mistakes <b>${s.miss}</b></span><span>Best <b>${rec ? clock(rec.best) : "–"}</b></span></p>${s.done ? "" : btn("pause", s.paused ? "▶ Resume" : "⏸ Pause")}</div>
      <div class="wrap${s.paused ? " is-paused" : ""}"><div class="grid" style="--n:${n}">${cells}</div>${s.done ? over(s.record ? "🏆 New best time!" : "Puzzle solved", `${clock(s.t)} with ${s.miss} mistakes`, "New puzzle", "new") : s.paused ? over("Paused", "The timer is stopped.", "Resume", "pause") : ""}</div>
      <div class="pad" style="--n:${n}">${[...Array(n).keys()].map(k => full(k + 1) ? `<button type="button" class="full" aria-label="${k + 1} complete" disabled>${k + 1}<i>✓</i></button>` : key("v" + (k + 1), k + 1)).join("")}</div>
      <div class="tools">${key("erase", "Erase")}${key("notes", s.pencil ? "Notes on" : "Notes", s.pencil)}${key("undo", "Undo")}${key("hint", "Hint (" + s.hints + ")")}</div>
      <div class="actions">${btn("restart", "Restart")}${btn("new", "New puzzle")}</div>${sudokuTable()}`);
  }
  function enter(v, hint) {
    const s = su, i = s.sel;
    if (s.done || s.paused || s.puzzle[i] || v && full(v) || s.vals[i] === s.solution[i] && v !== 0) return;
    s.undo.push([i, s.vals.slice(), s.notes.map(a => a.slice())]);
    if (s.pencil && !hint && v) { if (!s.vals[i]) s.notes[i] = s.notes[i].includes(v) ? s.notes[i].filter(x => x !== v) : [...s.notes[i], v].sort(); }
    else {
      s.vals[i] = v; s.notes[i] = [];
      if (v && v !== s.solution[i]) { s.miss++; snd("lose"); }
      else if (v) { s.P[i].forEach(j => s.notes[j] = s.notes[j].filter(x => x !== v)); snd("pop"); }
      if (s.vals.every((x, k) => x === s.solution[k])) { s.done = true; recordSudoku(s); snd("win"); reward("sudoku", true, (s.b === 2 ? 10 : 40) * (s.level + 1)); }
    }
    drawSudoku();
  }

  // ----- Block Puzzle -----
  function newBlocks() { bl = { g: Array(64).fill(0), tray: [0, 1, 2].map(Blocks.piece), score: 0, streak: 0, over: false, msg: "" }; paused = false; drawBlocks(); }
  const shapeHTML = p => { const w = Math.max(...p.s.map(c => c[0])) + 1; return `<span class="shape" style="--w:${w}">${p.s.map(([x, y]) => `<i class="t${p.c}" style="grid-area:${y + 1}/${x + 1}"></i>`).join("")}</span>`; };
  function drawBlocks(flash = []) {
    keep("gameZoneBlocks", bl);
    shell("Block Puzzle", `<p class="hud two"><span>Score <b>${bl.score}</b></span><span>Best <b>${best()}</b></span></p>
      <div class="wrap"><div class="board">${bl.g.map((v, i) => `<i class="${v ? "t" + v : ""}${flash.includes(i) ? " flash" : ""}"></i>`).join("")}</div>
      ${flash.length && bl.msg ? `<div class="combo" role="status">${bl.msg}</div>` : ""}
      ${bl.over ? over("Game over", `No block fits. You scored ${bl.score}.`, "Play again", "restart") : paused ? over("Paused", "Your board is saved.", "Resume", "pause") : ""}</div>
      <div class="tray">${bl.tray.map((p, k) => `<div data-p="${k}">${p ? shapeHTML(p) : ""}</div>`).join("")}</div>
      <div class="actions">${bl.over ? "" : btn("pause", paused ? "▶ Resume" : "⏸ Pause")}${btn("restart", "Restart")}</div>${blocksTable()}`);
  }
  function drop(k, x, y) {
    const p = bl.tray[k], r = Blocks.place(bl.g, p.s, x, y, p.c); if (!r) return drawBlocks();
    bl.streak = r.lines ? bl.streak + 1 : 0;
    const got = Blocks.points(p.s.length, r.lines, bl.streak); bl.score += got;
    bl.msg = r.lines ? `+${got}${r.lines > 1 || bl.streak > 1 ? " combo" : ""}` : "";
    if (bl.score > best()) localStorage.setItem(BEST, bl.score);
    bl.tray[k] = null; if (bl.tray.every(v => !v)) bl.tray = [0, 1, 2].map(Blocks.piece);
    snd(r.lines ? "coin" : "pop");
    if (!Blocks.canPlay(bl.g, bl.tray)) { bl.over = true; recordBlocks(); snd("lose"); reward("blocks", false, Math.min(100, bl.score / 20)); }
    drawBlocks(r.cleared);
  }
  const unghost = () => root.querySelectorAll(".ghost-cell").forEach(c => c.classList.remove("ghost-cell"));
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const r = q(".board").getBoundingClientRect(), cell = r.width / 8, s = bl.tray[drag.k].s;
    const w = Math.max(...s.map(c => c[0])) + 1, h = Math.max(...s.map(c => c[1])) + 1, lift = e.pointerType === "touch" ? 70 : 0;
    const left = e.clientX - w * cell / 2, top = e.clientY - h * cell / 2 - lift;
    Object.assign(drag.el.style, { left: left + "px", top: top + "px", fontSize: cell + "px" });
    const x = Math.round((left - r.left) / cell), y = Math.round((top - r.top) / cell);
    unghost(); drag.at = Blocks.fits(bl.g, s, x, y) ? [x, y] : null;
    if (drag.at) s.forEach(([dx, dy]) => q(".board").children[(y + dy) * 8 + x + dx].classList.add("ghost-cell"));
  }
  function end(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; cancel();
    if (d.at && e.type === "pointerup") drop(d.k, ...d.at); else drawBlocks();
  }
  function cancel() { if (drag) drag.el.remove(); drag = null; unghost(); }
  root.addEventListener("pointerdown", e => {
    const t = e.target.closest("[data-p]"); if (!t || drag || paused || bl.over || !bl.tray[t.dataset.p]) return;
    e.preventDefault();
    const el = document.createElement("div"); el.className = "solo-drag"; el.innerHTML = shapeHTML(bl.tray[t.dataset.p]); document.body.appendChild(el);
    drag = { k: +t.dataset.p, id: e.pointerId, el }; t.style.opacity = .2; move(e);
  });
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);

  // ----- shared -----
  root.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.i) { if (su.paused) return; su.sel = +t.dataset.i; return drawSudoku(); }
    const a = t.dataset.a;
    if (a === "back") return history.back();
    if (a === "sound") { sfx.toggle(); t.textContent = sfx.muted ? "Sound off" : "Sound on"; return; }
    if (mode === "blocks") { if (a === "pause" && !bl.over) { paused = !paused; drawBlocks(); } if (a === "restart") { recordBlocks(); newBlocks(); } return; }
    if (a === "pause") { if (!su.done) { su.paused = !su.paused; drawSudoku(); } }
    else if (a[0] === "v") enter(+a.slice(1));
    else if (a === "b2" || a === "b3") newSudoku(+a[1]);
    else if (a[0] === "l" && a.length === 2) newSudoku(su.b, +a[1]);
    else if (a === "new") newSudoku();
    else if (a === "erase") enter(0);
    else if (a === "notes" && !su.paused) { su.pencil = !su.pencil; drawSudoku(); }
    else if (a === "undo" && !su.done && !su.paused) { const u = su.undo.pop(); if (u) { [su.sel, su.vals, su.notes] = u; drawSudoku(); } }
    else if (a === "restart") { Object.assign(su, { vals: su.puzzle.slice(), notes: su.puzzle.map(() => []), undo: [], miss: 0, t: 0, hints: 3, pencil: false, sel: su.puzzle.indexOf(0), done: false, paused: false }); drawSudoku(); }
    else if (a === "hint" && su.hints && !su.done && !su.paused) {
      if (su.vals[su.sel] === su.solution[su.sel]) su.sel = su.vals.findIndex((v, i) => v !== su.solution[i]);
      su.hints--; enter(su.solution[su.sel], true);
    }
  });
  addEventListener("keydown", e => {
    if (!mode) return;
    if (e.key === "Escape") return history.back();
    if (mode !== "sudoku" || su.paused) return;
    const n = su.b * su.b, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
    if (d) { e.preventDefault(); su.sel = (su.sel + d + n * n) % (n * n); drawSudoku(); }
    else if (+e.key >= 1 && +e.key <= n) enter(+e.key);
    else if (e.key === "Backspace" || e.key === "Delete") enter(0);
  });
  window.openSolo = game => {
    mode = game; history.pushState({ solo: game }, ""); document.body.style.overflow = "hidden"; restore();
    if (game === "sudoku") su ? drawSudoku() : newSudoku(); else bl ? drawBlocks() : newBlocks();
  };
  addEventListener("popstate", () => { if (!mode) return; cancel(); if (mode === "blocks") paused = true; mode = null; root.className = "solo hidden"; document.body.style.overflow = ""; try { renderLibrary(); } catch (e) {} });
  setInterval(() => { if (mode === "sudoku" && !su.done && !su.paused && !document.hidden) { su.t++; q("#suT").textContent = clock(su.t); saveSu(); } }, 1000);
})();
