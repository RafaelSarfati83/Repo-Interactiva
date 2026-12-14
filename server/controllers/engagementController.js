// server/controllers/engagementController.js
// -----------------------------------------------------------------------------
// Comentarios y valoraciones de los recursos (RF-06).
// Solo se puede comentar y valorar recursos publicados, con sesión iniciada.
// Cada usuario tiene una valoración por recurso (de 1 a 5); si vuelve a
// valorar, se actualiza la anterior.
// -----------------------------------------------------------------------------
"use strict";

const { db } = require("../db");
const { ok, created, error } = require("../utils/response");
const { leerJSON } = require("../utils/body");
const { valoracionDe } = require("./documentController");

function recursoPublicado(res, id) {
  const doc = db.prepare("SELECT id, estado FROM documentos WHERE id = ?").get(id);
  if (!doc || doc.estado !== "publicado") {
    error(res, 404, "Documento no encontrado.");
    return null;
  }
  return doc;
}

async function comentar(req, res, usuario, idDocumento) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión para comentar.");
  if (!recursoPublicado(res, idDocumento)) return;
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }
  const texto = (body.texto || "").trim();
  if (texto.length < 2) return error(res, 400, "El comentario no puede estar vacío.");
  if (texto.length > 500) return error(res, 400, "El comentario no puede superar los 500 caracteres.");

  const info = db
    .prepare("INSERT INTO comentarios (id_documento, id_usuario, texto) VALUES (?, ?, ?)")
    .run(idDocumento, usuario.id, texto);
  const comentario = db
    .prepare(
      `SELECT c.id, c.texto, c.fecha, c.id_usuario, u.nombre AS autor
       FROM comentarios c JOIN usuarios u ON u.id = c.id_usuario WHERE c.id = ?`
    )
    .get(info.lastInsertRowid);
  created(res, { comentario });
}

function eliminarComentario(req, res, usuario, idComentario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  const c = db.prepare("SELECT * FROM comentarios WHERE id = ?").get(idComentario);
  if (!c) return error(res, 404, "Comentario no encontrado.");
  if (c.id_usuario !== usuario.id && usuario.rol !== "administrador") {
    return error(res, 403, "Solo puede eliminar sus propios comentarios.");
  }
  db.prepare("DELETE FROM comentarios WHERE id = ?").run(idComentario);
  ok(res, { eliminado: true });
}

async function valorar(req, res, usuario, idDocumento) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión para valorar.");
  if (!recursoPublicado(res, idDocumento)) return;
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }
  const bruto = body.puntaje;
  const puntaje = typeof bruto === "number" || (typeof bruto === "string" && /^\d+$/.test(bruto)) ? Number(bruto) : NaN;
  if (!Number.isInteger(puntaje) || puntaje < 1 || puntaje > 5) {
    return error(res, 400, "La valoración debe ser un número entero entre 1 y 5.");
  }
  db.prepare(
    `INSERT INTO valoraciones (id_documento, id_usuario, puntaje) VALUES (?, ?, ?)
     ON CONFLICT (id_documento, id_usuario) DO UPDATE SET puntaje = excluded.puntaje, fecha = datetime('now')`
  ).run(idDocumento, usuario.id, puntaje);
  ok(res, { valoracion: valoracionDe(idDocumento, usuario.id) });
}

module.exports = { comentar, eliminarComentario, valorar };
