"""Oído Atento: Gemini y Gemma mediante servicios remotos.

Gemma se consulta mediante OpenRouter; no requiere Ollama en el dispositivo.
Gemma analiza medidas acústicas y, si está disponible, una imagen. No oye audio.
Gemini analiza el audio cuando corresponde.
"""
import base64
import json
import hashlib
import os
import re
import time
from collections import deque
from pathlib import Path
from typing import Optional

import httpx
import firebase_admin
from firebase_admin import auth as firebase_auth, credentials, firestore
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE = Path(__file__).parent


def _cargar_env():
    f = BASE / ".env"
    if f.exists():
        for linea in f.read_text(encoding="utf-8").splitlines():
            if "=" in linea and not linea.strip().startswith("#"):
                k, v = linea.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


_cargar_env()
MODELO = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
URL_GEMINI = f"https://generativelanguage.googleapis.com/v1beta/models/{MODELO}:generateContent"
URL_OPENROUTER = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "google/gemma-3-4b-it:free")
LIMITE_POR_MIN = int(os.getenv("LIMITE_POR_MIN", "12"))
_llamadas = deque()
_intentos = deque()
_firebase_app = None


def _firebase():
    """Inicializa Firebase Admin usando una credencial privada guardada en Render."""
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app
    raw = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if not raw:
        raise HTTPException(503, "Firebase Admin no está configurado en el servidor.")
    try:
        datos = json.loads(raw)
        try:
            _firebase_app = firebase_admin.get_app()
        except ValueError:
            cred = credentials.Certificate(datos)
            _firebase_app = firebase_admin.initialize_app(cred)
        return _firebase_app
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "No se pudo inicializar Firebase. Revisa la credencial privada en Render.")


def exigir_usuario(authorization: str = Header(default="")):
    """Verifica el token de Firebase y devuelve el UID autenticado."""
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Inicia sesión para continuar.")
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(401, "La sesión no es válida. Inicia sesión nuevamente.")
    try:
        _firebase()
        claims = firebase_auth.verify_id_token(token, check_revoked=True)
        uid = claims.get("uid")
        if not uid:
            raise HTTPException(401, "No se pudo identificar la cuenta.")
        return uid
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(401, "La sesión expiró o no es válida. Inicia sesión nuevamente.")


def _db():
    _firebase()
    return firestore.client()


def _id_elemento(item):
    """ID determinista para que repetir una sincronización no duplique registros."""
    bruto = json.dumps(item, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(bruto.encode("utf-8")).hexdigest()


def _leer_lista(usuario, nombre):
    """Lee el formato antiguo y el formato escalable por documentos individuales."""
    salida = []
    legado = usuario.collection("datos").document(nombre).get()
    if legado.exists:
        items = (legado.to_dict() or {}).get("items", [])
        if isinstance(items, list):
            salida.extend(items)
    refs = usuario.collection("datos").document(nombre).collection("items")
    for doc in refs.stream():
        contenido = (doc.to_dict() or {}).get("contenido")
        if contenido is not None:
            salida.append(contenido)
    unicos = {}
    for item in salida:
        unicos[_id_elemento(item)] = item
    return list(unicos.values())


def _fusionar_lista(usuario, nombre, elementos):
    """Guarda cada elemento por separado; evita el límite de 1 MiB por documento."""
    base = usuario.collection("datos").document(nombre)
    refs = base.collection("items")
    pendientes = {}
    # Migra también registros que ya estuvieran en el documento antiguo.
    legado = base.get()
    if legado.exists:
        antiguos = (legado.to_dict() or {}).get("items", [])
        if isinstance(antiguos, list):
            for item in antiguos:
                pendientes[_id_elemento(item)] = item
    for item in elementos:
        pendientes[_id_elemento(item)] = item
    operaciones = list(pendientes.items())
    for inicio in range(0, len(operaciones), 400):
        lote = _db().batch()
        for doc_id, item in operaciones[inicio:inicio + 400]:
            bruto = json.dumps(item, ensure_ascii=False, default=str).encode("utf-8")
            if len(bruto) > 700_000:
                raise HTTPException(413, "Uno de tus registros es demasiado grande para guardarlo en la nube.")
            lote.set(refs.document(doc_id), {"contenido": item})
        lote.commit()
    return len(operaciones)


def _codigo():
    """Código de acceso opcional (ACCESS_CODE en .env). Protege la cuota de Gemini si compartes el túnel."""
    return os.getenv("ACCESS_CODE", "").strip()


def exigir_codigo(x_access_code: str = Header(default="")):
    c = _codigo()
    if not c:
        return
    ahora = time.time()
    while _intentos and ahora - _intentos[0] > 60:
        _intentos.popleft()
    if len(_intentos) >= 20:
        raise HTTPException(429, "Demasiados intentos. Espera un minuto.")
    if x_access_code != c:
        _intentos.append(ahora)
        raise HTTPException(401, "Código de acceso incorrecto.")


app = FastAPI(title="Oído Atento", dependencies=[])
CATEGORIAS = ["peligro", "llamado", "casa", "calle", "voz", "otro"]

PROMPT_ALERTA = """Eres el oído de una persona sorda en Perú. Escucha el clip de audio y responde SOLO con JSON.
Decide qué sonido predomina y si la persona necesita enterarse ahora.
Categorías: peligro (alarma, sirena, grito de auxilio, vidrio roto), llamado (timbre, golpes en la puerta, alguien la llama o dice su nombre, celular sonando), casa (hervidor, microondas, lavadora, bebé llorando, agua corriendo), calle (bocina de auto o combi, moto, cobrador gritando la ruta), voz (conversación sin llamarla), otro.
"importante" es true para peligro y llamado, y para casa o calle solo si parece requerir atención. Ruido de fondo, música suave o silencio: importante=false.
Nombre de la persona: "{nombre}". Si alguien lo dice, categoria="llamado" y nombre_detectado=true.
Si no estás seguro, pon confianza baja y no inventes. No afirmes que algo es seguro.
Si además hay una foto del entorno, úsala para confirmar o descartar (por ejemplo, un camión retrocediendo o alguien tocando la puerta) y descríbelo en "contexto_visual" en pocas palabras; si no hay foto o no aporta, déjalo vacío.
Formato: {{"sonido": "nombre corto", "categoria": "...", "importante": true|false, "mensaje": "aviso de máximo 8 palabras", "nombre_detectado": true|false, "confianza": "alta|media|baja", "contexto_visual": ""}}"""

PROMPT_GEMMA_ALERTA = """Eres el oído de una persona sorda en Perú. NO tienes el audio: solo estas medidas acústicas de un clip, calculadas en su dispositivo.
Medidas: {medidas}
Guía: alarmas y timbres suelen ser tonos agudos (>1500 Hz) con pulsos repetidos; bocinas, tonos medios sostenidos o con pocos pulsos; golpes en puerta, pulsos graves breves; voz, energía en 100 a 3000 Hz sin pulsos regulares.
Con medidas tan limitadas, tu confianza NUNCA es "alta". Si las medidas no permiten decidir, sonido="Sonido fuerte sin identificar", categoria="otro" e importante=true si el nivel es alto (puede ser algo que ella deba revisar).
Usa tu mejor estimación sin inventar detalles que las medidas no sustentan. Si hay una foto, úsala para confirmar o descartar y descríbela en "contexto_visual" en pocas palabras (vacío si no aporta). Responde SOLO con JSON:
{{"sonido": "nombre corto", "categoria": "peligro|llamado|casa|calle|voz|otro", "importante": true|false, "mensaje": "aviso de máximo 8 palabras", "nombre_detectado": false, "confianza": "media|baja", "contexto_visual": ""}}"""

PROMPT_TRANSCRIBIR = """Transcribe en español lo que se dice en el audio, tal cual, con puntuación. Si hay varias personas, sepáralas con "Persona 1:", "Persona 2:" cuando puedas. Si no hay voz clara, devuelve texto vacío. No inventes. Responde SOLO con JSON: {"texto": "..."}"""

PROMPT_VER = """Eres los ojos y oídos de una persona sorda en Perú. Mira la foto y responde SOLO con JSON.
Dime qué ocurre que a ella le importe: personas que parecen hablarle o llamarla, luces de emergencia, pantallas o letreros, avisos, el entorno en general. Si hay texto legible (carteles, rutas de bus, avisos), cópialo tal cual. No inventes lo que no se ve ni afirmes que algo es seguro.
{pregunta}
Formato: {{"descripcion": "máximo 3 frases cortas", "texto_visible": "texto leído o vacío", "alerta": true|false}}"""

PROMPT_RESUMEN = """Resume en español, en 3 a 5 viñetas cortas, esta conversación transcrita para una persona sorda. Termina con "Pendientes:" si se le pidió algo a ella. No agregues datos que no estén en el texto. Responde SOLO con JSON: {{"resumen": "..."}}

Conversación:
{texto}"""

PROMPT_INFORME = """Eres el asistente de una persona sorda en Perú. Con SOLO este registro de sonidos que detectó la app, escribe un informe corto en español.
Registro (más reciente al final): {eventos}
Responde SOLO con JSON: {{"resumen": "2 a 3 frases sobre qué pasó", "destacados": ["hasta 3 cosas que ella debería saber o revisar"], "patron": "una observación útil si hay repetición (por ejemplo, la bocina sonó varias veces) o vacío"}}
No inventes nada que no esté en el registro y no digas que algo es seguro."""

PROMPT_PREGUNTA = """Eres el asistente de una persona sorda. Responde su pregunta en español, en máximo 3 frases, usando SOLO este registro de lo que escuchó la app. Si la respuesta no está en el registro, di que no lo sabes. No digas que algo es seguro.
Registro de sonidos (más reciente al final): {eventos}
Conversación transcrita: {conversacion}
Pregunta: {pregunta}
Responde SOLO con JSON: {{"respuesta": "..."}}"""


class Clip(BaseModel):
    audio_b64: str
    mime: str = "audio/wav"
    nombre: str = ""
    motor: str = "auto"
    medidas: Optional[dict] = None
    imagen_b64: Optional[str] = None


class Foto(BaseModel):
    imagen_b64: str
    pregunta: str = ""
    motor: str = "auto"


class Texto(BaseModel):
    texto: str
    motor: str = "auto"


class Informe(BaseModel):
    eventos: list = Field(default_factory=list)
    motor: str = "auto"


class Pregunta(BaseModel):
    pregunta: str
    eventos: list = Field(default_factory=list)
    conversacion: str = ""
    motor: str = "auto"


class DatosNube(BaseModel):
    perfil: dict = Field(default_factory=dict)
    historial: list = Field(default_factory=list)
    sonidos: list = Field(default_factory=list)
    transcripcion: list = Field(default_factory=list)


def _limpiar_json(texto):
    return json.loads(re.sub(r"^```(?:json)?|```$", "", texto.strip(), flags=re.M).strip())


def _controlar_limite():
    ahora = time.time()
    while _llamadas and ahora - _llamadas[0] > 60:
        _llamadas.popleft()
    if len(_llamadas) >= LIMITE_POR_MIN:
        raise HTTPException(429, "Muchas consultas seguidas a Gemini. Espera unos segundos.")
    _llamadas.append(ahora)


def _gemini(partes):
    clave = os.getenv("GEMINI_API_KEY", "")
    if not clave:
        raise HTTPException(503, "Falta GEMINI_API_KEY en el archivo .env")
    _controlar_limite()
    cuerpo = {"contents": [{"parts": partes}],
              "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2}}
    try:
        r = httpx.post(URL_GEMINI, json=cuerpo, headers={"x-goog-api-key": clave}, timeout=30)
    except httpx.HTTPError as e:
        raise HTTPException(502, f"No se pudo contactar a Gemini ({type(e).__name__})")
    if r.status_code == 429:
        raise HTTPException(429, "Gemini alcanzó su límite gratuito.")
    if r.status_code != 200:
        raise HTTPException(502, f"Gemini respondió {r.status_code}: {r.text[:160]}")
    try:
        return _limpiar_json(r.json()["candidates"][0]["content"]["parts"][0]["text"])
    except (KeyError, IndexError, ValueError):
        raise HTTPException(502, "Gemini devolvió una respuesta ilegible.")


def _gemma(prompt, imagen_b64=None):
    """Consulta Gemma remotamente mediante la API compatible de OpenRouter."""
    clave = os.getenv("OPENROUTER_API_KEY", "")
    if not clave:
        raise HTTPException(503, "Falta OPENROUTER_API_KEY en las variables de entorno.")

    contenido = [{"type": "text", "text": prompt}]
    if imagen_b64:
        contenido.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/jpeg;base64,{imagen_b64}"}
        })

    encabezados = {
        "Authorization": f"Bearer {clave}",
        "Content-Type": "application/json",
        "X-Title": "Oido Atento"
    }
    referer = os.getenv("OPENROUTER_SITE_URL", "").strip()
    if referer:
        encabezados["HTTP-Referer"] = referer

    try:
        r = httpx.post(
            URL_OPENROUTER,
            headers=encabezados,
            timeout=90,
            json={
                "model": OPENROUTER_MODEL,
                "messages": [{"role": "user", "content": contenido}],
                "temperature": 0.2
            }
        )
    except httpx.HTTPError:
        raise HTTPException(502, "No se pudo contactar al servicio remoto de Gemma.")

    if r.status_code == 401:
        raise HTTPException(503, "OpenRouter rechazó la clave API. Revísala en Render.")
    if r.status_code == 402:
        raise HTTPException(503, "OpenRouter no tiene saldo o cuota disponible para este modelo.")
    if r.status_code == 429:
        raise HTTPException(429, "OpenRouter alcanzó su límite de solicitudes. Inténtalo más tarde.")
    if r.status_code != 200:
        raise HTTPException(502, f"OpenRouter respondió con el código {r.status_code}.")

    try:
        contenido_respuesta = r.json()["choices"][0]["message"]["content"]
        if isinstance(contenido_respuesta, list):
            contenido_respuesta = "".join(
                parte.get("text", "") for parte in contenido_respuesta
                if isinstance(parte, dict)
            )
        if not isinstance(contenido_respuesta, str) or not contenido_respuesta.strip():
            raise ValueError("Respuesta vacía")
        return _limpiar_json(contenido_respuesta)
    except (KeyError, IndexError, TypeError, ValueError):
        raise HTTPException(502, "Gemma devolvió una respuesta vacía o ilegible.")


def _con_respaldo(motor, usar_gemini, usar_gemma):
    """Ejecuta según el motor elegido; en 'auto' Gemma va primero y Gemini es el respaldo."""
    if motor == "gemma":
        return usar_gemma(), "gemma"
    if motor == "gemini":
        return usar_gemini(), "gemini"
    try:
        return usar_gemma(), "gemma"
    except HTTPException as e_gemma:
        try:
            return usar_gemini(), "gemini"
        except HTTPException as e_gemini:
            raise HTTPException(503, f"{e_gemma.detail} | {e_gemini.detail}")


def _parte_audio(clip: Clip):
    if len(clip.audio_b64) > 2_000_000:
        raise HTTPException(413, "El clip es demasiado largo.")
    try:
        base64.b64decode(clip.audio_b64, validate=True)
    except ValueError:
        raise HTTPException(400, "Audio inválido.")
    return {"inline_data": {"mime_type": clip.mime, "data": clip.audio_b64}}


def _validar_imagen(b64):
    if len(b64) > 1_500_000:
        raise HTTPException(413, "La foto es demasiado grande.")
    try:
        base64.b64decode(b64, validate=True)
    except ValueError:
        raise HTTPException(400, "Foto inválida.")
    return b64


def _norm_alerta(r, motor):
    cat = r.get("categoria")
    conf = r.get("confianza", "media")
    if motor == "gemma" and conf == "alta":
        conf = "media"
    return {"sonido": str(r.get("sonido", "Sonido"))[:60],
            "categoria": cat if cat in CATEGORIAS else "otro",
            "importante": bool(r.get("importante")),
            "mensaje": str(r.get("mensaje", ""))[:80],
            "nombre_detectado": bool(r.get("nombre_detectado")),
            "confianza": conf, "motor": motor,
            "contexto_visual": str(r.get("contexto_visual", "") or "")[:120]}


@app.get("/api/estado")
def estado():
    # Indica si las credenciales están configuradas; no garantiza disponibilidad
    # del proveedor ni que el modelo tenga cuota en ese momento.
    return {
        "gemini": bool(os.getenv("GEMINI_API_KEY")),
        "gemma": bool(os.getenv("OPENROUTER_API_KEY")),
        "modelo_gemini": MODELO,
        "modelo_gemma": OPENROUTER_MODEL,
        "requiere_codigo": bool(_codigo())
    }


@app.get("/api/acceso", dependencies=[Depends(exigir_codigo)])
def acceso():
    return {"ok": True}



@app.post("/api/analizar", dependencies=[Depends(exigir_codigo), Depends(exigir_usuario)])
def analizar(clip: Clip):
    nombre = clip.nombre.strip()[:40] or "(no indicado)"
    medidas = json.dumps(clip.medidas or {}, ensure_ascii=False)[:800]
    img = _validar_imagen(clip.imagen_b64) if clip.imagen_b64 else None

    def analizar_gemini():
        partes = [
            {"text": PROMPT_ALERTA.format(nombre=nombre)},
            _parte_audio(clip)
        ]
        if img:
            partes.append({
                "inline_data": {
                    "mime_type": "image/jpeg",
                    "data": img
                }
            })
        return _norm_alerta(_gemini(partes), "gemini")

    def analizar_gemma():
        if not clip.medidas:
            raise HTTPException(
                400,
                "Faltan las medidas acústicas para Gemma."
            )
        resultado = _gemma(
            PROMPT_GEMMA_ALERTA.format(medidas=medidas),
            img
        )
        return _norm_alerta(resultado, "gemma")

    # Si se solicita un motor específico, se respeta la elección.
    if clip.motor == "gemini":
        return analizar_gemini()

    if clip.motor == "gemma":
        return analizar_gemma()

    # Modo automático: ambos modelos aportan su análisis.
    resultados = {}
    errores = {}

    try:
        resultados["gemini"] = analizar_gemini()
    except HTTPException as e:
        errores["gemini"] = e.detail

    try:
        resultados["gemma"] = analizar_gemma()
    except HTTPException as e:
        errores["gemma"] = e.detail

    if not resultados:
        raise HTTPException(
            503,
            f"No fue posible analizar el sonido. "
            f"Gemini: {errores.get('gemini', 'Sin respuesta')}. "
            f"Gemma: {errores.get('gemma', 'Sin respuesta')}."
        )

    if len(resultados) == 1:
        motor, resultado = next(iter(resultados.items()))
        principal = dict(resultado)
        principal["motor"] = motor
        principal["coinciden"] = None
        principal["resultado_gemini"] = resultados.get("gemini")
        principal["resultado_gemma"] = resultados.get("gemma")
        principal["nota"] = (
            f"Solo respondió {motor}. "
            "El otro modelo no estuvo disponible."
        )
        return principal

    gemini = resultados["gemini"]
    gemma = resultados["gemma"]

    coinciden = (
        gemini["categoria"] == gemma["categoria"]
    )

    # Gemini escucha el audio; Gemma aporta una segunda opinión.
    principal = dict(gemini)
    principal["motor"] = "gemini+gemma"
    principal["coinciden"] = coinciden
    principal["resultado_gemini"] = gemini
    principal["resultado_gemma"] = gemma

    if not coinciden:
        principal["conflicto"] = True
        principal["nota"] = (
            "Los modelos discrepan. Revisa ambas interpretaciones."
        )
    else:
        principal["conflicto"] = False
        principal["nota"] = "Ambos modelos coinciden en la categoría."

    # No ocultar una posible alerta importante detectada por Gemma.
    if gemma["importante"] and not principal["importante"]:
        principal["importante"] = True
        principal["nota"] += (
            " Gemma detectó una posible alerta que requiere revisión."
        )

    return principal

@app.post("/api/ver", dependencies=[Depends(exigir_codigo), Depends(exigir_usuario)])
def ver(f: Foto):
    img = _validar_imagen(f.imagen_b64)
    pregunta = f"La persona pregunta: {f.pregunta.strip()[:200]}" if f.pregunta.strip() else ""
    p = PROMPT_VER.format(pregunta=pregunta)
    def g():
        return _gemini([{"text": p}, {"inline_data": {"mime_type": "image/jpeg", "data": img}}])
    r, motor = _con_respaldo(f.motor, g, lambda: _gemma(p, img))
    return {"descripcion": str(r.get("descripcion", "")).strip(),
            "texto_visible": str(r.get("texto_visible", "") or "").strip(),
            "alerta": bool(r.get("alerta")), "motor": motor}


@app.post("/api/transcribir", dependencies=[Depends(exigir_codigo), Depends(exigir_usuario)])
def transcribir(clip: Clip):
    # Gemma no oye audio: la transcripción es solo de Gemini.
    r = _gemini([{"text": PROMPT_TRANSCRIBIR}, _parte_audio(clip)])
    return {"texto": str(r.get("texto", "")).strip(), "motor": "gemini"}


@app.post("/api/resumir", dependencies=[Depends(exigir_codigo), Depends(exigir_usuario)])
def resumir(t: Texto):
    if len(t.texto.strip()) < 20:
        raise HTTPException(400, "Aún hay muy poco texto para resumir.")
    p = PROMPT_RESUMEN.format(texto=t.texto[:12000])
    r, motor = _con_respaldo(t.motor, lambda: _gemini([{"text": p}]), lambda: _gemma(p))
    return {"resumen": str(r.get("resumen", "")).strip(), "motor": motor}


@app.post("/api/preguntar", dependencies=[Depends(exigir_codigo), Depends(exigir_usuario)])
def preguntar(q: Pregunta):
    if not q.pregunta.strip():
        raise HTTPException(400, "Escribe una pregunta.")
    p = PROMPT_PREGUNTA.format(
        eventos=json.dumps(q.eventos[-25:], ensure_ascii=False)[:4000],
        conversacion=q.conversacion[-3000:] or "(vacía)",
        pregunta=q.pregunta[:300])
    r, motor = _con_respaldo(q.motor, lambda: _gemini([{"text": p}]), lambda: _gemma(p))
    return {"respuesta": str(r.get("respuesta", "")).strip(), "motor": motor}


@app.post("/api/informe", dependencies=[Depends(exigir_codigo), Depends(exigir_usuario)])
def informe(i: Informe):
    if len(i.eventos) < 2:
        raise HTTPException(400, "Aún hay pocos sonidos registrados para un informe.")
    p = PROMPT_INFORME.format(eventos=json.dumps(i.eventos[-60:], ensure_ascii=False)[:6000])
    r, motor = _con_respaldo(i.motor, lambda: _gemini([{"text": p}]), lambda: _gemma(p))
    dest = r.get("destacados", [])
    dest = [str(x)[:140] for x in dest][:3] if isinstance(dest, list) else []
    return {"resumen": str(r.get("resumen", "")).strip(), "destacados": dest,
            "patron": str(r.get("patron", "") or "").strip(), "motor": motor}


@app.get("/api/datos")
def obtener_datos(uid: str = Depends(exigir_usuario)):
    """Devuelve únicamente los datos pertenecientes a la cuenta autenticada."""
    db = _db()
    usuario = db.collection("usuarios").document(uid)
    perfil_doc = usuario.get()
    perfil = (perfil_doc.to_dict() or {}).get("perfil", {}) if perfil_doc.exists else {}
    historial = _leer_lista(usuario, "historial")
    sonidos = _leer_lista(usuario, "sonidos")
    transcripcion = _leer_lista(usuario, "transcripcion")
    # Mantiene el orden cronológico del historial y de la transcripción.
    historial.sort(key=lambda x: int(x.get("ts", 0) or 0))
    return {"existe": bool(perfil_doc.exists or historial or sonidos or transcripcion),
            "perfil": perfil, "historial": historial, "sonidos": sonidos,
            "transcripcion": transcripcion}


@app.put("/api/datos")
def guardar_datos(datos: DatosNube, uid: str = Depends(exigir_usuario)):
    """Sincroniza los datos del usuario; nunca borra datos locales del navegador."""
    permitidos = {"nombre", "contactos", "tema", "fuente", "motor", "idioma", "listo"}
    perfil = {k: v for k, v in datos.perfil.items() if k in permitidos}
    if len(datos.historial) > 5000 or len(datos.sonidos) > 1000 or len(datos.transcripcion) > 5000:
        raise HTTPException(413, "Hay demasiados datos para sincronizar en una sola operación.")
    for coleccion in (datos.historial, datos.sonidos):
        if any(not isinstance(item, dict) for item in coleccion):
            raise HTTPException(400, "El formato de los datos no es válido.")
    if any(not isinstance(item, str) or len(item) > 12000 for item in datos.transcripcion):
        raise HTTPException(400, "El formato de la transcripción no es válido.")
    paquete = {"perfil": perfil, "historial": datos.historial,
               "sonidos": datos.sonidos, "transcripcion": datos.transcripcion}
    tamano = len(json.dumps(paquete, ensure_ascii=False, default=str).encode("utf-8"))
    if tamano > 4_000_000:
        raise HTTPException(413, "La sincronización es demasiado grande. Tus datos siguen en este dispositivo; vuelve a intentarlo con una conexión estable.")
    db = _db()
    usuario = db.collection("usuarios").document(uid)
    usuario.set({"perfil": perfil, "actualizado": firestore.SERVER_TIMESTAMP}, merge=True)
    # Cada elemento se guarda en un documento independiente. La fusión es
    # idempotente y no elimina registros que otro dispositivo haya sincronizado.
    _fusionar_lista(usuario, "historial", datos.historial)
    _fusionar_lista(usuario, "sonidos", datos.sonidos)
    _fusionar_lista(usuario, "transcripcion", datos.transcripcion)
    return {"ok": True, "guardados": {"historial": len(datos.historial),
            "sonidos": len(datos.sonidos), "transcripcion": len(datos.transcripcion)}}


@app.get("/manifest.json")
def manifiesto():
    return FileResponse(BASE / "static" / "manifest.json", media_type="application/manifest+json")


@app.get("/sw.js")
def service_worker():
    return FileResponse(BASE / "static" / "sw.js", media_type="text/javascript")


@app.get("/icon-{tam}.png")
def icono(tam: int):
    f = BASE / "static" / f"icon-{tam}.png"
    if tam not in (192, 512) or not f.exists():
        raise HTTPException(404, "No existe")
    return FileResponse(f)


app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


@app.get("/")
def inicio():
    return FileResponse(BASE / "static" / "index.html")
