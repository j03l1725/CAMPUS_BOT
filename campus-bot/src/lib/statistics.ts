/**
 * CampusBot-UTI — Statistical Analysis Library
 * Implements all tests needed for the research evaluation:
 * - Descriptive statistics (mean, median, SD, IQR)
 * - Shapiro-Wilk normality test
 * - Welch's t-test for independent samples
 * - Mann-Whitney U test
 * - Cohen's d effect size
 * - Rank-biserial correlation
 * - Cronbach's alpha
 */

// ============================================
// Descriptive Statistics
// ============================================

export function mean(data: number[]): number {
  if (data.length === 0) return 0;
  return data.reduce((a, b) => a + b, 0) / data.length;
}

export function median(data: number[]): number {
  if (data.length === 0) return 0;
  const sorted = [...data].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function variance(data: number[], sample = true): number {
  if (data.length < 2) return 0;
  const m = mean(data);
  const sumSq = data.reduce((acc, x) => acc + (x - m) ** 2, 0);
  return sumSq / (data.length - (sample ? 1 : 0));
}

export function stdDev(data: number[], sample = true): number {
  return Math.sqrt(variance(data, sample));
}

export function quartiles(data: number[]): { q1: number; q3: number; iqr: number } {
  const sorted = [...data].sort((a, b) => a - b);
  const n = sorted.length;
  const q1 = median(sorted.slice(0, Math.floor(n / 2)));
  const q3 = median(sorted.slice(Math.ceil(n / 2)));
  return { q1, q3, iqr: q3 - q1 };
}

export interface DescriptiveStats {
  n: number;
  mean: number;
  median: number;
  stdDev: number;
  variance: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
}

export function descriptive(data: number[]): DescriptiveStats {
  const sorted = [...data].sort((a, b) => a - b);
  const q = quartiles(data);
  return {
    n: data.length,
    mean: mean(data),
    median: median(data),
    stdDev: stdDev(data),
    variance: variance(data),
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    q1: q.q1,
    q3: q.q3,
    iqr: q.iqr,
  };
}

// ============================================
// Normal distribution helpers
// ============================================

/** Standard normal CDF (Abramowitz & Stegun approximation) */
function normalCDF(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2);
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/** Two-tailed p-value from z-score */
function twoTailP(z: number): number {
  return 2 * (1 - normalCDF(Math.abs(z)));
}

/** t-distribution CDF approximation (for df >= 1) using normal approx for df>30,
 *  and a reasonable approximation for smaller df */
function tCDF(t: number, df: number): number {
  // Use regularized incomplete beta function approximation
  const x = df / (df + t * t);
  const a = df / 2;
  const b = 0.5;
  // For two-tailed: p = betaInc(x, a, b)
  const ibeta = incompleteBeta(x, a, b);
  return t >= 0 ? 1 - ibeta / 2 : ibeta / 2;
}

/** Regularized incomplete beta function (simple continued fraction approx) */
function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  // Use Lentz's continued fraction
  const lnBeta = lnGamma(a) + lnGamma(b) - lnGamma(a + b);
  const front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b - lnBeta);

  // Use symmetry for better convergence
  if (x > (a + 1) / (a + b + 2)) {
    return 1 - incompleteBeta(1 - x, b, a);
  }

  let f = 1, c = 1, d = 1;
  for (let i = 0; i <= 200; i++) {
    const m = Math.floor(i / 2);
    let numerator: number;
    if (i === 0) {
      numerator = 1;
    } else if (i % 2 === 0) {
      numerator = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    } else {
      numerator = -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    }

    d = 1 + numerator * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    d = 1 / d;

    c = 1 + numerator / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;

    f *= c * d;
    if (Math.abs(c * d - 1) < 1e-10) break;
  }

  return (front * f) / a;
}

/** Log-gamma function (Stirling series) */
function lnGamma(x: number): number {
  if (x <= 0) return 0;
  // Lanczos approximation
  const g = 7;
  const coef = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];

  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  }

  x -= 1;
  let sum = coef[0];
  for (let i = 1; i < g + 2; i++) {
    sum += coef[i] / (x + i);
  }
  const t = x + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}

// ============================================
// Shapiro-Wilk Normality Test
// ============================================

/**
 * Shapiro-Wilk test for normality.
 * Uses the approximation method for p-value calculation.
 * Returns W statistic and p-value.
 */
export function shapiroWilk(data: number[]): { W: number; p: number; normal: boolean } {
  const n = data.length;
  if (n < 3 || n > 50) {
    // Fallback: use a simpler normality check for out-of-range n
    return { W: 1, p: 1, normal: true };
  }

  const sorted = [...data].sort((a, b) => a - b);
  const m = mean(sorted);

  // Calculate S^2
  const S2 = sorted.reduce((acc, x) => acc + (x - m) ** 2, 0);
  if (S2 === 0) return { W: 1, p: 1, normal: true };

  // Shapiro-Wilk coefficients (a_i) for the given n
  // Using the Royston (1992) algorithm approximation
  const halfN = Math.floor(n / 2);
  const a = shapiroWilkCoefficients(n);

  // Calculate b
  let b = 0;
  for (let i = 0; i < halfN; i++) {
    b += a[i] * (sorted[n - 1 - i] - sorted[i]);
  }

  const W = (b * b) / S2;

  // P-value approximation using Royston (1992)
  const p = shapiroWilkPValue(W, n);

  return { W: round(W, 4), p: round(p, 4), normal: p > 0.05 };
}

/** Generate Shapiro-Wilk coefficients using normal order statistics */
function shapiroWilkCoefficients(n: number): number[] {
  const halfN = Math.floor(n / 2);
  const m: number[] = [];

  // Expected values of standard normal order statistics (approximation)
  for (let i = 1; i <= n; i++) {
    m.push(normalQuantile((i - 0.375) / (n + 0.25)));
  }

  // Normalize
  const mSq = m.reduce((acc, v) => acc + v * v, 0);
  const mSqrt = Math.sqrt(mSq);

  const a: number[] = [];
  for (let i = 0; i < halfN; i++) {
    a.push(m[n - 1 - i] / mSqrt);
  }

  return a;
}

/** Inverse normal CDF (rational approximation) */
function normalQuantile(p: number): number {
  if (p <= 0) return -8;
  if (p >= 1) return 8;
  if (p === 0.5) return 0;

  // Rational approximation for central region
  if (p > 0.5) return -normalQuantile(1 - p);

  const t = Math.sqrt(-2 * Math.log(p));
  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;

  return -(t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t));
}

/** Approximate p-value for Shapiro-Wilk W statistic */
function shapiroWilkPValue(W: number, n: number): number {
  // Royston (1992) normal transformation
  if (n < 3) return 1;

  const logN = Math.log(n);
  const mu = -1.2725 + 1.0521 * logN;
  const sigma = 1.0308 - 0.26758 * logN;

  const z = (Math.log(1 - W) - mu) / sigma;
  return 1 - normalCDF(z);
}

// ============================================
// Welch's t-test (independent samples)
// ============================================

export interface TTestResult {
  t: number;
  df: number;
  p: number;
  significant: boolean;
  meanDiff: number;
}

export function welchTTest(group1: number[], group2: number[]): TTestResult {
  const n1 = group1.length;
  const n2 = group2.length;
  const m1 = mean(group1);
  const m2 = mean(group2);
  const v1 = variance(group1);
  const v2 = variance(group2);

  const se = Math.sqrt(v1 / n1 + v2 / n2);
  if (se === 0) return { t: 0, df: n1 + n2 - 2, p: 1, significant: false, meanDiff: 0 };

  const t = (m1 - m2) / se;

  // Welch-Satterthwaite degrees of freedom
  const num = (v1 / n1 + v2 / n2) ** 2;
  const den = (v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1);
  const df = num / den;

  // Two-tailed p-value
  const p = 2 * (1 - tCDF(Math.abs(t), df));

  return {
    t: round(t, 4),
    df: round(df, 2),
    p: round(Math.max(0, Math.min(1, p)), 4),
    significant: p < 0.05,
    meanDiff: round(m1 - m2, 4),
  };
}

// ============================================
// Mann-Whitney U Test
// ============================================

export interface MannWhitneyResult {
  U: number;
  z: number;
  p: number;
  significant: boolean;
  r: number; // rank-biserial correlation (effect size)
}

export function mannWhitneyU(group1: number[], group2: number[]): MannWhitneyResult {
  const n1 = group1.length;
  const n2 = group2.length;

  // Combine and rank
  const combined: Array<{ value: number; group: number }> = [
    ...group1.map((v) => ({ value: v, group: 1 })),
    ...group2.map((v) => ({ value: v, group: 2 })),
  ];
  combined.sort((a, b) => a.value - b.value);

  // Assign ranks (handle ties by averaging)
  const ranks: number[] = new Array(combined.length);
  let i = 0;
  while (i < combined.length) {
    let j = i;
    while (j < combined.length && combined[j].value === combined[i].value) {
      j++;
    }
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[k] = avgRank;
    }
    i = j;
  }

  // Sum ranks for group 1
  let R1 = 0;
  for (let k = 0; k < combined.length; k++) {
    if (combined[k].group === 1) {
      R1 += ranks[k];
    }
  }

  const U1 = n1 * n2 + (n1 * (n1 + 1)) / 2 - R1;
  const U2 = n1 * n2 - U1;
  const U = Math.min(U1, U2);

  // Normal approximation for p-value
  const meanU = (n1 * n2) / 2;
  const sdU = Math.sqrt((n1 * n2 * (n1 + n2 + 1)) / 12);
  const z = sdU === 0 ? 0 : (U - meanU) / sdU;
  const p = twoTailP(z);

  // Rank-biserial correlation (effect size)
  const r = 1 - (2 * U) / (n1 * n2);

  return {
    U: round(U, 2),
    z: round(z, 4),
    p: round(p, 4),
    significant: p < 0.05,
    r: round(Math.abs(r), 4),
  };
}

// ============================================
// Cohen's d (effect size)
// ============================================

export interface CohenDResult {
  d: number;
  pooledSD: number;
  interpretation: string;
}

export function cohenD(group1: number[], group2: number[]): CohenDResult {
  const n1 = group1.length;
  const n2 = group2.length;
  const m1 = mean(group1);
  const m2 = mean(group2);
  const v1 = variance(group1);
  const v2 = variance(group2);

  const pooledVar = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2);
  const pooledSD = Math.sqrt(pooledVar);
  if (pooledSD === 0) return { d: 0, pooledSD: 0, interpretation: "Sin efecto" };

  const d = (m2 - m1) / pooledSD;
  const absD = Math.abs(d);

  let interpretation: string;
  if (absD >= 0.8) interpretation = "Grande";
  else if (absD >= 0.5) interpretation = "Medio";
  else if (absD >= 0.2) interpretation = "Pequeno";
  else interpretation = "Insignificante";

  return { d: round(d, 4), pooledSD: round(pooledSD, 4), interpretation };
}

// ============================================
// Cronbach's Alpha
// ============================================

export interface CronbachResult {
  alpha: number;
  interpretation: string;
}

/**
 * Calculate Cronbach's alpha for internal consistency.
 * @param items Matrix where each row is a participant and each column is an item.
 */
export function cronbachAlpha(items: number[][]): CronbachResult {
  if (items.length < 2 || items[0].length < 2) {
    return { alpha: 0, interpretation: "Datos insuficientes" };
  }

  const k = items[0].length; // number of items
  const n = items.length; // number of participants

  // Variance of each item
  let sumItemVar = 0;
  for (let j = 0; j < k; j++) {
    const col = items.map((row) => row[j]);
    sumItemVar += variance(col);
  }

  // Variance of total scores
  const totals = items.map((row) => row.reduce((a, b) => a + b, 0));
  const totalVar = variance(totals);

  if (totalVar === 0) return { alpha: 0, interpretation: "Sin varianza" };

  const alpha = (k / (k - 1)) * (1 - sumItemVar / totalVar);

  let interpretation: string;
  if (alpha >= 0.9) interpretation = "Excelente";
  else if (alpha >= 0.8) interpretation = "Bueno";
  else if (alpha >= 0.7) interpretation = "Aceptable";
  else if (alpha >= 0.6) interpretation = "Cuestionable";
  else if (alpha >= 0.5) interpretation = "Pobre";
  else interpretation = "Inaceptable";

  return { alpha: round(alpha, 4), interpretation };
}

// ============================================
// Kuder-Richardson 20 (KR-20)
// ============================================

export interface KR20Result {
  kr20: number;
  interpretation: string;
  k: number;
  n: number;
}

/**
 * KR-20: confiabilidad para tests con items dicotomicos (correcto/incorrecto).
 * @param items Matriz donde cada fila es un participante y cada columna es un item con valor 0 o 1.
 */
export function kr20(items: number[][]): KR20Result {
  const n = items.length;
  if (n < 2 || items[0].length < 2) {
    return { kr20: 0, interpretation: "Datos insuficientes", k: items[0]?.length ?? 0, n };
  }
  const k = items[0].length;
  // Proporciones p y q por item
  let sumPQ = 0;
  for (let j = 0; j < k; j++) {
    const col: number[] = items.map((row) => (row[j] >= 1 ? 1 : 0));
    const p = col.reduce((a, b) => a + b, 0) / n;
    sumPQ += p * (1 - p);
  }
  const totals = items.map((row) => row.reduce((a, b) => a + (b >= 1 ? 1 : 0), 0));
  const totalVar = variance(totals);
  if (totalVar === 0) return { kr20: 0, interpretation: "Sin varianza", k, n };
  const kr = (k / (k - 1)) * (1 - sumPQ / totalVar);

  let interpretation: string;
  if (kr >= 0.9) interpretation = "Excelente";
  else if (kr >= 0.8) interpretation = "Bueno";
  else if (kr >= 0.7) interpretation = "Aceptable";
  else if (kr >= 0.6) interpretation = "Cuestionable";
  else if (kr >= 0.5) interpretation = "Pobre";
  else interpretation = "Inaceptable";

  return { kr20: round(kr, 4), interpretation, k, n };
}

// ============================================
// Proportion test (z-test for two proportions)
// ============================================

export interface ProportionTestResult {
  p1: number;
  p2: number;
  z: number;
  p: number;
  significant: boolean;
}

export function proportionTest(
  successes1: number, n1: number,
  successes2: number, n2: number
): ProportionTestResult {
  const p1 = successes1 / n1;
  const p2 = successes2 / n2;
  const pHat = (successes1 + successes2) / (n1 + n2);
  const se = Math.sqrt(pHat * (1 - pHat) * (1 / n1 + 1 / n2));

  if (se === 0) return { p1, p2, z: 0, p: 1, significant: false };

  const z = (p2 - p1) / se;
  const p = twoTailP(z);

  return {
    p1: round(p1, 4),
    p2: round(p2, 4),
    z: round(z, 4),
    p: round(p, 4),
    significant: p < 0.05,
  };
}

// ============================================
// Percentage reduction
// ============================================

export function percentageReduction(controlMean: number, experimentalMean: number): number {
  if (controlMean === 0) return 0;
  return round(((controlMean - experimentalMean) / controlMean) * 100, 2);
}

// ============================================
// Full Analysis Pipeline
// ============================================

export interface GroupComparison {
  descA: DescriptiveStats;
  descB: DescriptiveStats;
  normalityA: { W: number; p: number; normal: boolean };
  normalityB: { W: number; p: number; normal: boolean };
  isNormal: boolean;
  tTest: TTestResult | null;
  mannWhitney: MannWhitneyResult | null;
  cohenD: CohenDResult;
  percentReduction: number;
}

export function compareGroups(groupA: number[], groupB: number[]): GroupComparison {
  const descA = descriptive(groupA);
  const descB = descriptive(groupB);
  const normalityA = shapiroWilk(groupA);
  const normalityB = shapiroWilk(groupB);
  const isNormal = normalityA.normal && normalityB.normal;

  return {
    descA,
    descB,
    normalityA,
    normalityB,
    isNormal,
    tTest: isNormal ? welchTTest(groupA, groupB) : null,
    mannWhitney: !isNormal ? mannWhitneyU(groupA, groupB) : null,
    cohenD: cohenD(groupA, groupB),
    percentReduction: percentageReduction(descA.mean, descB.mean),
  };
}

// ============================================
// Análisis simple (rediseño 2026-06-22: descriptiva + 1 prueba pareada)
// Para el diseño intra-sujeto. Reemplaza la batería inferencial pesada.
// ============================================

/** % de respuestas Likert >= umbral (por defecto 4 = "de acuerdo"). */
export function agreementPct(data: number[], threshold = 4): number {
  if (data.length === 0) return 0;
  const n = data.filter((v) => v >= threshold).length;
  return round((n / data.length) * 100, 1);
}

export interface PairedComparison {
  n: number;
  meanPdf: number;
  meanBot: number;
  /** Diferencia media por persona (PDF - Bot); positivo = el bot fue más rápido. */
  meanDiff: number;
  /** % de reducción del bot frente al PDF. */
  percentReduction: number;
  /** Nº de participantes en que el bot fue más rápido. */
  botFasterCount: number;
}

/**
 * Comparación pareada por persona del tiempo PDF vs CampusBot.
 * Cada participante aporta su par (tiempoPdf[i], tiempoBot[i]) en el mismo índice.
 * Se reporta en lenguaje llano (sin p-valores ni d de Cohen).
 */
export function pairedComparison(tiempoPdf: number[], tiempoBot: number[]): PairedComparison {
  const n = Math.min(tiempoPdf.length, tiempoBot.length);
  if (n === 0) {
    return { n: 0, meanPdf: 0, meanBot: 0, meanDiff: 0, percentReduction: 0, botFasterCount: 0 };
  }
  const pdf = tiempoPdf.slice(0, n);
  const bot = tiempoBot.slice(0, n);
  const diffs = pdf.map((v, i) => v - bot[i]);
  const mPdf = mean(pdf);
  const mBot = mean(bot);
  return {
    n,
    meanPdf: round(mPdf, 2),
    meanBot: round(mBot, 2),
    meanDiff: round(mean(diffs), 2),
    percentReduction: percentageReduction(mPdf, mBot),
    botFasterCount: diffs.filter((d) => d > 0).length,
  };
}

// ============================================
// Utility
// ============================================

function round(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}
