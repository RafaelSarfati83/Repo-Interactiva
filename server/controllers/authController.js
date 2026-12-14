// server/controllers/authController.js
// -----------------------------------------------------------------------------
// Registro, inicio de sesión, perfil y cambio de contraseña (RF-04, RF-11).
// Desde la versión 2.1, el registro exige la autorización de tratamiento de
// datos personales (RNF-04, Ley 1581 de 2012) y el inicio de sesión bloquea la
// cuenta durante 15 minutos tras 5 intentos fallidos seguidos.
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
const CAMPOS_USUARIO = "id, nombre, correo, rol, institucion, grado, fecha_registro, fecha_autorizacion_datos";
const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;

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

  // RNF-04: sin la autorización expresa no se crea la cuenta.
  if (body.autoriza_datos !== true) {
    return error(res, 400, "Debe leer el aviso de privacidad y autorizar el tratamiento de sus datos para crear la cuenta.");
  }

  if (db.prepare("SELECT id FROM usuarios WHERE correo = ?").get(correo)) {
    return error(res, 409, "Ya existe una cuenta registrada con ese correo.");
  }

  const { hash, salt } = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO usuarios (nombre, correo, password_hash, password_salt, rol, institucion, grado, fecha_autorizacion_datos)
       VALUES (?, ?, ?, ?, 'visitante', ?, ?, datetime('now'))`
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
  if (!fila) return error(res, 401, "Correo o contraseña incorrectos.");

  // Cuenta bloqueada por intentos fallidos: no se verifica la contraseña.
  const ahora = db.prepare("SELECT datetime('now') AS t").get().t;
  if (fila.bloqueado_hasta && fila.bloqueado_hasta > ahora) {
    return error(res, 429, `La cuenta está bloqueada por ${MAX_INTENTOS} intentos fallidos. Intente de nuevo en ${MINUTOS_BLOQUEO} minutos.`);
  }

  if (!verifyPassword(password, fila.password_salt, fila.password_hash)) {
    // Si el bloqueo anterior ya venció, el conteo empieza de nuevo.
    const previos = fila.bloqueado_hasta ? 0 : fila.intentos_fallidos || 0;
    const intentos = previos + 1;
    if (intentos >= MAX_INTENTOS) {
      db.prepare(`UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = datetime('now', '+${MINUTOS_BLOQUEO} minutes') WHERE id = ?`).run(fila.id);
      return error(res, 429, `La cuenta quedó bloqueada por ${MINUTOS_BLOQUEO} minutos tras ${MAX_INTENTOS} intentos fallidos.`);
    }
    db.prepare("UPDATE usuarios SET intentos_fallidos = ?, bloqueado_hasta = NULL WHERE id = ?").run(intentos, fila.id);
    return error(res, 401, "Correo o contraseña incorrectos.");
  }

  db.prepare("UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = ?").run(fila.id);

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
