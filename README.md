# Oído Atento v6 — Gemma remoto con OpenRouter

Aplicación web/PWA de accesibilidad auditiva. Convierte sonidos relevantes del entorno en alertas visuales y ofrece herramientas de cámara, transcripción y consulta del historial.

## Arquitectura de esta versión

- **Frontend:** HTML, CSS y JavaScript en `static/`.
- **Backend:** FastAPI (`main.py`).
- **Gemma:** API remota de OpenRouter. El usuario final no necesita instalar Ollama.
- **Gemini:** API de Google para analizar audio y transcribir voz.
- **Despliegue previsto:** Render conectado al repositorio GitHub.

Gemma recibe medidas acústicas calculadas por el navegador y, opcionalmente, una imagen. Gemma no escucha el audio directamente. Gemini sí recibe el clip de audio cuando corresponde.

## Ejecutar localmente

1. Instala Python 3.10 o superior.
2. Crea y activa un entorno virtual.
3. Instala dependencias:
   `pip install -r requirements.txt`
4. Copia `.env.example` como `.env` y completa las claves necesarias.
5. Ejecuta:
   `uvicorn main:app --host 0.0.0.0 --port 8000`
6. Abre `http://localhost:8000`.

## Variables de entorno

| Variable | Uso |
|---|---|
| `GEMINI_API_KEY` | Clave privada de Gemini. |
| `GEMINI_MODEL` | Modelo Gemini; por defecto `gemini-2.5-flash`. |
| `OPENROUTER_API_KEY` | Clave privada de OpenRouter para Gemma. |
| `OPENROUTER_MODEL` | Identificador del modelo disponible en OpenRouter. |
| `OPENROUTER_SITE_URL` | URL pública opcional de la aplicación. |
| `ACCESS_CODE` | Código compartido opcional para limitar el acceso. |
| `LIMITE_POR_MIN` | Límite básico de solicitudes a Gemini por minuto. |

**No subas `.env` ni claves privadas a GitHub.** Configura las claves en Render → Environment. El modelo gratuito puede tener límites, cambiar disponibilidad o no aceptar imágenes en determinados momentos; verifica el modelo en OpenRouter antes de desplegar.

## Configuración de Render

- Runtime: Python 3.
- Build command: `pip install -r requirements.txt`.
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`.
- Root directory: vacío si `main.py`, `requirements.txt` y `static/` están en la raíz del repositorio.

Configura al menos `GEMINI_API_KEY` y `OPENROUTER_API_KEY` en las variables de entorno de Render. `ACCESS_CODE` es opcional; si se usa, la interfaz pedirá ese código.

## Funciones conservadas

- Escucha y análisis de sonidos desde el navegador.
- Análisis acústico con Gemma y respaldo/confirmación con Gemini.
- Cámara y descripción contextual.
- Transcripción y subtítulos.
- Resumen, preguntas e informe del historial.
- Preferencias de interfaz, tutorial y navegación de la versión v5.

## Límites importantes

- Esta versión **no implementa** registro de usuarios con Firebase Authentication ni persistencia en Cloud Firestore. El perfil, contactos e historial siguen siendo locales al navegador.
- `ACCESS_CODE` es un código compartido, no una cuenta por persona ni un sistema completo de autorización.
- El endpoint `/api/estado` informa si las claves están configuradas; no confirma que el proveedor esté disponible ni que tenga cuota.
- El funcionamiento de micrófono y cámara requiere permisos del navegador y, en producción, HTTPS. La escucha en segundo plano y la vibración dependen del dispositivo y del navegador.
- Las alertas son una ayuda de accesibilidad y no sustituyen alarmas certificadas ni sistemas de emergencia.

## Privacidad y seguridad

Mantén las claves en variables de entorno. Antes de usar con público real, completa autenticación individual, reglas de acceso, validación de entradas y límites por usuario; define también una política de privacidad y retención de audio/imágenes conforme a la normativa aplicable en Perú.
