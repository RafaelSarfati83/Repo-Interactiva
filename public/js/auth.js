// public/js/auth.js
// -----------------------------------------------------------------------------
// Lógica de los formularios de inicio de sesión y registro (RF-01).
// -----------------------------------------------------------------------------

function mostrarMensaje(texto, tipo = "error") {
  const cont = document.getElementById("mensaje");
  if (!cont) return;
  cont.innerHTML = `<div class="mensaje mensaje-${tipo}">${escapeHTML(texto)}</div>`;
}

function destinoSegunRol(rol) {
  if (rol === "administrador") return "/admin.html";
  if (rol === "docente") return "/panel.html";
  return "/index.html";
}

const formLogin = document.getElementById("form-login");
if (formLogin) {
  formLogin.addEventListener("submit", async (e) => {
    e.preventDefault();
    const correo = document.getElementById("correo").value.trim();
    const password = document.getElementById("password").value;
    const boton = formLogin.querySelector("button[type=submit]");
    boton.disabled = true;
    boton.textContent = "Ingresando...";
    try {
      const { usuario, token } = await Api.post("/api/auth/login", { correo, password });
      Sesion.guardar(token, usuario);
      mostrarMensaje(`Bienvenido(a), ${usuario.nombre}. Redirigiendo...`, "exito");
      setTimeout(() => (window.location.href = destinoSegunRol(usuario.rol)), 600);
    } catch (err) {
      mostrarMensaje(err.message);
      boton.disabled = false;
      boton.textContent = "Ingresar";
    }
  });
}

const formRegistro = document.getElementById("form-registro");
if (formRegistro) {
  formRegistro.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("nombre").value.trim();
    const correo = document.getElementById("correo").value.trim();
    const institucion = document.getElementById("institucion").value.trim();
    const grado = document.getElementById("grado").value;
    const password = document.getElementById("password").value;
    const autoriza_datos = document.getElementById("autoriza").checked;
    if (!autoriza_datos) {
      mostrarMensaje("Debe leer el aviso de privacidad y marcar la autorización para crear la cuenta.");
      return;
    }
    const boton = formRegistro.querySelector("button[type=submit]");
    boton.disabled = true;
    boton.textContent = "Creando cuenta...";
    try {
      const { usuario, token } = await Api.post("/api/auth/registro", {
        nombre, correo, institucion, grado, password, autoriza_datos,
      });
      Sesion.guardar(token, usuario);
      mostrarMensaje("Cuenta creada correctamente. Redirigiendo...", "exito");
      setTimeout(() => (window.location.href = destinoSegunRol(usuario.rol)), 600);
    } catch (err) {
      mostrarMensaje(err.message);
      boton.disabled = false;
      boton.textContent = "Crear cuenta";
    }
  });
}

// Si el usuario ya inició sesión, no tiene sentido ver login/registro de nuevo.
if ((formLogin || formRegistro) && Sesion.estaAutenticado()) {
  window.location.href = destinoSegunRol(Sesion.usuario().rol);
}
