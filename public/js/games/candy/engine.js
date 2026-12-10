// Candy Crush engine: pure game rules, no DOM. Works in the browser (window.CandyEngine) and in Node (tests).
//
// Cell shapes in the grid  g[r][c]:
//   null                      empty (only while falling)
//   { t:0..5, s, l, f }       candy of colour t. s = null | "h" | "v" (striped row/column) | "w" (wrapped 3x3)
//                             l = lock layers (locked candy cannot be swapped; match it to remove a lock)
//   { t:-1, s:"b" }           colour bomb
//   { t:-2 }                  chocolate block (never falls, cleared by matches next to it, spreads if ignored)
//   { t:-3 }                  ingredient (cherry): cannot be matched, must be dropped to the bottom row
(function (root) {
  const W = 9, H = 9;
  const key = (r, c) => r + "," + c;
  const parse = k => k.split(",").map(Number);

  class Game {
    constructor(cfg, rng) {
      this.cfg = cfg;
      this.rng = rng || Math.random;
      this.mask = cfg.mask;
      this.jelly = cfg.jelly ? cfg.jelly.map(r => r.slice()) : null;
      this.moves = cfg.moves;
      this.score = 0;
      this.cleared = [0, 0, 0, 0, 0, 0];
      this.dropped = 0;
      this.chocCleared = 0;
      this.locksBroken = 0;
      this.moveChoc = 0;
      this.chocTotal = (cfg.choc || []).length;
      this.lockTotal = (cfg.locks || []).reduce((a, x) => a + x[2], 0);
      this.jellyTotal = cfg.jelly ? cfg.jelly.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0) : 0;
      this.dropGoal = (cfg.goals.find(g => g.type === "drop") || {}).n || 0;
      this.spawnedIng = 0;
      this.ingCol = [];
      for (let c = 0; c < W; c++) { let segs = 0, prev = false; for (let r = 0; r < H; r++) { if (this.mask[r][c] && !prev) segs++; prev = this.mask[r][c]; } this.ingCol[c] = segs === 1; }
      this.g = this.newGrid();
    }

    rand(k) { return Math.floor(this.rng() * k); }
    playable(r, c) { return r >= 0 && r < H && c >= 0 && c < W && this.mask[r][c]; }

    // ---------- board creation ----------
    newGrid() {
      for (let attempt = 0; attempt < 200; attempt++) {
        const g = [];
        const k = this.cfg.colors;
        for (let r = 0; r < H; r++) { g[r] = []; for (let c = 0; c < W; c++) g[r][c] = null; }
        for (const [r, c] of (this.cfg.choc || [])) g[r][c] = { t: -2, s: null, l: 0, f: 0 };
        for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
          if (!this.mask[r][c] || g[r][c]) continue;
          let t, tries = 0;
          do {
            t = this.rand(k); tries++;
          } while (tries < 30 && ((c >= 2 && g[r][c - 1] && g[r][c - 2] && g[r][c - 1].t === t && g[r][c - 2].t === t) ||
                                   (r >= 2 && g[r - 1][c] && g[r - 2][c] && g[r - 1][c].t === t && g[r - 2][c].t === t)));
          g[r][c] = { t, s: null, l: 0, f: 0 };
        }
        for (const [r, c, l] of (this.cfg.locks || [])) if (g[r][c] && g[r][c].t >= 0) g[r][c].l = l;
        this.g = g;
        this.spawnedIng = 0;
        if (this.dropGoal) {
          const tops = [];
          for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
            if (this.mask[r][c] && g[r][c] && g[r][c].t >= 0) { if (this.ingCol[c]) tops.push([r, c]); break; }
          }
          const n = Math.min(this.dropGoal, 2, tops.length);
          for (let i = 0; i < n; i++) {
            const j = this.rand(tops.length); const [r, c] = tops.splice(j, 1)[0];
            g[r][c] = { t: -3, s: null, l: 0, f: 0 }; this.spawnedIng++;
          }
        }
        if (!this.hasMatch() && this.hasMoves()) return g;
      }
      return this.g;
    }

    // ---------- helpers ----------
    cell(r, c) { return this.playable(r, c) ? this.g[r][c] : null; }
    swappable(r, c) {
      const x = this.cell(r, c);
      return !!x && x.t !== -2 && !(x.l > 0);
    }
    valid(a, b) {
      if (!a || !b) return false;
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false;
      return this.swappable(a[0], a[1]) && this.swappable(b[0], b[1]);
    }
    swap(a, b) {
      const t = this.g[a[0]][a[1]];
      this.g[a[0]][a[1]] = this.g[b[0]][b[1]];
      this.g[b[0]][b[1]] = t;
    }

    // ---------- matching ----------
    runs() {
      const g = this.g, runs = [];
      const same = (x, y) => x && y && x.t >= 0 && y.t >= 0 && x.t === y.t;
      for (let r = 0; r < H; r++) {
        let c = 0;
        while (c < W) {
          const a = g[r][c];
          if (!a || a.t < 0 || !this.mask[r][c]) { c++; continue; }
          let e = c;
          while (e + 1 < W && this.mask[r][e + 1] && same(a, g[r][e + 1])) e++;
          if (e - c >= 2) { const cells = []; for (let x = c; x <= e; x++) cells.push([r, x]); runs.push({ dir: "h", t: a.t, cells }); }
          c = e + 1;
        }
      }
      for (let c = 0; c < W; c++) {
        let r = 0;
        while (r < H) {
          const a = g[r][c];
          if (!a || a.t < 0 || !this.mask[r][c]) { r++; continue; }
          let e = r;
          while (e + 1 < H && this.mask[e + 1][c] && same(a, g[e + 1][c])) e++;
          if (e - r >= 2) { const cells = []; for (let y = r; y <= e; y++) cells.push([y, c]); runs.push({ dir: "v", t: a.t, cells }); }
          r = e + 1;
        }
      }
      return runs;
    }

    // Solid 2x2 blocks of one colour. They count as a match and make a wrapped candy.
    squares() {
      const out = [];
      for (let r = 0; r < H - 1; r++) for (let c = 0; c < W - 1; c++) {
        const sq = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]];
        const cs = sq.map(([a, b]) => this.mask[a][b] ? this.g[a][b] : null);
        if (cs.every(x => x && x.t >= 0 && x.t === cs[0].t)) out.push({ t: cs[0].t, cells: sq });
      }
      return out;
    }
    hasMatch() { return this.runs().length > 0 || this.squares().length > 0; }

    // Everything that gets hit by special candies already in `clear` is added (chain reactions).
    expand(clear) {
      const queue = [...clear], seen = new Set(clear);
      const add = (r, c) => {
        if (!this.playable(r, c)) return;
        const x = this.g[r][c];
        if (!x || x.t === -3) return;          // ingredients are immune to blasts
        const k = key(r, c);
        if (!seen.has(k)) { seen.add(k); clear.add(k); queue.push(k); }
      };
      while (queue.length) {
        const [r, c] = parse(queue.pop());
        const x = this.g[r][c];
        if (!x || !x.s || x.l > 0) continue;
        if (x.s === "h") for (let i = 0; i < W; i++) add(r, i);
        else if (x.s === "v") for (let i = 0; i < H; i++) add(i, c);
        else if (x.s === "w") { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) add(r + dr, c + dc); }
        else if (x.s === "b") {
          const counts = {};
          for (let rr = 0; rr < H; rr++) for (let cc = 0; cc < W; cc++) { const y = this.cell(rr, cc); if (y && y.t >= 0) counts[y.t] = (counts[y.t] || 0) + 1; }
          const colours = Object.keys(counts);
          if (colours.length) {
            const pick = Number(colours[this.rand(colours.length)]);
            for (let rr = 0; rr < H; rr++) for (let cc = 0; cc < W; cc++) { const y = this.cell(rr, cc); if (y && y.t === pick) add(rr, cc); }
          }
        }
      }
    }

    matchStep(swapped) {
      const runs = this.runs();
      if (!runs.length && !this.squares().length) return null;
      const clear = new Set(), spawn = new Map(), cellRuns = new Map(), taken = new Set();
      for (const run of runs) for (const [r, c] of run.cells) {
        const k = key(r, c); clear.add(k);
        if (!cellRuns.has(k)) cellRuns.set(k, []);
        cellRuns.get(k).push(run);
      }
      const pick = cells => {
        const hit = swapped && cells.find(([r, c]) => swapped.some(([sr, sc]) => sr === r && sc === c));
        return hit || cells[cells.length >> 1];
      };
      for (const run of runs) if (run.cells.length >= 5) {
        const [r, c] = pick(run.cells);
        spawn.set(key(r, c), { t: -1, s: "b", l: 0, f: 0 });
        run.cells.forEach(([a, b]) => taken.add(key(a, b)));
      }
      for (const [k, rs] of cellRuns) {
        if (taken.has(k) || rs.length < 2 || !(rs.some(x => x.dir === "h") && rs.some(x => x.dir === "v"))) continue;
        const [r, c] = parse(k);
        spawn.set(k, { t: this.g[r][c].t, s: "w", l: 0, f: 0 });
        rs.forEach(run => run.cells.forEach(([a, b]) => taken.add(key(a, b))));
      }
      // A solid 2x2 square is a match of its own and creates a wrapped candy.
      // Prefer the candy the player moved into the square; otherwise use the middle-ish cell.
      for (const sq of this.squares()) {
        const cells = sq.cells;
        if (cells.some(([a, b]) => taken.has(key(a, b)))) continue;
        const [sr, sc] = pick(cells);
        spawn.set(key(sr, sc), { t: sq.t, s: "w", l: 0, f: 0 });
        cells.forEach(([a, b]) => { const k = key(a, b); clear.add(k); taken.add(k); });
      }
      // Four in a straight line creates a stripe: horizontal match -> vertical blast,
      // vertical match -> horizontal blast (as in Candy Crush).
      for (const run of runs) if (run.cells.length === 4 && !run.cells.some(([a, b]) => taken.has(key(a, b)))) {
        const [r, c] = pick(run.cells);
        spawn.set(key(r, c), { t: run.t, s: run.dir === "h" ? "v" : "h", l: 0, f: 0 });
        run.cells.forEach(([a, b]) => taken.add(key(a, b)));
      }
      // chocolate next to a match is destroyed
      for (const k of [...clear]) {
        const [r, c] = parse(k);
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = this.cell(r + dr, c + dc);
          if (x && x.t === -2) clear.add(key(r + dr, c + dc));
        }
      }
      this.expand(clear);
      return { clear, spawn, combo: false };
    }

    // Swapping two special candies (or a colour bomb with anything) triggers a combination.
    specialSwap(a, b) {
      const x = this.g[a[0]][a[1]], y = this.g[b[0]][b[1]];
      if (!x || !y) return null;
      const bx = x.s === "b", by = y.s === "b";
      const clear = new Set();
      const addAll = pred => { for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const z = this.cell(r, c); if (z && z.t !== -3 && pred(z, r, c)) clear.add(key(r, c)); } };
      if (bx || by) {
        const other = bx ? y : x;
        if (bx && by) addAll(() => true);
        else if (other.t === -3) return null;
        else if (!other.s) addAll(z => z.t === other.t);
        else if (other.s === "h" || other.s === "v") {
          addAll(z => { if (z.t === other.t && z.l === 0) { z.s = this.rand(2) ? "h" : "v"; return true; } return false; });
        } else if (other.s === "w") {
          addAll(z => { if (z.t === other.t && z.l === 0) { z.s = "w"; return true; } return false; });
        }
        if (bx) x.s = null;
        if (by) y.s = null;
        clear.add(key(a[0], a[1])); clear.add(key(b[0], b[1]));
      } else if (x.s && y.s && x.s !== "w" && y.s !== "w") {      // striped + striped: row and column cross
        x.s = null; y.s = null;
        for (let i = 0; i < W; i++) if (this.playable(b[0], i) && this.g[b[0]][i] && this.g[b[0]][i].t !== -3) clear.add(key(b[0], i));
        for (let i = 0; i < H; i++) if (this.playable(i, b[1]) && this.g[i][b[1]] && this.g[i][b[1]].t !== -3) clear.add(key(i, b[1]));
      } else if (x.s && y.s && ((x.s === "w") !== (y.s === "w"))) { // striped + wrapped: three rows and three columns
        x.s = null; y.s = null;
        for (let d = -1; d <= 1; d++) {
          for (let i = 0; i < W; i++) { const r = b[0] + d; if (this.playable(r, i) && this.g[r][i] && this.g[r][i].t !== -3) clear.add(key(r, i)); }
          for (let i = 0; i < H; i++) { const c = b[1] + d; if (this.playable(i, c) && this.g[i][c] && this.g[i][c].t !== -3) clear.add(key(i, c)); }
        }
      } else if (x.s === "w" && y.s === "w") {                     // wrapped + wrapped: 5x5 blast
        x.s = null; y.s = null;
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
          const r = b[0] + dr, c = b[1] + dc;
          if (this.playable(r, c) && this.g[r][c] && this.g[r][c].t !== -3) clear.add(key(r, c));
        }
      } else return null;
      this.expand(clear);
      return { clear, spawn: new Map(), combo: true };
    }

    // ---------- applying a clear ----------
    commit(res, combo) {
      const g = this.g, removed = new Set();
      let gain = 0;
      // Cascades help a little (+15% per chain step, max x1.6) instead of snowballing.
      const mult = Math.min(1.6, 1 + 0.15 * (combo - 1));
      for (const k of res.clear) {
        const [r, c] = parse(k), x = g[r][c];
        if (!x) continue;
        if (x.l > 0) { x.l--; this.locksBroken++; gain += 40; continue; }
        removed.add(k);
        if (x.t >= 0) { this.cleared[x.t]++; gain += 20 * mult; if (x.s) gain += 40; }
        else if (x.t === -2) { this.chocCleared++; this.moveChoc++; gain += 50; }
        else if (x.t === -1) gain += 100;
        if (this.jelly && this.jelly[r][c] > 0) { this.jelly[r][c]--; gain += 50; }
      }
      if (res.combo) gain += 150;
      this.score += Math.round(gain);
      for (const k of removed) { const [r, c] = parse(k); g[r][c] = null; }
      for (const [k, cell] of res.spawn) {
        const [r, c] = parse(k);
        if (removed.has(k)) { g[r][c] = cell; this.score += 40; }
      }
      this.gravity();
      this.collectIngredients();
      return removed;
    }

    collectIngredients() {
      let again = true;
      while (again) {
        again = false;
        for (let c = 0; c < W; c++) {
          let low = -1;                                   // lowest playable row of this column is its exit
          for (let r = H - 1; r >= 0; r--) if (this.mask[r][c]) { low = r; break; }
          const x = low >= 0 && this.g[low][c];
          if (x && x.t === -3) { this.g[low][c] = null; this.dropped++; this.score += 100; again = true; }
        }
        if (again) this.gravity();
      }
    }

    gravity() {
      const g = this.g;
      for (let c = 0; c < W; c++) {
        let w = H - 1;
        for (let r = H - 1; r >= 0; r--) {
          const x = g[r][c];
          if (!this.mask[r][c] || (x && x.t === -2)) { w = r - 1; continue; }   // hole or chocolate splits the column
          if (x) { if (r !== w) { g[w][c] = x; g[r][c] = null; x.f = w - r; } w--; }
        }
        // refill every segment from its own top
        let r = 0;
        while (r < H) {
          if (!this.mask[r][c] || (g[r][c] && g[r][c].t === -2)) { r++; continue; }
          let top = r;
          while (r < H && this.mask[r][c] && !(g[r][c] && g[r][c].t === -2)) r++;
          let nulls = 0;
          for (let i = top; i < r; i++) if (!g[i][c]) nulls++;
          for (let i = top; i < r; i++) if (!g[i][c]) g[i][c] = this.newCandy(i === top && this.ingCol[c], nulls);
        }
      }
    }
    newCandy(isTop, fall) {
      // ingredients appear from the top while the goal still needs more of them
      if (this.dropGoal && isTop && this.spawnedIng < this.dropGoal && this.countIngredients() < 2 && this.rng() < 0.22) {
        this.spawnedIng++;
        return { t: -3, s: null, l: 0, f: fall };
      }
      return { t: this.rand(this.cfg.colors), s: null, l: 0, f: fall };
    }
    countIngredients() {
      let n = 0;
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (this.g[r][c] && this.g[r][c].t === -3) n++;
      return n;
    }

    // Called once after a player's whole cascade has ended.
    endMove() {
      let spread = null;
      if (this.chocTotal && this.moveChoc === 0) {
        const chocs = [];
        for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (this.g[r][c] && this.g[r][c].t === -2) chocs.push([r, c]);
        const options = [];
        for (const [r, c] of chocs) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = this.cell(r + dr, c + dc);
          if (x && x.t >= 0 && !x.s && !(x.l > 0)) options.push([r + dr, c + dc]);
        }
        if (options.length && chocs.length < this.chocTotal + 6) {
          const [r, c] = options[this.rand(options.length)];
          this.g[r][c] = { t: -2, s: null, l: 0, f: 0 };
          spread = [r, c];
        }
      }
      this.moveChoc = 0;
      return spread;
    }

    // ---------- moves ----------
    hasMoves() {
      return !!this.findMove();
    }
    findMove(all) {
      const out = [];
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        if (!this.swappable(r, c)) continue;
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const r2 = r + dr, c2 = c + dc;
          if (!this.swappable(r2, c2)) continue;
          const a = this.g[r][c], b = this.g[r2][c2];
          let ok = false;
          if ((a.s === "b" && b.t !== -3) || (b.s === "b" && a.t !== -3)) ok = true;
          else if (a.s && b.s) ok = true;
          else {
            this.swap([r, c], [r2, c2]);
            ok = this.hasMatch();
            this.swap([r, c], [r2, c2]);
          }
          if (ok) { if (!all) return [[r, c], [r2, c2]]; out.push([[r, c], [r2, c2]]); }
        }
      }
      return all ? out : null;
    }

    // Reshuffle the movable candies when no move is left.
    shuffle() {
      const cells = [];
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        const x = this.g[r][c];
        if (x && x.t >= 0 && !(x.l > 0) && !x.s) cells.push([r, c]);
      }
      for (let attempt = 0; attempt < 60; attempt++) {
        const items = cells.map(([r, c]) => this.g[r][c]);
        for (let i = items.length - 1; i > 0; i--) { const j = this.rand(i + 1); [items[i], items[j]] = [items[j], items[i]]; }
        cells.forEach(([r, c], i) => { this.g[r][c] = items[i]; this.g[r][c].f = 0; });
        if (!this.hasMatch() && this.hasMoves()) return true;
      }
      // fall back: re-colour
      for (const [r, c] of cells) this.g[r][c].t = this.rand(this.cfg.colors);
      for (let guard = 0; guard < 100 && (this.hasMatch() || !this.hasMoves()); guard++) {
        for (const [r, c] of cells) this.g[r][c].t = this.rand(this.cfg.colors);
      }
      return true;
    }

    // Full move without animation (used by tests and the level-balancing bot).
    playMove(a, b) {
      if (!this.valid(a, b)) return false;
      this.swap(a, b);
      let res = this.specialSwap(a, b) || this.matchStep([a, b]);
      if (!res) { this.swap(a, b); return false; }
      this.moves--;
      this.moveChoc = 0;
      let combo = 0;
      while (res && combo < 60) { combo++; this.commit(res, combo); res = this.matchStep(null); }
      this.endMove();
      if (!this.hasMoves()) this.shuffle();
      return true;
    }

    // ---------- goals ----------
    progress() {
      const out = [];
      for (const goal of this.cfg.goals) {
        if (goal.type === "score") out.push({ type: "score", icon: "🏆", cur: Math.min(this.score, goal.target), target: goal.target, done: this.score >= goal.target, text: "Score " + goal.target });
        if (goal.type === "color") out.push({ type: "color", color: goal.color, cur: Math.min(this.cleared[goal.color], goal.n), target: goal.n, done: this.cleared[goal.color] >= goal.n });
        if (goal.type === "jelly") { let left = 0; for (const row of this.jelly) for (const v of row) left += v; out.push({ type: "jelly", icon: "🧊", cur: this.jellyTotal - left, target: this.jellyTotal, done: left === 0, left }); }
        if (goal.type === "drop") out.push({ type: "drop", icon: "🍒", cur: Math.min(this.dropped, goal.n), target: goal.n, done: this.dropped >= goal.n });
        if (goal.type === "choc") { let left = 0; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (this.g[r][c] && this.g[r][c].t === -2) left++; out.push({ type: "choc", icon: "🍫", cur: this.chocCleared, target: Math.max(this.chocCleared + left, this.chocTotal), done: left === 0 && this.chocCleared > 0, left }); }
        if (goal.type === "lock") out.push({ type: "lock", icon: "🔒", cur: Math.min(this.locksBroken, goal.n || this.lockTotal), target: goal.n || this.lockTotal, done: this.locksBroken >= (goal.n || this.lockTotal) });
      }
      return out;
    }
    isWin() { return this.progress().every(p => p.done); }
    isLost() { return this.moves <= 0 && !this.isWin(); }
    stars() {
      const left = this.moves / this.cfg.moves;
      return left >= 0.3 ? 3 : left >= 0.12 ? 2 : 1;
    }

    clone() {
      const c = Object.create(Game.prototype);
      Object.assign(c, this);
      c.g = this.g.map(row => row.map(x => x ? { ...x } : null));
      c.jelly = this.jelly ? this.jelly.map(r => r.slice()) : null;
      c.cleared = this.cleared.slice();
      return c;
    }
  }

  const api = { Game, W, H, key, parse };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CandyEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
