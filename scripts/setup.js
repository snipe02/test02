// npm run setup → cria o .env com um JWT_SECRET aleatório
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const env = path.join(__dirname, "..", ".env");
if (fs.existsSync(env)) return console.log("ℹ️  .env já existe.");
const modelo = fs.readFileSync(path.join(__dirname, "..", ".env.example"), "utf8");
fs.writeFileSync(env, modelo.replace("JWT_SECRET=", `JWT_SECRET=${crypto.randomBytes(32).toString("hex")}`));
console.log("✅ .env criado com JWT_SECRET aleatório.");
