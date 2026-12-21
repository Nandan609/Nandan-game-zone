// Game registry. To add a new game: create server/games/<id>.js (copy an existing one),
// add it to the list below, and add public/js/games/<id>.js on the client.
const list = [
  require("./rps"),
  require("./tic"),
  require("./space"),
  require("./car"),
  require("./ludo"),
  require("./cricket"),
  require("./uno"),
  require("./quiz")
];

const GAMES = Object.fromEntries(list.map(g => [g.id, g]));

// Allowed room sizes per game, e.g. { ludo: { sizes: [2,3,4], minStart: 2 } }
const GAME_RULES = Object.fromEntries(
  list.map(g => [g.id, { sizes: g.sizes, minStart: g.minStart, midJoin: g.midJoin }])
);

module.exports = { GAMES, GAME_RULES, list };
