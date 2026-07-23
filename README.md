<div align="center">

# CampusBot-UTI

**Asistente virtual multimodal con Generación Aumentada por Recuperación (RAG)
para la consulta de la normativa de homologación de estudios**

Facultad de Ingeniería · Universidad Tecnológica Indoamérica · Sede Quito

<br>

<img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.2-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
<img alt="React" src="https://img.shields.io/badge/React-19.2-61DAFB?style=for-the-badge&logo=react&logoColor=black">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
<img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL%20+%20pgvector-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white">
<img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white">
<img alt="Ollama" src="https://img.shields.io/badge/Ollama-modelos%20locales-000000?style=for-the-badge&logo=ollama&logoColor=white">

</div>

---

## Descripción

CampusBot-UTI responde consultas sobre el trámite de homologación de estudios apoyándose
**exclusivamente en la normativa institucional**. No opera como un chatbot reactivo de preguntas
sueltas, sino como un **agente-guía**: reconoce en qué paso del trámite se encuentra el estudiante,
qué información ya ha proporcionado y qué le falta, y conduce la conversación hasta resolver el
procedimiento.

Toda la inferencia se ejecuta sobre **modelos de lenguaje de pesos abiertos alojados en
infraestructura de la propia institución**. Ninguna consulta ni dato de estudiante se envía a
servicios de terceros.

| Característica | Detalle |
| :--- | :--- |
| Canales de atención | Interfaz web, avatar 3D con voz y bot de mensajería |
| Fundamentación | RAG sobre 183 fragmentos de normativa vectorizada |
| Modelos | Gemma 4 12B (por defecto) y Qwen3 14B, seleccionables |
| Vectorización | bge-m3, 1024 dimensiones, multilingüe |
| Base vectorial | PostgreSQL con pgvector, índice HNSW |
| Soberanía de datos | Inferencia y almacenamiento en servidores institucionales |

---

## Arquitectura

```mermaid
flowchart TB
    subgraph CLIENTE ["Canales de atención"]
        direction LR
        W["Interfaz web"]
        A["Avatar 3D con voz"]
        T["Mensajería"]
    end

    subgraph APP ["Aplicación · Next.js sobre Docker"]
        direction TB
        SEC["Capa de seguridad<br/><i>límite de peticiones · moderación</i>"]
        RAG["Motor RAG<br/><i>vectorización · caché · recuperación</i>"]
        AG["Lógica del agente-guía<br/><i>estado del trámite</i>"]
        SEC --> RAG --> AG
    end

    PG[("PostgreSQL + pgvector<br/><i>corpus normativo vectorizado</i>")]
    OL["Servidor de inferencia · GPU institucional<br/><i>Ollama · bge-m3 · Gemma 4 · Qwen3</i>"]

    CLIENTE <==> APP
    RAG <--> PG
    RAG <-.->|"túnel SSH cifrado"| OL

    classDef cli fill:#eef2ff,stroke:#4338ca,color:#1e1b4b
    classDef app fill:#f5f3ff,stroke:#6d28d9,color:#2e1065
    classDef inf fill:#fff7ed,stroke:#c2410c,color:#431407
    class W,A,T cli
    class SEC,RAG,AG app
    class PG,OL inf
```


### Recorrido de una consulta

```mermaid
flowchart TD
    Q["Consulta del estudiante"] --> S["Capa de seguridad<br/><i>filtro de inyección de instrucciones y moderación</i>"]
    S --> E["Vectorización de la consulta<br/><i>bge-m3 · 1024 dimensiones</i>"]
    E --> C{"¿Existe en caché semántico?<br/><i>coseno ≥ 0,88</i>"}
    C -->|Sí| R["Respuesta reutilizada<br/><i>sin nueva inferencia</i>"]
    C -->|No| V["Búsqueda vectorial<br/><i>pgvector · HNSW · 12 candidatos</i>"]
    V --> SEL["Selección por similitud<br/><i>se conservan los 10 más cercanos</i>"]
    SEL --> CTX["Ensamblado del contexto<br/><i>fragmentos + documento, artículo y página</i>"]
    CTX --> GEN["Generación fundamentada<br/><i>Gemma 4 12B o Qwen3 14B</i>"]
    GEN --> OUT["Entrega por canal<br/><i>texto incremental · voz · mensajería</i>"]
```

La similitud entre la consulta y cada fragmento se mide con la **similitud del coseno**:

$$\mathrm{sim}(\mathbf{a},\mathbf{b}) = \cos\theta = \frac{\mathbf{a}\cdot\mathbf{b}}{\lVert\mathbf{a}\rVert\,\lVert\mathbf{b}\rVert}$$

Se emplea esta medida en lugar de la distancia euclidiana porque solo atiende a la dirección de los
vectores: un fragmento extenso y uno breve que traten el mismo asunto obtienen una puntuación
equivalente.

---

## Estructura del repositorio

```
.
├── campus-bot/            Aplicación Next.js (interfaz, API, motor RAG, agente)
│   ├── src/app/api/       Rutas de servidor: chat, evaluación, panel, voz, mensajería
│   ├── src/components/    Interfaz, avatar 3D y módulo de evaluación
│   ├── src/lib/           RAG, vectorización, modelos, seguridad, métricas, análisis
│   └── public/            Recursos estáticos, modelo 3D e instructivo
├── ingestor/              Procesamiento del corpus normativo y carga vectorial
├── db/                    Esquema de la base de datos y migraciones
├── docs-md/               Corpus normativo en formato estructurado
├── tunnel/                Contenedor auxiliar del túnel SSH hacia la GPU
└── docker-compose.yml     Orquestación de los servicios
```

---

## Puesta en marcha

### Requisitos

- Docker y Docker Compose
- Un servidor con Ollama accesible, con los modelos `bge-m3`, `gemma4:12b` y `qwen3:14b`
- Node.js 20 o superior, únicamente para el desarrollo local

### Despliegue con contenedores

```bash
git clone https://github.com/j03l1725/CAMPUS_BOT.git
cd CAMPUS_BOT

cp .env.example .env      # completar las variables antes de continuar
docker compose up -d --build
```

El archivo `.env.example` documenta cada variable requerida. **Ningún valor real de credenciales
se versiona en este repositorio.**

### Carga del corpus normativo

```bash
docker compose run --rm ingestor
```

El ingestor recorre los documentos de `docs-md/`, los fragmenta respetando la jerarquía de
encabezados de la normativa, calcula el vector de cada fragmento con bge-m3 y los almacena en
PostgreSQL junto con sus metadatos de trazabilidad (documento, sección, artículo y página).

### Desarrollo local

```bash
cd campus-bot
npm install
npm run dev
```

---

## Módulo de evaluación

El repositorio incluye el instrumento con el que se validó el sistema ante usuarios reales,
diseñado como un estudio **intra-sujeto**: cada participante resuelve tareas equivalentes con el
instructivo en PDF y con el asistente, en orden contrabalanceado.

- **Portal del participante**: máquina de estados que conduce el recorrido
  `registro → tareas cronometradas → usabilidad (SUS) → aceptación (TAM) → completado`.
- **Panel de administración**: gestión de participantes, corrección de aciertos, cálculo del
  informe y exportación de datos.
- **Métricas de operación**: cada consulta registra los fragmentos recuperados, la similitud
  obtenida y los tiempos de respuesta, sin almacenar datos personales del estudiante.

---

## Consideraciones de privacidad

- Las credenciales se gestionan por variables de entorno y no forman parte del repositorio.
- Los datos de los participantes de la evaluación se recogieron de forma anonimizada.
- La inferencia se ejecuta en infraestructura institucional, de modo que las consultas de los
  estudiantes no se transmiten a proveedores externos.

---

## Créditos

Desarrollado por **Joel Sebastián Morales Játiva** como Trabajo de Integración Curricular para la
carrera de Ingeniería en Tecnologías de la Información.

Tutora: **Ing. Blanca Liliana Topón Visarrea**

Universidad Tecnológica Indoamérica · Facultad de Ingeniería · Quito, Ecuador · 2026
