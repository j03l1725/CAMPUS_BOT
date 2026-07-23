/**
 * Tareas cronometradas de la evaluación (rediseño 2026-06-22, diseño intra-sujeto).
 * Reemplazan al test de conocimiento TC-H como medida principal.
 *
 * Cada participante resuelve las 4 tareas: 2 con el PDF instructivo y 2 con CampusBot,
 * con el ORDEN contrabalanceado para anular el efecto de práctica.
 *
 * Por cada tarea se registra: tiempo (segundos) hasta entregar la respuesta y acierto (1/0).
 * Respuestas verificadas contra el contenido real del trámite (ver evaluacion-items.ts y
 * las correcciones de la experta del 2026-06-08). PENDIENTE: validación final de la
 * experta sobre arancel y plazos vigentes (T4).
 */

export type Canal = "pdf" | "campusbot";
export type OrdenContrabalance = "O1" | "O2";

export interface TareaEval {
  id: "T1" | "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8";
  enunciado: string;
  /** Respuesta modelo para el corrector (acierto = 1/0). */
  respuestaModelo: string;
  /** Palabras/ideas clave que debe contener una respuesta correcta. */
  claves: string[];
}

/**
 * 8 tareas verificables, ancladas al Reglamento de Homologación SO-02-008-CSU-2024
 * (validadas con la experta, 2026-06-28). 4 se resuelven con el instructivo PDF y 4
 * con CampusBot, según el orden contrabalanceado (ver canalDeTarea).
 */
export const TAREAS: TareaEval[] = [
  {
    id: "T1",
    enunciado:
      "¿Qué documentos necesitas presentar para solicitar una homologación por análisis de contenidos?",
    respuestaModelo:
      "Solicitud dirigida al Decano, Director o Coordinador; copia de cédula y certificado de votación; copia del título de bachiller; récord académico de origen (notas, créditos u horas y periodo); plan de estudios y malla curricular certificados; certificado de no haber cursado tercera matrícula; y comprobante de pago del arancel.",
    claves: ["solicitud", "récord académico", "malla", "arancel"],
  },
  {
    id: "T2",
    enunciado:
      "Una persona aprobó su carrera hace 12 años. ¿Qué tipo de homologación le corresponde y por qué?",
    respuestaModelo:
      "Validación de conocimientos, porque pasaron más de 10 años desde que aprobó (se rinde un examen teórico-práctico). Dentro de 10 años correspondería análisis comparativo de contenidos.",
    claves: ["validación de conocimientos", "10 años"],
  },
  {
    id: "T3",
    enunciado:
      "¿Dónde se presenta la solicitud de homologación y quién la aprueba al final?",
    respuestaModelo:
      "Se presenta en el Área de Admisiones o Centros de Información (dirigida al Decano, Director o Coordinador). La aprueba el Decano o Director de la facultad o el Coordinador de programa, con el informe de una comisión.",
    claves: ["admisiones", "coordina", "decano"],
  },
  {
    id: "T4",
    enunciado: "¿Cuánto tarda aproximadamente el trámite y tiene algún costo?",
    respuestaModelo:
      "Alrededor de 17 días hábiles por análisis de contenidos (hasta 30 días hábiles por validación de conocimientos), y sí tiene costo: un arancel de inscripción de 100 dólares.",
    claves: ["días", "arancel", "100"],
  },
  {
    id: "T5",
    enunciado:
      "¿Cuáles son los tres tipos o mecanismos de homologación que ofrece la universidad?",
    respuestaModelo:
      "Análisis comparativo de contenidos, validación de conocimientos y validación por ejercicio profesional.",
    claves: ["análisis comparativo", "validación de conocimientos", "ejercicio profesional"],
  },
  {
    id: "T6",
    enunciado:
      "Alguien con 11 años de experiencia laboral en el área, pero sin estudios universitarios previos, ¿por qué mecanismo puede homologar?",
    respuestaModelo:
      "Por validación por ejercicio profesional, que reconoce la experiencia laboral en el campo (mínimo 10 años en carreras técnicas).",
    claves: ["ejercicio profesional", "experiencia"],
  },
  {
    id: "T7",
    enunciado:
      "Para homologar una materia por análisis de contenidos, ¿qué porcentaje de equivalencia se necesita y cuál es la nota mínima para aprobarla?",
    respuestaModelo:
      "Al menos 80% de equivalencia en contenidos y una nota mínima de 7 sobre 10.",
    claves: ["80", "siete", "7"],
  },
  {
    id: "T8",
    enunciado:
      "¿Hasta qué porcentaje de los créditos de tu carrera puedes homologar por validación de conocimientos o por ejercicio profesional?",
    respuestaModelo: "Hasta el 50% del total de créditos de la carrera.",
    claves: ["50", "cincuenta"],
  },
];

/**
 * Asignación contrabalanceada de canal por tarea (4 PDF + 4 CampusBot).
 *  - O1: PDF = {T1, T3, T5, T7}; CampusBot = {T2, T4, T6, T8}
 *  - O2: al revés.
 * Se alterna por orden de registro (impar -> O1, par -> O2) para que cada tarea
 * se resuelva por PDF en la mitad de participantes y por el bot en la otra mitad.
 */
const PDF_EN_O1: ReadonlySet<string> = new Set(["T1", "T3", "T5", "T7"]);
export function canalDeTarea(orden: OrdenContrabalance, tareaId: TareaEval["id"]): Canal {
  const pdfEnO1 = PDF_EN_O1.has(tareaId);
  if (orden === "O1") return pdfEnO1 ? "pdf" : "campusbot";
  return pdfEnO1 ? "campusbot" : "pdf";
}

/** Devuelve el orden contrabalanceado a partir de un contador de participantes (1-based). */
export function ordenPorContador(n: number): OrdenContrabalance {
  return n % 2 === 1 ? "O1" : "O2";
}

export const TAREAS_TOTAL = TAREAS.length;

/** Normaliza texto para comparar: minúsculas, sin tildes ni signos, espacios colapsados. */
function normaliza(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Calificación automática (best-effort) de una tarea: marca acierto si la respuesta
 * contiene al menos la mitad de las palabras/ideas clave. Es una SUGERENCIA: el
 * facilitador puede corregirla en el panel. Devuelve null si la respuesta está vacía.
 */
export function calificarTarea(tareaId: TareaEval["id"], respuesta: string): boolean | null {
  const tarea = TAREAS.find((t) => t.id === tareaId);
  if (!tarea) return null;
  const r = normaliza(respuesta || "");
  if (!r) return null;
  const aciertos = tarea.claves.filter((c) => r.includes(normaliza(c))).length;
  return aciertos >= Math.ceil(tarea.claves.length / 2);
}

/**
 * Cobertura de palabras/ideas clave en la respuesta: fracción 0..1 de `claves`
 * presentes. Mide la CALIDAD/detalle de la respuesta (no solo acierto 1/0).
 * Devuelve null si la respuesta está vacía o la tarea no existe.
 */
export function coberturaClaves(tareaId: string, respuesta: string | null): number | null {
  const tarea = TAREAS.find((t) => t.id === tareaId);
  if (!tarea) return null;
  const r = normaliza(respuesta || "");
  if (!r) return null;
  const presentes = tarea.claves.filter((c) => r.includes(normaliza(c))).length;
  return presentes / tarea.claves.length;
}

/** Cuenta palabras de un texto (0 si vacío). Para medir el detalle de la respuesta. */
export function contarPalabras(respuesta: string | null): number {
  const t = (respuesta || "").trim();
  return t ? t.split(/\s+/).length : 0;
}
