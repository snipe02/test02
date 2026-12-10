# Daily Task (SQLite)

Node + SQLite nativo (`node:sqlite`). **Sem dependências** (não precisa de `npm install`) e **sem Firebase**.
Requer **Node 22.13 ou superior**.

## Rodar local
```bash
npm run setup      # cria .env com JWT_SECRET
npm run verificar  # testa o banco
npm start          # http://localhost:3000
```
Os dados ficam em `data/dailytask.db`. Diagnóstico: `/api/health`.

## Render (recomendado: os dados persistem)
1. Suba o projeto no GitHub e crie um Web Service (ou use o `render.yaml`).
2. Start command: `node scripts/start.js`. Variável `NODE_VERSION=22.14.0`.
3. Adicione um **Disk** (plano pago) montado em `/var/data` e defina `DB_PATH=/var/data/dailytask.db`.
4. Defina `JWT_SECRET` (texto longo aleatório) e `TZ_APP=America/Fortaleza`.
Sem disco, o arquivo do banco é apagado a cada deploy/reinício.

## Vercel (os dados NÃO persistem)
A Vercel não tem disco permanente: o SQLite fica em `/tmp` e é perdido. Serve só para demonstração.
Para dados permanentes, use o Render (ou um banco hospedado, como Turso/libSQL).

## Esqueci a senha
Não há envio de e-mail. Redefina por: `npm run redefinir-senha -- email@x.com NovaSenha`.

## Backup
Copie o arquivo `.db` (e `.db-wal` / `.db-shm`, se existirem) com o servidor parado.

## Estrutura
```
api/index.js          entrada da Vercel
src/http/handler.js   API (/api/*) + arquivos estáticos
src/security.js       senha (scrypt) e tokens JWT
src/db.js, src/env.js banco SQLite e .env
public/               front-end (index.html, css/style.css, js/app.js)
scripts/              start, setup, verificar, redefinir-senha
```
