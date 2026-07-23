/**
 * Items del cuestionario TAM corto (rediseño 2026-06-22).
 * 9 ítems Likert 1-5 sobre CampusBot (la facilidad de uso la cubre el SUS).
 * Subescalas: UP (utilidad), IUF (intención de uso), SG (satisfacción).
 * Las claves coinciden con columnas existentes de evaluation_results (up1-3, iuf1-3, sg1-3).
 */

export type TamCodigo =
  | "UP1" | "UP2" | "UP3"
  | "IUF1" | "IUF2" | "IUF3"
  | "SG1" | "SG2" | "SG3";

export type TamSubescala = "UP" | "IUF" | "SG";

export interface TamItem {
  codigo: TamCodigo;
  subescala: TamSubescala;
  texto: string;
}

export const TAM_ITEMS: TamItem[] = [
  // UP — Utilidad percibida
  { codigo: "UP1", subescala: "UP", texto: "El chatbot me ayudó a entender el proceso de homologación." },
  { codigo: "UP2", subescala: "UP", texto: "El chatbot me dio información precisa y confiable." },
  { codigo: "UP3", subescala: "UP", texto: "El chatbot me ahorró tiempo comparado con otros canales." },

  // IUF — Intención de uso
  { codigo: "IUF1", subescala: "IUF", texto: "Usaría el chatbot de nuevo si tuviera otra duda académica." },
  { codigo: "IUF2", subescala: "IUF", texto: "Recomendaría el chatbot a otro estudiante." },
  { codigo: "IUF3", subescala: "IUF", texto: "Prefiero el chatbot sobre ir a ventanilla o escribir un correo." },

  // SG — Satisfacción general
  { codigo: "SG1", subescala: "SG", texto: "En general, estoy satisfecho/a con la experiencia de consulta." },
  { codigo: "SG2", subescala: "SG", texto: "La información que recibí resolvió mis dudas sobre homologación." },
  { codigo: "SG3", subescala: "SG", texto: "Calificaría mi experiencia general como positiva." },
];

/** Preguntas de preferencia (comparan PDF vs CampusBot tras usar ambos). */
export type PrefCodigo = "pref_rapidez" | "pref_seguridad" | "pref_futuro";
export type PrefValor = "pdf" | "campusbot" | "igual";

export interface PrefItem {
  codigo: PrefCodigo;
  texto: string;
}

export const PREF_ITEMS: PrefItem[] = [
  { codigo: "pref_rapidez", texto: "¿Con cuál encontraste la respuesta más rápido?" },
  { codigo: "pref_seguridad", texto: "¿Con cuál te sentiste más seguro/a de tu respuesta?" },
  { codigo: "pref_futuro", texto: "Si mañana tuvieras otra duda, ¿cuál usarías?" },
];

export const PREF_OPCIONES: { valor: PrefValor; label: string }[] = [
  { valor: "pdf", label: "El PDF" },
  { valor: "campusbot", label: "CampusBot" },
  { valor: "igual", label: "Igual / No estoy seguro" },
];

export const PREGUNTA_ABIERTA =
  "¿Qué fue lo más útil y qué mejorarías de CampusBot?";

export const ESCALA_LIKERT = [
  { valor: 1, label: "Totalmente en desacuerdo" },
  { valor: 2, label: "En desacuerdo" },
  { valor: 3, label: "Ni de acuerdo ni en desacuerdo" },
  { valor: 4, label: "De acuerdo" },
  { valor: 5, label: "Totalmente de acuerdo" },
];
