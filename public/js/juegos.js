// public/js/juegos.js
async function cargarRanking() {
  const tbody = document.querySelector("#tabla-ranking tbody");
  const vacio = document.getElementById("ranking-vacio");
  try {
    const { ranking } = await Api.get("/api/juegos/ranking");
    if (ranking.length === 0) {
      vacio.style.display = "block";
      return;
    }
    tbody.innerHTML = ranking
      .map(
        (r, i) => `
      <tr>
        <td>${i + 1}${i === 0 ? " 🥇" : i === 1 ? " 🥈" : i === 2 ? " 🥉" : ""}</td>
        <td>${escapeHTML(r.nombre)}</td>
        <td>${r.partidas}</td>
        <td>${r.porcentaje_promedio}%</td>
      </tr>`
      )
      .join("");
  } catch (e) {
    vacio.style.display = "block";
    vacio.textContent = "No fue posible cargar el ranking.";
  }
}
cargarRanking();
