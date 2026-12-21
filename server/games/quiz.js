// QUICK QUIZ: 10 questions, 15 seconds each, faster correct answers earn more, streaks give a bonus.
// Correct answers are kept on the server only (never sent to the browsers until the reveal).
const ANSWERS = new Map();            // room.code -> { correct, timer }
const LIMIT_MS = 15000, REVEAL_MS = 3800, TOTAL = 10;

// [question, right answer, wrong, wrong, wrong]
const BANK = {
  gk: [
    ["What is the capital of Australia?", "Canberra", "Sydney", "Melbourne", "Perth"],
    ["Which is the largest planet in our solar system?", "Jupiter", "Saturn", "Earth", "Neptune"],
    ["How many continents are there on Earth?", "7", "5", "6", "8"],
    ["Which is the largest ocean?", "Pacific Ocean", "Atlantic Ocean", "Indian Ocean", "Arctic Ocean"],
    ["Who painted the Mona Lisa?", "Leonardo da Vinci", "Pablo Picasso", "Vincent van Gogh", "Michelangelo"],
    ["How many days are there in a leap year?", "366", "365", "364", "367"],
    ["Which animal is called the Ship of the Desert?", "Camel", "Horse", "Elephant", "Donkey"],
    ["What is the hardest natural substance?", "Diamond", "Gold", "Iron", "Quartz"],
    ["What is the currency of Japan?", "Yen", "Won", "Yuan", "Dollar"],
    ["Which is the smallest country in the world?", "Vatican City", "Monaco", "Malta", "San Marino"],
    ["How many colours are there in a rainbow?", "7", "5", "6", "8"],
    ["Which gas do plants take in from the air?", "Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"]
  ],
  india: [
    ["What is the capital of India?", "New Delhi", "Mumbai", "Kolkata", "Chennai"],
    ["Who was the first Prime Minister of India?", "Jawaharlal Nehru", "Mahatma Gandhi", "Sardar Patel", "Lal Bahadur Shastri"],
    ["What is the national animal of India?", "Tiger", "Lion", "Elephant", "Leopard"],
    ["The Taj Mahal is in which city?", "Agra", "Delhi", "Jaipur", "Lucknow"],
    ["What is the national flower of India?", "Lotus", "Rose", "Marigold", "Jasmine"],
    ["Which is the largest Indian state by area?", "Rajasthan", "Maharashtra", "Madhya Pradesh", "Uttar Pradesh"],
    ["In which year did India become independent?", "1947", "1950", "1942", "1945"],
    ["Who wrote the national anthem Jana Gana Mana?", "Rabindranath Tagore", "Bankim Chandra", "Sarojini Naidu", "Subramania Bharati"],
    ["Hyderabad is the capital of which state?", "Telangana", "Karnataka", "Tamil Nadu", "Kerala"],
    ["Which festival is called the Festival of Lights?", "Diwali", "Holi", "Eid", "Pongal"],
    ["The Gateway of India is in which city?", "Mumbai", "Delhi", "Kochi", "Goa"],
    ["What is the national bird of India?", "Peacock", "Parrot", "Sparrow", "Eagle"]
  ],
  sports: [
    ["How many players are in a cricket team on the field?", "11", "9", "10", "12"],
    ["Which country won the 2011 Cricket World Cup?", "India", "Sri Lanka", "Australia", "Pakistan"],
    ["How many stumps are there at one end in cricket?", "3", "2", "4", "5"],
    ["Which country won the 2022 FIFA World Cup?", "Argentina", "France", "Brazil", "Germany"],
    ["Neeraj Chopra won Olympic gold in which sport?", "Javelin throw", "Shot put", "Discus throw", "Long jump"],
    ["How many rings are there on the Olympic flag?", "5", "4", "6", "7"],
    ["Which city hosted the 2008 Summer Olympics?", "Beijing", "London", "Athens", "Tokyo"],
    ["In which sport is a shuttlecock used?", "Badminton", "Tennis", "Squash", "Table tennis"],
    ["About how long is a marathon?", "42 km", "21 km", "10 km", "50 km"],
    ["Which player has won the most Ballon d'Or awards?", "Lionel Messi", "Cristiano Ronaldo", "Pele", "Michel Platini"],
    ["Which IPL team is famously captained by MS Dhoni?", "Chennai Super Kings", "Mumbai Indians", "Kolkata Knight Riders", "Delhi Capitals"],
    ["How many runs is a boundary over the rope without bouncing?", "6", "4", "5", "8"]
  ],
  tech: [
    ["What does CPU stand for?", "Central Processing Unit", "Central Program Utility", "Computer Power Unit", "Core Processing Update"],
    ["Who founded Microsoft with Paul Allen?", "Bill Gates", "Steve Jobs", "Elon Musk", "Mark Zuckerberg"],
    ["What does WWW stand for?", "World Wide Web", "World Web Window", "Wide World Web", "Web World Wire"],
    ["Which company makes the iPhone?", "Apple", "Samsung", "Google", "Nokia"],
    ["What does HTML stand for?", "HyperText Markup Language", "High Text Machine Language", "Hyper Tool Making Language", "Home Text Markup Level"],
    ["Which language is used to style web pages?", "CSS", "SQL", "Python", "Java"],
    ["How many bits are in one byte?", "8", "4", "16", "10"],
    ["Which company owns the Android system?", "Google", "Apple", "Microsoft", "Intel"],
    ["What does AI stand for?", "Artificial Intelligence", "Automatic Internet", "Advanced Input", "Applied Integration"],
    ["Which of these is a web browser?", "Chrome", "Excel", "Photoshop", "Notepad"],
    ["Which digits does binary use?", "0 and 1", "1 and 2", "0 to 9", "A and B"],
    ["What do we call a small picture used to open an app?", "Icon", "Cursor", "Folder", "Cookie"]
  ],
  science: [
    ["What is the chemical formula of water?", "H2O", "CO2", "O2", "NaCl"],
    ["Which planet is closest to the Sun?", "Mercury", "Venus", "Mars", "Earth"],
    ["What force pulls objects towards the Earth?", "Gravity", "Magnetism", "Friction", "Inertia"],
    ["How many bones are in an adult human body?", "206", "186", "250", "300"],
    ["Which planet is known as the Red Planet?", "Mars", "Jupiter", "Venus", "Mercury"],
    ["How do plants make their food?", "Photosynthesis", "Respiration", "Digestion", "Evaporation"],
    ["Which gas do humans need to breathe to live?", "Oxygen", "Helium", "Carbon dioxide", "Neon"],
    ["At sea level, water boils at about?", "100 °C", "50 °C", "150 °C", "80 °C"],
    ["What is the largest organ of the human body?", "Skin", "Liver", "Heart", "Brain"],
    ["Which vitamin do we get from sunlight?", "Vitamin D", "Vitamin C", "Vitamin A", "Vitamin B12"],
    ["Which is the closest star to Earth?", "The Sun", "Sirius", "Proxima Centauri", "Polaris"],
    ["The Moon goes around which body?", "Earth", "Sun", "Mars", "Jupiter"]
  ]
};
const CATS = ["mix", "gk", "india", "sports", "tech", "science"];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function pickQuestions(cat) {
  const pool = cat === "mix" ? Object.values(BANK).flat() : BANK[cat];
  return shuffle(pool).slice(0, TOTAL);
}

module.exports = {
  id: "quiz",
  sizes: [1, 2, 3, 4, 5, 6],
  minStart: 1,
  midJoin: false,
  continuous: false,

  fresh(room) {
    const old = ANSWERS.get(room.code); if (old && old.timer) clearTimeout(old.timer);
    ANSWERS.delete(room.code);
    return { phase: "ready", cat: "mix", q: 0, total: TOTAL, question: null, deadline: 0, limit: LIMIT_MS, answered: [], scores: {}, streaks: {}, reveal: null, over: false, message: "Pick a topic and start the quiz!" };
  },

  register(socket, ctx) {
    const { getRoom, getPlayerId, sendError, emitRoom } = ctx;

    function ask(room) {
      const s = room.state, rec = ANSWERS.get(room.code); if (!rec) return;
      const item = rec.questions[s.q];
      const opts = shuffle([item[1], item[2], item[3], item[4]]);
      rec.correct = opts.indexOf(item[1]); rec.answers = {}; rec.askedAt = Date.now();
      s.phase = "question"; s.question = { text: item[0], options: opts }; s.deadline = rec.askedAt + LIMIT_MS; s.answered = []; s.reveal = null;
      s.message = `Question ${s.q + 1} of ${s.total}`;
      clearTimeout(rec.timer); rec.timer = setTimeout(() => reveal(room), LIMIT_MS + 250);
      emitRoom(room);
    }
    function reveal(room) {
      const s = room.state, rec = ANSWERS.get(room.code); if (!rec || s.phase !== "question") return;
      clearTimeout(rec.timer);
      const gains = {}, picks = {};
      for (const [id] of room.players) {
        const a = rec.answers[id];
        if (a && a.i === rec.correct) {
          const left = Math.max(0, LIMIT_MS - (a.at - rec.askedAt)) / LIMIT_MS;
          s.streaks[id] = (s.streaks[id] || 0) + 1;
          gains[id] = 100 + Math.round(100 * left) + 20 * Math.min(5, s.streaks[id] - 1);
          s.scores[id] = (s.scores[id] || 0) + gains[id];
        } else { s.streaks[id] = 0; gains[id] = 0; s.scores[id] = s.scores[id] || 0; }
        if (a) picks[id] = a.i;
      }
      s.phase = "reveal"; s.reveal = { correct: rec.correct, gains, picks, streaks: { ...s.streaks } };
      s.message = "Correct answer: " + s.question.options[rec.correct];
      emitRoom(room);
      rec.timer = setTimeout(() => {
        if (ANSWERS.get(room.code) !== rec || room.state !== s) return;
        s.q++;
        if (s.q >= s.total) { s.phase = "over"; s.over = true; s.question = null; s.message = "Quiz finished!"; emitRoom(room); }
        else ask(room);
      }, REVEAL_MS);
    }

    socket.on("quiz:start", d => {
      const room = getRoom(socket); if (!room || room.game !== "quiz") return;
      if (room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can start the quiz.");
      const s = room.state; if (s.phase !== "ready" && s.phase !== "over") return;
      const cat = CATS.includes(d && d.cat) ? d.cat : "mix";
      Object.assign(s, { phase: "ready", cat, q: 0, scores: {}, streaks: {}, over: false });
      const prev = ANSWERS.get(room.code); if (prev && prev.timer) clearTimeout(prev.timer);
      ANSWERS.set(room.code, { questions: pickQuestions(cat), correct: 0, answers: {}, askedAt: 0, timer: null });
      ask(room);
    });
    socket.on("quiz:cat", d => {
      const room = getRoom(socket); if (!room || room.game !== "quiz" || room.hostId !== getPlayerId(socket)) return;
      if (room.state.phase !== "ready" || !CATS.includes(d && d.cat)) return;
      room.state.cat = d.cat; emitRoom(room);
    });
    socket.on("quiz:answer", d => {
      const room = getRoom(socket); if (!room || room.game !== "quiz") return;
      const s = room.state, rec = ANSWERS.get(room.code), id = getPlayerId(socket);
      if (!rec || s.phase !== "question" || !room.players.has(id) || rec.answers[id]) return;
      const i = Number(d && d.i); if (!Number.isInteger(i) || i < 0 || i > 3) return;
      rec.answers[id] = { i, at: Date.now() };
      s.answered.push(id);
      const waiting = [...room.players.values()].filter(p => p.connected && !p.bot && !rec.answers[p.id]);
      if (!waiting.length) { clearTimeout(rec.timer); rec.timer = setTimeout(() => reveal(room), 500); }
      emitRoom(room);
    });
    socket.on("quiz:again", () => {
      const room = getRoom(socket); if (!room || room.game !== "quiz" || room.hostId !== getPlayerId(socket)) return;
      const rec = ANSWERS.get(room.code); if (rec && rec.timer) clearTimeout(rec.timer);
      ANSWERS.delete(room.code);
      room.state = module.exports.fresh(room); emitRoom(room);
    });
  }
};
