// pruebas/pruebas_privacidad.mjs
// -----------------------------------------------------------------------------
// Pruebas de la versión 2.1: autorización de datos personales en el registro
// (RNF-04) y bloqueo de la cuenta tras intentos fallidos de inicio de sesión.
//
// Uso (con el servidor encendido, igual que las pruebas funcionales):
//   node pruebas/pruebas_privacidad.mjs
// Variable opcional: BASE (por defecto http://localhost:3999).
// Cada ejecución crea cuentas nuevas, así que no altera las de demostración.
// -----------------------------------------------------------------------------

const BASE = process.env.BASE || "http://localhost:3999";
const marca = Date.now();

async function post(ruta, cuerpo) {
  const r = await fetch(BASE + ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  let json = null;
  try {
    json = await r.json();
  } catch (e) {
    /* sin cuerpo JSON */
  }
  return { status: r.status, data: json && json.data, json };
}
function igual(real, esperado, mensaje) {
  if (real !== esperado) throw new Error(`${mensaje}: se esperaba ${esperado} y se obtuvo ${real}`);
}

const casos = [];
const caso = (id, nombre, fn) => casos.push({ id, nombre, fn });
const cuenta = { correo: `privacidad${marca}@ejemplo.co`, password: "ClaveSegura#1" };

caso("PR-01", "El registro sin autorización de datos se rechaza", async () => {
  const r = await post("/api/auth/registro", { nombre: "Sin Autorizacion", correo: `sinaut${marca}@ejemplo.co`, password: "ClaveSegura#1" });
  igual(r.status, 400, "estado HTTP");
});
caso("PR-02", "El registro con autorización guarda la fecha de la autorización", async () => {
  const r = await post("/api/auth/registro", { nombre: "Con Autorizacion", correo: cuenta.correo, password: cuenta.password, grado: "11", autoriza_datos: true });
  igual(r.status, 201, "estado HTTP");
  if (!r.data.usuario.fecha_autorizacion_datos) throw new Error("no se guardó la fecha de la autorización");
});
caso("PR-03", "Cuatro intentos fallidos responden 401 y el quinto bloquea la cuenta (429)", async () => {
  for (let i = 1; i <= 4; i++) igual((await post("/api/auth/login", { correo: cuenta.correo, password: "equivocada" })).status, 401, `intento ${i}`);
  igual((await post("/api/auth/login", { correo: cuenta.correo, password: "equivocada" })).status, 429, "intento 5");
});
caso("PR-04", "Durante el bloqueo se rechaza incluso la contraseña correcta", async () => {
  igual((await post("/api/auth/login", cuenta)).status, 429, "estado HTTP");
});
caso("PR-05", "Un inicio de sesión correcto reinicia el conteo de intentos", async () => {
  const otra = { correo: `conteo${marca}@ejemplo.co`, password: "ClaveSegura#1" };
  igual((await post("/api/auth/registro", { nombre: "Conteo Intentos", ...otra, autoriza_datos: true })).status, 201, "registro");
  for (let i = 1; i <= 4; i++) await post("/api/auth/login", { correo: otra.correo, password: "equivocada" });
  igual((await post("/api/auth/login", otra)).status, 200, "ingreso correcto");
  for (let i = 1; i <= 4; i++) igual((await post("/api/auth/login", { correo: otra.correo, password: "equivocada" })).status, 401, `nuevo intento ${i}`);
});

let fallos = 0;
for (const c of casos) {
  try {
    await c.fn();
    console.log(`OK    ${c.id}  ${c.nombre}`);
  } catch (e) {
    fallos++;
    console.log(`FALLA ${c.id}  ${c.nombre} — ${e.message}`);
  }
}
console.log(`\n${casos.length - fallos} de ${casos.length} casos superados.`);
process.exit(fallos ? 1 : 0);
