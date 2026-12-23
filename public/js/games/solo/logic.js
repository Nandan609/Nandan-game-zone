// Pure rules for Sudoku and Block Puzzle (no DOM).
const Sudoku = (() => {
  const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const peers = (i, b) => { const n = b * b, r = i / n | 0, c = i % n; return [...Array(n * n).keys()].filter(j => { const y = j / n | 0, x = j % n; return j !== i && (y === r || x === c || ((y / b | 0) === (r / b | 0) && (x / b | 0) === (c / b | 0))); }); };
  function count(g, b, P, limit = 2) {   // solutions, searching the tightest cell first
    let at = -1, opt;
    for (let i = 0; i < g.length; i++) if (!g[i]) {
      const used = new Set(P[i].map(j => g[j])), o = [];
      for (let v = 1; v <= b * b; v++) if (!used.has(v)) o.push(v);
      if (!opt || o.length < opt.length) { at = i; opt = o; }
    }
    if (at < 0) return 1;
    let n = 0;
    for (const v of opt) { g[at] = v; n += count(g, b, P, limit - n); if (n >= limit) break; }
    g[at] = 0; return n;
  }
  const CLUES = { 2: [10, 8, 6], 3: [40, 32, 28] };
  function make(b, level) {
    const n = b * b, P = [...Array(n * n).keys()].map(i => peers(i, b));
    const order = () => shuf([...Array(b).keys()]).flatMap(g => shuf([...Array(b).keys()]).map(k => g * b + k));
    const R = order(), C = order(), D = shuf([...Array(n).keys()]);
    const solution = R.flatMap(r => C.map(c => D[(b * (r % b) + (r / b | 0) + c) % n] + 1));
    const puzzle = solution.slice(); let left = n * n;
    for (const i of shuf([...puzzle.keys()])) {
      if (left <= CLUES[b][level]) break;
      const v = puzzle[i]; puzzle[i] = 0;
      if (count(puzzle, b, P) === 1) left--; else puzzle[i] = v;
    }
    return { puzzle, solution, P };
  }
  return { make, count, peers };
})();
const Blocks = (() => {
  const N = 8;
  const SHAPES = ["#", "##", "#|#", "###", "#|#|#", "####", "#|#|#|#", "#####", "#|#|#|#|#", "##|##", "###|###|###", "#.|##", ".#|##", "##|#.", "##|.#", "#..|###", "..#|###", "###|.#.", ".#.|###", "##.|.##", ".##|##."]
    .map(s => s.split("|").flatMap((row, y) => [...row].flatMap((ch, x) => ch === "#" ? [[x, y]] : [])));
  const fits = (g, s, x, y) => s.every(([dx, dy]) => x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N && !g[(y + dy) * N + x + dx]);
  const canPlay = (g, list) => list.some(p => p && g.some((_, i) => fits(g, p.s, i % N, i / N | 0)));
  function place(g, s, x, y, color) {
    if (!fits(g, s, x, y)) return null;
    s.forEach(([dx, dy]) => g[(y + dy) * N + x + dx] = color);
    const lines = [];
    for (let a = 0; a < N; a++) for (const line of [[...Array(N).keys()].map(k => a * N + k), [...Array(N).keys()].map(k => k * N + a)]) if (line.every(i => g[i])) lines.push(line);
    const cleared = [...new Set(lines.flat())]; cleared.forEach(i => g[i] = 0);
    return { lines: lines.length, cleared };
  }
  const points = (cells, lines, streak) => cells + 10 * lines * lines + (lines ? 10 * (streak - 1) : 0);
  const piece = () => ({ s: SHAPES[Math.random() * SHAPES.length | 0], c: 1 + (Math.random() * 4 | 0) });
  return { N, SHAPES, fits, canPlay, place, points, piece };
})();
if (typeof module !== "undefined") module.exports = { Sudoku, Blocks };
