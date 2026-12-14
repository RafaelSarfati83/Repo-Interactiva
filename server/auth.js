// server/auth.js
// -----------------------------------------------------------------------------
// Autenticación y gestión de sesiones.
// - Contraseñas: se derivan con scrypt (módulo nativo `crypto`), con una sal
//   aleatoria distinta por usuario. Nunca se almacena la contraseña en texto
//   plano (Ley 1581 de 2012 - RNF-05, RNF-09 del documento de requisitos).
// - Sesiones: token aleatorio de 256 bits guardado en la tabla `sesiones`,
//   enviado por el cliente en el encabezado `Authorization: Bearer <token>`.
// -----------------------------------------------------------------------------
"use strict";

const crypto = require("node:crypto");

const SESSION_DURATION_MS = 1000 * 60 * 60 * 8; // 8 horas

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generarToken() {
  return crypto.randomBytes(32).toString("hex");
}

function crearSesion(db, idUsuario) {
  const token = generarToken();
  const expira = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  db.prepare("INSERT INTO sesiones (token, id_usuario, expira) VALUES (?, ?, ?)").run(
    token,
    idUsuario,
    expira
  );
  return { token, expira };
}

function obtenerUsuarioPorToken(db, token) {
  if (!token) return null;
  const sesion = db.prepare("SELECT * FROM sesiones WHERE token = ?").get(token);
  if (!sesion) return null;
  if (new Date(sesion.expira).getTime() < Date.now()) {
    db.prepare("DELETE FROM sesiones WHERE token = ?").run(token);
    return null;
  }
  const usuario = db
    .prepare(
      "SELECT id, nombre, correo, rol, institucion, grado, fecha_registro FROM usuarios WHERE id = ? AND activo = 1"
    )
    .get(sesion.id_usuario);
  return usuario || null;
}

function cerrarSesion(db, token) {
  db.prepare("DELETE FROM sesiones WHERE token = ?").run(token);
}

function extraerToken(req) {
  const header = req.headers["authorization"] || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}

// Contraseña temporal legible (sin caracteres ambiguos) para recuperación asistida.
function generarPasswordTemporal() {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let clave = "";
  for (const b of crypto.randomBytes(10)) clave += alfabeto[b % alfabeto.length];
  return clave + "#7";
}

module.exports = {
  generarPasswordTemporal,
  hashPassword,
  verifyPassword,
  crearSesion,
  obtenerUsuarioPorToken,
  cerrarSesion,
  extraerToken,
};
