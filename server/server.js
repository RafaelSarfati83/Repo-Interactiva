// server/server.js
// -----------------------------------------------------------------------------
// Repo Interactiva — servidor HTTP.
// Construido íntegramente con módulos nativos de Node.js (http, node:sqlite,
// crypto, fs), sin dependencias externas, siguiendo la arquitectura de cuatro
// capas definida en la propuesta: acceso, presentación, lógica/API y datos.
// -----------------------------------------------------------------------------
"use strict";

const http = require("node:http");
const path = require("node:path");
const { URL } = require("node:url");

const { servirEstatico } = require("./utils/static");
const { enrutar } = require("./router");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const servirArchivoEstatico = servirEstatico(PUBLIC_DIR);

const PORT = process.env.PORT || 3000;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);

  // Cabeceras básicas de seguridad (RNF-05, RNF-09)
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");

  if (pathname.startsWith("/api/")) {
    await enrutar(req, res, pathname, url.searchParams);
    return;
  }

  servirArchivoEstatico(req, res, pathname);
});

server.listen(PORT, () => {
  console.log("=================================================================");
  console.log(" Repo Interactiva");
  console.log(` Servidor activo en: http://localhost:${PORT}`);
  console.log(" Versión 2.0 · Base de datos: SQLite (data/repo-interactiva.db)");
  console.log("=================================================================");
  console.log(" Cuentas de demostración:");
  console.log("   Administrador -> admin@repo-interactiva.co / Admin#2026");
  console.log("   Docente       -> docente@repo-interactiva.co / Docente#2026");
  console.log("   Visitante     -> estudiante@repo-interactiva.co / Visitante#2026");
  console.log("=================================================================");
});
