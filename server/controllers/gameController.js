// server/controllers/gameController.js
// -----------------------------------------------------------------------------
// Módulo de aprendizaje interactivo: banco de preguntas del quiz ambiental
// y registro de resultados de los juegos didácticos (RF-13, RF-14, RF-15).
// Los resultados se asocian al usuario autenticado cuando existe sesión, y se
// registran de forma anónima en caso contrario, para no exigir cuenta a un
// estudiante que solo quiere jugar una partida rápida.
// -----------------------------------------------------------------------------
"use strict";

const { db } = require("../db");
const { ok, created, error } = require("../utils/response");
const { leerJSON } = require("../utils/body");

const JUEGOS_VALIDOS = ["quiz", "clasificacion_residuos"];

// Baraja un arreglo (Fisher-Yates) sin mutar el original.
function barajar(arr) {
  const copia = [...arr];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

// GET /api/juegos/preguntas?categoria=&cantidad=10
// Devuelve preguntas de opción múltiple sin exponer cuál es la correcta;
// la respuesta correcta y la explicación se validan en el servidor al
// enviar las respuestas, evitando que se puedan leer en el código fuente
// del navegador antes de responder.
function obtenerPreguntas(req, res, query) {
  const idCategoria = query.get("categoria");
  const cantidad = Math.min(Math.max(parseInt(query.get("cantidad") || "8", 10), 1), 20);

  const condiciones = ["activa = 1"];
  const params = [];
  if (idCategoria) {
    condiciones.push("id_categoria = ?");
    params.push(idCategoria);
  }

  const todas = db
    .prepare(
      `SELECT p.id, p.pregunta, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d, p.dificultad,
              c.nombre AS categoria_nombre
       FROM preguntas_quiz p
       LEFT JOIN categorias c ON c.id = p.id_categoria
       WHERE ${condiciones.join(" AND ")}`
    )
    .all(...params);

  if (todas.length === 0) {
    return error(res, 404, "No hay preguntas disponibles para esta categoría todavía.");
  }

  const seleccion = barajar(todas).slice(0, Math.min(cantidad, todas.length));
  ok(res, { preguntas: seleccion, total: seleccion.length });
}

// POST /api/juegos/validar { respuestas: [{id_pregunta, respuesta}] }
// Corrige las respuestas en el servidor (nunca en el cliente) y devuelve
// el detalle por pregunta junto con el puntaje total.
async function validarRespuestas(req, res) {
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }
  const respuestas = Array.isArray(body.respuestas) ? body.respuestas : [];
  if (respuestas.length === 0) return error(res, 400, "No se recibieron respuestas para validar.");

  const buscar = db.prepare("SELECT * FROM preguntas_quiz WHERE id = ?");
  const detalle = [];
  let correctas = 0;

  for (const r of respuestas) {
    const pregunta = buscar.get(r.id_pregunta);
    if (!pregunta) continue;
    const esCorrecta = pregunta.respuesta_correcta === r.respuesta;
    if (esCorrecta) correctas++;
    detalle.push({
      id_pregunta: pregunta.id,
      correcta: esCorrecta,
      respuesta_correcta: pregunta.respuesta_correcta,
      explicacion: pregunta.explicacion,
    });
  }

  ok(res, { detalle, puntaje: correctas, puntaje_maximo: respuestas.length });
}

// POST /api/juegos/resultados { juego, id_categoria, puntaje, puntaje_maximo, duracion_seg }
async function registrarResultado(req, res, usuario) {
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const juego = (body.juego || "").trim();
  const puntaje = parseInt(body.puntaje, 10);
  const puntajeMaximo = parseInt(body.puntaje_maximo, 10);
  const idCategoria = body.id_categoria ? parseInt(body.id_categoria, 10) : null;
  const duracion = body.duracion_seg ? parseInt(body.duracion_seg, 10) : null;

  if (!JUEGOS_VALIDOS.includes(juego)) return error(res, 400, "Juego no válido.");
  if (Number.isNaN(puntaje) || Number.isNaN(puntajeMaximo) || puntaje < 0 || puntaje > puntajeMaximo) {
    return error(res, 400, "El puntaje enviado no es válido.");
  }

  const info = db
    .prepare(
      `INSERT INTO juegos_resultados (id_usuario, juego, id_categoria, puntaje, puntaje_maximo, duracion_seg)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(usuario ? usuario.id : null, juego, idCategoria, puntaje, puntajeMaximo, duracion);

  created(res, { id: info.lastInsertRowid });
}

// GET /api/juegos/mis-resultados
function misResultados(req, res, usuario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión para ver su historial de juegos.");
  const resultados = db
    .prepare(
      `SELECT r.id, r.juego, r.puntaje, r.puntaje_maximo, r.duracion_seg, r.fecha,
              c.nombre AS categoria_nombre
       FROM juegos_resultados r
       LEFT JOIN categorias c ON c.id = r.id_categoria
       WHERE r.id_usuario = ?
       ORDER BY r.fecha DESC
       LIMIT 20`
    )
    .all(usuario.id);
  ok(res, { resultados });
}

// El ranking es público: muestra solo el primer nombre y la inicial del apellido.
function abreviarNombre(nombre) {
  const partes = String(nombre || "").trim().split(/\s+/);
  if (partes.length < 2) return partes[0] || "Jugador";
  return `${partes[0]} ${partes[partes.length > 2 ? 2 : 1][0].toUpperCase()}.`;
}

// GET /api/juegos/ranking — mejores puntajes (porcentaje) por usuario, para
// motivar la participación de los estudiantes mediante una tabla de posiciones.
function ranking(req, res) {
  const filas = db
    .prepare(
      `SELECT u.nombre,
              COUNT(r.id) AS partidas,
              ROUND(100.0 * SUM(r.puntaje) / SUM(r.puntaje_maximo), 1) AS porcentaje_promedio,
              MAX(r.puntaje * 1.0 / r.puntaje_maximo) AS mejor_partida
       FROM juegos_resultados r
       JOIN usuarios u ON u.id = r.id_usuario
       WHERE r.id_usuario IS NOT NULL
       GROUP BY r.id_usuario
       ORDER BY porcentaje_promedio DESC, partidas DESC
       LIMIT 10`
    )
    .all()
    .map((f) => ({ ...f, nombre: abreviarNombre(f.nombre) }));
  ok(res, { ranking: filas });
}

module.exports = { obtenerPreguntas, validarRespuestas, registrarResultado, misResultados, ranking };
