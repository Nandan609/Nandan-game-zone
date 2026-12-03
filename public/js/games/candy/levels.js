// Candy Crush level designs. Level n always looks the same: layouts come from a seeded random generator.
// To tweak difficulty edit TUNING below (moves and targets), or hand-edit a level by adding it to HAND_MADE.
(function (root) {
  const W = 9, H = 9;
  const LEVELS = 60;

  const SHAPES = {
    full: ["#########", "#########", "#########", "#########", "#########", "#########", "#########", "#########", "#########"],
    clipped: ["..#####..", ".#######.", "#########", "#########", "#########", "#########", "#########", ".#######.", "..#####.."],
    diamond: ["....#....", "...###...", "..#####..", ".#######.", "#########", ".#######.", "..#####..", "...###...", "....#...."],
    hourglass: ["#########", ".#######.", "..#####..", "...###...", "....#....", "...###...", "..#####..", ".#######.", "#########"],
    ring: ["#########", "#########", "#########", "###...###", "###...###", "###...###", "#########", "#########", "#########"],
    cross: ["...###...", "...###...", "...###...", "#########", "#########", "#########", "...###...", "...###...", "...###..."],
    castle: ["#.#.#.#.#", "#########", "#########", "#########", "#########", "#########", "#########", "#########", "#########"],
    heart: [".###.###.", "#########", "#########", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."],
    twin: ["####.####", "####.####", "####.####", "####.####", "####.####", "####.####", "####.####", "####.####", "####.####"]
  };
  const maskOf = name => SHAPES[name].map(row => row.split("").map(ch => ch === "#"));

  function rngFor(seed) {
    let a = (seed * 2654435761) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Goal kinds by position in the 12-level cycle that starts at level 4.
  const CYCLE = ["jelly", "color", "drop", "choc", "jelly2+lock", "twocolor", "score", "drop+jelly", "lock+color", "choc+jelly", "mega", "drop+choc"];
  const SHAPE_ORDER = ["full", "clipped", "castle", "diamond", "heart", "cross", "ring", "clipped", "castle", "twin"];

  // ---- TUNING: lower moves / higher targets = harder ----
  const TUNING = {
    movesBase: 31,       // starting number of moves
    movesDrop: 0.04,     // moves lost per level
    minMoves: 18,
    scorePerMove: 560,   // score target per move at level 1
    scoreGrowth: 9,    // extra score per move per level
    hardEvery: 10        // every 10th level is a "super hard" level with fewer moves
  };

  const HAND_MADE = {
    1: { shape: "full", colors: 4, moves: 28, goals: [{ type: "score", target: 2500 }] },
    2: { shape: "full", colors: 4, moves: 26, goals: [{ type: "score", target: 4500 }] },
    3: { shape: "clipped", colors: 4, moves: 25, goals: [{ type: "color", color: 1, n: 24 }] }
  };

  function cellsOf(mask) {
    const list = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (mask[r][c]) list.push([r, c]);
    return list;
  }
  function pickN(list, n, rng) {
    const pool = list.slice(), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
  }

  function build(n) {
    const rng = rngFor(n * 977 + 13);
    const hard = n % TUNING.hardEvery === 0;
    const hand = HAND_MADE[n];
    const kind = n <= 3 ? "hand" : CYCLE[(n - 4) % CYCLE.length];
    let shapeName = hand ? hand.shape : (n < 4 ? "full" : SHAPE_ORDER[(Math.floor((n - 4) / 2) + (n % 3)) % SHAPE_ORDER.length]);
    // cherries need open columns, chocolate and score levels need room for cascades
    if (!hand && (kind.includes("drop") || kind.includes("choc") || kind === "score") && ["ring", "twin", "cross"].includes(shapeName)) shapeName = "clipped";
    if (!hand && kind.includes("drop") && shapeName === "diamond") shapeName = "clipped";
    if (!hand && shapeName === "twin" && kind.includes("jelly")) shapeName = "castle";
    const mask = maskOf(kind === "choc" || kind.includes("choc") ? (shapeName === "twin" ? "full" : shapeName) : shapeName);
    const cells = cellsOf(mask);
    const colors = n < 4 ? 4 : n < 40 ? 5 : 6;
    let moves = Math.max(TUNING.minMoves, Math.round(TUNING.movesBase - n * TUNING.movesDrop - (hard ? 2 : 0)));
    const cfg = { n, colors, mask, shape: shapeName, kind, hard, moves, goals: [], jelly: null, locks: [], choc: [] };
    if (hand) { cfg.moves = hand.moves; cfg.colors = hand.colors; cfg.goals = hand.goals; return cfg; }

    const scoreTarget = m => Math.round((m * (TUNING.scorePerMove + n * TUNING.scoreGrowth)) / 100) * 100;
    const jellyLayer = (layers, frac) => {
      const j = []; for (let r = 0; r < H; r++) { j[r] = []; for (let c = 0; c < W; c++) j[r][c] = 0; }
      const chosen = pickN(cells, Math.round(cells.length * frac), rng);
      chosen.forEach(([r, c]) => { j[r][c] = layers; });
      return j;
    };
    const jellyRows = (layers, rowsFrom) => {
      const j = []; for (let r = 0; r < H; r++) { j[r] = []; for (let c = 0; c < W; c++) j[r][c] = mask[r][c] && r >= rowsFrom ? layers : 0; }
      return j;
    };
    const addChoc = count => {
      const spots = cells.filter(([r, c]) => r > 1 && r < H - 1 && c > 0 && c < W - 1);
      cfg.choc = pickN(spots, count, rng);
    };
    const addLocks = (count, layers) => {
      const spots = cells.filter(([r, c]) => !cfg.choc.some(([a, b]) => a === r && b === c));
      cfg.locks = pickN(spots, count, rng).map(([r, c]) => [r, c, layers]);
    };
    const growth = Math.min(1, n / 60);

    switch (kind) {
      case "jelly":
        cfg.jelly = jellyRows(1, 2 + (n % 3)); cfg.goals = [{ type: "jelly" }]; cfg.moves += 5; break;
      case "color":
        cfg.goals = [{ type: "color", color: n % colors, n: 26 + Math.round(24 * growth) }, { type: "score", target: scoreTarget(cfg.moves) * 0.7 | 0 }]; break;
      case "drop":
        cfg.goals = [{ type: "drop", n: 3 + Math.round(3 * growth) }]; cfg.moves += 11; break;
      case "choc":
        addChoc(5 + Math.round(6 * growth)); cfg.goals = [{ type: "choc" }, { type: "score", target: scoreTarget(cfg.moves) * 0.6 | 0 }]; cfg.moves += 4; break;
      case "jelly2+lock":
        cfg.jelly = jellyLayer(n > 25 ? 2 : 1, 0.4); addLocks(5 + Math.round(5 * growth), 1);
        cfg.goals = [{ type: "jelly" }, { type: "lock" }]; cfg.moves += 16; break;
      case "twocolor": {
        const a = n % colors, b = (n + 2) % colors;
        cfg.goals = [{ type: "color", color: a, n: 22 + Math.round(18 * growth) }, { type: "color", color: b, n: 22 + Math.round(18 * growth) }]; cfg.moves += 3; break;
      }
      case "score":
        cfg.goals = [{ type: "score", target: scoreTarget(cfg.moves) }]; break;
      case "drop+jelly":
        cfg.jelly = jellyRows(1, 4); cfg.goals = [{ type: "drop", n: 3 + Math.round(3 * growth) }, { type: "jelly" }]; cfg.moves += 8; break;
      case "lock+color":
        addLocks(5 + Math.round(5 * growth), n > 55 ? 2 : 1);
        cfg.goals = [{ type: "lock" }, { type: "color", color: (n + 1) % colors, n: 22 + Math.round(12 * growth) }]; cfg.moves += 11; break;
      case "choc+jelly":
        addChoc(6 + Math.round(5 * growth)); cfg.jelly = jellyLayer(1, 0.4);
        cfg.goals = [{ type: "choc" }, { type: "jelly" }]; cfg.moves += 10; break;
      case "mega":
        addChoc(5 + Math.round(4 * growth)); cfg.jelly = jellyLayer(n > 40 ? 2 : 1, 0.35);
        cfg.goals = [{ type: "jelly" }, { type: "choc" }, { type: "score", target: scoreTarget(cfg.moves) * 0.5 | 0 }]; cfg.moves += 14; break;
      case "drop+choc":
        addChoc(5 + Math.round(4 * growth)); cfg.goals = [{ type: "drop", n: 3 + Math.round(3 * growth) }, { type: "choc" }]; cfg.moves += 9; break;
    }
    // chocolate or locks must not sit on jelly-less holes: jelly only exists on playable cells (already guaranteed)
    if (hard) cfg.moves = Math.max(TUNING.minMoves, cfg.moves - 2);
    return cfg;
  }

  const cache = {};
  const api = {
    COUNT: LEVELS,
    TUNING,
    get(n) { return cache[n] || (cache[n] = build(Math.max(1, Math.min(LEVELS, n)))); },
    describe(cfg) {
      return cfg.goals.map(g => ({
        score: "Reach " + g.target + " points",
        color: "Clear " + g.n + " " + (root.CANDY_NAMES ? root.CANDY_NAMES[g.color] : "candies"),
        jelly: "Clear all jelly",
        drop: "Bring down " + g.n + " cherries",
        choc: "Clear all chocolate",
        lock: "Break all locks"
      }[g.type])).join(" · ");
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CandyLevels = api;
})(typeof window !== "undefined" ? window : globalThis);
