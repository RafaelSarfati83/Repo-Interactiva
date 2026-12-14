// public/js/perfil.js
if (!Sesion.estaAutenticado()) {
  window.location.href = "/login.html";
}

const ETIQUETAS_ROL_PERFIL = { administrador: "Administrador", docente: "Docente", visitante: "Visitante / Estudiante" };

function cargarDatosPerfil() {
  const u = Sesion.usuario();
  document.getElementById("perfil-nombre").value = u.nombre;
  document.getElementById("perfil-correo").value = u.correo;
  document.getElementById("perfil-institucion").value = u.institucion || "";
  document.getElementById("perfil-rol").value = ETIQUETAS_ROL_PERFIL[u.rol] || u.rol;
  document.getElementById("perfil-grado").value = u.grado || "";
  // El grado solo aplica a estudiantes.
  document.getElementById("campo-grado").style.display = u.rol === "visitante" ? "block" : "none";
}

document.getElementById("form-perfil").addEventListener("submit", async (e) => {
  e.preventDefault();
  const cont = document.getElementById("mensaje-perfil");
  try {
    const { usuario } = await Api.put("/api/auth/perfil", {
      nombre: document.getElementById("perfil-nombre").value.trim(),
      institucion: document.getElementById("perfil-institucion").value.trim(),
      grado: document.getElementById("perfil-grado").value,
    });
    Sesion.guardar(Sesion.token(), usuario);
    cont.innerHTML = `<div class="mensaje mensaje-exito">Datos actualizados correctamente.</div>`;
    renderNavbar();
  } catch (err) {
    cont.innerHTML = `<div class="mensaje mensaje-error">${escapeHTML(err.message)}</div>`;
  }
});

document.getElementById("form-password").addEventListener("submit", async (e) => {
  e.preventDefault();
  const cont = document.getElementById("mensaje-password");
  const boton = e.target.querySelector("button[type=submit]");
  boton.disabled = true;
  try {
    await Api.put("/api/auth/cambiar-password", {
      password_actual: document.getElementById("password-actual").value,
      password_nueva: document.getElementById("password-nueva").value,
    });
    cont.innerHTML = `<div class="mensaje mensaje-exito">Contraseña actualizada correctamente.</div>`;
    document.getElementById("form-password").reset();
  } catch (err) {
    cont.innerHTML = `<div class="mensaje mensaje-error">${escapeHTML(err.message)}</div>`;
  } finally {
    boton.disabled = false;
  }
});

async function cargarMisPartidas() {
  const tbody = document.querySelector("#tabla-mis-partidas tbody");
  const vacio = document.getElementById("partidas-vacio");
  try {
    const { resultados } = await Api.get("/api/juegos/mis-resultados");
    if (resultados.length === 0) {
      vacio.style.display = "block";
      return;
    }
    tbody.innerHTML = resultados
      .map((r) => {
        const nombreJuego = r.juego === "quiz" ? "🧠 Quiz ambiental" : "♻️ Clasifica los residuos";
        const pct = Math.round((r.puntaje / r.puntaje_maximo) * 100);
        return `<tr><td>${nombreJuego}${r.categoria_nombre ? " · " + escapeHTML(r.categoria_nombre) : ""}</td><td>${r.puntaje}/${r.puntaje_maximo} (${pct}%)</td><td>${formatearFecha(r.fecha)}</td></tr>`;
      })
      .join("");
  } catch (e) {
    vacio.style.display = "block";
    vacio.textContent = "No fue posible cargar tu historial.";
  }
}

cargarDatosPerfil();
cargarMisPartidas();
