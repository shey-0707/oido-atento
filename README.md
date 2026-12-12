# Oído Atento | Inteligencia artificial para la accesibilidad auditiva

## 1. Sobre el proyecto

**Oído Atento** es una aplicación orientada a personas sordas o con dificultades auditivas. Su objetivo es facilitar la interpretación de los sonidos del entorno mediante inteligencia artificial, proporcionando alertas visuales, mensajes de texto y señales vibratorias.

La aplicación permite identificar sonidos relevantes, obtener información mediante la cámara, consultar transcripciones y facilitar la comunicación con otras personas.

Su diseño busca ofrecer una experiencia accesible y adaptable a dispositivos móviles y computadoras.

## 2. Problema identificado

Las personas con discapacidad auditiva pueden encontrar dificultades para identificar sonidos importantes de su entorno, como alarmas, timbres, bocinas y otras señales acústicas.

Esta situación puede limitar su autonomía, comunicación y capacidad para reconocer determinados acontecimientos cotidianos.

Oído Atento propone una alternativa tecnológica que convierte información sonora en señales visuales y otros recursos accesibles.

## 3. Solución propuesta

La aplicación combina procesamiento de audio, análisis mediante inteligencia artificial y herramientas de accesibilidad.

Su funcionamiento integra:

- Captura y análisis de sonidos mediante el micrófono.
- Identificación de características acústicas.
- Clasificación y descripción de sonidos mediante modelos de inteligencia artificial.
- Alertas visuales y vibratorias.
- Interpretación de imágenes mediante la cámara.
- Transcripción y subtítulos en vivo.
- Historial de acontecimientos detectados.
- Herramientas para facilitar la comunicación.

## 4. Funcionalidades principales

| Módulo | Descripción |
|---|---|
| Escuchar | Analiza el entorno y presenta alertas sobre sonidos detectados. |
| Ver | Utiliza la cámara para interpretar imágenes, carteles y elementos del entorno. |
| Hablar | Facilita la comunicación mediante texto y herramientas de voz. |
| Tu día | Permite consultar el historial de acontecimientos y generar informes con IA. |
| Mis sonidos | Permite registrar sonidos personalizados para reconocerlos posteriormente. |
| Pedir ayuda | Prepara mensajes para compartir con contactos de confianza mediante WhatsApp. |
| Accesibilidad | Ofrece temas visuales, tamaños de letra y señales vibratorias. |

## 5. Arquitectura tecnológica

### 5.1. Arquitectura del prototipo actual

La versión actual combina procesamiento en el navegador, un backend desarrollado en Python y servicios de inteligencia artificial.

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Interfaz | HTML, CSS y JavaScript | Presentación e interacción con el usuario. |
| Aplicación web | FastAPI | Gestiona las solicitudes y la comunicación con los servicios. |
| Procesamiento de audio | Web Audio API | Captura y analiza características acústicas. |
| Inteligencia artificial | Gemini API | Analiza audio, genera transcripciones y aporta contexto. |
| Modelo Gemma | Ollama | Analiza información acústica y ayuda a clasificar sonidos desde el entorno de desarrollo. |
| Almacenamiento local | LocalStorage | Conserva información del perfil, contactos e historial en el dispositivo. |
| Aplicación instalable | PWA | Permite instalar la aplicación desde un navegador compatible. |

### 5.2. Funcionamiento de los modelos de inteligencia artificial

Oído Atento utiliza dos modelos con responsabilidades diferentes:

**Gemma**
- Participa en la interpretación y clasificación de información acústica.
- Trabaja con características obtenidas durante el procesamiento del sonido.
- En el prototipo actual se ejecuta mediante Ollama en el equipo de desarrollo.
- No escucha directamente el audio como una persona.

**Gemini**
- Permite analizar audio mediante servicios de inteligencia artificial en la nube.
- Puede generar transcripciones y descripciones.
- Ayuda a complementar la interpretación cuando se necesita información adicional.

El uso de cada modelo depende del flujo de procesamiento y de las condiciones de detección.

### 5.3. Arquitectura prevista para el despliegue

Para ofrecer Oído Atento mediante un enlace público y permitir el acceso desde diferentes dispositivos, se contempla una arquitectura basada en servicios en la nube.

| Componente | Tecnología prevista | Responsabilidad |
|---|---|---|
| Repositorio | GitHub | Almacenar y gestionar el código fuente. |
| Despliegue | Render | Publicar el backend y proporcionar acceso mediante HTTPS. |
| Backend | Python y FastAPI | Gestionar solicitudes, validaciones e integración con los modelos. |
| Autenticación | Firebase Authentication | Gestionar el registro y acceso de usuarios. |
| Base de datos | Cloud Firestore | Almacenar información de los usuarios de forma centralizada. |
| IA generativa | Gemini API | Procesar audio, imágenes y consultas. |
| Modelo Gemma | Servicio de inferencia remoto | Permitir utilizar Gemma sin instalar Ollama en el dispositivo del usuario. |

**Importante:** esta arquitectura representa el objetivo de despliegue. Los servicios que todavía no se hayan integrado deben considerarse pendientes de implementación y pruebas.

## 6. Tecnologías utilizadas

- **HTML5:** estructura de la aplicación.
- **CSS3:** diseño visual y adaptación a diferentes pantallas.
- **JavaScript:** funcionalidades e interacción.
- **Python:** desarrollo del backend.
- **FastAPI:** creación de servicios y endpoints.
- **Gemini API:** procesamiento mediante inteligencia artificial.
- **Gemma:** modelo de lenguaje utilizado para apoyar la clasificación.
- **Ollama:** ejecución local de Gemma durante el desarrollo.
- **GitHub:** control de versiones y almacenamiento del código.

## 7. Privacidad y seguridad

La protección de la información es un aspecto importante del proyecto.

Se consideran las siguientes medidas para el desarrollo y despliegue:

- Validación de la información recibida.
- Protección de credenciales y claves API.
- Uso de conexiones HTTPS.
- Control de acceso a los datos de cada usuario.
- Protección de la información personal.
- Solicitud de permisos para utilizar el micrófono y la cámara.
- Implementación de reglas de seguridad en la base de datos.

La versión actual utiliza almacenamiento local para determinados datos. La integración de autenticación y almacenamiento centralizado en la nube forma parte del trabajo pendiente.

## 8. Limitaciones actuales

- El reconocimiento de sonidos puede presentar errores en ambientes ruidosos.
- Gemma se ejecuta localmente mediante Ollama en el entorno de desarrollo.
- Algunas funcionalidades dependen de la conexión a internet y de los servicios de inteligencia artificial.
- La disponibilidad de vibración y permisos de micrófono depende del dispositivo y del navegador.
- El historial y determinados datos se conservan localmente en el prototipo.
- La interpretación de sonidos no reemplaza los sistemas certificados de detección de humo, gas u otras emergencias.
- La aplicación requiere pruebas adicionales con usuarios para evaluar su accesibilidad y precisión.

## 9. Objetivo del proyecto

El objetivo es evolucionar Oído Atento hacia una aplicación accesible, segura y disponible públicamente, que permita a personas sordas o con dificultades auditivas interpretar mejor los acontecimientos de su entorno.

Se busca integrar modelos de inteligencia artificial, servicios en la nube y herramientas de accesibilidad para ofrecer una experiencia funcional desde distintos dispositivos.

## 10. Estado del proyecto

**Estado:** prototipo en desarrollo.

Las siguientes etapas contemplan:

- Publicación de la aplicación mediante Render.
- Integración de Firebase Authentication.
- Implementación de Cloud Firestore.
- Acceso remoto a Gemma.
- Protección de credenciales y datos personales.
- Pruebas de funcionamiento en dispositivos móviles y computadoras.
- Evaluación de accesibilidad y precisión de las detecciones.
