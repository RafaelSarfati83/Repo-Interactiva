// server/controllers/categoryController.js
"use strict";

const { db } = require("../db");
const { ok, created, error } = require("../utils/response");
const { leerJSON } = require("../utils/body");

function listar(req, res) {
  const categorias = db
    .prepare(
      `SELECT c.id, c.nombre, c.descripcion,
              COUNT(d.id) AS total_documentos
       FROM categorias c
       LEFT JOIN documentos d ON d.id_categoria = c.id AND d.estado = 'publicado'
       GROUP BY c.id
       ORDER BY c.nombre ASC`
    )
    .all();
  ok(res, { categorias });
}

async function crear(req, res, usuario) {
  if (!usuario || usuario.rol !== "administrador") {
    return error(res, 403, "Solo un administrador puede crear categorías.");
  }
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }
  const nombre = (body.nombre || "").trim();
  const descripcion = (body.descripcion || "").trim();
  if (!nombre || nombre.length < 3) {
    return error(res, 400, "El nombre de la categoría debe tener al menos 3 caracteres.");
  }
  const existente = db.prepare("SELECT id FROM categorias WHERE nombre = ?").get(nombre);
  if (existente) return error(res, 409, "Ya existe una categoría con ese nombre.");

  const info = db
    .prepare("INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)")
    .run(nombre, descripcion || null);
  created(res, { id: info.lastInsertRowid, nombre, descripcion });
}

function eliminar(req, res, usuario, id) {
  if (!usuario || usuario.rol !== "administrador") {
    return error(res, 403, "Solo un administrador puede eliminar categorías.");
  }
  const enUso = db.prepare("SELECT COUNT(*) AS n FROM documentos WHERE id_categoria = ?").get(id).n;
  if (enUso > 0) {
    return error(res, 409, "No se puede eliminar: hay documentos asociados a esta categoría.");
  }
  const info = db.prepare("DELETE FROM categorias WHERE id = ?").run(id);
  if (info.changes === 0) return error(res, 404, "Categoría no encontrada.");
  ok(res, { eliminado: true });
}

module.exports = { listar, crear, eliminar };
