// pruebas/generar_carga.mjs
// -----------------------------------------------------------------------------
// Agrega recursos simulados a una base de datos de prueba para medir cómo
// responde la búsqueda con un volumen mayor que el de la demostración.
//
// Uso (con el servidor DETENIDO y sobre una COPIA de la base):
//   REPO_DB=data/carga.db node server/seed.js
//   REPO_DB=data/carga.db node pruebas/generar_carga.mjs 1000
// -----------------------------------------------------------------------------
import { DatabaseSync } from "node:sqlite";

const ruta = process.env.REPO_DB;
if (!ruta) {
  console.error("Defina REPO_DB con la ruta de una base de prueba (no use la base real).");
  process.exit(1);
}
const cantidad = Number(process.argv[2] || 1000);
const db = new DatabaseSync(ruta);

const temas = ["agua", "humedal", "residuos", "reciclaje", "cambio climático", "biodiversidad", "aire", "suelo",
  "energía", "quebrada", "páramo", "árboles nativos", "compostaje", "huerta escolar", "río Bogotá", "fauna"];
const lugares = ["Cajicá", "Sabana Centro", "Cundinamarca", "Colombia", "la institución educativa"];
const tipos = ["guia", "articulo", "normativa", "informe", "material_didactico", "dato_indicador", "video", "otro"];
const autores = ["CAR Cundinamarca", "Alcaldía de Cajicá", "IDEAM", "Docente de Ciencias", "Grupo PRAE", "MinAmbiente"];

let semilla = 7;
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const elegir = (a) => a[Math.floor(azar() * a.length)];

const categorias = db.prepare("SELECT id FROM categorias").all().map((c) => c.id);
const admin = db.prepare("SELECT id FROM usuarios WHERE rol = 'administrador' ORDER BY id LIMIT 1").get().id;
const insDoc = db.prepare(`INSERT INTO documentos (titulo, autor, descripcion, tipo, anio, id_categoria, id_usuario,
  url_externo, estado, id_curador, fecha_revision) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'publicado', ?, datetime('now'))`);
const insEt = db.prepare("INSERT OR IGNORE INTO etiquetas (nombre) VALUES (?)");
const idEt = db.prepare("SELECT id FROM etiquetas WHERE nombre = ?");
const insRel = db.prepare("INSERT OR IGNORE INTO documento_etiquetas (id_documento, id_etiqueta) VALUES (?, ?)");

db.exec("BEGIN");
for (let i = 1; i <= cantidad; i++) {
  const tema = elegir(temas), otro = elegir(temas), lugar = elegir(lugares);
  const r = insDoc.run(
    `Recurso simulado ${i}: ${tema} en ${lugar}`,
    elegir(autores),
    `Documento de prueba de carga sobre ${tema} y ${otro} para proyectos ambientales escolares de ${lugar}.`,
    elegir(tipos),
    2015 + Math.floor(azar() * 12),
    elegir(categorias),
    admin,
    `https://ejemplo.org/recurso-simulado-${i}`,
    admin
  );
  for (const et of [tema, otro]) {
    insEt.run(et);
    insRel.run(Number(r.lastInsertRowid), idEt.get(et).id);
  }
}
db.exec("COMMIT");
const total = db.prepare("SELECT COUNT(*) AS n FROM documentos WHERE estado = 'publicado'").get().n;
console.log(`Listo: ${cantidad} recursos simulados agregados. Publicados en total: ${total}.`);
