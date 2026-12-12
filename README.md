# Oído Atento v5 (prototipo móvil)

App web instalable (PWA) para personas sordas o con dificultad auditiva. Escucha el entorno y avisa en el celular con color, texto grande y vibración distinta por tipo de sonido; ve con la cámara, transcribe y ayuda a comunicarse con otras personas.

## Qué hay de nuevo en la v5\n- **Diseño renovado** inspirado en la organización visual de Rumbo, con tarjetas más claras, mejor espaciado y navegación adaptable.\n- **Tema automático** que sigue la preferencia del dispositivo, además de claro, oscuro y alto contraste.\n- **Selector de idioma de interfaz**: español, inglés y quechua (beta). Las respuestas de IA y transcripciones pueden conservar el idioma del contenido original.\n- **Tutorial interactivo** con pasos para conocer Escuchar, Ver, Hablar, Tu día, Mis sonidos y Pedir ayuda.\n\n## Qué ya incluía la v4
- **Acceso con código** (opcional): pon `ACCESS_CODE` en `.env` y nadie que no lo sepa podrá gastar tu cuota de Gemini, aunque tenga el enlace del túnel. Tiene límite de intentos.
- **Configuración inicial en 5 pasos**: bienvenida, tu nombre, contactos de confianza, tema y tamaño de letra, y permisos. El perfil se guarda solo en el celular.
- **Rediseño**: botón central que late al escuchar, 3 temas (oscuro, claro y alto contraste), 3 tamaños de letra, íconos y navegación de 5 pestañas.
- **Botón «Pedir ayuda»**: prepara un mensaje de WhatsApp para tus contactos de confianza, con tu ubicación si tú lo eliges. Tú lo revisas y lo envías; la app no envía nada sola y no llama a emergencias.
- **Tu día**: el historial se conserva en el celular, con filtros por tipo, contadores, y un **informe con IA** (Gemma primero) que resume qué pasó y si hay algún patrón.
- **Subtítulos en vivo** en letra grande en el modo Conversación.
- **Perfil**: nombre, contactos, motor de IA, «Mis sonidos», pruebas sin micrófono y «Cerrar sesión y borrar datos».

## Quién hace qué
| Pieza | Dónde corre | Qué hace |
|---|---|---|
| Filtro de volumen y medidas (FFT) | Celular (navegador) | Decide cuándo analizar y calcula frecuencia, pulsos y bandas |
| Mis sonidos | Celular (localStorage) | Reconoce sonidos que tú le enseñas, sin IA ni internet |
| **Gemma (Ollama)** | **Laptop** | **Decide primero**: razona sobre las medidas y la foto; resume, responde preguntas, hace el informe y explica imágenes |
| Gemini | Nube | Escucha el audio cuando Gemma duda o hay voz; transcribe; confirma con la foto |

Flujo de cada sonido: Mis sonidos → Gemma → (si Gemma duda, la categoría es «voz» u «otro», o no responde) Gemini escucha el clip. La etiqueta muestra quién respondió: «Tu sonido», «Gemma local», «Gemma → Gemini», «Gemini».

## Ejecutar (Windows, PowerShell)
```
py -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env      # pega tu GEMINI_API_KEY, revisa GEMMA_MODEL con: ollama list, y elige un ACCESS_CODE
py -m uvicorn main:app --host 0.0.0.0 --port 8000
```
En la laptop: http://localhost:8000 (Chrome o Edge). Si cambiaste archivos de la app, recarga con Ctrl+F5 para que el service worker traiga la versión nueva.

## Usarla en el celular (necesita https)
El micrófono y la cámara del celular solo funcionan en https:
1. Instala cloudflared y ejecuta en otra terminal: `cloudflared tunnel --url http://localhost:8000`
2. Abre en el celular la dirección `https://…trycloudflare.com`, escribe tu código de acceso y haz la configuración inicial.
3. En Chrome del celular: menú → «Instalar app».
Gemma sigue corriendo en la laptop (el celular es el micrófono, la cámara y la pantalla). **El túnel es público mientras esté abierto: define `ACCESS_CODE` y ciérralo con Ctrl+C al terminar.**

## Guion de demo (3 minutos)
1. Abre la app instalada: entras con tu código y se ve la pantalla de inicio con tu nombre.
2. «Empezar a escuchar» con la cámara de contexto encendida.
3. «Mis sonidos» (Perfil): enseña el timbre; reprodúcelo y sale «Tu sonido».
4. Reproduce una alarma o bocina: responde Gemma («Gemma local») con «Se ve: …».
5. Di tu nombre: Gemma duda → Gemini escucha → «Gemma → Gemini».
6. Pestaña Ver: apunta a un cartel; lo explica y lo lee.
7. Pestaña Tu día: filtra por «Peligro» y pulsa «Informe con IA».
8. Botón «Pedir ayuda»: muestra el mensaje preparado para WhatsApp (sin enviarlo).

## Límites (dilos con honestidad)
- Gemma no oye audio: clasifica con medidas acústicas, así que sus estimaciones son aproximadas y por eso Gemini confirma cuando duda. No transcribe.
- Gemma corre en la laptop, no en el celular. Un modelo dentro del propio celular requeriría Google AI Edge y no está hecho.
- Para que Gemma vea fotos, el modelo de Ollama debe tener visión (por ejemplo gemma3 de 4b o más).
- El perfil, los contactos y el historial se guardan en el navegador del celular, sin cifrar. El «código de acceso» protege la cuota de IA, no es una cuenta de usuario ni protege tus datos.
- «Pedir ayuda» solo prepara el mensaje; no envía nada solo, no llama a emergencias y WhatsApp debe estar instalado.
- Si bloqueas la pantalla, el navegador puede dejar de usar el micrófono. La vibración funciona en Android (Chrome), no en iPhone.
- Mis sonidos es una huella simple: sonidos parecidos o ruido de fondo pueden confundirla.
- No probado con personas sordas. No sustituye detectores de humo o gas.
- Declara en el Writeup las librerías y modelos usados (FastAPI, httpx, Uvicorn, Gemini, Gemma con Ollama, Web Audio API, cloudflared) y que partes del código se generaron con ayuda de Claude.
\n\n## Nota de idioma\nLa selección de idioma traduce las etiquetas principales de navegación y configuración. Los textos generados por Gemini/Gemma y algunos mensajes de diagnóstico pueden permanecer en español o en el idioma detectado; la traducción integral de resultados de IA requiere una fase adicional de pruebas lingüísticas, especialmente para quechua.\n