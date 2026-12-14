// public/js/documento.js
// -----------------------------------------------------------------------------
// Ficha de un recurso (RF-03): metadatos, etiquetas, descarga o video,
// valoración con estrellas y comentarios (RF-06). El autor y el administrador
// pueden editarlo o eliminarlo.
// -----------------------------------------------------------------------------

const idDocumento = new URLSearchParams(window.location.search).get("id");
const contenedor = document.getElementById("contenido-detalle");
let documentoActual = null;

function puedeGestionarDocumento(doc) {
  const u = Sesion.usuario();
  if (!u) return false;
  return u.rol === "administrador" || u.id === doc.id_usuario;
}

async function cargar() {
  if (!idDocumento) {
    contenedor.innerHTML = `<p class="vacio">No se especificó un recurso.</p>`;
    return;
  }
  try {
    const { documento } = await Api.get(`/api/documentos/${idDocumento}`);
    documentoActual = documento;
    render(documento);
  } catch (e) {
    contenedor.innerHTML = `<p class="vacio">No fue posible cargar el recurso: ${escapeHTML(e.message)}</p>`;
  }
}

function htmlAvisoEstado(doc) {
  if (doc.estado === "publicado") return "";
  const textos = {
    revision: "Este recurso está en revisión: todavía no es público. Un curador lo aprobará o lo devolverá con observaciones.",
    devuelto: "Un curador devolvió este recurso. Corríjalo según la observación y se enviará de nuevo a revisión.",
    archivado: "Este recurso está archivado y no aparece en el catálogo.",
  };
  const obs = doc.estado === "devuelto" && doc.observacion_curaduria
    ? `<div class="observacion"><strong>Observación del curador:</strong> ${escapeHTML(doc.observacion_curaduria)}</div>`
    : "";
  return `<div class="aviso-estado estado-${doc.estado}"><strong>${ETIQUETAS_ESTADO[doc.estado]}.</strong> ${textos[doc.estado]}${obs}</div>`;
}

function htmlRecurso(doc) {
  if (doc.video_embed) {
    return `<div class="video-embed"><iframe src="${escapeHTML(doc.video_embed)}" title="${escapeHTML(doc.titulo)}"
      loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <p style="font-size:0.84rem;"><a href="${escapeHTML(doc.url_externo)}" target="_blank" rel="noopener noreferrer">Abrir el video en su sitio original ↗</a></p>`;
  }
  if (doc.tiene_archivo) {
    return `<a class="btn btn-primario" href="/api/documentos/${doc.id}/descargar">⬇ Descargar (${escapeHTML(doc.archivo_nombre)}, ${formatearTamano(doc.archivo_tamano)})</a>`;
  }
  return "";
}

function htmlValoracion(doc) {
  const v = doc.valoracion;
  const resumen = v.total
    ? `<strong>${v.promedio}</strong> de 5 · ${v.total} valoración${v.total === 1 ? "" : "es"}`
    : "Aún sin valoraciones";
  let entrada = "";
  if (doc.estado === "publicado") {
    if (Sesion.estaAutenticado()) {
      entrada = `<div class="valorar" id="valorar" role="radiogroup" aria-label="Su valoración">
        <span>Su valoración:</span>
        ${[1, 2, 3, 4, 5]
          .map((n) => `<button type="button" class="estrella-btn ${v.mia && n <= v.mia ? "activa" : ""}" data-n="${n}" role="radio" aria-checked="${v.mia === n}" aria-label="${n} de 5">★</button>`)
          .join("")}
        <span id="msg-valoracion" class="msg-inline"></span>
      </div>`;
    } else {
      entrada = `<p class="msg-inline"><a href="/login.html">Inicie sesión</a> para valorar este recurso.</p>`;
    }
  }
  return `<div class="bloque-valoracion"><div class="resumen-valoracion">${v.total ? estrellas(v.promedio) : ""} ${resumen}</div>${entrada}</div>`;
}

function htmlComentarios(doc) {
  const u = Sesion.usuario();
  const lista = doc.comentarios.length
    ? doc.comentarios
        .map((c) => `<li class="comentario">
          <div class="comentario-cab"><strong>${escapeHTML(c.autor)}</strong><span>${formatearFecha(c.fecha)}</span>
          ${u && (u.id === c.id_usuario || u.rol === "administrador") ? `<button type="button" class="btn-link" data-eliminar-comentario="${c.id}">Eliminar</button>` : ""}</div>
          <p>${escapeHTML(c.texto)}</p></li>`)
        .join("")
    : `<li class="vacio">Todavía no hay comentarios.</li>`;

  let formulario = "";
  if (doc.estado === "publicado") {
    formulario = Sesion.estaAutenticado()
      ? `<form id="form-comentario" class="form-comentario">
           <label for="texto-comentario" class="sr-only">Escriba un comentario</label>
           <textarea id="texto-comentario" maxlength="500" required minlength="2" placeholder="Escriba un comentario sobre este recurso (máx. 500 caracteres)"></textarea>
           <div class="flex-entre"><span id="msg-comentario" class="msg-inline"></span><button class="btn btn-primario" type="submit">Comentar</button></div>
         </form>`
      : `<p class="msg-inline"><a href="/login.html">Inicie sesión</a> para comentar.</p>`;
  }
  return `<section class="comentarios"><h2>Comentarios (${doc.comentarios.length})</h2><ul class="lista-comentarios">${lista}</ul>${formulario}</section>`;
}

function render(doc) {
  const gestionable = puedeGestionarDocumento(doc);
  const etiquetas = (doc.etiquetas || [])
    .map((t) => `<a class="etiqueta" href="/index.html?etiqueta=${encodeURIComponent(t)}">${escapeHTML(t)}</a>`)
    .join("");

  contenedor.innerHTML = `
    <div class="detalle-doc">
      ${htmlAvisoEstado(doc)}
      <span class="categoria-tag">${escapeHTML(doc.categoria_nombre)}</span>
      <h1>${escapeHTML(doc.titulo)}</h1>
      <div class="meta-detalle">
        <span>📄 ${ETIQUETAS_TIPO[doc.tipo] || doc.tipo}</span>
        <span>✍️ ${escapeHTML(doc.autor || "Autor no especificado")}</span>
        ${doc.anio ? `<span>🗓 Año ${doc.anio}</span>` : ""}
        <span>📅 ${formatearFecha(doc.fecha_publicacion)}</span>
        <span>👤 ${escapeHTML(doc.publicado_por)}</span>
      </div>
      ${etiquetas ? `<div class="etiquetas">${etiquetas}</div>` : ""}
      <p>${escapeHTML(doc.descripcion || "Este recurso no tiene una descripción adicional.")}</p>
      ${htmlValoracion(doc)}
      <div class="flex" style="margin-top:18px;">
        ${htmlRecurso(doc)}
        <a class="btn btn-outline" href="/index.html">← Volver al catálogo</a>
        ${gestionable ? `<a class="btn btn-secundario" href="/panel.html?editar=${doc.id}">Editar</a>` : ""}
        ${gestionable ? `<button class="btn btn-peligro" id="btn-eliminar">Eliminar</button>` : ""}
      </div>
      ${htmlComentarios(doc)}
    </div>
  `;
  enlazarEventos(doc);
}

function enlazarEventos(doc) {
  const btnEliminar = document.getElementById("btn-eliminar");
  if (btnEliminar) {
    btnEliminar.addEventListener("click", async () => {
      if (!confirm("¿Seguro que desea eliminar este recurso? Esta acción no se puede deshacer.")) return;
      try {
        await Api.delete(`/api/documentos/${doc.id}`);
        window.location.href = "/index.html";
      } catch (e) {
        alert(`No fue posible eliminar el recurso: ${e.message}`);
      }
    });
  }

  document.querySelectorAll(".estrella-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const msg = document.getElementById("msg-valoracion");
      try {
        await Api.put(`/api/documentos/${doc.id}/valoracion`, { puntaje: Number(b.dataset.n) });
        await cargar();
      } catch (e) {
        msg.textContent = e.message;
      }
    });
  });

  const form = document.getElementById("form-comentario");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("msg-comentario");
      try {
        await Api.post(`/api/documentos/${doc.id}/comentarios`, {
          texto: document.getElementById("texto-comentario").value.trim(),
        });
        await cargar();
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  document.querySelectorAll("[data-eliminar-comentario]").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("¿Eliminar este comentario?")) return;
      try {
        await Api.delete(`/api/comentarios/${b.dataset.eliminarComentario}`);
        await cargar();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

cargar();
