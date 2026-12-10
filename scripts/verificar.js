// npm run verificar → testa o banco SQLite (gravar/ler/apagar)
const { db, arquivo } = require("../src/db");
console.log(`Banco: ${arquivo}`);
db.prepare("INSERT OR REPLACE INTO meta (chave, valor) VALUES ('teste', ?)").run(String(Date.now()));
const lido = db.prepare("SELECT valor FROM meta WHERE chave = 'teste'").get();
db.prepare("DELETE FROM meta WHERE chave = 'teste'").run();
if (!lido) { console.error("❌ Gravou mas não leu."); process.exit(1); }
console.log("✅ SQLite OK (gravar/ler/apagar)");
console.log("   Usuários:", db.prepare("SELECT COUNT(*) n FROM users").get().n);
console.log("   Tarefas :", db.prepare("SELECT COUNT(*) n FROM tasks").get().n);
