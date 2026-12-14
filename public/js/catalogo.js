// public/js/catalogo.js
// -----------------------------------------------------------------------------
// Lógica del catálogo público: búsqueda por palabra clave, filtros por
// categoría, tipo, año y etiqueta, y paginación (RF-01, RF-02).
// -----------------------------------------------------------------------------

const estado = {
  q: "",
  categoria: "",
  tipo: "",
  anio: "",
  etiqueta: "",
  page: 1,
};

// Años y etiquetas disponibles (RF-02).
async function cargarFiltros() {
  try {
    const { anios, etiquetas } = await Api.get("/api/filtros");
    const selAnio = document.getElementById("filtro-anio");
    anios.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a;
      opt.textContent = a;
      selAnio.appendChild(opt);
    });
    const selEt = document.getElementById("filtro-etiqueta");
    etiquetas.forEach((e) => {
      const opt = document.createElement("option");
      opt.value = e.nombre;
      opt.textContent = `${e.nombre} (${e.total})`;
      selEt.appendChild(opt);
    });
    selAnio.value = estado.anio;
    selEt.value = estado.etiqueta;
  } catch (e) {
    console.error("No se pudieron cargar los filtros:", e);
  }
}

async function cargarCategorias() {
  try {
    const { categorias } = await Api.get("/api/categorias");

    const select = document.getElementById("filtro-categoria");
    categorias.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.nombre} (${c.total_documentos})`;
      select.appendChild(opt);
    });

    const chips = document.getElementById("categorias-rapidas");
    categorias.slice(0, 6).forEach((c) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = c.nombre;
      chip.dataset.id = c.id;
      chip.addEventListener("click", () => {
        estado.categoria = String(c.id);
        estado.page = 1;
        document.getElementById("filtro-categoria").value = String(c.id);
        document.querySelectorAll(".chip").forEach((el) => el.classList.remove("activo"));
        chip.classList.add("activo");
        cargarDocumentos();
      });
      chips.appendChild(chip);
    });
  } catch (e) {
    console.error("No se pudieron cargar las categorías:", e);
  }
}

function tarjetaDocumento(doc) {
  const div = document.createElement("article");
  div.className = "tarjeta-doc";
  div.innerHTML = `
    <span class="categoria-tag">${escapeHTML(doc.categoria_nombre)}</span>
    <h3><a href="/documento.html?id=${doc.id}">${escapeHTML(doc.titulo)}</a></h3>
    <p class="descripcion">${escapeHTML(doc.descripcion || "Sin descripción disponible.")}</p>
    <div class="meta">
      <span>${ETIQUETAS_TIPO[doc.tipo] || doc.tipo}${doc.anio ? " · " + doc.anio : ""}</span>
      <span>${doc.total_valoraciones ? estrellas(doc.valoracion_promedio) + " " + doc.valoracion_promedio : "Sin valoraciones"}</span>
    </div>
    ${(doc.etiquetas || []).length ? `<div class="etiquetas">${doc.etiquetas.map((t) => `<a class="etiqueta" href="/index.html?etiqueta=${encodeURIComponent(t)}">${escapeHTML(t)}</a>`).join("")}</div>` : ""}
    <div class="meta">
      <span>Por ${escapeHTML(doc.publicado_por)}</span>
      <span>👁 ${doc.total_consultas}</span>
    </div>
    <div class="acciones">
      <a class="btn btn-primario" href="/documento.html?id=${doc.id}">Ver recurso</a>
    </div>
  `;
  return div;
}

async function cargarDocumentos() {
  const grid = document.getElementById("grid-documentos");
  const cargaEl = document.getElementById("estado-carga");
  const tituloResultados = document.getElementById("titulo-resultados");
  grid.innerHTML = "";
  cargaEl.style.display = "block";
  cargaEl.textContent = "Cargando catálogo...";

  const params = new URLSearchParams();
  if (estado.q) params.set("q", estado.q);
  if (estado.categoria) params.set("categoria", estado.categoria);
  if (estado.tipo) params.set("tipo", estado.tipo);
  if (estado.anio) params.set("anio", estado.anio);
  if (estado.etiqueta) params.set("etiqueta", estado.etiqueta);
  params.set("page", estado.page);
  params.set("size", 9);

  try {
    const { documentos, total, page, totalPaginas } = await Api.get(`/api/documentos?${params}`);

    tituloResultados.textContent = estado.q
      ? `Resultados para "${estado.q}" (${total})`
      : estado.etiqueta
      ? `Recursos con la etiqueta «${estado.etiqueta}» (${total})`
      : `Catálogo de recursos ambientales (${total})`;

    if (documentos.length === 0) {
      cargaEl.textContent = "No se encontraron recursos con los criterios seleccionados.";
      renderPaginacion(0, 1);
      return;
    }
    cargaEl.style.display = "none";
    documentos.forEach((doc) => grid.appendChild(tarjetaDocumento(doc)));
    renderPaginacion(totalPaginas, page);
  } catch (e) {
    cargaEl.textContent = `No fue posible cargar el catálogo: ${e.message}`;
  }
}

function renderPaginacion(totalPaginas, paginaActual) {
  const cont = document.getElementById("paginacion");
  cont.innerHTML = "";
  if (totalPaginas <= 1) return;

  const crearBoton = (texto, pagina, opciones = {}) => {
    const btn = document.createElement("button");
    btn.textContent = texto;
    if (opciones.activo) btn.classList.add("activo");
    if (opciones.deshabilitado) btn.disabled = true;
    btn.addEventListener("click", () => {
      estado.page = pagina;
      cargarDocumentos();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    return btn;
  };

  cont.appendChild(crearBoton("‹", Math.max(1, paginaActual - 1), { deshabilitado: paginaActual === 1 }));
  for (let p = 1; p <= totalPaginas; p++) {
    cont.appendChild(crearBoton(String(p), p, { activo: p === paginaActual }));
  }
  cont.appendChild(
    crearBoton("›", Math.min(totalPaginas, paginaActual + 1), { deshabilitado: paginaActual === totalPaginas })
  );
}

document.getElementById("form-buscar").addEventListener("submit", (e) => {
  e.preventDefault();
  estado.q = document.getElementById("input-buscar").value.trim();
  estado.page = 1;
  cargarDocumentos();
});

document.getElementById("filtro-tipo").addEventListener("change", (e) => {
  estado.tipo = e.target.value;
  estado.page = 1;
  cargarDocumentos();
});

document.getElementById("filtro-anio").addEventListener("change", (e) => {
  estado.anio = e.target.value;
  estado.page = 1;
  cargarDocumentos();
});

document.getElementById("filtro-etiqueta").addEventListener("change", (e) => {
  estado.etiqueta = e.target.value;
  estado.page = 1;
  cargarDocumentos();
});

document.getElementById("filtro-categoria").addEventListener("change", (e) => {
  estado.categoria = e.target.value;
  estado.page = 1;
  document.querySelectorAll(".chip").forEach((el) => el.classList.remove("activo"));
  cargarDocumentos();
});

document.getElementById("btn-limpiar-filtros").addEventListener("click", () => {
  estado.q = "";
  estado.categoria = "";
  estado.tipo = "";
  estado.anio = "";
  estado.etiqueta = "";
  estado.page = 1;
  document.getElementById("input-buscar").value = "";
  document.getElementById("filtro-tipo").value = "";
  document.getElementById("filtro-anio").value = "";
  document.getElementById("filtro-etiqueta").value = "";
  document.getElementById("filtro-categoria").value = "";
  document.querySelectorAll(".chip").forEach((el) => el.classList.remove("activo"));
  cargarDocumentos();
});

// Permite llegar al catálogo desde una etiqueta (?etiqueta=...) o una búsqueda (?q=...).
const paramsURL = new URLSearchParams(window.location.search);
estado.etiqueta = paramsURL.get("etiqueta") || "";
estado.q = paramsURL.get("q") || "";
document.getElementById("input-buscar").value = estado.q;

cargarCategorias();
cargarFiltros();
cargarDocumentos();
