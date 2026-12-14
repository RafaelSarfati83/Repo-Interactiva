// public/js/panel.js
// -----------------------------------------------------------------------------
// Panel para proponer recursos (RF-05). Estudiantes y docentes envían sus
// propuestas a revisión; el administrador publica directamente. Desde aquí el
// autor también sigue el estado de sus recursos, lee las observaciones del
// curador, corrige y elimina.
// -----------------------------------------------------------------------------

if (!Sesion.estaAutenticado()) {
  window.location.href = "/login.html";
}

const idEdicion = new URLSearchParams(window.location.search).get("editar");
const esAdminPanel = Sesion.tieneRol("administrador");
const TEXTO_ENVIAR = esAdminPanel ? "Publicar recurso" : "Enviar a revisión";

if (esAdminPanel) {
  document.getElementById("titulo-panel").textContent = "Publicar un nuevo recurso";
  document.getElementById("aviso-curaduria").style.display = "none";
}
document.getElementById("btn-guardar").textContent = TEXTO_ENVIAR;

function mostrarMensajePanel(texto, tipo = "error") {
  document.getElementById("mensaje").innerHTML = `<div class="mensaje mensaje-${tipo}">${escapeHTML(texto)}</div>`;
}

async function cargarCategoriasSelect() {
  const { categorias } = await Api.get("/api/categorias");
  document.getElementById("doc-categoria").innerHTML = categorias
    .map((c) => `<option value="${c.id}">${escapeHTML(c.nombre)}</option>`)
    .join("");
}

function archivoABase64(file) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(lector.result.split(",")[1]);
    lector.onerror = reject;
    lector.readAsDataURL(file);
  });
}

// El tipo «video» pide un enlace; los demás tipos piden un archivo.
function actualizarCamposFuente() {
  const esVideo = document.getElementById("doc-tipo").value === "video";
  const editando = !!document.getElementById("doc-id").value;
  document.getElementById("campo-archivo").style.display = esVideo || editando ? "none" : "block";
  document.getElementById("campo-enlace").style.display = esVideo ? "block" : "none";
}
document.getElementById("doc-tipo").addEventListener("change", actualizarCamposFuente);

async function activarModoEdicion(id) {
  try {
    const { documento } = await Api.get(`/api/documentos/${id}`);
    document.getElementById("doc-id").value = documento.id;
    document.getElementById("doc-titulo").value = documento.titulo;
    document.getElementById("doc-autor").value = documento.autor || "";
    document.getElementById("doc-descripcion").value = documento.descripcion || "";
    document.getElementById("doc-tipo").value = documento.tipo;
    document.getElementById("doc-categoria").value = documento.id_categoria;
    document.getElementById("doc-anio").value = documento.anio || "";
    document.getElementById("doc-etiquetas").value = (documento.etiquetas || []).join(", ");
    document.getElementById("doc-enlace").value = documento.url_externo || "";
    document.getElementById("titulo-form").textContent = "Editar recurso";
    document.getElementById("btn-guardar").textContent = "Guardar cambios";
    document.getElementById("btn-cancelar-edicion").style.display = "block";
    actualizarCamposFuente();
    if (!esAdminPanel && documento.estado === "publicado") {
      mostrarMensajePanel("Al guardar cambios, el recurso volverá a revisión hasta que un curador lo apruebe de nuevo.", "exito");
    }
    if (documento.estado === "devuelto" && documento.observacion_curaduria) {
      mostrarMensajePanel(`Observación del curador: ${documento.observacion_curaduria}`);
    }
  } catch (e) {
    mostrarMensajePanel(`No fue posible cargar el recurso a editar: ${e.message}`);
  }
}

document.getElementById("btn-cancelar-edicion").addEventListener("click", () => {
  window.location.href = "/panel.html";
});

function camposComunes() {
  const anio = document.getElementById("doc-anio").value;
  return {
    titulo: document.getElementById("doc-titulo").value.trim(),
    autor: document.getElementById("doc-autor").value.trim(),
    descripcion: document.getElementById("doc-descripcion").value.trim(),
    tipo: document.getElementById("doc-tipo").value,
    id_categoria: Number(document.getElementById("doc-categoria").value),
    anio: anio ? Number(anio) : null,
    etiquetas: document.getElementById("doc-etiquetas").value,
  };
}

document.getElementById("form-documento").addEventListener("submit", async (e) => {
  e.preventDefault();
  const boton = document.getElementById("btn-guardar");
  const id = document.getElementById("doc-id").value;
  const textoOriginal = boton.textContent;
  boton.disabled = true;
  boton.textContent = "Enviando...";
  const restaurar = () => {
    boton.disabled = false;
    boton.textContent = textoOriginal;
  };

  try {
    const datos = camposComunes();
    if (id) {
      const enlace = document.getElementById("doc-enlace").value.trim();
      if (datos.tipo === "video" && enlace) datos.url_externo = enlace;
      const { documento } = await Api.put(`/api/documentos/${id}`, datos);
      mostrarMensajePanel(
        documento.estado === "revision" && !esAdminPanel
          ? "Cambios guardados. El recurso quedó en revisión."
          : "Recurso actualizado correctamente.",
        "exito"
      );
    } else if (datos.tipo === "video") {
      const enlace = document.getElementById("doc-enlace").value.trim();
      if (!enlace) {
        mostrarMensajePanel("Indique el enlace del video.");
        return restaurar();
      }
      await Api.post("/api/documentos", { ...datos, url_externo: enlace });
      mostrarMensajePanel(esAdminPanel ? "Recurso publicado correctamente." : "Propuesta enviada. Un curador la revisará.", "exito");
    } else {
      const archivo = document.getElementById("doc-archivo").files[0];
      if (!archivo) {
        mostrarMensajePanel("Debe adjuntar un archivo.");
        return restaurar();
      }
      if (archivo.size > 15 * 1024 * 1024) {
        mostrarMensajePanel("El archivo supera el tamaño máximo permitido (15 MB).");
        return restaurar();
      }
      await Api.post("/api/documentos", {
        ...datos,
        archivo_nombre: archivo.name,
        archivo_base64: await archivoABase64(archivo),
      });
      mostrarMensajePanel(esAdminPanel ? "Recurso publicado correctamente." : "Propuesta enviada. Un curador la revisará.", "exito");
    }
    document.getElementById("form-documento").reset();
    document.getElementById("doc-id").value = "";
    setTimeout(() => (window.location.href = "/panel.html"), 900);
  } catch (err) {
    mostrarMensajePanel(err.message);
    restaurar();
  }
});

async function cargarMisDocumentos() {
  const tbody = document.querySelector("#tabla-mis-documentos tbody");
  const vacio = document.getElementById("mis-docs-vacio");
  try {
    const { documentos } = await Api.get("/api/documentos/mios");
    if (documentos.length === 0) {
      tbody.innerHTML = "";
      vacio.style.display = "block";
      return;
    }
    vacio.style.display = "none";
    tbody.innerHTML = documentos
      .map(
        (d) => `
      <tr>
        <td><a href="/documento.html?id=${d.id}">${escapeHTML(d.titulo)}</a>
          ${d.estado === "devuelto" && d.observacion_curaduria ? `<div class="observacion">Observación: ${escapeHTML(d.observacion_curaduria)}</div>` : ""}</td>
        <td><span class="badge-estado estado-${d.estado}">${ETIQUETAS_ESTADO[d.estado] || d.estado}</span></td>
        <td>${d.total_consultas}</td>
        <td>
          <a class="btn btn-secundario" style="padding:5px 10px;font-size:0.78rem;" href="/panel.html?editar=${d.id}">${d.estado === "devuelto" ? "Corregir" : "Editar"}</a>
          <button class="btn btn-peligro" style="padding:5px 10px;font-size:0.78rem;" data-eliminar="${d.id}">Eliminar</button>
        </td>
      </tr>`
      )
      .join("");
    tbody.querySelectorAll("[data-eliminar]").forEach((b) =>
      b.addEventListener("click", () => eliminarDocumento(b.dataset.eliminar))
    );
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="4">Error al cargar: ${escapeHTML(e.message)}</td></tr>`;
  }
}

async function eliminarDocumento(id) {
  if (!confirm("¿Eliminar este recurso? Esta acción no se puede deshacer.")) return;
  try {
    await Api.delete(`/api/documentos/${id}`);
    cargarMisDocumentos();
  } catch (e) {
    alert(`No fue posible eliminar: ${e.message}`);
  }
}

(async function iniciar() {
  await cargarCategoriasSelect();
  if (idEdicion) await activarModoEdicion(idEdicion);
  actualizarCamposFuente();
  cargarMisDocumentos();
})();
