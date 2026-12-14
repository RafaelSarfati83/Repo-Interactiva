// public/js/curaduria.js
// -----------------------------------------------------------------------------
// Cola de revisión del curador (RF-07): aprobar y publicar, o devolver con una
// observación obligatoria.
// -----------------------------------------------------------------------------

if (!Sesion.estaAutenticado() || !Sesion.tieneRol("docente", "administrador")) {
  window.location.href = "/login.html";
}

const contCola = document.getElementById("cola");
const contMensaje = document.getElementById("mensaje");

function mostrar(texto, tipo = "error") {
  contMensaje.innerHTML = `<div class="mensaje mensaje-${tipo}">${escapeHTML(texto)}</div>`;
}

function tarjetaPendiente(p) {
  const autor = p.rol_autor === "visitante"
    ? `Estudiante${p.grado_autor ? " de " + p.grado_autor + ".º" : ""}`
    : p.rol_autor === "docente" ? "Docente" : "Administrador";
  const fuente = p.url_externo
    ? `<a href="${escapeHTML(p.url_externo)}" target="_blank" rel="noopener noreferrer">Ver video ↗</a>`
    : `${escapeHTML(p.archivo_nombre || "")} (${formatearTamano(p.archivo_tamano)})`;
  return `
    <article class="tarjeta-panel tarjeta-revision" data-id="${p.id}">
      <div class="flex-entre">
        <span class="categoria-tag">${escapeHTML(p.categoria_nombre)}</span>
        <span class="msg-inline">Propuesto por <strong>${escapeHTML(p.propuesto_por)}</strong> · ${autor} · ${formatearFecha(p.fecha_actualizacion)}</span>
      </div>
      <h3><a href="/documento.html?id=${p.id}" target="_blank">${escapeHTML(p.titulo)}</a></h3>
      <div class="meta-detalle">
        <span>📄 ${ETIQUETAS_TIPO[p.tipo] || p.tipo}</span>
        <span>✍️ ${escapeHTML(p.autor || "Autor no especificado")}</span>
        ${p.anio ? `<span>🗓 ${p.anio}</span>` : ""}
        <span>📎 ${fuente}</span>
      </div>
      <p>${escapeHTML(p.descripcion || "Sin descripción.")}</p>
      ${p.etiquetas.length ? `<div class="etiquetas">${p.etiquetas.map((t) => `<span class="etiqueta">${escapeHTML(t)}</span>`).join("")}</div>` : ""}
      ${p.observacion_curaduria ? `<div class="observacion">Observación anterior: ${escapeHTML(p.observacion_curaduria)}</div>` : ""}
      <div class="campo" style="margin-top:12px;">
        <label for="obs-${p.id}">Observación para el autor (obligatoria al devolver)</label>
        <textarea id="obs-${p.id}" maxlength="600" placeholder="Ej. Agregue la fuente de los datos y corrija el año."></textarea>
      </div>
      <div class="flex">
        <button class="btn btn-primario" data-aprobar="${p.id}">Aprobar y publicar</button>
        <button class="btn btn-peligro" data-devolver="${p.id}">Devolver con observación</button>
      </div>
    </article>`;
}

async function cargarCola() {
  try {
    const { pendientes } = await Api.get("/api/curaduria");
    document.getElementById("contador-cola").textContent = `${pendientes.length} pendiente(s)`;
    if (pendientes.length === 0) {
      contCola.innerHTML = `<p class="vacio">No hay recursos pendientes de revisión.</p>`;
      return;
    }
    contCola.innerHTML = pendientes.map(tarjetaPendiente).join("");
    contCola.querySelectorAll("[data-aprobar]").forEach((b) =>
      b.addEventListener("click", () => decidir(b.dataset.aprobar, "aprobar"))
    );
    contCola.querySelectorAll("[data-devolver]").forEach((b) =>
      b.addEventListener("click", () => decidir(b.dataset.devolver, "devolver"))
    );
  } catch (e) {
    contCola.innerHTML = `<p class="vacio">No fue posible cargar la cola: ${escapeHTML(e.message)}</p>`;
  }
}

async function decidir(id, accion) {
  const observacion = document.getElementById(`obs-${id}`).value.trim();
  if (accion === "devolver" && observacion.length < 5) {
    mostrar("Escriba una observación (mínimo 5 caracteres) para devolver el recurso.");
    document.getElementById(`obs-${id}`).focus();
    return;
  }
  try {
    await Api.post(`/api/curaduria/${id}/${accion}`, accion === "devolver" ? { observacion } : {});
    mostrar(accion === "aprobar" ? "Recurso aprobado y publicado en el catálogo." : "Recurso devuelto al autor con su observación.", "exito");
    cargarCola();
  } catch (e) {
    mostrar(e.message);
  }
}

cargarCola();
