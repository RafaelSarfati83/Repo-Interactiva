// public/js/api.js
// -----------------------------------------------------------------------------
// Cliente ligero para consumir la API REST de Repo Interactiva y
// utilidades de sesión compartidas por todas las páginas.
// -----------------------------------------------------------------------------

const Sesion = {
  TOKEN_KEY: "repo_token",
  USUARIO_KEY: "repo_usuario",

  guardar(token, usuario) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USUARIO_KEY, JSON.stringify(usuario));
  },
  token() {
    return localStorage.getItem(this.TOKEN_KEY);
  },
  usuario() {
    const raw = localStorage.getItem(this.USUARIO_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  estaAutenticado() {
    return !!this.token();
  },
  tieneRol(...roles) {
    const u = this.usuario();
    return !!u && roles.includes(u.rol);
  },
  cerrar() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USUARIO_KEY);
  },
};

const Api = {
  async _peticion(metodo, ruta, cuerpo) {
    const headers = { "Content-Type": "application/json" };
    const token = Sesion.token();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const opciones = { method: metodo, headers };
    if (cuerpo !== undefined) opciones.body = JSON.stringify(cuerpo);

    const resp = await fetch(ruta, opciones);
    let payload;
    try {
      payload = await resp.json();
    } catch (e) {
      throw new Error("Respuesta inesperada del servidor.");
    }
    if (!resp.ok || payload.ok === false) {
      const err = new Error(payload.error || "Ocurrió un error inesperado.");
      err.status = resp.status;
      throw err;
    }
    return payload.data;
  },
  get(ruta) {
    return this._peticion("GET", ruta);
  },
  post(ruta, cuerpo) {
    return this._peticion("POST", ruta, cuerpo);
  },
  put(ruta, cuerpo) {
    return this._peticion("PUT", ruta, cuerpo);
  },
  delete(ruta) {
    return this._peticion("DELETE", ruta);
  },
};

// -----------------------------------------------------------------------------
// Barra de navegación común, inyectada en cada página mediante <div id="navbar">
// -----------------------------------------------------------------------------
function renderNavbar() {
  const contenedor = document.getElementById("navbar");
  if (!contenedor) return;
  const usuario = Sesion.usuario();

  let linksDerecha = `<a href="/juegos.html">Aprende jugando</a>`;
  if (usuario) {
    linksDerecha += `<a href="/panel.html">${usuario.rol === "administrador" ? "Publicar" : "Proponer recurso"}</a>`;
    if (usuario.rol === "administrador" || usuario.rol === "docente") {
      linksDerecha += `<a href="/curaduria.html">Curaduría</a>`;
    }
    if (usuario.rol === "administrador") {
      linksDerecha += `<a href="/admin.html">Administración</a>`;
    }
    linksDerecha += `<a href="/perfil.html" class="navbar-usuario" title="Mi perfil">${escapeHTML(usuario.nombre)}<span class="rol-badge">${escapeHTML(usuario.rol)}</span></a>`;
    linksDerecha += `<button id="btn-salir">Salir</button>`;
  } else {
    linksDerecha += `<a href="/login.html">Iniciar sesión</a>`;
    linksDerecha += `<a href="/registro.html" class="btn-resaltado">Crear cuenta</a>`;
  }

  contenedor.innerHTML = `
    <nav class="navbar">
      <div class="contenedor">
        <a href="/index.html" class="navbar-marca">
          <span class="icono">🌱</span> Repo Interactiva
        </a>
        <div class="navbar-links">
          <a href="/index.html">Catálogo</a>
          ${linksDerecha}
        </div>
      </div>
    </nav>
  `;

  const btnSalir = document.getElementById("btn-salir");
  if (btnSalir) {
    btnSalir.addEventListener("click", async () => {
      try { await Api.post("/api/auth/logout"); } catch (e) { /* ignorar */ }
      Sesion.cerrar();
      window.location.href = "/index.html";
    });
  }
}

function renderFooter() {
  const contenedor = document.getElementById("footer");
  if (!contenedor) return;
  contenedor.innerHTML = `
    <footer>
      <div class="contenedor">
        <div><strong>Repo Interactiva</strong> — Biblioteca digital y repositorio de información ambiental del municipio de Cajicá, Cundinamarca.</div>
        <div>Proyecto de grado — Ingeniería de Sistemas, UNAD · Metodología CDIO · ODS 13, Acción por el clima.</div>
      </div>
    </footer>
  `;
}

function escapeHTML(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatearFecha(fechaISO) {
  if (!fechaISO) return "";
  const d = new Date(fechaISO.replace(" ", "T"));
  if (isNaN(d)) return fechaISO;
  return d.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "numeric" });
}

function formatearTamano(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ETIQUETAS_TIPO = {
  guia: "Guía",
  articulo: "Artículo",
  normativa: "Normativa",
  informe: "Informe",
  material_didactico: "Material didáctico",
  dato_indicador: "Dato / indicador",
  video: "Video",
  otro: "Otro",
};

const ETIQUETAS_ESTADO = {
  revision: "En revisión",
  devuelto: "Devuelto",
  publicado: "Publicado",
  archivado: "Archivado",
};

// Estrellas de solo lectura para un promedio (por ejemplo 4.7).
function estrellas(promedio) {
  if (promedio === null || promedio === undefined) return "";
  const llenas = Math.round(promedio);
  return `<span class="estrellas" aria-label="${promedio} de 5">${"★".repeat(llenas)}${"☆".repeat(5 - llenas)}</span>`;
}

// Descarga un archivo protegido por sesión (por ejemplo el reporte CSV).
async function descargarConSesion(ruta, nombreSugerido) {
  const token = Sesion.token();
  const resp = await fetch(ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!resp.ok) {
    let msg = "No fue posible descargar el archivo.";
    try { msg = (await resp.json()).error || msg; } catch (e) { /* ignorar */ }
    throw new Error(msg);
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreSugerido;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

document.addEventListener("DOMContentLoaded", () => {
  renderNavbar();
  renderFooter();
});
