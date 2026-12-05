// PM2 process file:  pm2 start ecosystem.config.js && pm2 save
module.exports = { apps: [{ name: "game-zone", script: "server.js", instances: 1, autorestart: true, max_memory_restart: "400M", env: { NODE_ENV: "production", PORT: 3000, DATA_DIR: "./data" } }] };
