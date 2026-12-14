// server/controllers/documentController.js
// -----------------------------------------------------------------------------
// Núcleo funcional de Repo Interactiva: catálogo con búsqueda y filtros (RF-01,
// RF-02), ficha y descarga (RF-03), propuesta de recursos con curaduría
// (RF-05, RF-07), edición y eliminación por su autor.
//
// Estados de un recurso:
//   revision  -> propuesto por un estudiante o docente, espera a un curador.
//   devuelto  -> el curador lo devolvió con una observación obligatoria.
//   publicado -> visible en el catálogo público.
//   archivado -> retirado del catálogo por el administrador.
// -----------------------------------------------------------------------------
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { db, sinTildes } = require("../db");
const { ok, created, error } = require("../utils/response");
const { leerJSON } = require("../utils/body");
const { MIME_TYPES } = require("../utils/static");
const { asignarEtiquetas, etiquetasDe } = require("../utils/etiquetas");

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, "..", "..", "uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const TIPOS_VALIDOS = ["guia", "articulo", "normativa", "informe", "material_didactico", "dato_indicador", "video", "otro"];
const EXTENSIONES_PERMITIDAS = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".txt", ".csv", ".png", ".jpg", ".jpeg", ".md"];
const TAMANO_MAXIMO_BYTES = 15 * 1024 * 1024; // 15 MB

// Solo se aceptan enlaces de video de estos dominios (se incrustan en la ficha).
const DOMINIOS_VIDEO = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com", "vimeo.com", "www.vimeo.com", "player.vimeo.com"];

function esCurador(u) {
  return !!u && (u.rol === "administrador" || u.rol === "docente");
}
function esAdmin(u) {
  return !!u && u.rol === "administrador";
}
function ahora() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

// -----------------------------------------------------------------------------
// Videos: validación del dominio y construcción de la dirección para incrustar.
// -----------------------------------------------------------------------------
function analizarEnlaceVideo(texto) {
  let url;
  try {
    url = new URL(String(texto).trim());
  } catch (e) {
    return { error: "El enlace no es una dirección válida." };
  }
  if (url.protocol !== "https:") return { error: "El enlace debe comenzar con https://." };
  const host = url.hostname.toLowerCase();
  if (!DOMINIOS_VIDEO.includes(host)) {
    return { error: "Solo se aceptan enlaces de YouTube o Vimeo." };
  }

  let embed = null;
  if (host.includes("youtu")) {
    let id = null;
    if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
    else if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,20})/);
      if (m) id = m[1];
    }
    if (id && /^[\w-]{6,20}$/.test(id)) embed = `https://www.youtube-nocookie.com/embed/${id}`;
  } else {
    const m = url.pathname.match(/^\/(?:video\/)?(\d{5,12})/);
    if (m) embed = `https://player.vimeo.com/video/${m[1]}`;
  }
  if (!embed) return { error: "No se pudo identificar el video en el enlace." };
  return { url: url.toString(), embed };
}

function nombreArchivoSeguro(nombreOriginal) {
  const ext = path.extname(nombreOriginal || "").toLowerCase();
  return `${crypto.randomBytes(12).toString("hex")}${ext}`;
}

function validarAnio(valor) {
  if (valor === undefined || valor === null || valor === "") return { anio: null };
  const n = Number(valor);
  const maximo = new Date().getFullYear() + 1;
  if (!Number.isInteger(n) || n < 1900 || n > maximo) {
    return { error: `El año debe estar entre 1900 y ${maximo}.` };
  }
  return { anio: n };
}

function escaparLike(texto) {
  return texto.replace(/[\\%_]/g, (c) => "\\" + c);
}

// -----------------------------------------------------------------------------
// Valoración promedio de un recurso.
// -----------------------------------------------------------------------------
function valoracionDe(idDocumento, idUsuario) {
  const r = db
    .prepare("SELECT COUNT(*) AS total, ROUND(AVG(puntaje), 1) AS promedio FROM valoraciones WHERE id_documento = ?")
    .get(idDocumento);
  let mia = null;
  if (idUsuario) {
    const f = db.prepare("SELECT puntaje FROM valoraciones WHERE id_documento = ? AND id_usuario = ?").get(idDocumento, idUsuario);
    mia = f ? f.puntaje : null;
  }
  return { promedio: r.total ? r.promedio : null, total: r.total, mia };
}

function puedeVer(doc, usuario) {
  if (doc.estado === "publicado") return true;
  if (!usuario) return false;
  return usuario.id === doc.id_usuario || esCurador(usuario);
}

// Quita campos internos antes de enviar el recurso al cliente.
function publico(doc) {
  const { archivo_ruta, ...resto } = doc;
  return { ...resto, tiene_archivo: !!archivo_ruta };
}

// -----------------------------------------------------------------------------
// Catálogo: búsqueda sin tildes por palabra clave y filtros (RF-02).
// -----------------------------------------------------------------------------
function listar(req, res, query) {
  const termino = sinTildes((query.get("q") || "").trim());
  const categoria = parseInt(query.get("categoria") || "", 10);
  const tipo = query.get("tipo");
  const anio = parseInt(query.get("anio") || "", 10);
  const etiqueta = sinTildes((query.get("etiqueta") || "").trim());
  const page = Math.max(parseInt(query.get("page") || "1", 10) || 1, 1);
  const pageSize = Math.min(Math.max(parseInt(query.get("size") || "12", 10) || 12, 1), 50);
  const offset = (page - 1) * pageSize;

  const condiciones = ["d.estado = 'publicado'"];
  const params = [];

  if (termino) {
    const like = `%${escaparLike(termino)}%`;
    condiciones.push(
      `(sin_tildes(d.titulo) LIKE ? ESCAPE '\\'
        OR sin_tildes(d.autor) LIKE ? ESCAPE '\\'
        OR sin_tildes(d.descripcion) LIKE ? ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM documento_etiquetas de JOIN etiquetas e ON e.id = de.id_etiqueta
                   WHERE de.id_documento = d.id AND sin_tildes(e.nombre) LIKE ? ESCAPE '\\'))`
    );
    params.push(like, like, like, like);
  }
  if (Number.isInteger(categoria)) {
    condiciones.push("d.id_categoria = ?");
    params.push(categoria);
  }
  if (tipo && TIPOS_VALIDOS.includes(tipo)) {
    condiciones.push("d.tipo = ?");
    params.push(tipo);
  }
  if (Number.isInteger(anio)) {
    condiciones.push("d.anio = ?");
    params.push(anio);
  }
  if (etiqueta) {
    condiciones.push(
      `EXISTS (SELECT 1 FROM documento_etiquetas de JOIN etiquetas e ON e.id = de.id_etiqueta
               WHERE de.id_documento = d.id AND sin_tildes(e.nombre) = ?)`
    );
    params.push(etiqueta);
  }

  const whereSQL = `WHERE ${condiciones.join(" AND ")}`;
  const total = db.prepare(`SELECT COUNT(*) AS n FROM documentos d ${whereSQL}`).get(...params).n;

  const filas = db
    .prepare(
      `SELECT d.id, d.titulo, d.autor, d.descripcion, d.tipo, d.anio, d.fecha_publicacion,
              d.archivo_nombre, d.archivo_tamano, d.url_externo,
              c.id AS categoria_id, c.nombre AS categoria_nombre,
              u.nombre AS publicado_por,
              (SELECT COUNT(*) FROM consultas WHERE id_documento = d.id) AS total_consultas,
              (SELECT ROUND(AVG(puntaje), 1) FROM valoraciones WHERE id_documento = d.id) AS valoracion_promedio,
              (SELECT COUNT(*) FROM valoraciones WHERE id_documento = d.id) AS total_valoraciones,
              (SELECT GROUP_CONCAT(e.nombre, '|') FROM etiquetas e
                 JOIN documento_etiquetas de ON de.id_etiqueta = e.id WHERE de.id_documento = d.id) AS etiquetas
       FROM documentos d
       JOIN categorias c ON c.id = d.id_categoria
       JOIN usuarios u ON u.id = d.id_usuario
       ${whereSQL}
       ORDER BY d.fecha_publicacion DESC, d.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  const documentos = filas.map((f) => ({ ...f, etiquetas: f.etiquetas ? f.etiquetas.split("|") : [] }));
  ok(res, { documentos, total, page, pageSize, totalPaginas: Math.ceil(total / pageSize) });
}

// Años y etiquetas disponibles para los filtros del catálogo.
function filtros(req, res) {
  const anios = db
    .prepare("SELECT DISTINCT anio FROM documentos WHERE estado = 'publicado' AND anio IS NOT NULL ORDER BY anio DESC")
    .all()
    .map((f) => f.anio);
  const etiquetas = db
    .prepare(
      `SELECT e.nombre, COUNT(*) AS total
       FROM etiquetas e
       JOIN documento_etiquetas de ON de.id_etiqueta = e.id
       JOIN documentos d ON d.id = de.id_documento AND d.estado = 'publicado'
       GROUP BY e.id ORDER BY total DESC, e.nombre ASC LIMIT 40`
    )
    .all();
  ok(res, { anios, etiquetas });
}

// -----------------------------------------------------------------------------
// Ficha de un recurso (RF-03).
// -----------------------------------------------------------------------------
function obtenerDetalle(req, res, usuario, id) {
  const doc = db
    .prepare(
      `SELECT d.*, c.nombre AS categoria_nombre, u.nombre AS publicado_por
       FROM documentos d
       JOIN categorias c ON c.id = d.id_categoria
       JOIN usuarios u ON u.id = d.id_usuario
       WHERE d.id = ?`
    )
    .get(id);
  if (!doc || !puedeVer(doc, usuario)) return error(res, 404, "Documento no encontrado.");

  if (doc.estado === "publicado") {
    db.prepare("INSERT INTO consultas (id_documento, id_usuario, tipo) VALUES (?, ?, 'ver')").run(
      id,
      usuario ? usuario.id : null
    );
  }

  const comentarios = db
    .prepare(
      `SELECT c.id, c.texto, c.fecha, c.id_usuario, u.nombre AS autor
       FROM comentarios c JOIN usuarios u ON u.id = c.id_usuario
       WHERE c.id_documento = ? ORDER BY c.fecha ASC, c.id ASC`
    )
    .all(id);

  const detalle = publico(doc);
  if (doc.url_externo) detalle.video_embed = (analizarEnlaceVideo(doc.url_externo) || {}).embed || null;
  detalle.etiquetas = etiquetasDe(db, id);
  detalle.valoracion = valoracionDe(id, usuario ? usuario.id : null);
  detalle.comentarios = comentarios;

  ok(res, { documento: detalle });
}

function descargar(req, res, usuario, id) {
  const doc = db.prepare("SELECT * FROM documentos WHERE id = ?").get(id);
  if (!doc || !puedeVer(doc, usuario)) return error(res, 404, "Documento no encontrado.");
  if (!doc.archivo_ruta) return error(res, 404, "Este recurso es un enlace y no tiene archivo para descargar.");

  const rutaCompleta = path.join(UPLOADS_DIR, path.basename(doc.archivo_ruta));
  if (!fs.existsSync(rutaCompleta)) {
    return error(res, 410, "El archivo original ya no está disponible en el servidor.");
  }

  if (doc.estado === "publicado") {
    db.prepare("INSERT INTO consultas (id_documento, id_usuario, tipo) VALUES (?, ?, 'descargar')").run(
      id,
      usuario ? usuario.id : null
    );
  }

  const ext = path.extname(doc.archivo_ruta).toLowerCase();
  const mime = doc.archivo_tipo_mime || MIME_TYPES[ext] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": mime,
    "Content-Length": fs.statSync(rutaCompleta).size,
    "Content-Disposition": `attachment; filename="${encodeURIComponent(doc.archivo_nombre)}"`,
  });
  fs.createReadStream(rutaCompleta).pipe(res);
}

// -----------------------------------------------------------------------------
// Propuesta o publicación de un recurso (RF-05).
// -----------------------------------------------------------------------------
async function crear(req, res, usuario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión para proponer un recurso.");
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const titulo = (body.titulo || "").trim();
  const autor = (body.autor || "").trim();
  const descripcion = (body.descripcion || "").trim();
  const tipo = (body.tipo || "").trim();
  const idCategoria = parseInt(body.id_categoria, 10);
  const archivoNombre = (body.archivo_nombre || "").trim();
  const archivoBase64 = body.archivo_base64 || "";
  const enlace = (body.url_externo || "").trim();

  if (titulo.length < 5) return error(res, 400, "El título debe tener al menos 5 caracteres.");
  if (!TIPOS_VALIDOS.includes(tipo)) return error(res, 400, "El tipo de recurso no es válido.");
  if (!idCategoria || !db.prepare("SELECT id FROM categorias WHERE id = ?").get(idCategoria)) {
    return error(res, 400, "Debe seleccionar una categoría existente.");
  }
  const a = validarAnio(body.anio);
  if (a.error) return error(res, 400, a.error);

  const tieneArchivo = !!(archivoNombre && archivoBase64);
  if (tieneArchivo && enlace) return error(res, 400, "Indique un archivo o un enlace de video, no ambos.");
  if (!tieneArchivo && !enlace) return error(res, 400, "Debe adjuntar un archivo o indicar un enlace de video.");
  if (tipo === "video" && !enlace) return error(res, 400, "Un recurso de tipo video requiere un enlace de YouTube o Vimeo.");

  let urlExterno = null;
  let nombreGuardado = null;
  let tamano = null;
  let mime = null;

  if (enlace) {
    const v = analizarEnlaceVideo(enlace);
    if (v.error) return error(res, 400, v.error);
    urlExterno = v.url;
  } else {
    const ext = path.extname(archivoNombre).toLowerCase();
    if (!EXTENSIONES_PERMITIDAS.includes(ext)) {
      return error(res, 415, `Extensión no permitida. Use: ${EXTENSIONES_PERMITIDAS.join(", ")}`);
    }
    const buffer = Buffer.from(archivoBase64, "base64");
    if (buffer.length === 0) return error(res, 400, "El archivo adjunto está vacío.");
    if (buffer.length > TAMANO_MAXIMO_BYTES) {
      return error(res, 413, `El archivo supera el tamaño máximo permitido (${TAMANO_MAXIMO_BYTES / (1024 * 1024)} MB).`);
    }
    nombreGuardado = nombreArchivoSeguro(archivoNombre);
    fs.writeFileSync(path.join(UPLOADS_DIR, nombreGuardado), buffer);
    tamano = buffer.length;
    mime = MIME_TYPES[ext] || "application/octet-stream";
  }

  // El administrador publica directamente; los demás pasan por la curaduría.
  const publicaDirecto = esAdmin(usuario);
  const estado = publicaDirecto ? "publicado" : "revision";

  const info = db
    .prepare(
      `INSERT INTO documentos
        (titulo, autor, descripcion, tipo, anio, id_categoria, id_usuario,
         archivo_nombre, archivo_ruta, archivo_tipo_mime, archivo_tamano, url_externo,
         estado, id_curador, fecha_revision)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      titulo, autor || null, descripcion || null, tipo, a.anio, idCategoria, usuario.id,
      tieneArchivo ? archivoNombre : null, nombreGuardado, mime, tamano, urlExterno,
      estado, publicaDirecto ? usuario.id : null, publicaDirecto ? ahora() : null
    );
  const id = Number(info.lastInsertRowid);
  asignarEtiquetas(db, id, body.etiquetas);

  const documento = publico(db.prepare("SELECT * FROM documentos WHERE id = ?").get(id));
  documento.etiquetas = etiquetasDe(db, id);
  created(res, { documento });
}

// -----------------------------------------------------------------------------
// Edición por el autor o el administrador.
// Si el autor corrige un recurso devuelto, o modifica uno ya publicado, el
// recurso vuelve a revisión para que un curador lo apruebe de nuevo.
// -----------------------------------------------------------------------------
async function actualizar(req, res, usuario, id) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  const doc = db.prepare("SELECT * FROM documentos WHERE id = ?").get(id);
  if (!doc) return error(res, 404, "Documento no encontrado.");
  const propietario = usuario.id === doc.id_usuario;
  if (!propietario && !esAdmin(usuario)) {
    return error(res, 403, "No tiene permisos para editar este documento.");
  }
  if (!esAdmin(usuario) && doc.estado === "archivado") {
    return error(res, 403, "El recurso está archivado. Solicite su reactivación al administrador.");
  }

  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }

  const campos = [];
  const valores = [];
  let tipoFinal = doc.tipo;
  let urlFinal = doc.url_externo;

  if (typeof body.titulo === "string") {
    if (body.titulo.trim().length < 5) return error(res, 400, "El título debe tener al menos 5 caracteres.");
    campos.push("titulo = ?");
    valores.push(body.titulo.trim());
  }
  if (typeof body.autor === "string") {
    campos.push("autor = ?");
    valores.push(body.autor.trim() || null);
  }
  if (typeof body.descripcion === "string") {
    campos.push("descripcion = ?");
    valores.push(body.descripcion.trim() || null);
  }
  if (typeof body.tipo === "string") {
    if (!TIPOS_VALIDOS.includes(body.tipo)) return error(res, 400, "El tipo de recurso no es válido.");
    campos.push("tipo = ?");
    valores.push(body.tipo);
    tipoFinal = body.tipo;
  }
  if (body.id_categoria !== undefined) {
    if (!db.prepare("SELECT id FROM categorias WHERE id = ?").get(body.id_categoria)) {
      return error(res, 400, "La categoría seleccionada no existe.");
    }
    campos.push("id_categoria = ?");
    valores.push(body.id_categoria);
  }
  if (body.anio !== undefined) {
    const a = validarAnio(body.anio);
    if (a.error) return error(res, 400, a.error);
    campos.push("anio = ?");
    valores.push(a.anio);
  }
  if (typeof body.url_externo === "string" && body.url_externo.trim() && doc.url_externo !== null) {
    const v = analizarEnlaceVideo(body.url_externo);
    if (v.error) return error(res, 400, v.error);
    campos.push("url_externo = ?");
    valores.push(v.url);
    urlFinal = v.url;
  }
  if (tipoFinal === "video" && !urlFinal) {
    return error(res, 400, "Un recurso de tipo video requiere un enlace de YouTube o Vimeo.");
  }

  const cambiaEtiquetas = body.etiquetas !== undefined;
  let nuevoEstado = null;

  if (esAdmin(usuario) && (body.estado === "publicado" || body.estado === "archivado")) {
    nuevoEstado = body.estado;
    if (body.estado === "publicado" && doc.estado !== "publicado") {
      campos.push("id_curador = ?", "fecha_revision = ?", "fecha_publicacion = ?", "observacion_curaduria = NULL");
      valores.push(usuario.id, ahora(), ahora());
    }
  } else if (!esAdmin(usuario) && (doc.estado === "devuelto" || doc.estado === "publicado")) {
    nuevoEstado = "revision";
  }
  if (nuevoEstado) {
    campos.push("estado = ?");
    valores.push(nuevoEstado);
  }

  if (campos.length === 0 && !cambiaEtiquetas) return error(res, 400, "No se recibieron cambios válidos.");

  if (campos.length > 0) {
    campos.push("fecha_actualizacion = datetime('now')");
    db.prepare(`UPDATE documentos SET ${campos.join(", ")} WHERE id = ?`).run(...valores, id);
  }
  if (cambiaEtiquetas) asignarEtiquetas(db, id, body.etiquetas);

  const actualizado = publico(db.prepare("SELECT * FROM documentos WHERE id = ?").get(id));
  actualizado.etiquetas = etiquetasDe(db, id);
  ok(res, { documento: actualizado });
}

// -----------------------------------------------------------------------------
// Eliminación por el autor o el administrador.
// -----------------------------------------------------------------------------
function eliminar(req, res, usuario, id) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  const doc = db.prepare("SELECT * FROM documentos WHERE id = ?").get(id);
  if (!doc) return error(res, 404, "Documento no encontrado.");
  if (usuario.id !== doc.id_usuario && !esAdmin(usuario)) {
    return error(res, 403, "No tiene permisos para eliminar este documento.");
  }

  db.prepare("DELETE FROM documentos WHERE id = ?").run(id);
  if (doc.archivo_ruta) {
    fs.promises.unlink(path.join(UPLOADS_DIR, path.basename(doc.archivo_ruta))).catch(() => {});
  }
  ok(res, { eliminado: true });
}

// Recursos propuestos o publicados por el usuario, con su estado de revisión.
function misDocumentos(req, res, usuario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  const documentos = db
    .prepare(
      `SELECT d.id, d.titulo, d.tipo, d.anio, d.estado, d.observacion_curaduria, d.fecha_revision,
              d.fecha_publicacion, d.url_externo, c.nombre AS categoria_nombre,
              (SELECT COUNT(*) FROM consultas WHERE id_documento = d.id) AS total_consultas
       FROM documentos d
       JOIN categorias c ON c.id = d.id_categoria
       WHERE d.id_usuario = ?
       ORDER BY d.fecha_publicacion DESC, d.id DESC`
    )
    .all(usuario.id);
  ok(res, { documentos });
}

// -----------------------------------------------------------------------------
// Curaduría (RF-07): cola de revisión, aprobación y devolución.
// -----------------------------------------------------------------------------
function colaRevision(req, res, usuario) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  if (!esCurador(usuario)) return error(res, 403, "Solo docentes y administradores pueden revisar recursos.");

  // Un curador no ve en su cola lo que él mismo propuso.
  const filas = db
    .prepare(
      `SELECT d.id, d.titulo, d.autor, d.descripcion, d.tipo, d.anio, d.url_externo, d.archivo_nombre,
              d.archivo_tamano, d.fecha_publicacion, d.fecha_actualizacion, d.observacion_curaduria,
              c.nombre AS categoria_nombre,
              u.nombre AS propuesto_por, u.rol AS rol_autor, u.grado AS grado_autor,
              (SELECT GROUP_CONCAT(e.nombre, '|') FROM etiquetas e
                 JOIN documento_etiquetas de ON de.id_etiqueta = e.id WHERE de.id_documento = d.id) AS etiquetas
       FROM documentos d
       JOIN categorias c ON c.id = d.id_categoria
       JOIN usuarios u ON u.id = d.id_usuario
       WHERE d.estado = 'revision' AND d.id_usuario <> ?
       ORDER BY d.fecha_actualizacion ASC, d.id ASC`
    )
    .all(usuario.id);
  ok(res, { pendientes: filas.map((f) => ({ ...f, etiquetas: f.etiquetas ? f.etiquetas.split("|") : [] })) });
}

function cargarParaRevision(res, usuario, id) {
  if (!usuario) return error(res, 401, "Debe iniciar sesión.");
  if (!esCurador(usuario)) return error(res, 403, "Solo docentes y administradores pueden revisar recursos.");
  const doc = db.prepare("SELECT * FROM documentos WHERE id = ?").get(id);
  if (!doc) return error(res, 404, "Documento no encontrado.");
  if (doc.id_usuario === usuario.id) {
    return error(res, 403, "No puede revisar un recurso propuesto por usted: lo debe revisar otro curador.");
  }
  if (doc.estado !== "revision") return error(res, 409, "El recurso no está pendiente de revisión.");
  return doc;
}

function aprobar(req, res, usuario, id) {
  const doc = cargarParaRevision(res, usuario, id);
  if (!doc || res.writableEnded) return;
  db.prepare(
    `UPDATE documentos
     SET estado = 'publicado', id_curador = ?, fecha_revision = ?, fecha_publicacion = ?,
         observacion_curaduria = NULL, fecha_actualizacion = datetime('now')
     WHERE id = ?`
  ).run(usuario.id, ahora(), ahora(), id);
  ok(res, { documento: publico(db.prepare("SELECT * FROM documentos WHERE id = ?").get(id)) });
}

async function devolver(req, res, usuario, id) {
  const doc = cargarParaRevision(res, usuario, id);
  if (!doc || res.writableEnded) return;
  let body;
  try {
    body = await leerJSON(req);
  } catch (e) {
    return error(res, e.status || 400, e.message);
  }
  const observacion = (body.observacion || "").trim();
  if (observacion.length < 5) {
    return error(res, 400, "Debe escribir una observación (mínimo 5 caracteres) para devolver el recurso.");
  }
  db.prepare(
    `UPDATE documentos
     SET estado = 'devuelto', id_curador = ?, fecha_revision = ?, observacion_curaduria = ?,
         fecha_actualizacion = datetime('now')
     WHERE id = ?`
  ).run(usuario.id, ahora(), observacion.slice(0, 600), id);
  ok(res, { documento: publico(db.prepare("SELECT * FROM documentos WHERE id = ?").get(id)) });
}

module.exports = {
  listar,
  filtros,
  obtenerDetalle,
  descargar,
  crear,
  actualizar,
  eliminar,
  misDocumentos,
  colaRevision,
  aprobar,
  devolver,
  valoracionDe,
  TIPOS_VALIDOS,
};
