// public/js/admin.js
// -----------------------------------------------------------------------------
// Panel de administración: tablero de indicadores y reportes (RF-09), gestión de
// categorías y gestión de usuarios (rol administrador únicamente).
// El tablero se construye enteramente con SVG generado en el cliente,
// sin librerías de gráficos externas (coherente con el resto del proyecto).
// -----------------------------------------------------------------------------

if (!Sesion.estaAutenticado() || !Sesion.tieneRol("administrador")) {
  window.location.href = "/login.html";
}

const ETIQUETAS_ACCION = { ver: "👁 Visualización", descargar: "⬇ Descarga" };

function tarjetaKPI(valor, etiqueta, delta) {
  const deltaHTML =
    delta !== undefined
      ? `<div style="font-size:0.74rem; color:${delta > 0 ? "#2e7d32" : "#90a4ae"}; margin-top:2px;">${delta > 0 ? "+" + delta : "0"} en los últimos 7 días</div>`
      : "";
  return `<div class="tarjeta-indicador"><div class="valor">${valor}</div><div class="etiqueta">${etiqueta}</div>${deltaHTML}</div>`;
}

// ---------------------------------------------------------------------------
// Gráfico de línea (SVG) — consultas de los últimos 14 días.
// Se completan los días sin registros con valor 0 para que la tendencia
// se vea continua.
// ---------------------------------------------------------------------------
function construirSerieDias(consultasPorDia) {
  const mapa = new Map(consultasPorDia.map((f) => [f.dia, f.total]));
  const dias = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    dias.push({ dia: iso, total: mapa.get(iso) || 0 });
  }
  return dias;
}

function renderGraficoTendencia(consultasPorDia) {
  const cont = document.getElementById("grafico-tendencia");
  const serie = construirSerieDias(consultasPorDia);
  const totalPeriodo = serie.reduce((a, b) => a + b.total, 0);

  if (totalPeriodo === 0) {
    cont.innerHTML = `<p class="vacio">Aún no hay consultas registradas en los últimos 14 días.</p>`;
    return;
  }

  const W = 560, H = 170, padL = 28, padB = 22, padT = 10, padR = 10;
  const max = Math.max(1, ...serie.map((d) => d.total));
  const stepX = (W - padL - padR) / (serie.length - 1);
  const escalaY = (v) => H - padB - (v / max) * (H - padB - padT);

  const puntos = serie.map((d, i) => [padL + i * stepX, escalaY(d.total)]);
  const lineaPath = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const areaPath =
    lineaPath +
    ` L${puntos[puntos.length - 1][0].toFixed(1)},${H - padB} L${puntos[0][0].toFixed(1)},${H - padB} Z`;

  const circulos = puntos
    .map(
      (p, i) =>
        `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="#2e7d32">
          <title>${serie[i].dia}: ${serie[i].total} consulta(s)</title>
        </circle>`
    )
    .join("");

  const etiquetasX = serie
    .map((d, i) => {
      if (i % 3 !== 0 && i !== serie.length - 1) return "";
      const [, mes, dia] = d.dia.split("-");
      return `<text x="${(padL + i * stepX).toFixed(1)}" y="${H - 4}" font-size="8.5" fill="#78909c" text-anchor="middle">${dia}/${mes}</text>`;
    })
    .join("");

  cont.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto;">
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#eceff1" stroke-width="1" />
      <path d="${areaPath}" fill="#2e7d32" opacity="0.10" stroke="none" />
      <path d="${lineaPath}" fill="none" stroke="#2e7d32" stroke-width="2.2" />
      ${circulos}
      ${etiquetasX}
    </svg>
    <p style="font-size:0.78rem; color:var(--gris-700); margin:6px 0 0;">Total del periodo: <strong>${totalPeriodo}</strong> consulta(s).</p>
  `;
}

// ---------------------------------------------------------------------------
// Gráfico de anillo (SVG) — documentos por tipo de recurso.
// ---------------------------------------------------------------------------
function renderGraficoTipos(documentosPorTipo) {
  const cont = document.getElementById("grafico-tipos");
  const total = documentosPorTipo.reduce((a, b) => a + b.total, 0);
  if (total === 0) {
    cont.innerHTML = `<p class="vacio">Aún no hay documentos publicados.</p>`;
    return;
  }
  const COLORES = ["#2e7d32", "#1565c0", "#f9a825", "#6a1b9a", "#c62828", "#00838f", "#78909c"];
  const R = 46, CX = 60, CY = 60, GROSOR = 20;
  const circunferencia = 2 * Math.PI * R;
  let acumulado = 0;

  const segmentos = documentosPorTipo
    .map((t, i) => {
      const fraccion = t.total / total;
      const largo = fraccion * circunferencia;
      const dasharray = `${largo.toFixed(2)} ${(circunferencia - largo).toFixed(2)}`;
      const dashoffset = (-acumulado).toFixed(2);
      acumulado += largo;
      return `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${COLORES[i % COLORES.length]}"
        stroke-width="${GROSOR}" stroke-dasharray="${dasharray}" stroke-dashoffset="${dashoffset}">
        <title>${ETIQUETAS_TIPO[t.tipo] || t.tipo}: ${t.total}</title>
      </circle>`;
    })
    .join("");

  const leyenda = documentosPorTipo
    .map(
      (t, i) => `
    <div style="display:flex; align-items:center; gap:6px; font-size:0.78rem; margin-bottom:4px;">
      <span style="width:10px; height:10px; border-radius:2px; background:${COLORES[i % COLORES.length]}; display:inline-block;"></span>
      <span>${ETIQUETAS_TIPO[t.tipo] || t.tipo}</span>
      <span style="color:var(--gris-400); margin-left:auto;">${t.total}</span>
    </div>`
    )
    .join("");

  cont.innerHTML = `
    <div style="display:flex; gap:18px; align-items:center; flex-wrap:wrap;">
      <svg viewBox="0 0 120 120" style="width:130px; height:130px; flex-shrink:0; transform:rotate(-90deg);">
        ${segmentos}
      </svg>
      <div style="flex:1; min-width:150px;">${leyenda}</div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Usuarios por rol — barras simples.
// ---------------------------------------------------------------------------
const ETIQUETAS_ROL_DASH = { administrador: "Administradores", docente: "Docentes", visitante: "Visitantes / estudiantes" };

function renderGraficoRoles(usuariosPorRol) {
  const cont = document.getElementById("grafico-roles");
  const total = usuariosPorRol.reduce((a, b) => a + b.total, 0);
  if (total === 0) {
    cont.innerHTML = `<p class="vacio">No hay usuarios registrados.</p>`;
    return;
  }
  const max = Math.max(1, ...usuariosPorRol.map((r) => r.total));
  cont.innerHTML = usuariosPorRol
    .map(
      (r) => `
    <div class="barra-horizontal">
      <div class="fila"><span>${ETIQUETAS_ROL_DASH[r.rol] || r.rol}</span><span>${r.total}</span></div>
      <div class="pista"><div class="relleno" style="width:${(r.total / max) * 100}%"></div></div>
    </div>`
    )
    .join("");
}

function renderBarrasGrado(idContenedor, filas, textoVacio) {
  const cont = document.getElementById(idContenedor);
  if (!filas || filas.length === 0) {
    cont.innerHTML = `<p class="vacio">${textoVacio}</p>`;
    return;
  }
  const max = Math.max(1, ...filas.map((f) => f.total));
  cont.innerHTML = filas
    .map(
      (f) => `
    <div class="barra-horizontal">
      <div class="fila"><span>Grado ${escapeHTML(f.grado)}.º</span><span>${f.total}</span></div>
      <div class="pista"><div class="relleno" style="width:${(f.total / max) * 100}%"></div></div>
    </div>`
    )
    .join("");
}

function renderCuraduria(c) {
  document.getElementById("resumen-curaduria").innerHTML = `
    <div class="barra-horizontal"><div class="fila"><span>Publicados</span><span>${c.publicados}</span></div></div>
    <div class="barra-horizontal"><div class="fila"><span>En revisión</span><span>${c.en_revision}</span></div></div>
    <div class="barra-horizontal"><div class="fila"><span>Devueltos a su autor</span><span>${c.devueltos}</span></div></div>
    <div class="barra-horizontal"><div class="fila"><span>Archivados</span><span>${c.archivados}</span></div></div>
    <p style="margin:8px 0 0; font-size:0.84rem;"><a href="/curaduria.html">Ir a la cola de revisión →</a></p>`;
}

function renderAprendizaje(a) {
  document.getElementById("resumen-aprendizaje").innerHTML = a && a.partidas
    ? `<div class="barra-horizontal"><div class="fila"><span>Partidas jugadas</span><span>${a.partidas}</span></div></div>
       <div class="barra-horizontal"><div class="fila"><span>Aciertos promedio</span><span>${a.promedio_pct}%</span></div></div>`
    : `<p class="vacio">Aún no hay partidas registradas.</p>`;
}

function tiempoRelativo(fechaISO) {
  const fecha = new Date(fechaISO.replace(" ", "T") + "Z");
  const diffMs = Date.now() - fecha.getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "hace instantes";
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `hace ${dias} d`;
}

function renderActividadReciente(actividad) {
  const tbody = document.querySelector("#tabla-actividad tbody");
  const vacio = document.getElementById("actividad-vacio");
  if (!actividad || actividad.length === 0) {
    tbody.innerHTML = "";
    vacio.style.display = "block";
    return;
  }
  vacio.style.display = "none";
  tbody.innerHTML = actividad
    .map(
      (a) => `
    <tr>
      <td><a href="/documento.html?id=${a.documento_id}">${escapeHTML(a.documento_titulo)}</a></td>
      <td>${ETIQUETAS_ACCION[a.tipo] || a.tipo}</td>
      <td>${escapeHTML(a.usuario_nombre || "Anónimo")}</td>
      <td title="${escapeHTML(a.fecha)}">${tiempoRelativo(a.fecha)}</td>
    </tr>`
    )
    .join("");
}

async function cargarTablero() {
  try {
    const s = await Api.get("/api/stats");

    document.getElementById("fecha-actualizacion").textContent =
      "Actualizado: " + new Date().toLocaleString("es-CO", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });

    document.getElementById("grid-indicadores").innerHTML =
      tarjetaKPI(s.totalDocumentos, "Documentos publicados", s.ultimaSemana?.documentos) +
      tarjetaKPI(s.totalUsuarios, "Usuarios registrados", s.ultimaSemana?.usuarios) +
      tarjetaKPI(s.totalConsultas, "Consultas totales", s.ultimaSemana?.consultas) +
      tarjetaKPI(s.totalDescargas, "Descargas totales") +
      tarjetaKPI(s.curaduria.en_revision, "Recursos en revisión");

    const maxCat = Math.max(1, ...s.categoriasMasConsultadas.map((c) => c.total_consultas));
    document.getElementById("barras-categorias").innerHTML =
      s.categoriasMasConsultadas
        .map(
          (c) => `
        <div class="barra-horizontal">
          <div class="fila"><span>${escapeHTML(c.nombre)}</span><span>${c.total_consultas}</span></div>
          <div class="pista"><div class="relleno" style="width:${(c.total_consultas / maxCat) * 100}%"></div></div>
        </div>`
        )
        .join("") || `<p class="vacio">Aún no hay consultas registradas.</p>`;

    const maxDoc = Math.max(1, ...s.documentosMasConsultados.map((d) => d.total_consultas));
    document.getElementById("barras-documentos").innerHTML =
      s.documentosMasConsultados
        .map(
          (d) => `
        <div class="barra-horizontal">
          <div class="fila"><span>${escapeHTML(d.titulo)}</span><span>${d.total_consultas}</span></div>
          <div class="pista"><div class="relleno" style="width:${(d.total_consultas / maxDoc) * 100}%"></div></div>
        </div>`
        )
        .join("") || `<p class="vacio">Aún no hay documentos publicados.</p>`;

    renderBarrasGrado("grafico-grados", s.usuariosPorGrado, "Aún no hay estudiantes con grado registrado.");
    renderBarrasGrado("grafico-consultas-grado", s.consultasPorGrado, "Aún no hay consultas de estudiantes con grado.");
    renderCuraduria(s.curaduria);
    renderAprendizaje(s.aprendizaje);
    renderGraficoTendencia(s.consultasPorDia);
    renderGraficoTipos(s.documentosPorTipo);
    renderGraficoRoles(s.usuariosPorRol || []);
    renderActividadReciente(s.actividadReciente || []);
  } catch (e) {
    console.error(e);
  }
}

async function cargarCategoriasAdmin() {
  const { categorias } = await Api.get("/api/categorias");
  document.querySelector("#tabla-categorias tbody").innerHTML = categorias
    .map(
      (c) => `
    <tr>
      <td>${escapeHTML(c.nombre)}</td>
      <td>${c.total_documentos}</td>
      <td>
        <button class="btn btn-peligro" style="padding:5px 10px;font-size:0.78rem;" onclick="eliminarCategoria(${c.id})" ${c.total_documentos > 0 ? "disabled title='Tiene documentos asociados'" : ""}>Eliminar</button>
      </td>
    </tr>`
    )
    .join("");
}

async function eliminarCategoria(id) {
  if (!confirm("¿Eliminar esta categoría?")) return;
  try {
    await Api.delete(`/api/categorias/${id}`);
    cargarCategoriasAdmin();
  } catch (e) {
    alert(e.message);
  }
}

document.getElementById("form-categoria").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nombre = document.getElementById("cat-nombre").value.trim();
  const descripcion = document.getElementById("cat-descripcion").value.trim();
  try {
    await Api.post("/api/categorias", { nombre, descripcion });
    document.getElementById("mensaje-categoria").innerHTML =
      `<div class="mensaje mensaje-exito">Categoría creada correctamente.</div>`;
    document.getElementById("form-categoria").reset();
    cargarCategoriasAdmin();
  } catch (e) {
    document.getElementById("mensaje-categoria").innerHTML =
      `<div class="mensaje mensaje-error">${escapeHTML(e.message)}</div>`;
  }
});

const ETIQUETAS_ROL = { administrador: "Administrador", docente: "Docente", visitante: "Visitante" };

async function cargarUsuarios() {
  const { usuarios } = await Api.get("/api/usuarios");
  const yo = Sesion.usuario();
  document.querySelector("#tabla-usuarios tbody").innerHTML = usuarios
    .map(
      (u) => `
    <tr>
      <td>${escapeHTML(u.nombre)}</td>
      <td>${escapeHTML(u.correo)}</td>
      <td>${escapeHTML(u.institucion || "—")}</td>
      <td>${u.grado ? escapeHTML(u.grado) + ".º" : "—"}</td>
      <td>
        <select data-id="${u.id}" class="select-rol" ${u.id === yo.id ? "disabled" : ""}>
          ${Object.entries(ETIQUETAS_ROL)
            .map(([valor, texto]) => `<option value="${valor}" ${valor === u.rol ? "selected" : ""}>${texto}</option>`)
            .join("")}
        </select>
      </td>
      <td>${u.documentos_publicados}</td>
      <td><span class="tag-rol ${u.activo ? "visitante" : "administrador"}">${u.activo ? "Activo" : "Inactivo"}</span></td>
      <td>
        <button class="btn btn-outline" style="padding:5px 10px;font-size:0.78rem;" data-id="${u.id}" data-activo="${u.activo}" class="btn-toggle" onclick="alternarActivo(${u.id}, ${u.activo ? "true" : "false"})" ${u.id === yo.id ? "disabled" : ""}>
          ${u.activo ? "Desactivar" : "Activar"}
        </button>
        <button class="btn btn-outline" style="padding:5px 10px;font-size:0.78rem;" data-clave="${u.id}" title="Genera una contraseña temporal para este usuario">Contraseña temporal</button>
      </td>
    </tr>`
    )
    .join("");

  document.querySelectorAll("[data-clave]").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Se generará una contraseña temporal y se cerrarán las sesiones de este usuario. ¿Continuar?")) return;
      try {
        const r = await Api.post(`/api/usuarios/${b.dataset.clave}/password-temporal`, {});
        document.getElementById("mensaje-usuarios").innerHTML =
          `<div class="mensaje mensaje-exito">Contraseña temporal de <strong>${escapeHTML(r.usuario)}</strong>: <code>${escapeHTML(r.password_temporal)}</code>. Entréguesela al usuario; deberá cambiarla desde su perfil.</div>`;
      } catch (e) {
        alert(e.message);
      }
    });
  });

  document.querySelectorAll(".select-rol").forEach((sel) => {
    sel.addEventListener("change", async () => {
      try {
        await Api.put(`/api/usuarios/${sel.dataset.id}`, { rol: sel.value });
        cargarUsuarios();
      } catch (e) {
        alert(e.message);
        cargarUsuarios();
      }
    });
  });
}

async function alternarActivo(id, activoActual) {
  try {
    await Api.put(`/api/usuarios/${id}`, { activo: !activoActual });
    cargarUsuarios();
  } catch (e) {
    alert(e.message);
  }
}

document.getElementById("btn-exportar").addEventListener("click", async () => {
  const cont = document.getElementById("mensaje-export");
  try {
    await descargarConSesion("/api/stats/exportar", `uso-repo-interactiva-${new Date().toISOString().slice(0, 10)}.csv`);
    cont.innerHTML = `<div class="mensaje mensaje-exito">Reporte descargado. No incluye nombres ni correos.</div>`;
  } catch (e) {
    cont.innerHTML = `<div class="mensaje mensaje-error">${escapeHTML(e.message)}</div>`;
  }
});

cargarTablero();
cargarCategoriasAdmin();
cargarUsuarios();
