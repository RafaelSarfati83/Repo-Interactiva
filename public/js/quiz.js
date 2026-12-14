// public/js/quiz.js
// -----------------------------------------------------------------------------
// Juego de trivia ambiental. Las preguntas y su corrección viajan y se validan
// en el servidor (GET /api/juegos/preguntas, POST /api/juegos/validar), para
// que la respuesta correcta nunca esté visible en el código fuente del
// navegador antes de que el estudiante responda.
// -----------------------------------------------------------------------------

const estado = {
  preguntas: [],
  respuestas: [], // { id_pregunta, respuesta }
  indice: 0,
  puntaje: 0,
  categoria: "",
  inicio: null,
};

async function cargarCategorias() {
  const { categorias } = await Api.get("/api/categorias");
  const select = document.getElementById("quiz-categoria");
  categorias.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.nombre;
    select.appendChild(opt);
  });
}

document.getElementById("btn-empezar").addEventListener("click", async () => {
  const categoria = document.getElementById("quiz-categoria").value;
  const cantidad = document.getElementById("quiz-cantidad").value;
  const boton = document.getElementById("btn-empezar");
  boton.disabled = true;
  boton.textContent = "Cargando preguntas...";

  try {
    const params = new URLSearchParams({ cantidad });
    if (categoria) params.set("categoria", categoria);
    const { preguntas } = await Api.get(`/api/juegos/preguntas?${params}`);

    estado.preguntas = preguntas;
    estado.respuestas = [];
    estado.indice = 0;
    estado.puntaje = 0;
    estado.categoria = categoria;
    estado.inicio = Date.now();

    document.getElementById("pantalla-config").style.display = "none";
    document.getElementById("pantalla-juego").style.display = "block";
    mostrarPregunta();
  } catch (e) {
    alert(`No fue posible cargar el quiz: ${e.message}`);
    boton.disabled = false;
    boton.textContent = "Comenzar quiz";
  }
});

function mostrarPregunta() {
  const p = estado.preguntas[estado.indice];
  document.getElementById("quiz-progreso").textContent = `Pregunta ${estado.indice + 1} de ${estado.preguntas.length}`;
  document.getElementById("quiz-puntaje").textContent = `Puntaje: ${estado.puntaje}`;
  document.getElementById("quiz-relleno").style.width = `${(estado.indice / estado.preguntas.length) * 100}%`;
  document.getElementById("quiz-categoria-actual").textContent = p.categoria_nombre || "General";
  document.getElementById("quiz-pregunta").textContent = p.pregunta;

  const opciones = [
    ["a", p.opcion_a],
    ["b", p.opcion_b],
    ["c", p.opcion_c],
    ["d", p.opcion_d],
  ];
  const cont = document.getElementById("quiz-opciones");
  cont.innerHTML = "";
  opciones.forEach(([letra, texto]) => {
    const btn = document.createElement("button");
    btn.className = "quiz-opcion";
    btn.textContent = texto;
    btn.dataset.letra = letra;
    btn.addEventListener("click", () => responder(letra));
    cont.appendChild(btn);
  });

  document.getElementById("quiz-retroalimentacion").style.display = "none";
  document.getElementById("btn-siguiente").style.display = "none";
}

async function responder(letraElegida) {
  const p = estado.preguntas[estado.indice];
  document.querySelectorAll(".quiz-opcion").forEach((b) => (b.disabled = true));

  let correcta, explicacion;
  try {
    const { detalle } = await Api.post("/api/juegos/validar", {
      respuestas: [{ id_pregunta: p.id, respuesta: letraElegida }],
    });
    correcta = detalle[0].correcta;
    explicacion = detalle[0].explicacion;
    var respuestaCorrecta = detalle[0].respuesta_correcta;
  } catch (e) {
    document.getElementById("quiz-retroalimentacion").style.display = "block";
    document.getElementById("quiz-retroalimentacion").innerHTML =
      `<div class="mensaje mensaje-error">No fue posible validar la respuesta: ${escapeHTML(e.message)}</div>`;
    return;
  }

  document.querySelectorAll(".quiz-opcion").forEach((b) => {
    if (b.dataset.letra === respuestaCorrecta) b.classList.add("correcta");
    else if (b.dataset.letra === letraElegida) b.classList.add("incorrecta");
  });

  if (correcta) estado.puntaje++;
  estado.respuestas.push({ id_pregunta: p.id, respuesta: letraElegida });

  document.getElementById("quiz-puntaje").textContent = `Puntaje: ${estado.puntaje}`;
  const fb = document.getElementById("quiz-retroalimentacion");
  fb.style.display = "block";
  fb.innerHTML = `
    <div class="quiz-explicacion">
      <strong>${correcta ? "✅ ¡Correcto!" : "❌ No era esa."}</strong> ${escapeHTML(explicacion || "")}
    </div>
  `;
  document.getElementById("btn-siguiente").style.display = "block";
}

document.getElementById("btn-siguiente").addEventListener("click", () => {
  estado.indice++;
  if (estado.indice >= estado.preguntas.length) {
    finalizarQuiz();
  } else {
    mostrarPregunta();
  }
});

async function finalizarQuiz() {
  document.getElementById("pantalla-juego").style.display = "none";
  document.getElementById("pantalla-resultado").style.display = "block";

  const total = estado.preguntas.length;
  const pct = Math.round((estado.puntaje / total) * 100);
  const duracion = Math.round((Date.now() - estado.inicio) / 1000);

  let emoji, titulo;
  if (pct >= 80) { emoji = "🏆"; titulo = "¡Excelente!"; }
  else if (pct >= 60) { emoji = "🌱"; titulo = "¡Buen trabajo!"; }
  else if (pct >= 40) { emoji = "📚"; titulo = "Vas por buen camino"; }
  else { emoji = "💡"; titulo = "¡Sigue aprendiendo!"; }

  document.getElementById("resultado-emoji").textContent = emoji;
  document.getElementById("resultado-titulo").textContent = titulo;
  document.getElementById("resultado-detalle").textContent =
    `Obtuviste ${estado.puntaje} de ${total} respuestas correctas (${pct}%).`;

  const guardadoEl = document.getElementById("resultado-guardado");
  if (Sesion.estaAutenticado()) {
    try {
      await Api.post("/api/juegos/resultados", {
        juego: "quiz",
        id_categoria: estado.categoria || null,
        puntaje: estado.puntaje,
        puntaje_maximo: total,
        duracion_seg: duracion,
      });
      guardadoEl.textContent = "Tu resultado quedó guardado en tu historial y en el ranking.";
    } catch (e) {
      guardadoEl.textContent = "No fue posible guardar tu resultado esta vez.";
    }
  } else {
    guardadoEl.innerHTML = `Inicia sesión para que tus resultados se guarden en el ranking. <a href="/login.html">Iniciar sesión</a>`;
  }
}

document.getElementById("btn-jugar-otra-vez").addEventListener("click", () => {
  document.getElementById("pantalla-resultado").style.display = "none";
  document.getElementById("pantalla-config").style.display = "block";
  document.getElementById("btn-empezar").disabled = false;
  document.getElementById("btn-empezar").textContent = "Comenzar quiz";
});

cargarCategorias();
