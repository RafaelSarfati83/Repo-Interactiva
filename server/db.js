// server/db.js
// -----------------------------------------------------------------------------
// Módulo de acceso a datos de Repo Interactiva (versión 2.0).
// Usa el módulo nativo `node:sqlite` (Node.js 22.5 o superior), por lo que el
// proyecto no requiere instalar ningún paquete externo.
//
// Al iniciar:
//   1. Si la base de datos viene de la versión 1.x, la migra sin perder
//      registros (nuevas columnas, nuevos estados y nuevas tablas).
//   2. Crea las tablas que falten.
//   3. Si la base de datos está vacía, la llena con los datos de demostración.
// -----------------------------------------------------------------------------
"use strict";

const path = require("node:path");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = process.env.REPO_DB || path.join(DATA_DIR, "repo-interactiva.db");
const VERSION_ESQUEMA = 20; // 2.0

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

// Quita tildes y pasa a minúsculas: permite buscar «cajica» y encontrar «Cajicá».
function sinTildes(texto) {
  if (texto === null || texto === undefined) return "";
  return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
db.function("sin_tildes", { deterministic: true }, sinTildes);

db.exec("PRAGMA foreign_keys = ON;");

const TIPOS = "'guia','articulo','normativa','informe','material_didactico','dato_indicador','video','otro'";

// -----------------------------------------------------------------------------
// Esquema de la versión 2.0 (once tablas).
// -----------------------------------------------------------------------------
const SQL_DOCUMENTOS = (nombre) => `
CREATE TABLE ${nombre} (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo                TEXT NOT NULL,
  autor                 TEXT,
  descripcion           TEXT,
  tipo                  TEXT NOT NULL CHECK (tipo IN (${TIPOS})),
  anio                  INTEGER CHECK (anio IS NULL OR (anio BETWEEN 1900 AND 2100)),
  id_categoria          INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  id_usuario            INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  archivo_nombre        TEXT,
  archivo_ruta          TEXT,
  archivo_tipo_mime     TEXT,
  archivo_tamano        INTEGER,
  url_externo           TEXT,
  estado                TEXT NOT NULL DEFAULT 'revision'
                        CHECK (estado IN ('revision','devuelto','publicado','archivado')),
  id_curador            INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  observacion_curaduria TEXT,
  fecha_revision        TEXT,
  fecha_publicacion     TEXT NOT NULL DEFAULT (datetime('now')),
  fecha_actualizacion   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (archivo_ruta IS NOT NULL OR url_externo IS NOT NULL)
)`;

function existeTabla(nombre) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(nombre);
}
function columnasDe(tabla) {
  return db.prepare(`PRAGMA table_info(${tabla})`).all().map((c) => c.name);
}

// -----------------------------------------------------------------------------
// Migración desde la versión 1.x: conserva usuarios, documentos, consultas y
// sesiones. Los documentos ya publicados siguen publicados.
// -----------------------------------------------------------------------------
function migrarDesdeV1() {
  if (!existeTabla("documentos")) return false;
  const colsDoc = columnasDe("documentos");
  let migrado = false;

  if (!columnasDe("usuarios").includes("grado")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN grado TEXT");
    migrado = true;
  }

  if (!colsDoc.includes("url_externo")) {
    // Hay que reconstruir la tabla: cambian el CHECK de estado y de tipo y
    // el archivo deja de ser obligatorio (un recurso puede ser un video).
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN");
    try {
      db.exec(SQL_DOCUMENTOS("documentos_v2"));
      db.exec(`
        INSERT INTO documentos_v2
          (id, titulo, autor, descripcion, tipo, id_categoria, id_usuario,
           archivo_nombre, archivo_ruta, archivo_tipo_mime, archivo_tamano,
           estado, fecha_publicacion, fecha_actualizacion)
        SELECT id, titulo, autor, descripcion, tipo, id_categoria, id_usuario,
               archivo_nombre, archivo_ruta, archivo_tipo_mime, archivo_tamano,
               estado, fecha_publicacion, fecha_actualizacion
        FROM documentos
      `);
      db.exec("DROP TABLE documentos");
      db.exec("ALTER TABLE documentos_v2 RENAME TO documentos");
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      db.exec("PRAGMA foreign_keys = ON;");
      throw e;
    }
    db.exec("PRAGMA foreign_keys = ON;");
    migrado = true;
  }
  return migrado;
}

const eraBaseAntigua = existeTabla("usuarios");
const seMigro = migrarDesdeV1();

// -----------------------------------------------------------------------------
// Creación de tablas (instalación nueva o tablas que la 1.x no tenía).
// -----------------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre         TEXT NOT NULL,
  correo         TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  password_salt  TEXT NOT NULL,
  rol            TEXT NOT NULL CHECK (rol IN ('administrador','docente','visitante')),
  institucion    TEXT,
  grado          TEXT,
  fecha_registro TEXT NOT NULL DEFAULT (datetime('now')),
  activo         INTEGER NOT NULL DEFAULT 1,
  fecha_autorizacion_datos TEXT,
  intentos_fallidos INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta  TEXT
);

CREATE TABLE IF NOT EXISTS categorias (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre      TEXT NOT NULL UNIQUE,
  descripcion TEXT
);
`);

if (!existeTabla("documentos")) db.exec(SQL_DOCUMENTOS("documentos"));

db.exec(`
CREATE TABLE IF NOT EXISTS etiquetas (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS documento_etiquetas (
  id_documento INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
  id_etiqueta  INTEGER NOT NULL REFERENCES etiquetas(id) ON DELETE CASCADE,
  PRIMARY KEY (id_documento, id_etiqueta)
);

CREATE TABLE IF NOT EXISTS comentarios (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  id_documento INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
  id_usuario   INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  texto        TEXT NOT NULL,
  fecha        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS valoraciones (
  id_documento INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
  id_usuario   INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  puntaje      INTEGER NOT NULL CHECK (puntaje BETWEEN 1 AND 5),
  fecha        TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (id_documento, id_usuario)
);

CREATE TABLE IF NOT EXISTS consultas (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  id_documento INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
  id_usuario   INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  tipo         TEXT NOT NULL CHECK (tipo IN ('ver','descargar')),
  fecha        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sesiones (
  token      TEXT PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  creada     TEXT NOT NULL DEFAULT (datetime('now')),
  expira     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS preguntas_quiz (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  id_categoria      INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
  pregunta          TEXT NOT NULL,
  opcion_a          TEXT NOT NULL,
  opcion_b          TEXT NOT NULL,
  opcion_c          TEXT NOT NULL,
  opcion_d          TEXT NOT NULL,
  respuesta_correcta TEXT NOT NULL CHECK (respuesta_correcta IN ('a','b','c','d')),
  explicacion       TEXT,
  dificultad        TEXT NOT NULL DEFAULT 'media',
  activa            INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS juegos_resultados (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  id_usuario     INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  juego          TEXT NOT NULL CHECK (juego IN ('quiz','clasificacion_residuos')),
  id_categoria   INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
  puntaje        INTEGER NOT NULL,
  puntaje_maximo INTEGER NOT NULL,
  duracion_seg   INTEGER,
  fecha          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_documentos_categoria ON documentos(id_categoria);
CREATE INDEX IF NOT EXISTS idx_documentos_usuario   ON documentos(id_usuario);
CREATE INDEX IF NOT EXISTS idx_documentos_estado    ON documentos(estado);
CREATE INDEX IF NOT EXISTS idx_consultas_documento  ON consultas(id_documento);
CREATE INDEX IF NOT EXISTS idx_comentarios_doc      ON comentarios(id_documento);
CREATE INDEX IF NOT EXISTS idx_sesiones_usuario     ON sesiones(id_usuario);
CREATE INDEX IF NOT EXISTS idx_quiz_categoria       ON preguntas_quiz(id_categoria);
`);

db.exec(`PRAGMA user_version = ${VERSION_ESQUEMA}`);

// -----------------------------------------------------------------------------
// Versión 2.1: autorización de datos personales (RNF-04) y bloqueo de la cuenta
// tras intentos fallidos de inicio de sesión. Se agregan las columnas a las
// bases creadas con versiones anteriores, sin tocar los registros.
// -----------------------------------------------------------------------------
{
  const cols = columnasDe("usuarios");
  if (!cols.includes("fecha_autorizacion_datos")) db.exec("ALTER TABLE usuarios ADD COLUMN fecha_autorizacion_datos TEXT");
  if (!cols.includes("intentos_fallidos")) db.exec("ALTER TABLE usuarios ADD COLUMN intentos_fallidos INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("bloqueado_hasta")) db.exec("ALTER TABLE usuarios ADD COLUMN bloqueado_hasta TEXT");
}

// -----------------------------------------------------------------------------
// Datos de demostración (solo si la base está vacía).
// -----------------------------------------------------------------------------
function contar(tabla) {
  return db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get().n;
}

const { sembrar, sembrarFaltantes } = require("./semilla");
if (contar("usuarios") === 0 && contar("categorias") === 0 && contar("documentos") === 0) {
  sembrar(db);
} else {
  // Base migrada: se completan solo el banco de preguntas y las categorías
  // que falten, sin tocar los registros existentes.
  sembrarFaltantes(db);
}

if (seMigro) {
  console.log("[db] Base de datos de la versión 1.x actualizada a la 2.0 sin pérdida de registros.");
} else if (eraBaseAntigua) {
  // Base ya en 2.0: nada que migrar.
}

module.exports = { db, sinTildes, DB_PATH };
