// pruebas/pruebas_funcionales.mjs
// -----------------------------------------------------------------------------
// Pruebas funcionales automatizadas de Repo Interactiva 2.0 (45 casos).
//
// Cada caso envía peticiones HTTP a la API y compara el código de respuesta y el
// contenido con el resultado esperado. Los casos están agrupados por requisito
// funcional (RF-01 a RF-11) y por el requisito de desempeño RNF-06.
//
// Uso:
//   1) npm run seed                 (base de datos de demostración recién creada)
//   2) PORT=3999 npm start          (en otra terminal; en Windows: set PORT=3999)
//   3) npm test
//
// Al terminar, las pruebas eliminan los recursos que crearon, por lo que se
// pueden repetir sin volver a sembrar la base.
// Variable opcional: BASE (por defecto http://localhost:3999).
// -----------------------------------------------------------------------------

const BASE = process.env.BASE || "http://localhost:3999";
const ejecucion = Date.now();

// --------------------------- utilidades HTTP ---------------------------------
async function http(metodo, ruta, { token, cuerpo, crudo } = {}) {
  const cab = { "Content-Type": "application/json" };
  if (token) cab.Authorization = `Bearer ${token}`;
  const r = await fetch(BASE + ruta, {
    method: metodo,
    headers: cab,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  if (crudo) return r;
  let json = null;
  try {
    json = await r.json();
  } catch (e) {
    /* sin cuerpo JSON */
  }
  return { status: r.status, json, data: json && json.data };
}
const get = (ruta, token) => http("GET", ruta, { token });
const post = (ruta, cuerpo, token) => http("POST", ruta, { cuerpo, token });
const put = (ruta, cuerpo, token) => http("PUT", ruta, { cuerpo, token });
const del = (ruta, token) => http("DELETE", ruta, { token });

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}
function igual(real, esperado, mensaje) {
  if (real !== esperado) throw new Error(`${mensaje}: se esperaba ${esperado} y se obtuvo ${real}`);
}

// --------------------------- registro de casos --------------------------------
const casos = [];
function caso(requisito, nombre, fn) {
  casos.push({ requisito, nombre, fn });
}

// --------------------------- estado compartido --------------------------------
const t = {}; // tokens y datos entre casos
const creados = []; // recursos creados por las pruebas (se eliminan al final)
const pdf = Buffer.from("Archivo de prueba de Repo Interactiva.\n").toString("base64");
const nuevoRecurso = (extra = {}) => ({
  titulo: "Recurso de prueba funcional",
  autor: "Pruebas automatizadas",
  descripcion: "Creado por el script de pruebas.",
  tipo: "guia",
  id_categoria: 1,
  anio: 2026,
  etiquetas: "prueba, automatizada",
  archivo_nombre: "prueba.txt",
  archivo_base64: pdf,
  ...extra,
});
async function ingresar(correo, password) {
  const r = await post("/api/auth/login", { correo, password });
  afirmar(r.status === 200, `login de ${correo} devolvió ${r.status}`);
  return r.data.token;
}

// =============================== RF-01 ========================================
caso("RF-01", "El catálogo responde sin sesión y lista los 12 recursos publicados", async () => {
  const r = await get("/api/documentos");
  igual(r.status, 200, "estado HTTP");
  igual(r.data.total, 12, "recursos publicados");
});

// =============================== RF-02 ========================================
caso("RF-02", "Búsqueda sin tildes: «cajica» encuentra 7 recursos", async () => {
  const r = await get("/api/documentos?q=cajica");
  igual(r.data.total, 7, "resultados");
});
caso("RF-02", "La búsqueda ignora mayúsculas y tildes: «CAJICÁ» da el mismo resultado", async () => {
  const r = await get("/api/documentos?q=" + encodeURIComponent("CAJICÁ"));
  igual(r.data.total, 7, "resultados");
});
caso("RF-02", "Búsqueda por etiqueta: «huerta escolar» encuentra el recurso de compostaje", async () => {
  const r = await get("/api/documentos?q=" + encodeURIComponent("huerta escolar"));
  igual(r.data.total, 1, "resultados");
  afirmar(/Compostaje/.test(r.data.documentos[0].titulo), "no es el recurso de compostaje");
});
caso("RF-02", "Filtro por categoría (Agua y cuencas hídricas)", async () => {
  const cats = (await get("/api/categorias")).data.categorias;
  const agua = cats.find((c) => c.nombre.startsWith("Agua"));
  const r = await get(`/api/documentos?categoria=${agua.id}`);
  igual(r.data.total, 2, "resultados");
  afirmar(r.data.documentos.every((d) => d.categoria_id === agua.id), "hay recursos de otra categoría");
});
caso("RF-02", "Filtro por tipo (normativa)", async () => {
  const r = await get("/api/documentos?tipo=normativa");
  igual(r.data.total, 2, "resultados");
});
caso("RF-02", "Filtro por año (2025)", async () => {
  const r = await get("/api/documentos?anio=2025");
  igual(r.data.total, 4, "resultados");
  afirmar(r.data.documentos.every((d) => d.anio === 2025), "hay recursos de otro año");
});
caso("RF-02", "Filtro por etiqueta (prae)", async () => {
  const r = await get("/api/documentos?etiqueta=prae");
  igual(r.data.total, 2, "resultados");
});

// =============================== RF-03 ========================================
caso("RF-03", "La ficha de un recurso responde con sus metadatos y etiquetas", async () => {
  const lista = (await get("/api/documentos?q=compostaje")).data.documentos;
  t.idCompostaje = lista[0].id;
  const r = await get(`/api/documentos/${t.idCompostaje}`);
  igual(r.status, 200, "estado HTTP");
  afirmar(r.data.documento.etiquetas.includes("compostaje"), "falta la etiqueta «compostaje»");
  afirmar(r.data.documento.anio === 2025, "falta el año");
});
caso("RF-03", "El archivo del recurso se descarga completo", async () => {
  const meta = (await get(`/api/documentos/${t.idCompostaje}`)).data.documento;
  const r = await http("GET", `/api/documentos/${t.idCompostaje}/descargar`, { crudo: true });
  igual(r.status, 200, "estado HTTP");
  const bytes = Buffer.from(await r.arrayBuffer()).length;
  igual(bytes, meta.archivo_tamano, "bytes descargados");
  afirmar(/attachment/.test(r.headers.get("content-disposition") || ""), "falta Content-Disposition");
});

// =============================== RF-04 ========================================
caso("RF-04", "Registro de un estudiante con su grado", async () => {
  t.correoNuevo = `prueba${ejecucion}@ejemplo.co`;
  const r = await post("/api/auth/registro", {
    nombre: "Estudiante de Prueba", correo: t.correoNuevo, password: "ClaveSegura#1",
    institucion: "I.E. de Prueba", grado: "10", autoriza_datos: true,
  });
  igual(r.status, 201, "estado HTTP");
  igual(r.data.usuario.grado, "10", "grado guardado");
  igual(r.data.usuario.rol, "visitante", "rol");
  t.idNuevo = r.data.usuario.id;
  t.tokNuevo = r.data.token;
});
caso("RF-04", "Inicio de sesión de los tres perfiles", async () => {
  t.admin = await ingresar("admin@repo-interactiva.co", "Admin#2026");
  t.docente = await ingresar("docente@repo-interactiva.co", "Docente#2026");
  t.est = await ingresar("estudiante@repo-interactiva.co", "Visitante#2026");
  const yo = await get("/api/auth/me", t.docente);
  igual(yo.data.usuario.rol, "docente", "rol del docente");
});
caso("RF-04", "Se rechaza una contraseña errada", async () => {
  const r = await post("/api/auth/login", { correo: "admin@repo-interactiva.co", password: "incorrecta" });
  igual(r.status, 401, "estado HTTP");
});
caso("RF-04", "El registro público no permite autoasignarse el rol docente", async () => {
  const r = await post("/api/auth/registro", {
    nombre: "Intento Docente", correo: `docente${ejecucion}@ejemplo.co`, password: "ClaveSegura#1", rol: "docente", autoriza_datos: true,
  });
  afirmar(r.status === 201 || r.status === 400 || r.status === 403, `estado inesperado ${r.status}`);
  if (r.status === 201) igual(r.data.usuario.rol, "visitante", "rol asignado");
});
caso("RF-04", "El registro público no permite autoasignarse el rol administrador", async () => {
  const r = await post("/api/auth/registro", {
    nombre: "Intento Admin", correo: `adminx${ejecucion}@ejemplo.co`, password: "ClaveSegura#1", rol: "administrador", autoriza_datos: true,
  });
  afirmar(r.status === 201 || r.status === 400 || r.status === 403, `estado inesperado ${r.status}`);
  if (r.status === 201) igual(r.data.usuario.rol, "visitante", "rol asignado");
});

// =============================== RF-05 ========================================
caso("RF-05", "Un estudiante propone un recurso: queda en revisión y no es público", async () => {
  const r = await post("/api/documentos", nuevoRecurso({ titulo: "Propuesta de estudiante (prueba)" }), t.est);
  igual(r.status, 201, "estado HTTP");
  igual(r.data.documento.estado, "revision", "estado del recurso");
  t.idEst = r.data.documento.id;
  creados.push(t.idEst);
  igual((await get("/api/documentos")).data.total, 12, "recursos públicos");
  igual((await get(`/api/documentos/${t.idEst}`)).status, 404, "visibilidad pública de la propuesta");
});
caso("RF-05", "Un docente propone un recurso: queda en revisión y no es público", async () => {
  const r = await post("/api/documentos", nuevoRecurso({ titulo: "Propuesta de docente (prueba)" }), t.docente);
  igual(r.status, 201, "estado HTTP");
  igual(r.data.documento.estado, "revision", "estado del recurso");
  t.idDoc = r.data.documento.id;
  creados.push(t.idDoc);
  igual((await get("/api/documentos")).data.total, 12, "recursos públicos");
});
caso("RF-05", "El administrador publica directamente, sin revisión", async () => {
  const r = await post("/api/documentos", nuevoRecurso({ titulo: "Publicado por el administrador (prueba)" }), t.admin);
  igual(r.status, 201, "estado HTTP");
  igual(r.data.documento.estado, "publicado", "estado del recurso");
  t.idAdmin = r.data.documento.id;
  creados.push(t.idAdmin);
  igual((await get("/api/documentos")).data.total, 13, "recursos públicos");
});
caso("RF-05", "Se acepta un enlace de YouTube", async () => {
  const r = await post("/api/documentos", {
    titulo: "Video de prueba en YouTube", tipo: "video", id_categoria: 1,
    url_externo: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  }, t.admin);
  igual(r.status, 201, "estado HTTP");
  creados.push(r.data.documento.id);
  const ficha = await get(`/api/documentos/${r.data.documento.id}`);
  afirmar(/youtube-nocookie\.com\/embed\/aqz-KE-bpKQ/.test(ficha.data.documento.video_embed || ""), "falta la dirección de incrustación");
});
caso("RF-05", "Se rechaza un enlace de un dominio externo", async () => {
  const r = await post("/api/documentos", {
    titulo: "Video de un sitio no permitido", tipo: "video", id_categoria: 1,
    url_externo: "https://sitio-externo.example.com/video/123456",
  }, t.admin);
  igual(r.status, 400, "estado HTTP");
});
caso("RF-05", "El autor edita y elimina su propia propuesta", async () => {
  const e = await put(`/api/documentos/${t.idDoc}`, { descripcion: "Descripción corregida por su autor." }, t.docente);
  igual(e.status, 200, "edición");
  const ajeno = await del(`/api/documentos/${t.idDoc}`, t.est);
  igual(ajeno.status, 403, "eliminación por otro usuario");
  const d = await del(`/api/documentos/${t.idDoc}`, t.docente);
  igual(d.status, 200, "eliminación por su autor");
  creados.splice(creados.indexOf(t.idDoc), 1);
});

// =============================== RF-06 ========================================
caso("RF-06", "Un usuario con sesión puede comentar un recurso publicado", async () => {
  const r = await post(`/api/documentos/${t.idAdmin}/comentarios`, { texto: "Comentario de prueba." }, t.est);
  igual(r.status, 201, "estado HTTP");
  t.idComentario = r.data.comentario.id;
  const ficha = await get(`/api/documentos/${t.idAdmin}`);
  igual(ficha.data.documento.comentarios.length, 1, "comentarios en la ficha");
});
caso("RF-06", "Sin sesión no se puede comentar ni valorar", async () => {
  const c = await post(`/api/documentos/${t.idAdmin}/comentarios`, { texto: "Anónimo" });
  igual(c.status, 401, "comentar sin sesión");
  const v = await put(`/api/documentos/${t.idAdmin}/valoracion`, { puntaje: 5 });
  igual(v.status, 401, "valorar sin sesión");
});
caso("RF-06", "Los comentarios ajenos están protegidos", async () => {
  const otro = await del(`/api/comentarios/${t.idComentario}`, t.docente);
  igual(otro.status, 403, "eliminación por otro usuario");
  const propio = await del(`/api/comentarios/${t.idComentario}`, t.est);
  igual(propio.status, 200, "eliminación por su autor");
});
caso("RF-06", "Cada usuario tiene una valoración por recurso y el promedio es correcto", async () => {
  await put(`/api/documentos/${t.idAdmin}/valoracion`, { puntaje: 5 }, t.est);
  await put(`/api/documentos/${t.idAdmin}/valoracion`, { puntaje: 3 }, t.docente);
  const r = await put(`/api/documentos/${t.idAdmin}/valoracion`, { puntaje: 4 }, t.est); // corrige la suya
  igual(r.status, 200, "estado HTTP");
  igual(r.data.valoracion.total, 2, "número de valoraciones");
  igual(r.data.valoracion.promedio, 3.5, "promedio");
  igual(r.data.valoracion.mia, 4, "valoración propia");
});
caso("RF-06", "Se rechazan valoraciones fuera de rango", async () => {
  for (const valor of [0, 6, 4.5, -1, "abc"]) {
    const r = await put(`/api/documentos/${t.idAdmin}/valoracion`, { puntaje: valor }, t.est);
    igual(r.status, 400, `valoración ${JSON.stringify(valor)}`);
  }
});

// =============================== RF-07 ========================================
caso("RF-07", "La cola de revisión muestra al docente la propuesta del estudiante", async () => {
  const r = await get("/api/curaduria", t.docente);
  igual(r.status, 200, "estado HTTP");
  afirmar(r.data.pendientes.some((p) => p.id === t.idEst), "la propuesta no aparece en la cola");
  afirmar(r.data.pendientes.some((p) => /estudiante|encuesta/i.test(p.propuesto_por + p.titulo)), "falta la propuesta de demostración");
});
caso("RF-07", "Un curador no puede aprobar su propia propuesta", async () => {
  const mia = await post("/api/documentos", nuevoRecurso({ titulo: "Otra propuesta de docente (prueba)" }), t.docente);
  creados.push(mia.data.documento.id);
  const r = await post(`/api/curaduria/${mia.data.documento.id}/aprobar`, {}, t.docente);
  igual(r.status, 403, "autoaprobación");
  const cola = await get("/api/curaduria", t.docente);
  afirmar(!cola.data.pendientes.some((p) => p.id === mia.data.documento.id), "su propuesta aparece en su cola");
});
caso("RF-07", "Un usuario sin rol de curador no puede revisar", async () => {
  igual((await get("/api/curaduria", t.est)).status, 403, "cola");
  igual((await post(`/api/curaduria/${t.idEst}/aprobar`, {}, t.est)).status, 403, "aprobar");
  igual((await get("/api/curaduria")).status, 401, "sin sesión");
});
caso("RF-07", "Devolver un recurso exige una observación", async () => {
  const r = await post(`/api/curaduria/${t.idEst}/devolver`, { observacion: "" }, t.docente);
  igual(r.status, 400, "estado HTTP");
});
caso("RF-07", "El curador devuelve el recurso con su observación", async () => {
  const r = await post(`/api/curaduria/${t.idEst}/devolver`, { observacion: "Agregue la fuente de los datos." }, t.docente);
  igual(r.status, 200, "estado HTTP");
  igual(r.data.documento.estado, "devuelto", "estado del recurso");
  const mios = await get("/api/documentos/mios", t.est);
  const m = mios.data.documentos.find((d) => d.id === t.idEst);
  igual(m.observacion_curaduria, "Agregue la fuente de los datos.", "observación visible para el autor");
});
caso("RF-07", "Al corregirlo, el recurso devuelto vuelve a revisión", async () => {
  const r = await put(`/api/documentos/${t.idEst}`, { autor: "Estudiante de prueba, con fuente citada" }, t.est);
  igual(r.status, 200, "estado HTTP");
  igual(r.data.documento.estado, "revision", "estado del recurso");
});
caso("RF-07", "Al aprobarlo, el recurso se publica en el catálogo", async () => {
  const r = await post(`/api/curaduria/${t.idEst}/aprobar`, {}, t.docente);
  igual(r.status, 200, "estado HTTP");
  igual(r.data.documento.estado, "publicado", "estado del recurso");
  const ficha = await get(`/api/documentos/${t.idEst}`);
  igual(ficha.status, 200, "ficha pública");
});

// =============================== RF-08 ========================================
caso("RF-08", "El administrador lista los usuarios con su grado", async () => {
  const r = await get("/api/usuarios", t.admin);
  igual(r.status, 200, "estado HTTP");
  const demo = r.data.usuarios.find((u) => u.correo === "estudiante@repo-interactiva.co");
  igual(demo.grado, "11", "grado del estudiante de demostración");
});
caso("RF-08", "El administrador asigna el rol docente", async () => {
  const r = await put(`/api/usuarios/${t.idNuevo}`, { rol: "docente" }, t.admin);
  igual(r.status, 200, "estado HTTP");
  igual(r.data.usuario.rol, "docente", "rol asignado");
  const vuelta = await put(`/api/usuarios/${t.idNuevo}`, { rol: "visitante" }, t.admin);
  igual(vuelta.status, 200, "restablecer rol");
});
caso("RF-08", "El administrador crea una categoría", async () => {
  const r = await post("/api/categorias", { nombre: `Categoría de prueba ${ejecucion}`, descripcion: "Creada por las pruebas." }, t.admin);
  igual(r.status, 201, "estado HTTP");
  const d = await del(`/api/categorias/${r.data.id}`, t.admin);
  igual(d.status, 200, "limpieza");
});
caso("RF-08", "El docente no puede crear categorías ni cambiar roles", async () => {
  igual((await post("/api/categorias", { nombre: "No permitida" }, t.docente)).status, 403, "crear categoría");
  igual((await put(`/api/usuarios/${t.idNuevo}`, { rol: "docente" }, t.docente)).status, 403, "cambiar rol");
  igual((await get("/api/usuarios", t.docente)).status, 403, "listar usuarios");
});

// =============================== RF-09 ========================================
caso("RF-09", "El tablero del administrador incluye datos por grado y de curaduría", async () => {
  const r = await get("/api/stats", t.admin);
  igual(r.status, 200, "estado HTTP");
  afirmar(Array.isArray(r.data.usuariosPorGrado) && r.data.usuariosPorGrado.length > 0, "faltan datos por grado");
  afirmar(r.data.curaduria && "en_revision" in r.data.curaduria, "faltan datos de curaduría");
  afirmar(r.data.totalDocumentos >= 12, "total de recursos");
});
caso("RF-09", "El tablero solo es del administrador (sin sesión: 401; docente: 403)", async () => {
  igual((await get("/api/stats")).status, 401, "sin sesión");
  igual((await get("/api/stats", t.docente)).status, 403, "docente");
  igual((await get("/api/stats", t.est)).status, 403, "estudiante");
});
caso("RF-09", "La exportación CSV funciona y no incluye correos ni nombres", async () => {
  const r = await http("GET", "/api/stats/exportar", { token: t.admin, crudo: true });
  igual(r.status, 200, "estado HTTP");
  afirmar(/text\/csv/.test(r.headers.get("content-type")), "tipo de contenido");
  const texto = await r.text();
  afirmar(texto.split("\n").length > 10, "el reporte está vacío");
  afirmar(!/@/.test(texto), "el reporte contiene arrobas (correos)");
  afirmar(!/Estudiante Demo|Laura Ram|Administrador Repo/.test(texto), "el reporte contiene nombres");
  igual((await http("GET", "/api/stats/exportar", { token: t.docente, crudo: true })).status, 403, "docente");
});

// =============================== RF-10 ========================================
caso("RF-10", "Las preguntas del quiz no revelan la respuesta correcta", async () => {
  const r = await get("/api/juegos/preguntas?cantidad=5");
  igual(r.status, 200, "estado HTTP");
  const p = r.data.preguntas;
  afirmar(p.length === 5, "cantidad de preguntas");
  afirmar(p.every((x) => !("respuesta_correcta" in x) && !("explicacion" in x)), "se expone la respuesta");
  t.preguntas = p;
});
caso("RF-10", "La corrección de las respuestas se hace en el servidor", async () => {
  const p = t.preguntas[0];
  const letras = ["a", "b", "c", "d"];
  const primera = await post("/api/juegos/validar", { respuestas: [{ id_pregunta: p.id, respuesta: "a" }] });
  igual(primera.status, 200, "estado HTTP");
  const correcta = primera.data.detalle[0].respuesta_correcta;
  afirmar(letras.includes(correcta), "letra correcta inválida");
  const segunda = await post("/api/juegos/validar", { respuestas: [{ id_pregunta: p.id, respuesta: correcta }] });
  igual(segunda.data.puntaje, 1, "puntaje con la respuesta correcta");
});
caso("RF-10", "El resultado de una partida queda registrado en el ranking", async () => {
  const r = await post("/api/juegos/resultados", { juego: "quiz", puntaje: 4, puntaje_maximo: 5, duracion_seg: 60 }, t.est);
  igual(r.status, 201, "estado HTTP");
  const rk = await get("/api/juegos/ranking");
  afirmar(rk.data.ranking.length > 0, "el ranking está vacío");
  afirmar(rk.data.ranking.every((x) => /^\S+( \S\.)?$/.test(x.nombre)), "el ranking expone apellidos completos");
  const malo = await post("/api/juegos/resultados", { juego: "quiz", puntaje: 9, puntaje_maximo: 5 }, t.est);
  igual(malo.status, 400, "puntaje inválido");
});

// =============================== RF-11 ========================================
caso("RF-11", "El usuario edita su perfil con su grado y cambia su contraseña", async () => {
  const p = await put("/api/auth/perfil", { nombre: "Estudiante de Prueba Editado", institucion: "I.E. Nueva", grado: "11" }, t.tokNuevo);
  igual(p.status, 200, "perfil");
  igual(p.data.usuario.grado, "11", "grado actualizado");
  const mala = await put("/api/auth/cambiar-password", { password_actual: "equivocada", password_nueva: "OtraClave#2" }, t.tokNuevo);
  igual(mala.status, 400, "contraseña actual errada");
  const c = await put("/api/auth/cambiar-password", { password_actual: "ClaveSegura#1", password_nueva: "OtraClave#2" }, t.tokNuevo);
  igual(c.status, 200, "cambio de contraseña");
  await ingresar(t.correoNuevo, "OtraClave#2");
  igual((await post("/api/auth/login", { correo: t.correoNuevo, password: "ClaveSegura#1" })).status, 401, "contraseña anterior");
});

// =============================== RNF-06 =======================================
caso("RNF-06", "30 búsquedas del catálogo responden en menos de 3 segundos", async () => {
  const consultas = ["cajica", "agua", "residuos", "prae", "climatico", "rio", "aves", "ley", "compostaje", "huella"];
  const tiempos = [];
  for (let i = 0; i < 30; i++) {
    const q = consultas[i % consultas.length];
    const ini = performance.now();
    const r = await get(`/api/documentos?q=${q}&size=9`);
    tiempos.push(performance.now() - ini);
    igual(r.status, 200, "estado HTTP");
  }
  tiempos.sort((a, b) => a - b);
  t.mediana = (tiempos[14] + tiempos[15]) / 2;
  t.maximo = tiempos[29];
  afirmar(t.maximo < 3000, `la búsqueda más lenta tardó ${t.maximo.toFixed(1)} ms`);
});

// =============================== ejecución ====================================
async function principal() {
  console.log(`Repo Interactiva 2.0 - pruebas funcionales (${casos.length} casos) contra ${BASE}\n`);
  try {
    await get("/api/categorias");
  } catch (e) {
    console.error("No se pudo conectar con el servidor. Inícielo con: PORT=3999 npm start");
    process.exit(2);
  }

  const resumen = new Map();
  let fallos = 0;
  for (const c of casos) {
    let ok = true;
    let detalle = "";
    try {
      await c.fn();
    } catch (e) {
      ok = false;
      detalle = e.message;
      fallos++;
    }
    const r = resumen.get(c.requisito) || { total: 0, ok: 0 };
    r.total++;
    if (ok) r.ok++;
    resumen.set(c.requisito, r);
    console.log(`${ok ? "  OK  " : "FALLA "} ${c.requisito.padEnd(7)} ${c.nombre}${ok ? "" : "\n         -> " + detalle}`);
  }

  // Limpieza: elimina los recursos creados por las pruebas.
  if (t.admin) for (const id of creados) await del(`/api/documentos/${id}`, t.admin).catch(() => {});

  console.log("\nResumen por requisito");
  for (const [req, r] of resumen) console.log(`  ${req.padEnd(7)} ${r.ok}/${r.total}`);
  if (t.mediana !== undefined) {
    console.log(`\nRNF-06: mediana ${t.mediana.toFixed(1)} ms, máximo ${t.maximo.toFixed(1)} ms (30 búsquedas)`);
  }
  const total = casos.length;
  console.log(`\nResultado: ${total - fallos} de ${total} casos superados.`);
  process.exit(fallos ? 1 : 0);
}

principal();
