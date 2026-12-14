// server/controllers/statsController.js
// -----------------------------------------------------------------------------
// Tablero de indicadores y exportación del registro de uso (RF-09).
// Es de uso exclusivo del administrador: sin sesión responde 401 y con otro
// rol responde 403. La exportación en CSV no incluye nombres ni correos.
// -----------------------------------------------------------------------------
"use strict";

const { db } = require("../db");
const { ok, error } = require("../utils/response");

function soloAdministrador(res, usuario) {
  if (!usuario) {
    error(res, 401, "Debe iniciar sesión.");
    return false;
  }
  if (usuario.rol !== "administrador") {
    error(res, 403, "Solo un administrador puede consultar el tablero.");
    return false;
  }
  return true;
}

const n = (sql, ...p) => db.prepare(sql).get(...p).n;

function tablero(req, res, usuario) {
  if (!soloAdministrador(res, usuario)) return;

  const totalDocumentos = n("SELECT COUNT(*) AS n FROM documentos WHERE estado = 'publicado'");
  const totalUsuarios = n("SELECT COUNT(*) AS n FROM usuarios WHERE activo = 1");
  const totalConsultas = n("SELECT COUNT(*) AS n FROM consultas");
  const totalDescargas = n("SELECT COUNT(*) AS n FROM consultas WHERE tipo = 'descargar'");

  const categoriasMasConsultadas = db
    .prepare(
      `SELECT c.nombre, COUNT(co.id) AS total_consultas
       FROM categorias c
       LEFT JOIN documentos d ON d.id_categoria = c.id
       LEFT JOIN consultas co ON co.id_documento = d.id
       GROUP BY c.id ORDER BY total_consultas DESC LIMIT 6`
    )
    .all();

  const documentosMasConsultados = db
    .prepare(
      `SELECT d.id, d.titulo, COUNT(co.id) AS total_consultas
       FROM documentos d LEFT JOIN consultas co ON co.id_documento = d.id
       WHERE d.estado = 'publicado'
       GROUP BY d.id ORDER BY total_consultas DESC, d.id ASC LIMIT 5`
    )
    .all();

  const consultasPorDia = db
    .prepare(
      `SELECT date(fecha) AS dia, COUNT(*) AS total FROM consultas
       WHERE fecha >= datetime('now', '-14 days')
       GROUP BY date(fecha) ORDER BY dia ASC`
    )
    .all();

  const documentosPorTipo = db
    .prepare(
      `SELECT tipo, COUNT(*) AS total FROM documentos
       WHERE estado = 'publicado' GROUP BY tipo ORDER BY total DESC`
    )
    .all();

  const actividadReciente = db
    .prepare(
      `SELECT co.id, co.tipo, co.fecha, d.id AS documento_id, d.titulo AS documento_titulo,
              u.nombre AS usuario_nombre
       FROM consultas co
       JOIN documentos d ON d.id = co.id_documento
       LEFT JOIN usuarios u ON u.id = co.id_usuario
       ORDER BY co.fecha DESC, co.id DESC LIMIT 10`
    )
    .all();

  const usuariosPorRol = db
    .prepare("SELECT rol, COUNT(*) AS total FROM usuarios WHERE activo = 1 GROUP BY rol")
    .all();

  // Datos por grado de los estudiantes (RF-09).
  const usuariosPorGrado = db
    .prepare(
      `SELECT grado, COUNT(*) AS total FROM usuarios
       WHERE activo = 1 AND rol = 'visitante' AND grado IS NOT NULL
       GROUP BY grado ORDER BY CAST(grado AS INTEGER)`
    )
    .all();
  const consultasPorGrado = db
    .prepare(
      `SELECT u.grado, COUNT(*) AS total
       FROM consultas co JOIN usuarios u ON u.id = co.id_usuario
       WHERE u.grado IS NOT NULL
       GROUP BY u.grado ORDER BY CAST(u.grado AS INTEGER)`
    )
    .all();

  // Estado de la curaduría.
  const curaduria = {
    en_revision: n("SELECT COUNT(*) AS n FROM documentos WHERE estado = 'revision'"),
    devueltos: n("SELECT COUNT(*) AS n FROM documentos WHERE estado = 'devuelto'"),
    publicados: totalDocumentos,
    archivados: n("SELECT COUNT(*) AS n FROM documentos WHERE estado = 'archivado'"),
  };

  const juegos = db
    .prepare(
      `SELECT COUNT(*) AS partidas,
              ROUND(100.0 * SUM(puntaje) / NULLIF(SUM(puntaje_maximo), 0), 1) AS promedio_pct
       FROM juegos_resultados`
    )
    .get();

  ok(res, {
    totalDocumentos,
    totalUsuarios,
    totalConsultas,
    totalDescargas,
    categoriasMasConsultadas,
    documentosMasConsultados,
    consultasPorDia,
    documentosPorTipo,
    actividadReciente,
    usuariosPorRol,
    usuariosPorGrado,
    consultasPorGrado,
    curaduria,
    aprendizaje: { partidas: juegos.partidas, promedio_pct: juegos.promedio_pct },
    ultimaSemana: {
      documentos: n("SELECT COUNT(*) AS n FROM documentos WHERE estado = 'publicado' AND fecha_publicacion >= datetime('now', '-7 days')"),
      usuarios: n("SELECT COUNT(*) AS n FROM usuarios WHERE activo = 1 AND fecha_registro >= datetime('now', '-7 days')"),
      consultas: n("SELECT COUNT(*) AS n FROM consultas WHERE fecha >= datetime('now', '-7 days')"),
    },
  });
}

// Evita que una celda de texto se interprete como fórmula al abrir el CSV.
function celdaCSV(valor) {
  if (valor === null || valor === undefined) return "";
  let s = String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportarCSV(req, res, usuario) {
  if (!soloAdministrador(res, usuario)) return;

  const filas = db
    .prepare(
      `SELECT co.fecha, co.tipo, d.id AS id_recurso, d.titulo, c.nombre AS categoria,
              COALESCE(u.rol, 'anonimo') AS rol_usuario, COALESCE(u.grado, '') AS grado
       FROM consultas co
       JOIN documentos d ON d.id = co.id_documento
       JOIN categorias c ON c.id = d.id_categoria
       LEFT JOIN usuarios u ON u.id = co.id_usuario
       ORDER BY co.fecha ASC, co.id ASC`
    )
    .all();

  const encabezado = ["fecha", "accion", "id_recurso", "recurso", "categoria", "rol_usuario", "grado"];
  const lineas = [encabezado.join(",")];
  for (const f of filas) {
    lineas.push(
      [f.fecha, f.tipo, f.id_recurso, f.titulo, f.categoria, f.rol_usuario, f.grado].map(celdaCSV).join(",")
    );
  }
  const cuerpo = "﻿" + lineas.join("\r\n") + "\r\n";
  const dia = new Date().toISOString().slice(0, 10);
  res.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="uso-repo-interactiva-${dia}.csv"`,
    "Content-Length": Buffer.byteLength(cuerpo),
  });
  res.end(cuerpo);
}

module.exports = { tablero, exportarCSV };
