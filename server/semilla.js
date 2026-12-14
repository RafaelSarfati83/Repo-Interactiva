// server/semilla.js
// -----------------------------------------------------------------------------
// Datos de demostración de Repo Interactiva 2.0: seis categorías, tres cuentas,
// doce recursos publicados con sus etiquetas, una propuesta de estudiante en
// revisión, comentarios, valoraciones, registro de uso y el banco de 30
// preguntas del quiz. Los archivos de ejemplo son textos breves de
// demostración, no documentos oficiales.
// -----------------------------------------------------------------------------
"use strict";

const path = require("node:path");
const fs = require("node:fs");
const { hashPassword } = require("./auth");
const { asignarEtiquetas } = require("./utils/etiquetas");

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, "..", "uploads");

const CATEGORIAS = [
  ["Agua y cuencas hídricas", "Recursos sobre quebradas, humedales y el río Bogotá a su paso por Cajicá."],
  ["Biodiversidad y ecosistemas", "Fauna, flora y ecosistemas estratégicos del municipio y la Sabana Centro."],
  ["Cambio climático", "Indicadores, mitigación y adaptación frente al cambio climático (ODS 13)."],
  ["Residuos y reciclaje", "Gestión de residuos sólidos, reciclaje y economía circular."],
  ["Normativa ambiental", "Leyes, decretos y resoluciones ambientales aplicables al municipio."],
  ["Educación ambiental (PRAE)", "Guías y materiales de apoyo para Proyectos Ambientales Escolares."],
];

const USUARIOS = [
  ["Administrador Repo", "admin@repo-interactiva.co", "Admin#2026", "administrador", "Alcaldía Municipal de Cajicá", null],
  ["Laura Ramírez", "docente@repo-interactiva.co", "Docente#2026", "docente", "I.E. Diosa Chía, Cajicá", null],
  ["Estudiante Demo", "estudiante@repo-interactiva.co", "Visitante#2026", "visitante", "I.E. Diosa Chía, Cajicá", "11"],
];

// [titulo, autor, descripcion, tipo, categoria(1-6), anio, etiquetas, publicadoPor(correo)]
const DOCUMENTOS = [
  ["Estado de las quebradas urbanas de Cajicá", "Equipo Repo Interactiva (ejemplo)",
    "Diagnóstico introductorio sobre el estado de las principales quebradas del municipio, pensado como insumo para los Proyectos Ambientales Escolares.",
    "informe", 1, 2025, "quebradas, agua, cajicá, diagnóstico", "docente"],
  ["Guía metodológica PRAE 2026", "Docentes de Ciencias Naturales",
    "Pasos para diseñar y desarrollar un Proyecto Ambiental Escolar en las instituciones educativas públicas de Cajicá: diagnóstico, objetivos, actividades y evaluación.",
    "guia", 6, 2026, "prae, proyecto escolar, metodología", "docente"],
  ["Compostaje escolar paso a paso", "Docentes de Ciencias Naturales",
    "Guía práctica para montar una compostera en el colegio y aprovechar los residuos orgánicos de la cafetería y de la huerta.",
    "material_didactico", 4, 2025, "compostaje, residuos orgánicos, huerta escolar", "docente"],
  ["El río Bogotá en la Sabana Centro", "Equipo Repo Interactiva (ejemplo)",
    "Lectura introductoria sobre la cuenca del río Bogotá a su paso por Cajicá y los municipios vecinos, con preguntas para trabajar en clase.",
    "articulo", 1, 2024, "río bogotá, cuenca, calidad del agua", "admin"],
  ["Aves comunes de los humedales y quebradas de Cajicá", "Equipo Repo Interactiva (ejemplo)",
    "Ficha ilustrada para reconocer aves frecuentes en zonas húmedas de la Sabana, con consejos para el avistamiento responsable.",
    "guia", 2, 2025, "aves, humedales, biodiversidad", "docente"],
  ["Cambio climático y ODS 13: ¿qué puede hacer mi colegio?", "Docentes de Ciencias Naturales",
    "Actividades para que los estudiantes de educación media reconozcan las causas del cambio climático y propongan acciones de mitigación y adaptación en su institución.",
    "material_didactico", 3, 2025, "ods 13, cambio climático, mitigación", "docente"],
  ["Huella de carbono escolar: hoja de cálculo", "Equipo Repo Interactiva (ejemplo)",
    "Datos y fórmulas de ejemplo para estimar la huella de carbono de un colegio de Cajicá según su transporte, energía y residuos.",
    "dato_indicador", 3, 2026, "huella de carbono, indicadores, cálculo", "admin"],
  ["Separación en la fuente: guía de colores", "Equipo Repo Interactiva (ejemplo)",
    "Explica qué residuos van en cada bolsa o caneca (blanca, negra y verde) y cómo evitar la contaminación cruzada de los materiales aprovechables.",
    "guia", 4, 2024, "reciclaje, separación en la fuente, residuos sólidos", "docente"],
  ["Ley 99 de 1993: resumen para estudiantes", "Congreso de la República de Colombia",
    "Resumen en lenguaje sencillo de la ley que creó el Ministerio del Medio Ambiente y organizó el Sistema Nacional Ambiental (SINA).",
    "normativa", 5, 1993, "ley 99, sina, normativa ambiental", "admin"],
  ["Decreto 1743 de 1994 y los Proyectos Ambientales Escolares", "Presidencia de la República de Colombia",
    "Resume el decreto que instituyó el Proyecto Ambiental Escolar (PRAE) en todos los niveles de la educación formal.",
    "normativa", 5, 1994, "prae, decreto 1743, educación ambiental", "admin"],
  ["Plan Municipal de Educación Ambiental de Cajicá 2024-2027: resumen", "Equipo Repo Interactiva (ejemplo)",
    "Síntesis de las líneas de trabajo del plan municipal y de la función del CIDEA, para que los PRAE de Cajicá se articulen con ellas.",
    "informe", 6, 2024, "cidea, plan municipal, educación ambiental", "admin"],
  ["Páramos y bosques de la Sabana: lectura para clase", "Docentes de Ciencias Naturales",
    "Texto breve sobre los ecosistemas de alta montaña y bosque andino cercanos a Cajicá y su importancia para el agua de la región.",
    "articulo", 2, 2023, "páramos, ecosistemas, bosque andino", "docente"],
];

const PROPUESTA_ESTUDIANTE = [
  "Encuesta sobre el manejo de residuos en el colegio", "Estudiante Demo, grado 11.º",
  "Resultados de una encuesta aplicada a compañeros sobre cómo separan los residuos en el colegio, con propuestas para mejorar las canecas.",
  "informe", 4, 2026, "encuesta, residuos, colegio",
];

// [categoria(1-6), pregunta, A, B, C, D, correcta, explicación]
const PREGUNTAS = [
  // Agua y cuencas hídricas
  [1, "¿Qué río recorre la Sabana de Bogotá y pasa por el municipio de Cajicá?", "Río Magdalena", "Río Bogotá", "Río Cauca", "Río Sumapaz", "b",
    "El río Bogotá atraviesa la Sabana y su cuenca es clave para los municipios de la región, entre ellos Cajicá."],
  [1, "¿Qué es una cuenca hidrográfica?", "Un lago artificial", "Una represa para generar energía", "El territorio cuyas aguas confluyen hacia un mismo río", "Un tipo de acueducto", "c",
    "Una cuenca es el área del terreno donde las aguas de lluvia y de las quebradas drenan hacia un mismo cauce."],
  [1, "¿Cuál es una buena práctica para ahorrar agua en casa?", "Dejar el grifo abierto al cepillarse los dientes", "Cerrar el grifo mientras uno se cepilla los dientes", "Lavar el carro todos los días", "Regar el jardín al mediodía", "b",
    "Cerrar el grifo mientras no se usa el agua evita desperdiciar varios litros cada vez."],
  [1, "¿Qué función cumplen los humedales?", "Almacenan y filtran el agua y ayudan a controlar las inundaciones", "Producen petróleo", "Solo sirven para sembrar", "No cumplen ninguna función", "a",
    "Los humedales regulan el agua, retienen sedimentos y son hábitat de muchas especies."],
  [1, "¿Qué día se celebra el Día Mundial del Agua?", "22 de marzo", "5 de junio", "22 de abril", "2 de febrero", "a",
    "Desde 1993 el Día Mundial del Agua se celebra el 22 de marzo."],
  // Biodiversidad y ecosistemas
  [2, "¿Qué significa biodiversidad?", "La cantidad de agua de un río", "La variedad de seres vivos y de ecosistemas", "El número de personas de una región", "El clima de un lugar", "b",
    "Biodiversidad es la variedad de especies, de genes y de ecosistemas que existen en un lugar."],
  [2, "¿Qué es una especie endémica?", "La que vive solo en una región determinada", "La que está en todos los continentes", "La que ya se extinguió", "La que trae el ser humano", "a",
    "Una especie endémica solo se encuentra de forma natural en un territorio específico."],
  [2, "¿Por qué son importantes los páramos?", "Porque producen plástico", "Porque almacenan y regulan el agua que usan muchas ciudades", "Porque son zonas desérticas", "Porque no tienen plantas", "b",
    "La vegetación del páramo funciona como una esponja que retiene la lluvia y la libera poco a poco."],
  [2, "¿Cuál es una de las principales amenazas para la biodiversidad?", "La pérdida de hábitat por deforestación y urbanización", "La siembra de árboles nativos", "Los corredores biológicos", "Las áreas protegidas", "a",
    "Cuando se destruye el hábitat, las especies pierden su refugio y su alimento."],
  [2, "¿Qué día se celebra el Día Mundial de los Humedales?", "22 de marzo", "5 de junio", "2 de febrero", "22 de abril", "c",
    "El 2 de febrero recuerda la firma de la Convención de Ramsar sobre humedales, en 1971."],
  // Cambio climático
  [3, "¿Qué gas de efecto invernadero se emite sobre todo al quemar combustibles fósiles?", "Oxígeno", "Dióxido de carbono (CO₂)", "Nitrógeno", "Helio", "b",
    "La quema de petróleo, gas y carbón libera CO₂, que retiene calor en la atmósfera."],
  [3, "¿A qué se refiere el Objetivo de Desarrollo Sostenible 13?", "Fin de la pobreza", "Agua limpia y saneamiento", "Acción por el clima", "Vida submarina", "c",
    "El ODS 13 busca adoptar medidas urgentes para combatir el cambio climático y sus efectos."],
  [3, "El Acuerdo de París busca limitar el aumento de la temperatura media global muy por debajo de:", "0,5 °C", "2 °C", "5 °C", "10 °C", "b",
    "El acuerdo propone mantenerlo muy por debajo de 2 °C respecto a la época preindustrial y procurar no pasar de 1,5 °C."],
  [3, "Sembrar árboles para capturar CO₂ es una acción de:", "Mitigación", "Contaminación", "Explotación", "Urbanización", "a",
    "Mitigar es reducir o capturar emisiones; adaptarse es prepararse para los efectos del cambio climático."],
  [3, "¿Qué acción ayuda a reducir tu huella de carbono?", "Usar bicicleta o transporte público en lugar de un carro particular", "Dejar luces encendidas", "Comprar más de lo necesario", "Quemar basura", "a",
    "Moverse con menos combustible reduce las emisiones asociadas al transporte."],
  // Residuos y reciclaje
  [4, "En la clasificación de residuos de Colombia, ¿qué se deposita en la bolsa o caneca verde?", "Residuos orgánicos aprovechables", "Vidrio y metales", "Papel y cartón", "Residuos peligrosos", "a",
    "El color verde se usa para los residuos orgánicos aprovechables, como restos de comida y de jardín."],
  [4, "¿Qué significan las tres erres del reciclaje?", "Reducir, reutilizar y reciclar", "Romper, regalar y reparar", "Recoger, repartir y rechazar", "Regar, reforestar y reponer", "a",
    "Primero se reduce el consumo, luego se reutiliza y por último se recicla."],
  [4, "¿Cuánto puede tardar una botella de plástico en degradarse?", "Unos pocos días", "Algunas semanas", "Unos meses", "Cientos de años", "d",
    "El plástico se fragmenta, pero puede tardar siglos en degradarse por completo."],
  [4, "¿Qué se obtiene al compostar residuos orgánicos?", "Un abono natural para las plantas", "Plástico reciclado", "Combustible", "Vidrio", "a",
    "El compost es materia orgánica descompuesta que mejora el suelo."],
  [4, "¿Qué busca la economía circular?", "Usar los productos una sola vez", "Mantener los materiales en uso el mayor tiempo posible y reducir los residuos", "Aumentar la basura", "Eliminar el reciclaje", "b",
    "La economía circular cambia el modelo de «tomar, producir y botar» por uno que aprovecha los materiales."],
  // Normativa ambiental
  [5, "¿Qué creó la Ley 99 de 1993?", "El Ministerio del Medio Ambiente y el Sistema Nacional Ambiental (SINA)", "La Policía de Tránsito", "El Ministerio de Minas", "Los Juegos Nacionales", "a",
    "La Ley 99 de 1993 organizó la gestión ambiental del país."],
  [5, "Según la Constitución de 1991 (artículo 79), todas las personas tienen derecho a:", "Un empleo garantizado", "Gozar de un ambiente sano", "Un carro propio", "Recibir herencias", "b",
    "El artículo 79 reconoce el derecho a un ambiente sano y la participación de la comunidad en las decisiones que lo afectan."],
  [5, "¿Qué instauró la Ley 1259 de 2008?", "El comparendo ambiental", "El pico y placa", "La jornada única", "El servicio militar", "a",
    "El comparendo ambiental es una sanción pedagógica por arrojar residuos en lugares no permitidos."],
  [5, "¿Qué regula la Ley 1333 de 2009?", "El procedimiento sancionatorio ambiental", "El calendario escolar", "Los impuestos de renta", "El transporte público", "a",
    "Establece cómo se investigan y sancionan las infracciones ambientales."],
  [5, "La Ley 2232 de 2022 establece medidas para reducir gradualmente:", "Los productos plásticos de un solo uso", "El uso de bicicletas", "La siembra de árboles", "El consumo de agua potable", "a",
    "La ley busca disminuir la producción y el consumo de ciertos plásticos de un solo uso."],
  // Educación ambiental (PRAE)
  [6, "¿Qué significa la sigla PRAE?", "Plan Regional de Ahorro Energético", "Proyecto Ambiental Escolar", "Programa de Reciclaje y Aprovechamiento Escolar", "Proyecto de Recursos Agrícolas Estatales", "b",
    "El PRAE es el Proyecto Ambiental Escolar de cada institución educativa."],
  [6, "¿Qué instituyó el Decreto 1743 de 1994?", "El PRAE en todos los niveles de la educación formal", "El calendario escolar", "El servicio social obligatorio", "La educación virtual", "a",
    "El decreto instituyó el Proyecto Ambiental Escolar para toda la educación formal."],
  [6, "¿Qué significa la sigla CIDEA?", "Centro Internacional de Datos Ambientales", "Comité Interinstitucional de Educación Ambiental", "Consejo de Industrias y Desarrollo Agrícola", "Comisión de Investigación y Ahorro", "b",
    "Los CIDEA articulan a las instituciones que trabajan por la educación ambiental en cada territorio."],
  [6, "¿Cuál es un buen primer paso para un PRAE?", "Comprar materiales", "Identificar un problema ambiental real del entorno de la institución", "Esperar a que alguien lo proponga", "Copiar el proyecto de otro colegio sin cambios", "b",
    "Un PRAE parte de un diagnóstico del contexto: no se puede transformar lo que no se ha identificado."],
  [6, "La Ley 1549 de 2012 fortalece:", "La institucionalización de la Política Nacional de Educación Ambiental", "La política de transporte", "El sistema de salud", "El sistema bancario", "a",
    "La ley busca que la educación ambiental se incorpore en el desarrollo territorial."],
];

function textoDemo(titulo, descripcion, autor) {
  return [
    titulo,
    "=".repeat(Math.min(titulo.length, 70)),
    "",
    "Documento de demostración de Repo Interactiva (versión 2.0).",
    "Este texto fue generado por el script de datos de ejemplo y no corresponde a un documento oficial.",
    "",
    `Fuente indicada en el ejemplo: ${autor}`,
    "",
    descripcion,
    "",
    "Para publicar contenido real, inicie sesión como docente o administrador, cargue el archivo",
    "desde el panel «Mis recursos» y complete sus etiquetas, año y categoría.",
    "",
  ].join("\n");
}

function slug(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

function sembrarCategorias(db) {
  const ins = db.prepare("INSERT OR IGNORE INTO categorias (nombre, descripcion) VALUES (?, ?)");
  for (const c of CATEGORIAS) ins.run(...c);
}

function sembrarPreguntas(db) {
  const n = db.prepare("SELECT COUNT(*) AS n FROM preguntas_quiz").get().n;
  if (n > 0) return;
  const idPorNombre = new Map(db.prepare("SELECT id, nombre FROM categorias").all().map((c) => [c.nombre, c.id]));
  const ins = db.prepare(
    `INSERT INTO preguntas_quiz (id_categoria, pregunta, opcion_a, opcion_b, opcion_c, opcion_d, respuesta_correcta, explicacion)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const [cat, ...resto] of PREGUNTAS) {
    const id = idPorNombre.get(CATEGORIAS[cat - 1][0]) || null;
    ins.run(id, ...resto);
  }
}

function crearRecurso(db, d, idUsuario, idCategoria, estado, idCurador) {
  const [titulo, autor, descripcion, tipo, , anio, etiquetas] = d;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const nombre = `demo-${slug(titulo)}.txt`;
  const contenido = textoDemo(titulo, descripcion, autor);
  fs.writeFileSync(path.join(UPLOADS_DIR, nombre), contenido, "utf8");
  const info = db
    .prepare(
      `INSERT INTO documentos
        (titulo, autor, descripcion, tipo, anio, id_categoria, id_usuario,
         archivo_nombre, archivo_ruta, archivo_tipo_mime, archivo_tamano, estado, id_curador, fecha_revision)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'text/plain; charset=utf-8', ?, ?, ?, ?)`
    )
    .run(titulo, autor, descripcion, tipo, anio, idCategoria, idUsuario, nombre, nombre,
      Buffer.byteLength(contenido, "utf8"), estado, idCurador || null, idCurador ? new Date().toISOString().slice(0, 19).replace("T", " ") : null);
  const id = Number(info.lastInsertRowid);
  asignarEtiquetas(db, id, etiquetas);
  return id;
}

// Generador pseudoaleatorio determinista para que la demostración sea repetible.
function crearAleatorio(semilla) {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function sembrar(db) {
  sembrarCategorias(db);

  const insUsuario = db.prepare(
    `INSERT INTO usuarios (nombre, correo, password_hash, password_salt, rol, institucion, grado)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const [nombre, correo, clave, rol, institucion, grado] of USUARIOS) {
    const { hash, salt } = hashPassword(clave);
    insUsuario.run(nombre, correo, hash, salt, rol, institucion, grado);
  }
  const uid = (prefijo) => db.prepare("SELECT id FROM usuarios WHERE correo LIKE ?").get(`${prefijo}@%`).id;
  const idAdmin = uid("admin");
  const idDocente = uid("docente");
  const idEstudiante = uid("estudiante");
  const catId = (n) => db.prepare("SELECT id FROM categorias WHERE nombre = ?").get(CATEGORIAS[n - 1][0]).id;

  const ids = [];
  for (const d of DOCUMENTOS) {
    const autorId = d[7] === "admin" ? idAdmin : idDocente;
    // Lo publicado por el docente lo aprobó el administrador; lo del administrador se publica directo.
    ids.push(crearRecurso(db, d, autorId, catId(d[4]), "publicado", idAdmin));
  }

  // Una propuesta de estudiante que espera revisión de un curador.
  crearRecurso(db, PROPUESTA_ESTUDIANTE, idEstudiante, catId(PROPUESTA_ESTUDIANTE[4]), "revision", null);

  // Valoraciones y comentarios de ejemplo en «Compostaje escolar paso a paso».
  const idCompost = ids[2];
  const insVal = db.prepare("INSERT INTO valoraciones (id_documento, id_usuario, puntaje) VALUES (?, ?, ?)");
  insVal.run(idCompost, idAdmin, 5);
  insVal.run(idCompost, idDocente, 5);
  insVal.run(idCompost, idEstudiante, 4);
  const insCom = db.prepare("INSERT INTO comentarios (id_documento, id_usuario, texto) VALUES (?, ?, ?)");
  insCom.run(idCompost, idEstudiante, "Lo usamos para armar la compostera de la huerta del colegio. Los pasos son fáciles de seguir.");
  insCom.run(idCompost, idDocente, "Recomiendo combinarlo con la guía de separación en la fuente para que los residuos lleguen bien clasificados.");
  insVal.run(ids[0], idEstudiante, 4);
  insVal.run(ids[7], idDocente, 5);

  // Registro de uso de los últimos 14 días para el tablero.
  const rnd = crearAleatorio(2026);
  const insConsulta = db.prepare("INSERT INTO consultas (id_documento, id_usuario, tipo, fecha) VALUES (?, ?, ?, ?)");
  const actores = [null, null, idEstudiante, idEstudiante, idDocente, idAdmin];
  for (let i = 0; i < 70; i++) {
    const dias = Math.floor(rnd() * 14);
    const fecha = new Date(Date.now() - dias * 86400000 - Math.floor(rnd() * 80000) * 1000)
      .toISOString().slice(0, 19).replace("T", " ");
    const idDoc = ids[Math.floor(Math.pow(rnd(), 1.6) * ids.length)];
    insConsulta.run(idDoc, actores[Math.floor(rnd() * actores.length)], rnd() < 0.3 ? "descargar" : "ver", fecha);
  }

  sembrarPreguntas(db);
}

// Para bases migradas desde la 1.x: no modifica registros existentes.
function sembrarFaltantes(db) {
  sembrarCategorias(db);
  sembrarPreguntas(db);
}

module.exports = { sembrar, sembrarFaltantes, USUARIOS, DOCUMENTOS, PREGUNTAS };
