# Repo Interactiva

Biblioteca digital y repositorio de información ambiental para la educación media en Cajicá, Cundinamarca.
Proyecto de grado de Ingeniería de Sistemas (UNAD), desarrollado con el marco CDIO y un proceso iterativo e incremental.

Versión actual: **2.0**. Funciona solo con Node.js y sus módulos nativos (`http`, `crypto`, `node:sqlite`): no requiere instalar paquetes.

## Requisitos
- Node.js 22.5 o superior (`node -v`).

## Uso
```
npm start                 # servidor en http://localhost:3000 (otro puerto: PORT=3001 npm start)
npm run seed              # reinicia la base de demostración (borra lo registrado; detenga el servidor antes)
npm test                  # 45 pruebas funcionales (servidor en el puerto 3999, base recién sembrada)
```
En Windows (PowerShell) el puerto se define con `$env:PORT=3999; npm start`.

Para las pruebas: `npm run seed`, luego `PORT=3999 npm start` en una terminal y `npm test` en otra.

La primera vez, el sistema crea la base de datos (`data/repo-interactiva.db`) con 6 categorías, 3 cuentas de demostración,
12 recursos publicados, una propuesta de estudiante en revisión y el banco de 30 preguntas del quiz.
Si encuentra una base de la versión 1.x, la actualiza sin perder registros.

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@repo-interactiva.co | Admin#2026 |
| Docente (curador) | docente@repo-interactiva.co | Docente#2026 |
| Visitante / estudiante | estudiante@repo-interactiva.co | Visitante#2026 |

## Funciones principales
- Catálogo público con búsqueda sin tildes y filtros por categoría, tipo, año y etiqueta.
- Ficha del recurso con descarga o video incrustado (solo YouTube y Vimeo), valoración de 1 a 5 y comentarios.
- Estudiantes y docentes proponen recursos; un curador (docente o administrador) los aprueba o los devuelve con observación obligatoria. El administrador publica directamente.
- Perfil con grado, cambio de contraseña y recuperación asistida por el administrador.
- Tablero de indicadores (por grado, curaduría y aprendizaje) y exportación CSV del uso, sin nombres ni correos.
- Módulo de aprendizaje: quiz ambiental (corregido en el servidor) y juego de clasificación de residuos, con ranking.

## Estructura
```
server/        API REST (router, controladores, base de datos, semilla)
public/        Cliente HTML, CSS y JavaScript sin bibliotecas
pruebas/       Pruebas funcionales automatizadas
data/          Base de datos SQLite (se crea sola)
uploads/       Archivos cargados
```

Licencia MIT.

## Pruebas adicionales (versión 2.6 del documento)

Con el servidor encendido en el puerto 3999 sobre una base recién creada (`npm run seed`):

- `npm test`: 45 pruebas funcionales de la API.
- `npm run test:privacidad`: 5 pruebas del aviso de privacidad y del bloqueo tras 5 intentos fallidos (versión 2.1).
- `python pruebas/pruebas_interfaz.py`: 14 pruebas de la interfaz en el navegador. Requiere `pip install playwright` y `python -m playwright install chromium`. Variables opcionales: `BASE` (dirección del servidor).
- Prueba de carga, sobre una copia de la base:
  1. `REPO_DB=data/carga.db npm run seed`
  2. `REPO_DB=data/carga.db node pruebas/generar_carga.mjs 1000`
  3. Encender el servidor con `REPO_DB=data/carga.db PORT=3999 npm start`
  4. `BASE=http://localhost:3999 node pruebas/prueba_carga.mjs`

## Copias de seguridad

Toda la información está en `data/repo-interactiva.db` y en la carpeta `uploads/`. Para respaldar con el servidor encendido:

```
sqlite3 data/repo-interactiva.db ".backup respaldos/repo-$(date +%Y%m%d).db"
cp -r uploads respaldos/uploads-$(date +%Y%m%d)
```
