// Carrega o .env (se existir) sem dependências externas.
const path = require("path");
try {
  process.loadEnvFile(path.join(__dirname, "..", ".env"));
} catch (_) {
  /* sem .env: usa as variáveis do painel (Vercel/Render) */
}
