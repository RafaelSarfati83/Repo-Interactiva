// server/seed.js
// -----------------------------------------------------------------------------
// Reinicia la base de datos de demostración (npm run seed).
// ATENCIÓN: borra todo lo registrado (usuarios, recursos, comentarios y
// archivos cargados) y vuelve a crear los datos de ejemplo.
// Detenga el servidor antes de ejecutarlo.
// -----------------------------------------------------------------------------
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA_DIR = path.join(__dirname, "..", "data");
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, "..", "uploads");
const DB_PATH = process.env.REPO_DB || path.join(DATA_DIR, "repo-interactiva.db");

try {
  for (const sufijo of ["", "-journal", "-wal", "-shm"]) {
    fs.rmSync(DB_PATH + sufijo, { force: true });
  }
  if (fs.existsSync(UPLOADS_DIR)) {
    for (const f of fs.readdirSync(UPLOADS_DIR)) {
      fs.rmSync(path.join(UPLOADS_DIR, f), { force: true, recursive: true });
    }
  }
} catch (e) {
  console.error("No fue posible reiniciar los datos. ¿El servidor sigue en ejecución?");
  console.error(e.message);
  process.exit(1);
}

// Al cargar el módulo se crean las tablas y se siembran los datos.
const { db } = require("./db");
const n = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;

console.log("Base de datos de demostración creada:");
console.log(`  categorías: ${n("categorias")}  usuarios: ${n("usuarios")}  recursos: ${n("documentos")}  preguntas del quiz: ${n("preguntas_quiz")}`);
db.close();
