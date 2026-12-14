// server/utils/body.js
// -----------------------------------------------------------------------------
// Lector del cuerpo de la petición para JSON. Se limita el tamaño máximo para
// evitar solicitudes desproporcionadas (RNF-07 - tiempo de respuesta adecuado).
// Los archivos cargados se envían codificados en base64 dentro del JSON,
// evitando así la necesidad de un parser multipart/form-data adicional.
// -----------------------------------------------------------------------------
"use strict";

const MAX_BODY_BYTES = 20 * 1024 * 1024; // 20 MB (~15 MB de archivo original en base64)

function leerJSON(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Cuerpo de la solicitud demasiado grande"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(Object.assign(new Error("JSON inválido en el cuerpo de la solicitud"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

module.exports = { leerJSON, MAX_BODY_BYTES };
