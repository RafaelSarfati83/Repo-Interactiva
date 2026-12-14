// public/js/clasificacion.js
// -----------------------------------------------------------------------------
// Juego de clasificación de residuos, mediante arrastrar y soltar. Se
// implementa con la API de Punteros (Pointer Events) en lugar del Drag & Drop
// nativo de HTML5, porque este último tiene soporte limitado en pantallas
// táctiles; con Pointer Events el mismo código funciona con mouse y con dedo.
// -----------------------------------------------------------------------------

// Banco de residuos: [nombre, tipo correcto, emoji]
const BANCO_RESIDUOS = [
  ["Cáscara de banano", "organico", "🍌"],
  ["Botella de vidrio", "reciclable", "🍾"],
  ["Colilla de cigarrillo", "no_aprovechable", "🚬"],
  ["Pila usada", "peligroso", "🔋"],
  ["Caja de cartón", "reciclable", "📦"],
  ["Restos de comida", "organico", "🍚"],
  ["Servilleta usada", "no_aprovechable", "🧻"],
  ["Frasco de medicamento vencido", "peligroso", "💊"],
  ["Botella de plástico (PET)", "reciclable", "🧴"],
  ["Cáscara de huevo", "organico", "🥚"],
  ["Bombilla fluorescente rota", "peligroso", "💡"],
  ["Papel aluminio sucio de comida", "no_aprovechable", "🥡"],
  ["Hojas y ramas de jardín", "organico", "🍂"],
  ["Lata de gaseosa", "reciclable", "🥫"],
  ["Chicle usado", "no_aprovechable", "🍬"],
  ["Frasco de plaguicida vacío", "peligroso", "☠️"],
  ["Periódico viejo", "reciclable", "📰"],
  ["Pañal desechable usado", "no_aprovechable", "🧷"],
  ["Poso de café", "organico", "☕"],
  ["Envase de aceite de cocina usado", "peligroso", "🛢️"],
];

const DURACION_SEGUNDOS = 60;
const CANTIDAD_ITEMS = 12;

const estado = {
  items: [],       // { id, nombre, tipo, emoji }
  correctos: 0,
  incorrectos: 0,
  segundosRestantes: DURACION_SEGUNDOS,
  timer: null,
  inicio: null,
  terminado: false,
};

function barajar(arr) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

document.getElementById("btn-empezar-clasif").addEventListener("click", iniciarJuego);
document.getElementById("btn-clasif-otra-vez").addEventListener("click", () => {
  document.getElementById("pantalla-resultado-clasif").style.display = "none";
  document.getElementById("pantalla-intro").style.display = "block";
});

function iniciarJuego() {
  const seleccion = barajar(BANCO_RESIDUOS).slice(0, CANTIDAD_ITEMS);
  estado.items = seleccion.map(([nombre, tipo, emoji], i) => ({ id: `r${i}`, nombre, tipo, emoji }));
  estado.correctos = 0;
  estado.incorrectos = 0;
  estado.segundosRestantes = DURACION_SEGUNDOS;
  estado.inicio = Date.now();
  estado.terminado = false;

  document.getElementById("pantalla-intro").style.display = "none";
  document.getElementById("pantalla-juego-clasif").style.display = "block";

  renderResiduos();
  actualizarBarra();

  clearInterval(estado.timer);
  estado.timer = setInterval(() => {
    estado.segundosRestantes--;
    actualizarBarra();
    if (estado.segundosRestantes <= 0) finalizarJuego();
  }, 1000);
}

function actualizarBarra() {
  document.getElementById("clasif-tiempo").textContent = `⏱ ${Math.max(estado.segundosRestantes, 0)} s`;
  document.getElementById("clasif-puntaje").textContent = `✅ ${estado.correctos} \u00a0 ❌ ${estado.incorrectos}`;
  document.getElementById("clasif-restantes").textContent = `Quedan ${estado.items.length}`;
}

function renderResiduos() {
  const zona = document.getElementById("zona-residuos");
  zona.innerHTML = "";
  estado.items.forEach((item) => {
    const chip = document.createElement("div");
    chip.className = "residuo-item";
    chip.textContent = `${item.emoji} ${item.nombre}`;
    chip.dataset.id = item.id;
    activarArrastre(chip, item);
    zona.appendChild(chip);
  });
}

function activarArrastre(chip, item) {
  chip.addEventListener("pointerdown", (evPointerDown) => {
    if (estado.terminado) return;
    evPointerDown.preventDefault();

    const offsetX = evPointerDown.clientX - chip.getBoundingClientRect().left;
    const offsetY = evPointerDown.clientY - chip.getBoundingClientRect().top;
    const anchoOriginal = chip.getBoundingClientRect().width;

    chip.setPointerCapture(evPointerDown.pointerId);
    chip.classList.add("arrastrando");
    chip.style.position = "fixed";
    chip.style.zIndex = "999";
    chip.style.width = anchoOriginal + "px";
    chip.style.pointerEvents = "none";

    let ultimoBinResaltado = null;

    function mover(evMove) {
      chip.style.left = evMove.clientX - offsetX + "px";
      chip.style.top = evMove.clientY - offsetY + "px";

      chip.style.display = "none";
      const debajo = document.elementFromPoint(evMove.clientX, evMove.clientY);
      chip.style.display = "";

      const bin = debajo ? debajo.closest(".contenedor-basura") : null;
      if (ultimoBinResaltado && ultimoBinResaltado !== bin) {
        ultimoBinResaltado.classList.remove("arrastrando-encima");
      }
      if (bin) bin.classList.add("arrastrando-encima");
      ultimoBinResaltado = bin;
    }

    function soltar(evUp) {
      chip.releasePointerCapture(evPointerDown.pointerId);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      document.querySelectorAll(".contenedor-basura").forEach((b) => b.classList.remove("arrastrando-encima"));

      chip.style.display = "none";
      const debajo = document.elementFromPoint(evUp.clientX, evUp.clientY);
      chip.style.display = "";

      const bin = debajo ? debajo.closest(".contenedor-basura") : null;

      // Restaurar estilos de arrastre
      chip.classList.remove("arrastrando");
      chip.style.position = "";
      chip.style.zIndex = "";
      chip.style.left = "";
      chip.style.top = "";
      chip.style.width = "";
      chip.style.pointerEvents = "";

      if (bin) {
        procesarSoltado(item, bin.dataset.tipo);
      }
    }

    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  });
}

function mostrarFlash(correcto, texto) {
  const div = document.createElement("div");
  div.className = correcto ? "flash-correcto" : "flash-incorrecto";
  div.textContent = texto;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 1100);
}

function procesarSoltado(item, tipoContenedor) {
  if (estado.terminado) return;
  const acierto = item.tipo === tipoContenedor;

  if (acierto) {
    estado.correctos++;
    estado.items = estado.items.filter((i) => i.id !== item.id);
    mostrarFlash(true, "¡Correcto! ♻️");
    renderResiduos();
  } else {
    estado.incorrectos++;
    mostrarFlash(false, "Ese no va ahí, ¡inténtalo de nuevo!");
  }
  actualizarBarra();

  if (estado.items.length === 0) finalizarJuego();
}

async function finalizarJuego() {
  if (estado.terminado) return;
  estado.terminado = true;
  clearInterval(estado.timer);

  document.getElementById("pantalla-juego-clasif").style.display = "none";
  document.getElementById("pantalla-resultado-clasif").style.display = "block";

  const base = CANTIDAD_ITEMS;
  const pct = Math.round((estado.correctos / base) * 100);
  const duracion = Math.round((Date.now() - estado.inicio) / 1000);

  let emoji, titulo;
  if (estado.items.length === 0 && estado.incorrectos === 0) { emoji = "🏆"; titulo = "¡Clasificación perfecta!"; }
  else if (pct >= 70) { emoji = "🌟"; titulo = "¡Muy bien hecho!"; }
  else if (pct >= 40) { emoji = "♻️"; titulo = "Buen intento"; }
  else { emoji = "💪"; titulo = "Sigue practicando"; }

  document.getElementById("clasif-resultado-emoji").textContent = emoji;
  document.getElementById("clasif-resultado-titulo").textContent = titulo;
  document.getElementById("clasif-resultado-detalle").textContent =
    `Clasificaste correctamente ${estado.correctos} de ${base} residuos (${pct}%), con ${estado.incorrectos} intento(s) fallido(s).`;

  const guardadoEl = document.getElementById("clasif-resultado-guardado");
  if (Sesion.estaAutenticado()) {
    try {
      await Api.post("/api/juegos/resultados", {
        juego: "clasificacion_residuos",
        puntaje: Math.min(estado.correctos, base),
        puntaje_maximo: base,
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
