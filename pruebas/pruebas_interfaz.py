# pruebas/pruebas_interfaz.py
# -----------------------------------------------------------------------------
# Pruebas de la interfaz en el navegador (Playwright). Recorren las pantallas
# como lo haría un usuario: buscar, filtrar, abrir una ficha, iniciar sesión,
# proponer un recurso, revisarlo como curador, jugar el quiz y comprobar que el
# catálogo se adapta a un celular (360 px) y a una tableta (768 px).
#
# Uso: base recién sembrada y servidor encendido (por defecto en el puerto 3999)
#   pip install playwright && python -m playwright install chromium
#   python pruebas/pruebas_interfaz.py               (BASE=http://... para otra dirección)
# Variable opcional NAVEGADOR: chromium (por defecto), firefox o webkit.
# -----------------------------------------------------------------------------
import asyncio, os, time
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://localhost:3999")
NAVEGADOR = os.environ.get("NAVEGADOR", "chromium")
EJECUTABLE = os.environ.get("CHROME")  # ruta opcional a un Chrome instalado
marca = str(int(time.time()))
casos = []


def caso(codigo, nombre):
    def deco(fn):
        casos.append((codigo, nombre, fn))
        return fn
    return deco


async def entrar(pg, correo, clave):
    await pg.goto(BASE + "/login.html")
    await pg.fill("#correo", correo)
    await pg.fill("#password", clave)
    await pg.click("#form-login button[type=submit]")
    await pg.wait_for_url(lambda u: "login.html" not in u, timeout=8000)


async def salir(pg):
    await pg.goto(BASE + "/index.html")
    await pg.click("#btn-salir")
    await pg.wait_for_selector("text=Iniciar sesión")


@caso("UI-01", "El catálogo muestra los recursos publicados al abrir la página")
async def _(pg):
    await pg.goto(BASE + "/index.html")
    await pg.wait_for_selector(".tarjeta-doc")
    n = await pg.locator(".tarjeta-doc").count()
    assert n >= 9, f"se esperaban al menos 9 tarjetas y hay {n}"


@caso("UI-02", "La búsqueda sin tildes («cajica») encuentra recursos de «Cajicá»")
async def _(pg):
    await pg.goto(BASE + "/index.html")
    await pg.fill("#input-buscar", "cajica")
    await pg.press("#input-buscar", "Enter")
    await pg.wait_for_timeout(800)
    textos = await pg.locator(".tarjeta-doc").all_inner_texts()
    assert textos and any("Cajicá" in t for t in textos), "no aparecen recursos de Cajicá"


@caso("UI-03", "El filtro por tipo deja solo recursos de ese tipo")
async def _(pg):
    await pg.goto(BASE + "/index.html")
    await pg.wait_for_selector(".tarjeta-doc")
    await pg.select_option("#filtro-tipo", "normativa")
    await pg.wait_for_timeout(800)
    textos = await pg.locator(".tarjeta-doc").all_inner_texts()
    assert textos and all("Normativa" in t for t in textos), "el filtro mostró otros tipos"


@caso("UI-04", "La ficha de un recurso muestra su información y valoración")
async def _(pg):
    await pg.goto(BASE + "/index.html")
    await pg.wait_for_selector(".tarjeta-doc a")
    titulo = (await pg.locator(".tarjeta-doc h3 a").first.inner_text()).strip()
    await pg.locator(".tarjeta-doc h3 a").first.click()
    await pg.wait_for_selector("#contenido-detalle h1, #contenido-detalle h2")
    texto = await pg.inner_text("#contenido-detalle")
    assert titulo in texto, "la ficha no muestra el título del recurso"
    assert "valor" in texto.lower() and "Comentarios" in texto, "faltan valoración o comentarios"


@caso("UI-05", "Un visitante sin sesión no ve las opciones de publicar ni de administrar")
async def _(pg):
    await pg.goto(BASE + "/index.html")
    nav = await pg.inner_text("#navbar")
    assert "Administración" not in nav and "Curaduría" not in nav and "Iniciar sesión" in nav


@caso("UI-06", "Con datos incorrectos el inicio de sesión muestra un mensaje y no entra")
async def _(pg):
    await pg.goto(BASE + "/login.html")
    await pg.fill("#correo", "admin@repo-interactiva.co")
    await pg.fill("#password", "clave-equivocada")
    await pg.click("#form-login button[type=submit]")
    await pg.wait_for_timeout(800)
    assert "login.html" in pg.url and (await pg.inner_text("#mensaje")).strip(), "no se mostró el error"


@caso("UI-07", "Un estudiante nuevo se registra con su grado y queda con sesión iniciada")
async def _(pg):
    await pg.goto(BASE + "/registro.html")
    await pg.fill("#nombre", "Estudiante Interfaz")
    await pg.fill("#correo", f"ui{marca}@prueba.co")
    await pg.fill("#institucion", "I.E. de prueba")
    await pg.select_option("#grado", "10")
    await pg.fill("#password", "Prueba#2026")
    await pg.check("#autoriza")
    await pg.click("#form-registro button[type=submit]")
    await pg.wait_for_url(lambda u: "registro.html" not in u, timeout=8000)
    assert "Estudiante Interfaz" in await pg.inner_text("#navbar")
    await salir(pg)


@caso("UI-08", "El estudiante propone un recurso y queda «En revisión», fuera del catálogo")
async def _(pg):
    await entrar(pg, "estudiante@repo-interactiva.co", "Visitante#2026")
    await pg.goto(BASE + "/panel.html")
    await pg.fill("#doc-titulo", f"Propuesta de interfaz {marca}")
    await pg.fill("#doc-descripcion", "Recurso creado por la prueba de interfaz.")
    await pg.select_option("#doc-tipo", "guia")
    await pg.wait_for_function("document.querySelectorAll('#doc-categoria option').length > 1")
    await pg.select_option("#doc-categoria", index=1)
    await pg.set_input_files("#doc-archivo", {"name": "guia.txt", "mimeType": "text/plain", "buffer": b"Guia de prueba"})
    await pg.click("#btn-guardar")
    await pg.wait_for_selector(f"text=Propuesta de interfaz {marca}", timeout=8000)
    assert "revisión" in (await pg.inner_text("#tabla-mis-documentos")).lower()
    await pg.goto(BASE + "/index.html")
    await pg.fill("#input-buscar", f"interfaz {marca}")
    await pg.press("#input-buscar", "Enter")
    await pg.wait_for_timeout(800)
    assert await pg.locator(".tarjeta-doc").count() == 0, "la propuesta apareció sin revisión"
    await salir(pg)


@caso("UI-09", "El docente curador aprueba la propuesta y aparece en el catálogo")
async def _(pg):
    await entrar(pg, "docente@repo-interactiva.co", "Docente#2026")
    await pg.goto(BASE + "/curaduria.html")
    tarjeta = pg.locator("article", has_text=f"Propuesta de interfaz {marca}")
    await tarjeta.locator("[data-aprobar]").click()
    await pg.wait_for_selector("text=aprobado", timeout=8000)
    await pg.goto(BASE + "/index.html")
    await pg.fill("#input-buscar", f"interfaz {marca}")
    await pg.press("#input-buscar", "Enter")
    await pg.wait_for_timeout(800)
    assert await pg.locator(".tarjeta-doc").count() == 1, "el recurso aprobado no está en el catálogo"
    await salir(pg)


@caso("UI-10", "Devolver sin observación muestra un aviso y no devuelve el recurso")
async def _(pg):
    await entrar(pg, "docente@repo-interactiva.co", "Docente#2026")
    await pg.goto(BASE + "/curaduria.html")
    await pg.wait_for_timeout(800)
    botones = pg.locator("[data-devolver]")
    if await botones.count() == 0:
        await salir(pg)
        return  # no hay pendientes en la cola: el caso no aplica
    antes = await botones.count()
    await botones.first.click()
    await pg.wait_for_timeout(500)
    assert "observación" in (await pg.inner_text("#mensaje")).lower()
    assert await pg.locator("[data-devolver]").count() == antes
    await salir(pg)


@caso("UI-11", "El quiz presenta preguntas y al responder muestra la retroalimentación")
async def _(pg):
    await pg.goto(BASE + "/juego-quiz.html")
    await pg.click("#btn-empezar")
    await pg.wait_for_selector("#quiz-opciones button")
    await pg.locator("#quiz-opciones button").first.click()
    await pg.wait_for_timeout(600)
    assert (await pg.inner_text("#quiz-retroalimentacion")).strip(), "no hubo retroalimentación"


@caso("UI-12", "El administrador ve el tablero de indicadores")
async def _(pg):
    await entrar(pg, "admin@repo-interactiva.co", "Admin#2026")
    await pg.goto(BASE + "/admin.html")
    await pg.wait_for_selector("text=Tablero de indicadores")
    await pg.wait_for_timeout(800)
    assert "Documentos" in await pg.inner_text("body")
    await salir(pg)


async def sin_desborde(pg, ancho):
    await pg.set_viewport_size({"width": ancho, "height": 800})
    await pg.goto(BASE + "/index.html")
    await pg.wait_for_selector(".tarjeta-doc")
    sobra = await pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    await pg.set_viewport_size({"width": 1280, "height": 800})
    assert sobra <= 1, f"la página se desborda {sobra} px a lo ancho"


@caso("UI-13", "En un celular (360 px) el catálogo no se desborda a lo ancho")
async def _(pg):
    await sin_desborde(pg, 360)


@caso("UI-14", "En una tableta (768 px) el catálogo no se desborda a lo ancho")
async def _(pg):
    await sin_desborde(pg, 768)


async def principal():
    async with async_playwright() as p:
        tipo = getattr(p, NAVEGADOR)
        opciones = {"headless": True}
        if EJECUTABLE and NAVEGADOR == "chromium":
            opciones.update(executable_path=EJECUTABLE, args=["--no-sandbox"])
        nav = await tipo.launch(**opciones)
        pg = await nav.new_page(viewport={"width": 1280, "height": 800})
        errores_js = []
        pg.on("pageerror", lambda e: errores_js.append(str(e)))
        print(f"Repo Interactiva - pruebas de interfaz ({len(casos)} casos) en {NAVEGADOR} contra {BASE}\n")
        fallos = 0
        for codigo, nombre, fn in casos:
            try:
                await fn(pg)
                print(f"  OK    {codigo}  {nombre}")
            except Exception as e:
                fallos += 1
                print(f"FALLA   {codigo}  {nombre}\n          -> {str(e).splitlines()[0]}")
        print(f"\nErrores de JavaScript en las páginas: {len(errores_js)}")
        for e in errores_js[:5]:
            print("   ", e)
        print(f"Resultado: {len(casos) - fallos} de {len(casos)} casos superados.")
        await nav.close()


asyncio.run(principal())
