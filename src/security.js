// Senhas (scrypt) e tokens (JWT HS256) — só com o módulo nativo "crypto".
const crypto = require("crypto");
require("./env");

if (!process.env.JWT_SECRET) {
  console.warn("⚠️  JWT_SECRET não definido. Usando segredo padrão INSEGURO. Defina JWT_SECRET em produção.");
}
const SEGREDO = process.env.JWT_SECRET || "daily-task-segredo-padrao-troque-isto";

const ACCESS_TTL = 60 * 60;            // 1 hora
const REFRESH_TTL = 60 * 60 * 24 * 30; // 30 dias

/* ---------- senha ---------- */
function hashSenha(senha) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(senha), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verificarSenha(senha, armazenado) {
  try {
    const [salt, hash] = String(armazenado || "").split(":");
    if (!salt || !hash) return false;
    const calc = crypto.scryptSync(String(senha), salt, 64);
    const orig = Buffer.from(hash, "hex");
    return orig.length === calc.length && crypto.timingSafeEqual(orig, calc);
  } catch (_) {
    return false;
  }
}

/* ---------- JWT ---------- */
const b64 = (b) => Buffer.from(b).toString("base64url");
const assinar = (dados) => crypto.createHmac("sha256", SEGREDO).update(dados).digest("base64url");

function criarToken(payload, typ, ttl) {
  const agora = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ ...payload, typ, iat: agora, exp: agora + ttl }));
  return `${head}.${body}.${assinar(`${head}.${body}`)}`;
}

function verificarToken(token, typ) {
  try {
    const [h, b, s] = String(token || "").split(".");
    if (!h || !b || !s) return null;
    const esperado = assinar(`${h}.${b}`);
    const a = Buffer.from(s);
    const e = Buffer.from(esperado);
    if (a.length !== e.length || !crypto.timingSafeEqual(a, e)) return null;
    const p = JSON.parse(Buffer.from(b, "base64url").toString("utf8"));
    if (p.typ !== typ) return null;
    if (!p.exp || p.exp < Math.floor(Date.now() / 1000)) return null;
    return p;
  } catch (_) {
    return null;
  }
}

function gerarTokens(user) {
  const claims = { uid: user.id, nome: user.nome, email: user.email };
  return {
    idToken: criarToken(claims, "access", ACCESS_TTL),
    refreshToken: criarToken(claims, "refresh", REFRESH_TTL),
  };
}

module.exports = { hashSenha, verificarSenha, gerarTokens, verificarToken };
