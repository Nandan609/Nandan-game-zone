# Cricket 3D upgrade
Files: new public/js/games/cricket-models.js; edited public/js/games/cricket.js, public/js/pages/features.js, public/sw.js (cache version).
Assets: none added; players are procedural geometry written for this project. No new dependencies.
Added: jointed players (elbows, knees, helmet grille, pads, gloves, shoes, caps, numbers); poses for front/back-foot
defence, straight and cover drive, loft, pull, hook, cut (left), sweep (right), boundary celebration; bowling twist and
follow-through, shorter spin/medium run-ups; keeper crouch; fielder pickup crouch; shake off under reduced motion.
The old simple model remains as a fallback if the new file fails to load.
Tested: JS syntax check and a stubbed pose smoke test. NOT tested: browser rendering, gameplay, mobile, performance,
multiplayer, other games. Server code, ball physics and scoring are unchanged.
Second pass: tiered seating with animated crowd, floodlights, two scoreboards, pitch wear; run-up (TV view), wicket orbit
and celebration cameras; line/length/pace and footwork moved onto the field; decaying bounces and later swing (visual only);
small player details hidden at distance. New file cricket-stadium.js. Syntax and stubbed checks only; no browser test.
Not done: pause/resume, action replay of the delivery, shot timing changing direction (server logic unchanged).
Performance: each player now has more meshes (more draw calls); check frame rate on an Android phone.
