// Inicia o servidor local/Render: node scripts/start.js
const http = require("http");
const handler = require("../src/http/handler");
const { arquivo } = require("../src/db");

const porta = process.env.PORT || 3000;
http.createServer(handler).listen(porta, "0.0.0.0", () => {
  console.log(`🚀 Daily Task na porta ${porta}`);
  console.log(`🗄️  SQLite: ${arquivo}`);
});
