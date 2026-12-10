// Banco SQLite (módulo nativo node:sqlite — sem instalar nada). Requer Node >= 22.13.
const fs = require("fs");
const path = require("path");
require("./env");

let DatabaseSync;
try {
  ({ DatabaseSync } = require("node:sqlite"));
} catch (_) {
  throw new Error("Este projeto precisa do Node 22.13 ou superior (módulo node:sqlite).");
}

const naVercel = Boolean(process.env.VERCEL);
const arquivo =
  (process.env.DB_PATH || "").trim() ||
  (naVercel ? "/tmp/dailytask.db" : path.join(__dirname, "..", "data", "dailytask.db"));

fs.mkdirSync(path.dirname(arquivo), { recursive: true });
const db = new DatabaseSync(arquivo);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS meta (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY,
    nome       TEXT NOT NULL,
    email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    senha_hash TEXT NOT NULL,
    criado_em  INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id         TEXT PRIMARY KEY,
    uid        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    titulo     TEXT NOT NULL,
    descricao  TEXT NOT NULL DEFAULT '',
    data       TEXT NOT NULL,
    hora       TEXT NOT NULL DEFAULT '12:00',
    prioridade TEXT NOT NULL DEFAULT 'media',
    lembrete   INTEGER NOT NULL DEFAULT 1,
    concluida  INTEGER NOT NULL DEFAULT 0,
    criada_em  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_uid_data ON tasks(uid, data);
`);

module.exports = { db, arquivo, naVercel };
