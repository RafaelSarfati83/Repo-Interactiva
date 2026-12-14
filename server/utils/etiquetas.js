// server/utils/etiquetas.js
// -----------------------------------------------------------------------------
// Normalización y asignación de etiquetas de los recursos.
// Una etiqueta se guarda en minúsculas, sin espacios repetidos y con un máximo
// de 30 caracteres; cada recurso admite hasta 8 etiquetas.
// -----------------------------------------------------------------------------
"use strict";

const MAX_ETIQUETAS = 8;
const MAX_LARGO = 30;

// Acepta una lista o un texto separado por comas.
function normalizarEtiquetas(entrada) {
  let lista = [];
  if (Array.isArray(entrada)) lista = entrada;
  else if (typeof entrada === "string") lista = entrada.split(",");

  const vistas = new Set();
  const resultado = [];
  for (const crudo of lista) {
    if (typeof crudo !== "string") continue;
    const nombre = crudo.trim().replace(/\s+/g, " ").toLowerCase();
    if (!nombre || nombre.length > MAX_LARGO) continue;
    const clave = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    resultado.push(nombre);
    if (resultado.length === MAX_ETIQUETAS) break;
  }
  return resultado;
}

// Reemplaza las etiquetas de un recurso por la lista dada.
function asignarEtiquetas(db, idDocumento, entrada) {
  const nombres = normalizarEtiquetas(entrada);
  db.prepare("DELETE FROM documento_etiquetas WHERE id_documento = ?").run(idDocumento);
  const buscar = db.prepare("SELECT id FROM etiquetas WHERE sin_tildes(nombre) = sin_tildes(?)");
  const crear = db.prepare("INSERT INTO etiquetas (nombre) VALUES (?)");
  const unir = db.prepare("INSERT OR IGNORE INTO documento_etiquetas (id_documento, id_etiqueta) VALUES (?, ?)");
  for (const nombre of nombres) {
    let fila = buscar.get(nombre);
    const id = fila ? fila.id : Number(crear.run(nombre).lastInsertRowid);
    unir.run(idDocumento, id);
  }
  return nombres;
}

function etiquetasDe(db, idDocumento) {
  return db
    .prepare(
      `SELECT e.nombre FROM etiquetas e
       JOIN documento_etiquetas de ON de.id_etiqueta = e.id
       WHERE de.id_documento = ? ORDER BY e.nombre`
    )
    .all(idDocumento)
    .map((f) => f.nombre);
}

module.exports = { normalizarEtiquetas, asignarEtiquetas, etiquetasDe, MAX_ETIQUETAS };
