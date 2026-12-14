# Registro de cambios (Changelog)

Todas las versiones siguen el esquema `MAJOR.MINOR`. Este archivo documenta la evolución del proyecto a través de sus fases CDIO (Concebir, Diseñar, Implementar, Operar).

## [2.1] — Protección de datos personales y bloqueo de intentos
### Agregado
- Aviso de privacidad en el registro (Ley 1581 de 2012 y Decreto 1377 de 2013) con casilla obligatoria de autorización; para menores de edad, la autorización la da el acudiente. La plataforma guarda la fecha de la autorización (RNF-04).
- Bloqueo de la cuenta durante 15 minutos después de 5 intentos fallidos seguidos de inicio de sesión (respuesta HTTP 429).
- Migración automática: las bases existentes reciben las columnas nuevas sin perder registros.
- Script `pruebas/pruebas_privacidad.mjs` con 5 casos (`npm run test:privacidad`).

## [2.0] — Curaduría, participación y pruebas automatizadas
### Agregado
- Curaduría de recursos: estudiantes y docentes proponen; un curador aprueba o devuelve con observación obligatoria; el recurso corregido vuelve a revisión. El administrador publica directamente.
- Año y etiquetas de cada recurso, con filtros en el catálogo.
- Comentarios y valoraciones de 1 a 5 (una por usuario y recurso).
- Grado del estudiante en el registro, el perfil y el tablero (datos por grado).
- Exportación del registro de uso en CSV, sin nombres ni correos.
- Enlaces de video limitados a YouTube y Vimeo, con incrustación en la ficha.
- Migración automática de las bases de datos 1.x sin pérdida de registros; once tablas en total.
- Script de datos de demostración (`npm run seed`) y 45 pruebas funcionales (`npm test`).
### Cambiado
- El tablero de indicadores y la exportación son exclusivos del administrador (antes respondían sin sesión).
- El registro público siempre crea cuentas de rol visitante; el rol docente lo asigna el administrador.
- El ranking de juegos muestra solo el primer nombre y la inicial del apellido.
- Un recurso publicado que su autor modifica vuelve a revisión.

## [1.3] — Contenido, cuentas y acabado profesional
### Agregado
- Catálogo semilla ampliado de 2 a 12 documentos de demostración, distribuidos en las seis categorías temáticas.
- Búsqueda del catálogo insensible a tildes y mayúsculas (función SQL `sin_tildes`).
- Autoservicio de perfil: cambio de contraseña y edición de nombre/institución (`/perfil.html`).
- Recuperación de contraseña asistida por administrador (contraseña temporal generada desde el panel de administración).
- Página institucional "Acerca de" (`/acerca.html`).
- Página 404 personalizada, `robots.txt` y `sitemap.xml`.
- Favicon de marca en todas las páginas.
- Licencia MIT y este archivo de registro de cambios.

## [1.2] — Módulo de aprendizaje interactivo
### Agregado
- Quiz ambiental con banco de 30 preguntas (5 por categoría), corregidas y explicadas en el servidor.
- Juego de clasificación de residuos (arrastrar y soltar, compatible con mouse y pantallas táctiles).
- Ranking de puntajes e historial de partidas por usuario.
- Soporte de videos de YouTube/Vimeo como tipo de recurso, embebidos en la página de detalle.
- Sugerencia de recursos relacionados por categoría en la página de detalle de un documento.
- Resumen de aprendizaje interactivo en el tablero de administración.

## [1.1] — Tablero de indicadores ampliado
### Agregado
- Tendencia de consultas de los últimos 14 días (gráfico de línea en SVG).
- Distribución de documentos por tipo de recurso (gráfico de anillo).
- Distribución de usuarios por rol.
- Tabla de actividad reciente (últimas 10 consultas/descargas).
- Variación semanal en los indicadores clave (KPI).

## [1.0] — Versión inicial
### Agregado
- Catálogo público con búsqueda y filtros por categoría y tipo de recurso.
- Autenticación con tres perfiles (administrador, docente, visitante) y sesiones por token.
- Publicación, edición y eliminación de recursos (docente/administrador).
- Gestión de categorías y usuarios desde el panel de administración.
- Tablero de indicadores base (documentos, usuarios, consultas, descargas).
- Base de datos SQLite autocontenida (módulo nativo `node:sqlite`), sin dependencias externas.
