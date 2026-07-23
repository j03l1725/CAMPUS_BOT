/**
 * Test de Conocimiento sobre Homologacion (TC-H).
 * Basado en la matriz de la seccion 2.2 del Plan_Evaluacion_CampusBot_UTI.md.
 *
 * CORRECCIONES DE LA EXPERTA APLICADAS (2026-06-08): se aplicaron las indicaciones
 * de la coordinadora de homologaciones (ver documentacion/2026-06-08_correcciones-
 * test-evaluacion/). Cambios marcados con comentarios "// EXPERTA Pn:". Resumen:
 *   - P1: homologar para continuar una CARRERA (no "materias").
 *   - P5: umbral de 10 años define el tipo (≤10 analisis comparativo / >10 validacion).
 *   - P7: validacion aplica al superar 10 años del proyecto formativo.
 *   - P8: no obligatoriamente presencial; depende de la modalidad (virtual -> virtual).
 *   - P10/P11: es un "proceso"; arranca con asesor -> inscripcion -> arancel -> documentacion.
 *   - P14: tiempos en DIAS (~5 a 30), no semanas/meses.
 *   - P15: "inversion" (no "costo"); arancel por inscripcion.
 *   - P18: item ELIMINADO -> el test queda con 19 items (numero 18 omitido a proposito).
 *   - P19: aplica a universidad extranjera (no solo Colombia).
 *
 * PENDIENTE de validacion final de la coordinadora (IVC de Lawshe) antes del pretest:
 * confirmar las opciones "correct" y los modelos de respuesta de los items situacionales.
 */

export type Dimension = "D1" | "D2" | "D3" | "D4" | "D5";
export type ItemTipo = "MC" | "VF" | "SITUACIONAL" | "ORDENAMIENTO";

export interface BaseItem {
  number: number;
  dimension: Dimension;
  tipo: ItemTipo;
  enunciado: string;
  /** Maximo: 5 puntos por item. */
  puntos: 5;
  /** True si la respuesta puede ser auto-corregida. */
  autoCorregible: boolean;
}

export interface MCItem extends BaseItem {
  tipo: "MC";
  opciones: { letra: "a" | "b" | "c" | "d"; texto: string }[];
  correcta: "a" | "b" | "c" | "d";
  autoCorregible: true;
}

export interface VFItem extends BaseItem {
  tipo: "VF";
  /** Respuesta correcta de la afirmacion. */
  correctaVF: "V" | "F";
  /** Justificacion modelo (referencia para correctores). */
  justificacionModelo: string;
  autoCorregible: false;
}

export interface SituacionalItem extends BaseItem {
  tipo: "SITUACIONAL";
  /** Rubrica con respuesta esperada para correctores. */
  respuestaModelo: string;
  autoCorregible: false;
}

export interface OrdenamientoItem extends BaseItem {
  tipo: "ORDENAMIENTO";
  pasos: string[];
  ordenCorrecto: number[]; // indices que representan el orden correcto (1-based)
  autoCorregible: true;
}

export type TestItem = MCItem | VFItem | SituacionalItem | OrdenamientoItem;

export const TEST_ITEMS: TestItem[] = [
  // ===== D1. Requisitos y documentacion =====
  {
    number: 1,
    dimension: "D1",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    // EXPERTA P1: el estudiante busca homologar para continuar una CARRERA en la UTI (no "materias" sueltas).
    enunciado:
      "Un estudiante viene de otra universidad ecuatoriana y quiere homologar sus estudios para continuar su carrera en la UTI. ¿Cual de los siguientes documentos NO es obligatorio para iniciar el proceso?",
    opciones: [
      { letra: "a", texto: "Record academico de la universidad de origen" },
      { letra: "b", texto: "Carta de recomendacion de un profesor" },
      { letra: "c", texto: "Silabos o contenidos minimos de las materias aprobadas" },
      { letra: "d", texto: "Malla curricular de la carrera de origen" },
    ],
    correcta: "b",
  },
  {
    number: 2,
    dimension: "D1",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    enunciado:
      "¿Cual de estos es un documento obligatorio para presentar la solicitud de homologacion?",
    opciones: [
      { letra: "a", texto: "Certificado medico actualizado" },
      { letra: "b", texto: "Solicitud formal dirigida a la coordinacion de carrera" },
      { letra: "c", texto: "Constancia de practicas pre-profesionales" },
      { letra: "d", texto: "Carta de la familia respaldando el tramite" },
    ],
    correcta: "b",
  },
  {
    number: 3,
    dimension: "D1",
    tipo: "VF",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Afirmacion: 'Los silabos o contenidos minimos de las materias cursadas en la universidad de origen son requisito obligatorio para que la coordinacion pueda comparar contenidos.' Marca V o F y justifica.",
    correctaVF: "V",
    justificacionModelo:
      "Verdadero. Los silabos permiten realizar el analisis comparativo de contenidos para determinar si la materia cumple con los criterios para homologar (ver Instructivo de Homologacion).",
  },
  {
    number: 4,
    dimension: "D1",
    tipo: "SITUACIONAL",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Caso: Andres trae el record academico oficial de su universidad anterior, pero NO tiene los silabos de las materias. ¿Que documento le falta y que debe hacer? Explica brevemente.",
    respuestaModelo:
      "Le faltan los silabos o contenidos minimos. Debe solicitarlos a la universidad de origen (secretaria academica), idealmente con sello/firma. Sin este documento la coordinacion no puede iniciar el analisis comparativo.",
  },
  {
    number: 5,
    dimension: "D1",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    // EXPERTA P5: hacer explicito el TIPO de homologacion segun los 10 años del proyecto formativo:
    //  - Analisis comparativo de contenidos: hasta 10 años de aprobado.
    //  - Validacion de conocimientos: mas de 10 años de aprobado.
    enunciado:
      "El tiempo desde que el estudiante aprobo su proyecto formativo define el TIPO de homologacion. ¿Cual es el umbral?",
    opciones: [
      {
        letra: "a",
        texto: "Hasta 10 años: analisis comparativo de contenidos; mas de 10 años: validacion de conocimientos",
      },
      { letra: "b", texto: "Hasta 5 años; despues ya no se puede homologar" },
      { letra: "c", texto: "No existe plazo, son validos indefinidamente" },
      { letra: "d", texto: "Solo si se aprobaron en los ultimos 12 meses" },
    ],
    correcta: "a",
  },

  // ===== D2. Mecanismos de homologacion =====
  {
    number: 6,
    dimension: "D2",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    enunciado:
      "¿Cual es la diferencia principal entre 'analisis comparativo de contenidos' y 'validacion de conocimientos'?",
    opciones: [
      {
        letra: "a",
        texto:
          "El analisis comparativo se basa en revisar silabos; la validacion implica un examen o prueba de conocimientos.",
      },
      { letra: "b", texto: "Son sinonimos, ambos significan rendir un examen." },
      { letra: "c", texto: "Solo el analisis comparativo se usa para estudios extranjeros." },
      {
        letra: "d",
        texto: "La validacion solo se aplica a materias practicas, no teoricas.",
      },
    ],
    correcta: "a",
  },
  {
    number: 7,
    dimension: "D2",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    // EXPERTA P7: agregar el caso de cuando se SUPERAN los 10 años de haber completado el primer proyecto formativo.
    enunciado:
      "¿Cuando se aplica tipicamente la validacion de conocimientos por examen?",
    opciones: [
      { letra: "a", texto: "Cuando el estudiante no tiene silabos disponibles" },
      {
        letra: "b",
        texto:
          "Cuando se superan los 10 años de aprobado el proyecto formativo, o cuando los contenidos no coinciden lo suficiente y se requiere comprobar el dominio del tema",
      },
      { letra: "c", texto: "Solo si el estudiante lo solicita explicitamente" },
      { letra: "d", texto: "Es el mecanismo por defecto para todas las materias" },
    ],
    correcta: "b",
  },
  {
    number: 8,
    dimension: "D2",
    tipo: "VF",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Afirmacion: 'La validacion de conocimientos siempre implica rendir un examen presencial obligatorio para el estudiante.' Marca V o F y justifica.",
    // EXPERTA P8: no es obligatorio presencial; depende de la MODALIDAD de estudio (si es virtual, se hace virtual).
    correctaVF: "F",
    justificacionModelo:
      "Falso. No es obligatoriamente presencial: depende de la modalidad de estudio del estudiante (si es virtual, la validacion se realiza de forma virtual). Ademas puede tomar diversas formas (examen, defensa, presentacion de proyecto) segun la materia y la coordinacion.",
  },
  {
    number: 9,
    dimension: "D2",
    tipo: "SITUACIONAL",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Caso: Maria viene de una carrera afin y tiene una materia cuyo contenido coincide aproximadamente en un 75% con la de la UTI. ¿Que mecanismo aplicaria mas probablemente y por que?",
    respuestaModelo:
      "Probablemente analisis comparativo de contenidos, ya que la coincidencia es alta. Si la coordinacion considera que el 25% restante es critico, puede solicitar adicionalmente una validacion de conocimientos sobre esos temas.",
  },

  // ===== D3. Procedimiento paso a paso =====
  {
    number: 10,
    dimension: "D3",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    // EXPERTA P10: es un PROCESO (no "tramite"). El orden real arranca con: tomar contacto
    // con el asesor -> inscripcion -> pago del arancel; luego presentar documentacion/solicitud.
    enunciado:
      "¿Cual es el primer paso para iniciar el proceso de homologacion en la UTI?",
    opciones: [
      { letra: "a", texto: "Pagar el arancel en tesoreria" },
      {
        letra: "b",
        texto: "Tomar contacto con un asesor de homologaciones para orientarse e iniciar la inscripcion",
      },
      { letra: "c", texto: "Inscribirse en las materias que se quieren homologar" },
      { letra: "d", texto: "Hablar directamente con el rector" },
    ],
    correcta: "b",
  },
  {
    number: 11,
    dimension: "D3",
    tipo: "ORDENAMIENTO",
    puntos: 5,
    autoCorregible: true,
    // EXPERTA P11: especificar que es homologacion POR CONTENIDO. Orden real:
    // contacto con asesor/inscripcion -> pago de arancel -> presentar documentacion y solicitud
    // -> analisis comparativo -> resolucion.
    enunciado:
      "Ordena los pasos del proceso de homologacion POR CONTENIDO (analisis comparativo) segun corresponde:",
    pasos: [
      "Resolucion final notificada al estudiante",
      "Presentacion de documentacion y solicitud de homologacion",
      "Pago del arancel de inscripcion",
      "Analisis comparativo por parte de la coordinacion",
      "Tomar contacto con el asesor e inscripcion en el proceso",
    ],
    // Orden correcto: 5, 3, 2, 4, 1
    ordenCorrecto: [5, 3, 2, 4, 1],
  },
  {
    number: 12,
    dimension: "D3",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    enunciado: "¿Quien es la autoridad que finalmente aprueba la homologacion?",
    opciones: [
      { letra: "a", texto: "El docente de cada materia individualmente" },
      { letra: "b", texto: "La coordinacion de la carrera de destino" },
      { letra: "c", texto: "El rector de la universidad" },
      { letra: "d", texto: "El Ministerio de Educacion" },
    ],
    correcta: "b",
  },
  {
    number: 13,
    dimension: "D3",
    tipo: "SITUACIONAL",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Caso: Pedro ya tiene listos todos los documentos (solicitud, record, silabos, malla). ¿A quien debe entregarlos y por que canal? Indica claramente.",
    respuestaModelo:
      "A la coordinacion de la carrera de Ingenieria Industrial (carrera de destino). Tipicamente se entregan presencialmente en la oficina de coordinacion, o segun el procedimiento vigente puede ser via secretaria academica con un oficio dirigido a la coordinacion.",
  },

  // ===== D4. Plazos y costos =====
  {
    number: 14,
    dimension: "D4",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    enunciado:
      "¿Cual es el tiempo aproximado de respuesta del proceso de homologacion una vez presentada la solicitud?",
    // EXPERTA P14: el tiempo se mide en DIAS (aprox. 5 a 30 dias), no en semanas/meses/años.
    opciones: [
      { letra: "a", texto: "1 a 4 dias" },
      { letra: "b", texto: "Aproximadamente 5 a 30 dias" },
      { letra: "c", texto: "2 a 3 meses" },
      { letra: "d", texto: "Mas de 6 meses" },
    ],
    correcta: "b",
  },
  {
    number: 15,
    dimension: "D4",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    // EXPERTA P15: hablar de "inversion" (no "costo"); hay un arancel por INSCRIPCION de la homologacion.
    enunciado: "¿La homologacion en la UTI implica alguna inversion economica?",
    opciones: [
      { letra: "a", texto: "Es completamente gratuita en todos los casos" },
      {
        letra: "b",
        texto: "Si, hay un arancel por inscripcion de la homologacion segun el reglamento vigente",
      },
      { letra: "c", texto: "Solo se paga si se aprueban las materias" },
      { letra: "d", texto: "Solo para estudiantes extranjeros" },
    ],
    correcta: "b",
  },
  {
    number: 16,
    dimension: "D4",
    tipo: "VF",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Afirmacion: 'El tramite de homologacion es completamente gratuito en todos los casos.' Marca V o F y justifica.",
    correctaVF: "F",
    justificacionModelo:
      "Falso. Existe un arancel asociado al tramite definido por la administracion de la universidad. Verificar el monto vigente con tesoreria o coordinacion.",
  },

  // ===== D5. Normativa y casos especiales =====
  {
    number: 17,
    dimension: "D5",
    tipo: "MC",
    puntos: 5,
    autoCorregible: true,
    enunciado:
      "¿Cual es la normativa nacional que regula la homologacion en universidades del Ecuador?",
    opciones: [
      { letra: "a", texto: "Codigo de Trabajo" },
      { letra: "b", texto: "Reglamento de Regimen Academico del CES" },
      { letra: "c", texto: "Ley Organica de Comunicacion" },
      { letra: "d", texto: "Constitucion del Ecuador, articulo 27" },
    ],
    correcta: "b",
  },
  // EXPERTA P18: item ELIMINADO por indicacion de la experta. (El test queda con 19 items;
  // el numero 18 se omite a proposito para mantener el mapeo con las notas de la experta.)
  {
    number: 19,
    dimension: "D5",
    tipo: "SITUACIONAL",
    puntos: 5,
    autoCorregible: false,
    // EXPERTA P19: aplica a universidad EXTRANJERA en general, no solo Colombia.
    enunciado:
      "Caso: Lucia estudio dos años en una universidad extranjera y ahora quiere homologar en la UTI. ¿Que paso adicional o requisito previo es CRITICO en su caso comparado con un estudiante que viene de Ecuador?",
    respuestaModelo:
      "Necesita el reconocimiento o registro de sus estudios extranjeros ante la SENESCYT (entidad nacional). Sin ese paso previo, sus documentos no tienen validez legal en Ecuador y no se pueden homologar. Tambien debe presentar documentos apostillados o legalizados.",
  },
  {
    number: 20,
    dimension: "D5",
    tipo: "VF",
    puntos: 5,
    autoCorregible: false,
    enunciado:
      "Afirmacion: 'Si la malla curricular de la carrera de destino cambio recientemente, esto NO afecta lo que se puede homologar — la coordinacion siempre compara con la malla anterior.' Marca V o F y justifica.",
    correctaVF: "F",
    justificacionModelo:
      "Falso. La homologacion se realiza contra la malla VIGENTE de la carrera de destino. Un cambio de malla puede modificar las materias disponibles, sus creditos y sus contenidos, lo que afecta directamente las equivalencias.",
  },
];

/** Helper: puntaje total maximo (dinamico = nº de items × 5; con 19 items = 95). */
export const TEST_TOTAL_MAX = TEST_ITEMS.reduce((sum, it) => sum + it.puntos, 0);
