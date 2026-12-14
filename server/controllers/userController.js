// server/controllers/userController.js
// -----------------------------------------------------------------------------
// Gestión de usuarios — RF-01 (perfiles diferenciados) y marco legal
// (Ley 1581 de 2012: acceso restringido, mínima exposición de datos).
// Uso exclusivo del perfil administrador.
// -----------------------------------------------------------------------------
"use strict";

const { db } = require("../db");
const { hashPassword, generarPasswordTemporal } = require("../auth");
const { ok, error } = require("../utils/response");
const { leerJSON } = require("../utils/body");

const ROLES_VALIDOS = ["administrador", "docente", "visitante"];

function listar(req, res, usuario) {
  if (!usuario || usuario.rol !== "administrador") {
    return error(res, 403, "Solo un administrador puede consultar los usuarios.");
  }
  const usuarios = db
    .prepare(
      `SELECT id, nombre, correo, rol, institucion, grado, fecha_registro, activo,
              (SELECT COUNT(*) FROM documentos WHERE id_usuario = usuarios.id) AS documentos_publicados
       FROM usuarios
       ORDER BY fecha_registro DESC`
    )
    .all();
  ok(res, { usuarios });
}

async function actualizarRol(req, res, usuarioSesion, id) {
  if (!usuarioSesion || usuarioSesion.rol !== "administrador") {
    return error(res, 403, "Solo un administrador puede modificar usuarios.");
  }
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const objetivo = db.prepare("SELECT * FROM usuarios WHERE id = ?").get(id);
  if (!objetivo) return error(res, 404, "Usuario no encontrado.");

  const campos = [];
  const valores = [];

  if (body.rol && ROLES_VALIDOS.includes(body.rol)) {
    if (objetivo.id === usuarioSesion.id && body.rol !== "administrador") {
      return error(res, 400, "No puede quitarse a sí mismo el rol de administrador.");
    }
    campos.push("rol = ?");
    valores.push(body.rol);
  }
  if (typeof body.activo === "boolean") {
    if (objetivo.id === usuarioSesion.id && body.activo === false) {
      return error(res, 400, "No puede desactivar su propia cuenta.");
    }
    campos.push("activo = ?");
    valores.push(body.activo ? 1 : 0);
  }

  if (campos.length === 0) return error(res, 400, "No se recibieron cambios válidos.");

  valores.push(id);
  db.prepare(`UPDATE usuarios SET ${campos.join(", ")} WHERE id = ?`).run(...valores);

  const actualizado = db
    .prepare("SELECT id, nombre, correo, rol, institucion, grado, activo FROM usuarios WHERE id = ?")
    .get(id);
  ok(res, { usuario: actualizado });
}

// Recuperación asistida: el administrador genera una contraseña temporal y se
// la entrega al usuario, que luego la cambia desde su perfil.
function contrasenaTemporal(req, res, usuarioSesion, id) {
  if (!usuarioSesion || usuarioSesion.rol !== "administrador") {
    return error(res, 403, "Solo un administrador puede generar contraseñas temporales.");
  }
  const objetivo = db.prepare("SELECT id, nombre, correo FROM usuarios WHERE id = ?").get(id);
  if (!objetivo) return error(res, 404, "Usuario no encontrado.");
  const clave = generarPasswordTemporal();
  const { hash, salt } = hashPassword(clave);
  db.prepare("UPDATE usuarios SET password_hash = ?, password_salt = ? WHERE id = ?").run(hash, salt, id);
  db.prepare("DELETE FROM sesiones WHERE id_usuario = ?").run(id);
  ok(res, { usuario: objetivo.nombre, password_temporal: clave });
}

module.exports = { listar, actualizarRol, contrasenaTemporal };
