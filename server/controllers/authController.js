// server/controllers/authController.js
// -----------------------------------------------------------------------------
// Registro, inicio de sesión, perfil y cambio de contraseña (RF-04, RF-11).
// El registro público siempre crea cuentas con el rol «visitante»: el rol
// docente lo asigna el administrador y el administrador no se autoasigna.
// -----------------------------------------------------------------------------
"use strict";

const { db } = require("../db");
const {
  hashPassword,
  verifyPassword,
  crearSesion,
  cerrarSesion,
  extraerToken,
  obtenerUsuarioPorToken,
} = require("../auth");
const { ok, created, error } = require("../utils/response");
const { leerJSON } = require("../utils/body");

const CORREO_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GRADOS_VALIDOS = ["6", "7", "8", "9", "10", "11"];
const CAMPOS_USUARIO = "id, nombre, correo, rol, institucion, grado, fecha_registro";

// Devuelve null si el grado es válido (o vacío) y un mensaje si no lo es.
function normalizarGrado(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === "") return { grado: null };
  const g = String(valor).trim().replace(/[°º.]/g, "");
  if (!GRADOS_VALIDOS.includes(g)) return { error: "El grado debe estar entre 6 y 11." };
  return { grado: g };
}

async function registrar(req, res) {
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const nombre = (body.nombre || "").trim();
  const correo = (body.correo || "").trim().toLowerCase();
  const password = body.password || "";
  const institucion = (body.institucion || "").trim();

  if (nombre.length < 3) return error(res, 400, "El nombre debe tener al menos 3 caracteres.");
  if (!CORREO_REGEX.test(correo)) return error(res, 400, "El correo electrónico no es válido.");
  if (password.length < 8) return error(res, 400, "La contraseña debe tener al menos 8 caracteres.");

  const g = normalizarGrado(body.grado);
  if (g.error) return error(res, 400, g.error);

  if (db.prepare("SELECT id FROM usuarios WHERE correo = ?").get(correo)) {
    return error(res, 409, "Ya existe una cuenta registrada con ese correo.");
  }

  const { hash, salt } = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO usuarios (nombre, correo, password_hash, password_salt, rol, institucion, grado)
       VALUES (?, ?, ?, ?, 'visitante', ?, ?)`
    )
    .run(nombre, correo, hash, salt, institucion || null, g.grado);

  const { token, expira } = crearSesion(db, info.lastInsertRowid);
  const usuario = db.prepare(`SELECT ${CAMPOS_USUARIO} FROM usuarios WHERE id = ?`).get(info.lastInsertRowid);
  created(res, { usuario, token, expira });
}

async function iniciarSesion(req, res) {
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const correo = (body.correo || "").trim().toLowerCase();
  const password = body.password || "";

  const fila = db.prepare("SELECT * FROM usuarios WHERE correo = ? AND activo = 1").get(correo);
  if (!fila || !verifyPassword(password, fila.password_salt, fila.password_hash)) {
    return error(res, 401, "Correo o contraseña incorrectos.");
  }

  const { token, expira } = crearSesion(db, fila.id);
  const usuario = {
    id: fila.id,
    nombre: fila.nombre,
    correo: fila.correo,
    rol: fila.rol,
    institucion: fila.institucion,
    grado: fila.grado,
    fecha_registro: fila.fecha_registro,
  };
  ok(res, { usuario, token, expira });
}

async function salir(req, res) {
  const token = extraerToken(req);
  if (token) cerrarSesion(db, token);
  ok(res, { mensaje: "Sesión finalizada." });
}

async function quienSoy(req, res) {
  const usuario = obtenerUsuarioPorToken(db, extraerToken(req));
  if (!usuario) return error(res, 401, "No hay una sesión activa.");
  ok(res, { usuario });
}

// RF-11: el usuario edita su nombre, institución y grado.
async function actualizarPerfil(req, res, usuario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const nombre = (body.nombre || "").trim();
  if (nombre.length < 3) return error(res, 400, "El nombre debe tener al menos 3 caracteres.");
  const g = normalizarGrado(body.grado);
  if (g.error) return error(res, 400, g.error);

  // El grado solo aplica a estudiantes (rol visitante).
  const grado = usuario.rol === "visitante" ? g.grado : null;
  db.prepare("UPDATE usuarios SET nombre = ?, institucion = ?, grado = ? WHERE id = ?").run(
    nombre,
    (body.institucion || "").trim() || null,
    grado,
    usuario.id
  );
  const actualizado = db.prepare(`SELECT ${CAMPOS_USUARIO} FROM usuarios WHERE id = ?`).get(usuario.id);
  ok(res, { usuario: actualizado });
}

// RF-11: cambio de contraseña con verificación de la actual.
async function cambiarPassword(req, res, usuario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }
  const actual = body.password_actual || "";
  const nueva = body.password_nueva || "";

  const fila = db.prepare("SELECT * FROM usuarios WHERE id = ?").get(usuario.id);
  if (!verifyPassword(actual, fila.password_salt, fila.password_hash)) {
    return error(res, 400, "La contraseña actual no es correcta.");
  }
  if (nueva.length < 8) return error(res, 400, "La nueva contraseña debe tener al menos 8 caracteres.");
  if (nueva === actual) return error(res, 400, "La nueva contraseña debe ser distinta de la actual.");

  const { hash, salt } = hashPassword(nueva);
  db.prepare("UPDATE usuarios SET password_hash = ?, password_salt = ? WHERE id = ?").run(hash, salt, usuario.id);
  // Se cierran las demás sesiones abiertas de esta cuenta.
  db.prepare("DELETE FROM sesiones WHERE id_usuario = ? AND token <> ?").run(usuario.id, extraerToken(req) || "");
  ok(res, { mensaje: "Contraseña actualizada." });
}

module.exports = { registrar, iniciarSesion, salir, quienSoy, actualizarPerfil, cambiarPassword, GRADOS_VALIDOS };
