// server/utils/static.js
// -----------------------------------------------------------------------------
// Servidor de archivos estáticos minimalista (sin dependencias) para la
// carpeta /public, que aloja el frontend (HTML, CSS, JS) de la plataforma.
// -----------------------------------------------------------------------------
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xml": "application/xml; charset=utf-8",
};

function servirEstatico(rootDir) {
  return function (req, res, pathname) {
    let relPath = pathname === "/" ? "/index.html" : pathname;
    // Previene "path traversal" (../../etc/passwd)
    relPath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "");
    let filePath = path.join(rootDir, relPath);

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        // Fallback SPA-friendly: si no existe el archivo, intenta servir index.html
        // solo para rutas sin extensión (navegación de la app).
        if (!path.extname(relPath)) {
          filePath = path.join(rootDir, "index.html");
        } else {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("404 - Archivo no encontrado");
          return;
        }
      }
      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": mime });
      fs.createReadStream(filePath).pipe(res);
    });
  };
}

module.exports = { servirEstatico, MIME_TYPES };
