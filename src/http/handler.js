// Servidor HTTP: API em /api/* + arquivos estáticos de /public (uso local/Render).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { db, arquivo, naVercel } = require("../db");
const { hashSenha, verificarSenha, gerarTokens, verificarToken } = require("../security");

const PUBLIC = path.join(__dirname, "..", "..", "public");
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon",
};

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/* ---------- utilidades ---------- */
function enviar(res, status, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(corpo);
}

async function lerBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) req.body = req.body.toString("utf8");
    if (typeof req.body === "string") {
      try { return req.body ? JSON.parse(req.body) : {}; } catch (_) { throw new HttpError(400, "JSON inválido."); }
    }
    return req.body;
  }
  const partes = [];
  let total = 0;
  for await (const c of req) {
    total += c.length;
    if (total > 1_000_000) throw new HttpError(413, "Requisição muito grande.");
    partes.push(c);
  }
  const txt = Buffer.concat(partes).toString("utf8");
  if (!txt) return {};
  try { return JSON.parse(txt); } catch (_) { throw new HttpError(400, "JSON inválido."); }
}

function hojeISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.TZ_APP || "America/Fortaleza",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const normEmail = (e) => String(e || "").trim().toLowerCase();

/* ---------- usuário autenticado ---------- */
// IMPORTANTE (correção do bug): se o token é válido mas o usuário não existe no banco
// (ex.: Vercel troca de instância e o /tmp é outro), o usuário é recriado a partir do token
// em vez de devolver 401 — assim o app não "volta para o início" depois do cadastro.
function usuarioAutenticado(req) {
  const h = String(req.headers.authorization || "");
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const p = verificarToken(token, "access");
  if (!p || !p.uid) throw new HttpError(401, "Sessão expirada. Faça login novamente.");

  let u = db.prepare("SELECT id, nome, email, senha_hash FROM users WHERE id = ?").get(p.uid);
  if (!u) {
    try {
      db.prepare("INSERT OR IGNORE INTO users (id, nome, email, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?)")
        .run(p.uid, p.nome || "Usuário", normEmail(p.email), "!", Date.now());
    } catch (_) {}
    u = db.prepare("SELECT id, nome, email, senha_hash FROM users WHERE id = ?").get(p.uid);
    if (!u) throw new HttpError(401, "Sessão inválida. Faça login novamente.");
  }
  return u;
}

/* ---------- tarefas ---------- */
const tarefaOut = (t) => ({
  id: t.id, titulo: t.titulo, descricao: t.descricao, data: t.data, hora: t.hora,
  prioridade: t.prioridade, lembrete: !!t.lembrete, concluida: !!t.concluida, criadaEm: t.criada_em,
});

function validarTarefa(b, parcial = false) {
  const titulo = String(b.titulo || "").trim();
  if (!titulo) throw new HttpError(400, "Informe o título.");
  if (titulo.length > 200) throw new HttpError(400, "Título muito longo (máx. 200).");
  const descricao = String(b.descricao || "").trim().slice(0, 2000);
  const data = DATA_RE.test(String(b.data || "").trim()) ? String(b.data).trim() : hojeISO();
  const hora = HORA_RE.test(String(b.hora || "").trim()) ? String(b.hora).trim() : "12:00";
  const prioridade = ["alta", "media", "baixa"].includes(b.prioridade) ? b.prioridade : "media";
  const lembrete = b.lembrete === false || b.lembrete === 0 || b.lembrete === "false" ? 0 : 1;
  return { titulo, descricao, data, hora, prioridade, lembrete };
}

function buscarTarefa(uid, id) {
  const t = db.prepare("SELECT * FROM tasks WHERE id = ? AND uid = ?").get(id, uid);
  if (!t) throw new HttpError(404, "Tarefa não encontrada.");
  return t;
}

/* ---------- rotas ---------- */
async function api(req, res, url) {
  const metodo = req.method;
  const seg = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [a, b, c] = seg;

  if (metodo === "GET" && a === "health") {
    const n = db.prepare("SELECT COUNT(*) n FROM users").get().n;
    return enviar(res, 200, { ok: true, versao: "2.2.0", banco: arquivo, naVercel, usuarios: n });
  }

  /* --- auth (públicas) --- */
  if (a === "auth") {
    if (metodo === "POST" && b === "register") {
      const body = await lerBody(req);
      const nome = String(body.nome || "").trim();
      const email = normEmail(body.email);
      const senha = String(body.senha || "");
      if (!nome) throw new HttpError(400, "Informe seu nome.");
      if (!EMAIL_RE.test(email)) throw new HttpError(400, "E-mail inválido.");
      if (senha.length < 6) throw new HttpError(400, "A senha deve ter no mínimo 6 caracteres.");
      if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
        throw new HttpError(409, "Este e-mail já está cadastrado.");
      }
      const user = { id: crypto.randomUUID(), nome, email };
      db.prepare("INSERT INTO users (id, nome, email, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?)")
        .run(user.id, nome, email, hashSenha(senha), Date.now());
      return enviar(res, 201, { uid: user.id, nome, email, ...gerarTokens(user) });
    }

    if (metodo === "POST" && b === "login") {
      const body = await lerBody(req);
      const email = normEmail(body.email);
      const u = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      if (!u || !verificarSenha(body.senha, u.senha_hash)) throw new HttpError(401, "E-mail ou senha incorretos.");
      return enviar(res, 200, { uid: u.id, nome: u.nome, email: u.email, ...gerarTokens(u) });
    }

    if (metodo === "POST" && b === "refresh") {
      const body = await lerBody(req);
      const p = verificarToken(body.refreshToken, "refresh");
      if (!p) throw new HttpError(401, "Sessão expirada. Faça login novamente.");
      const u = db.prepare("SELECT id, nome, email FROM users WHERE id = ?").get(p.uid) ||
        { id: p.uid, nome: p.nome, email: p.email };
      return enviar(res, 200, gerarTokens(u));
    }

    if (metodo === "POST" && b === "forgot-password") {
      await lerBody(req);
      return enviar(res, 200, {
        mensagem: "Este sistema não envia e-mails. Peça ao administrador para redefinir sua senha.",
      });
    }
    throw new HttpError(404, "Rota não encontrada.");
  }

  /* --- daqui para baixo exige login --- */
  const user = usuarioAutenticado(req);

  if (a === "users" && b === "me") {
    if (metodo === "GET") return enviar(res, 200, { uid: user.id, nome: user.nome, email: user.email });

    if (metodo === "PUT") {
      const body = await lerBody(req);
      const nome = String(body.nome ?? user.nome).trim() || user.nome;
      const email = body.email ? normEmail(body.email) : user.email;
      const novaSenha = body.novaSenha ? String(body.novaSenha) : "";

      if (email !== user.email || novaSenha) {
        if (!verificarSenha(body.senhaAtual || "", user.senha_hash)) {
          throw new HttpError(403, "Senha atual incorreta.");
        }
      }
      if (!EMAIL_RE.test(email)) throw new HttpError(400, "E-mail inválido.");
      if (novaSenha && novaSenha.length < 6) throw new HttpError(400, "A nova senha deve ter no mínimo 6 caracteres.");
      const outro = db.prepare("SELECT id FROM users WHERE email = ? AND id <> ?").get(email, user.id);
      if (outro) throw new HttpError(409, "Este e-mail já está em uso.");

      db.prepare("UPDATE users SET nome = ?, email = ?, senha_hash = ? WHERE id = ?")
        .run(nome, email, novaSenha ? hashSenha(novaSenha) : user.senha_hash, user.id);
      return enviar(res, 200, { ok: true, nome, email, ...gerarTokens({ id: user.id, nome, email }) });
    }
  }

  if (a === "tasks") {
    if (metodo === "GET" && b === "hoje") {
      const data = DATA_RE.test(url.searchParams.get("data") || "") ? url.searchParams.get("data") : hojeISO();
      const linhas = db.prepare("SELECT * FROM tasks WHERE uid = ? AND data = ? ORDER BY hora ASC, criada_em ASC").all(user.id, data);
      const tarefas = linhas.map(tarefaOut);
      const concluidas = tarefas.filter((t) => t.concluida).length;
      return enviar(res, 200, {
        tarefas,
        stats: {
          total: tarefas.length, concluidas, pendentes: tarefas.length - concluidas,
          altaPrioridade: tarefas.filter((t) => t.prioridade === "alta" && !t.concluida).length,
        },
      });
    }

    if (metodo === "GET" && b === "historico") {
      const q = url.searchParams;
      const hoje = DATA_RE.test(q.get("hoje") || "") ? q.get("hoje") : hojeISO();
      const de = DATA_RE.test(q.get("de") || "") ? q.get("de") : "0000-01-01";
      const ate = DATA_RE.test(q.get("ate") || "") ? q.get("ate") : hoje;
      const linhas = db.prepare(
        "SELECT * FROM tasks WHERE uid = ? AND data >= ? AND data <= ? ORDER BY data DESC, hora ASC",
      ).all(user.id, de, ate);
      const mapa = new Map();
      for (const t of linhas) {
        if (!mapa.has(t.data)) mapa.set(t.data, []);
        mapa.get(t.data).push(tarefaOut(t));
      }
      return enviar(res, 200, { dias: [...mapa].map(([data, tarefas]) => ({ data, tarefas })) });
    }

    if (metodo === "POST" && !b) {
      const d = validarTarefa(await lerBody(req));
      const id = crypto.randomUUID();
      db.prepare(
        "INSERT INTO tasks (id, uid, titulo, descricao, data, hora, prioridade, lembrete, concluida, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
      ).run(id, user.id, d.titulo, d.descricao, d.data, d.hora, d.prioridade, d.lembrete, Date.now());
      return enviar(res, 201, tarefaOut(buscarTarefa(user.id, id)));
    }

    if (b && !c) {
      if (metodo === "GET") return enviar(res, 200, tarefaOut(buscarTarefa(user.id, b)));
      if (metodo === "PUT") {
        buscarTarefa(user.id, b);
        const d = validarTarefa(await lerBody(req));
        db.prepare("UPDATE tasks SET titulo=?, descricao=?, data=?, hora=?, prioridade=?, lembrete=? WHERE id=? AND uid=?")
          .run(d.titulo, d.descricao, d.data, d.hora, d.prioridade, d.lembrete, b, user.id);
        return enviar(res, 200, tarefaOut(buscarTarefa(user.id, b)));
      }
      if (metodo === "DELETE") {
        buscarTarefa(user.id, b);
        db.prepare("DELETE FROM tasks WHERE id = ? AND uid = ?").run(b, user.id);
        return enviar(res, 200, { ok: true });
      }
    }

    if (metodo === "PATCH" && b && c === "concluir") {
      buscarTarefa(user.id, b);
      const body = await lerBody(req);
      db.prepare("UPDATE tasks SET concluida = ? WHERE id = ? AND uid = ?").run(body.concluida ? 1 : 0, b, user.id);
      return enviar(res, 200, tarefaOut(buscarTarefa(user.id, b)));
    }
  }

  throw new HttpError(404, "Rota não encontrada.");
}

/* ---------- estáticos ---------- */
function estatico(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const alvo = path.normalize(path.join(PUBLIC, rel));
  if (!alvo.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(alvo, (err, dados) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Não encontrado"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(alvo)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(req.method === "HEAD" ? undefined : dados);
  });
}

/* ---------- entrada ---------- */
module.exports = async function handler(req, res) {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return await api(req, res, url);
    return estatico(req, res, url);
  } catch (err) {
    if (err instanceof HttpError) return enviar(res, err.status, { erro: err.message });
    console.error("Erro interno:", err);
    return enviar(res, 500, { erro: "Erro interno do servidor." });
  }
};
