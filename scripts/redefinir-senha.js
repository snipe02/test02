// npm run redefinir-senha -- email@exemplo.com NovaSenha123
const { db } = require("../src/db");
const { hashSenha } = require("../src/security");
const [email, senha] = process.argv.slice(2);
if (!email || !senha || senha.length < 6) {
  console.error("Uso: npm run redefinir-senha -- <email> <novaSenha (mín. 6)>");
  process.exit(1);
}
const r = db.prepare("UPDATE users SET senha_hash = ? WHERE email = ?").run(hashSenha(senha), email.trim());
console.log(r.changes ? "✅ Senha redefinida." : "❌ E-mail não encontrado.");
