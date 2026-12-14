// server/router.js
// -----------------------------------------------------------------------------
// Enrutador de la API REST de Repo Interactiva (versión 2.0).
// -----------------------------------------------------------------------------
"use strict";

const { db } = require("./db");
const { obtenerUsuarioPorToken, extraerToken } = require("./auth");
const { error } = require("./utils/response");

const authController = require("./controllers/authController");
const categoryController = require("./controllers/categoryController");
const documentController = require("./controllers/documentController");
const engagementController = require("./controllers/engagementController");
const gameController = require("./controllers/gameController");
const statsController = require("./controllers/statsController");
const userController = require("./controllers/userController");

const num = (m) => Number(m[1]);

async function enrutar(req, res, pathname, query) {
  const usuario = obtenerUsuarioPorToken(db, extraerToken(req));
  const { method } = req;
  let m;

  try {
    // --- Autenticación y perfil ------------------------------------------
    if (pathname === "/api/auth/registro" && method === "POST") return await authController.registrar(req, res);
    if (pathname === "/api/auth/login" && method === "POST") return await authController.iniciarSesion(req, res);
    if (pathname === "/api/auth/logout" && method === "POST") return await authController.salir(req, res);
    if (pathname === "/api/auth/me" && method === "GET") return await authController.quienSoy(req, res);
    if (pathname === "/api/auth/perfil" && method === "PUT") return await authController.actualizarPerfil(req, res, usuario);
    if (pathname === "/api/auth/cambiar-password" && method === "PUT") return await authController.cambiarPassword(req, res, usuario);

    // --- Categorías ------------------------------------------------------
    if (pathname === "/api/categorias" && method === "GET") return categoryController.listar(req, res);
    if (pathname === "/api/categorias" && method === "POST") return await categoryController.crear(req, res, usuario);
    if ((m = pathname.match(/^\/api\/categorias\/(\d+)$/)) && method === "DELETE") {
      return categoryController.eliminar(req, res, usuario, num(m));
    }

    // --- Catálogo y recursos ---------------------------------------------
    if (pathname === "/api/filtros" && method === "GET") return documentController.filtros(req, res);
    if (pathname === "/api/documentos" && method === "GET") return documentController.listar(req, res, query);
    if (pathname === "/api/documentos" && method === "POST") return await documentController.crear(req, res, usuario);
    if (pathname === "/api/documentos/mios" && method === "GET") return documentController.misDocumentos(req, res, usuario);

    if ((m = pathname.match(/^\/api\/documentos\/(\d+)$/))) {
      if (method === "GET") return documentController.obtenerDetalle(req, res, usuario, num(m));
      if (method === "PUT") return await documentController.actualizar(req, res, usuario, num(m));
      if (method === "DELETE") return documentController.eliminar(req, res, usuario, num(m));
    }
    if ((m = pathname.match(/^\/api\/documentos\/(\d+)\/descargar$/)) && method === "GET") {
      return documentController.descargar(req, res, usuario, num(m));
    }
    if ((m = pathname.match(/^\/api\/documentos\/(\d+)\/comentarios$/)) && method === "POST") {
      return await engagementController.comentar(req, res, usuario, num(m));
    }
    if ((m = pathname.match(/^\/api\/documentos\/(\d+)\/valoracion$/)) && method === "PUT") {
      return await engagementController.valorar(req, res, usuario, num(m));
    }
    if ((m = pathname.match(/^\/api\/comentarios\/(\d+)$/)) && method === "DELETE") {
      return engagementController.eliminarComentario(req, res, usuario, num(m));
    }

    // --- Curaduría ---------------------------------------------------------
    if (pathname === "/api/curaduria" && method === "GET") return documentController.colaRevision(req, res, usuario);
    if ((m = pathname.match(/^\/api\/curaduria\/(\d+)\/aprobar$/)) && method === "POST") {
      return documentController.aprobar(req, res, usuario, num(m));
    }
    if ((m = pathname.match(/^\/api\/curaduria\/(\d+)\/devolver$/)) && method === "POST") {
      return await documentController.devolver(req, res, usuario, num(m));
    }

    // --- Tablero y reportes (administrador) -----------------------------------
    if (pathname === "/api/stats" && method === "GET") return statsController.tablero(req, res, usuario);
    if (pathname === "/api/stats/exportar" && method === "GET") return statsController.exportarCSV(req, res, usuario);

    // --- Módulo de aprendizaje -----------------------------------------------
    if (pathname === "/api/juegos/preguntas" && method === "GET") return gameController.obtenerPreguntas(req, res, query);
    if (pathname === "/api/juegos/validar" && method === "POST") return await gameController.validarRespuestas(req, res);
    if (pathname === "/api/juegos/resultados" && method === "POST") return await gameController.registrarResultado(req, res, usuario);
    if (pathname === "/api/juegos/mis-resultados" && method === "GET") return gameController.misResultados(req, res, usuario);
    if (pathname === "/api/juegos/ranking" && method === "GET") return gameController.ranking(req, res);

    // --- Usuarios (administración) --------------------------------------------
    if (pathname === "/api/usuarios" && method === "GET") return userController.listar(req, res, usuario);
    if ((m = pathname.match(/^\/api\/usuarios\/(\d+)$/)) && method === "PUT") {
      return await userController.actualizarRol(req, res, usuario, num(m));
    }
    if ((m = pathname.match(/^\/api\/usuarios\/(\d+)\/password-temporal$/)) && method === "POST") {
      return userController.contrasenaTemporal(req, res, usuario, num(m));
    }

    return error(res, 404, `Ruta no encontrada: ${method} ${pathname}`);
  } catch (e) {
    console.error("Error no controlado:", e);
    return error(res, 500, "Error interno del servidor.");
  }
}

module.exports = { enrutar };
