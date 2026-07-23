/**
 * SUS — System Usability Scale (rediseño 2026-06-22), aplicada solo sobre CampusBot.
 * 10 ítems Likert 1-5 (alternan positivo/negativo). Produce un único puntaje 0-100.
 * Referencia: ≈68 = promedio; >68 mejor que el promedio; >80 excelente.
 */

export interface SusItem {
  /** 1-based; impares = positivos, pares = negativos. */
  numero: number;
  texto: string;
  positivo: boolean;
}

export const SUS_ITEMS: SusItem[] = [
  { numero: 1, positivo: true, texto: "Creo que me gustaría usar CampusBot con frecuencia." },
  { numero: 2, positivo: false, texto: "Encontré CampusBot innecesariamente complejo." },
  { numero: 3, positivo: true, texto: "Pensé que CampusBot era fácil de usar." },
  { numero: 4, positivo: false, texto: "Creo que necesitaría ayuda de un técnico para poder usar CampusBot." },
  { numero: 5, positivo: true, texto: "Las funciones de CampusBot estaban bien integradas." },
  { numero: 6, positivo: false, texto: "Pensé que había demasiada inconsistencia en CampusBot." },
  { numero: 7, positivo: true, texto: "Imagino que la mayoría de la gente aprendería a usar CampusBot muy rápido." },
  { numero: 8, positivo: false, texto: "Encontré CampusBot incómodo o engorroso de usar." },
  { numero: 9, positivo: true, texto: "Me sentí seguro/a al usar CampusBot." },
  { numero: 10, positivo: false, texto: "Necesité aprender muchas cosas antes de poder usar CampusBot." },
];

export const SUS_ESCALA = [
  { valor: 1, label: "Totalmente en desacuerdo" },
  { valor: 2, label: "En desacuerdo" },
  { valor: 3, label: "Ni de acuerdo ni en desacuerdo" },
  { valor: 4, label: "De acuerdo" },
  { valor: 5, label: "Totalmente de acuerdo" },
];

/**
 * Calcula el puntaje SUS 0-100 a partir de las 10 respuestas (valores 1-5).
 * Ítems positivos (impares): aporta (valor - 1). Ítems negativos (pares): aporta (5 - valor).
 * Suma 0-40, multiplicada por 2,5.
 * @param respuestas mapa { numeroItem: valor } con los 10 ítems.
 */
export function puntajeSUS(respuestas: Record<number, number>): number | null {
  const valores = SUS_ITEMS.map((it) => respuestas[it.numero]);
  if (valores.some((v) => typeof v !== "number" || v < 1 || v > 5)) return null;
  let suma = 0;
  for (const it of SUS_ITEMS) {
    const v = respuestas[it.numero];
    suma += it.positivo ? v - 1 : 5 - v;
  }
  return suma * 2.5;
}

export function interpretarSUS(puntaje: number): string {
  if (puntaje >= 80) return "Excelente";
  if (puntaje >= 68) return "Bueno (sobre el promedio)";
  if (puntaje >= 51) return "Aceptable (bajo el promedio)";
  return "Pobre";
}

export const SUS_TOTAL_ITEMS = SUS_ITEMS.length;
