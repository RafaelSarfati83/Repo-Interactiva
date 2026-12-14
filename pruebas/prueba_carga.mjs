// pruebas/prueba_carga.mjs
// -----------------------------------------------------------------------------
// Prueba de carga del catálogo: varios usuarios simultáneos que buscan, filtran,
// paginan y abren fichas de recursos. Mide el tiempo de respuesta (mediana,
// percentil 95 y máximo), las peticiones por segundo y los errores.
//
// Uso: con el servidor encendido sobre la base de carga (ver generar_carga.mjs)
//   BASE=http://localhost:3999 node pruebas/prueba_carga.mjs
// Variables opcionales: USUARIOS (lista separada por comas, por defecto 1,10,25,50)
// y PETICIONES (peticiones por usuario, por defecto 40).
// -----------------------------------------------------------------------------
const BASE = process.env.BASE || "http://localhost:3999";
const niveles = (process.env.USUARIOS || "1,10,25,50").split(",").map(Number);
const porUsuario = Number(process.env.PETICIONES || 40);

const terminos = ["agua", "cajica", "humedal", "reciclaje", "climatico", "paramo", "rio bogota", "compostaje"];
let semilla = 11;
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const elegir = (a) => a[Math.floor(azar() * a.length)];

async function idsPublicados() {
  const r = await fetch(`${BASE}/api/documentos?size=50`);
  const j = await r.json();
  return { ids: j.data.documentos.map((d) => d.id), total: j.data.total };
}

function peticionAzar(ids) {
  const x = azar();
  if (x < 0.4) return { tipo: "búsqueda", ruta: `/api/documentos?q=${encodeURIComponent(elegir(terminos))}` };
  if (x < 0.6) return { tipo: "filtro", ruta: `/api/documentos?categoria=${1 + Math.floor(azar() * 6)}&anio=${2015 + Math.floor(azar() * 12)}` };
  if (x < 0.75) return { tipo: "paginación", ruta: `/api/documentos?page=${1 + Math.floor(azar() * 20)}` };
  return { tipo: "ficha", ruta: `/api/documentos/${elegir(ids)}` };
}

const percentil = (v, p) => v[Math.min(v.length - 1, Math.ceil((p / 100) * v.length) - 1)];

async function nivel(usuarios, ids) {
  const tiempos = [];
  const porTipo = {};
  let errores = 0;
  const inicio = performance.now();
  await Promise.all(
    Array.from({ length: usuarios }, async () => {
      for (let i = 0; i < porUsuario; i++) {
        const p = peticionAzar(ids);
        const t0 = performance.now();
        try {
          const r = await fetch(BASE + p.ruta);
          await r.arrayBuffer();
          if (!r.ok) errores++;
        } catch (e) {
          errores++;
        }
        const ms = performance.now() - t0;
        tiempos.push(ms);
        (porTipo[p.tipo] = porTipo[p.tipo] || []).push(ms);
      }
    })
  );
  const duracion = (performance.now() - inicio) / 1000;
  tiempos.sort((a, b) => a - b);
  return {
    usuarios,
    peticiones: tiempos.length,
    mediana: percentil(tiempos, 50),
    p95: percentil(tiempos, 95),
    maximo: tiempos[tiempos.length - 1],
    porSegundo: tiempos.length / duracion,
    errores,
    porTipo: Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, percentil(v.sort((a, b) => a - b), 50)])),
  };
}

const { ids, total } = await idsPublicados();
console.log(`Prueba de carga contra ${BASE} · ${total} recursos publicados · ${porUsuario} peticiones por usuario\n`);
console.log("Usuarios  Peticiones  Mediana(ms)  P95(ms)  Máximo(ms)  Pet/s  Errores");
const resultados = [];
for (const u of niveles) {
  const r = await nivel(u, ids);
  resultados.push(r);
  console.log(
    `${String(u).padStart(8)}  ${String(r.peticiones).padStart(10)}  ${r.mediana.toFixed(1).padStart(11)}  ${r.p95.toFixed(1).padStart(7)}  ${r.maximo.toFixed(1).padStart(10)}  ${r.porSegundo.toFixed(0).padStart(5)}  ${String(r.errores).padStart(7)}`
  );
}
console.log("\nMediana por tipo de petición (nivel más alto):", resultados.at(-1).porTipo);
if (process.env.JSON) console.log(JSON.stringify({ total, resultados }));
