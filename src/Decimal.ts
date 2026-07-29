// ============================================================
// Decimal.ts — Precision numeric library, BigInt-backed
// Single file. No external dependencies. (Optimized)
// ============================================================

export type DecimalInput = _Decimal | number | string;

// ============================================================
// Utility: pow10
// ============================================================

const memoPow10: bigint[] = [];
function pow10(n: number): bigint {
  if (n < 0) throw new Error("pow10 requires non-negative exponent");
  let result = memoPow10[n];
  if (result !== undefined) return result;
  result = 10n ** BigInt(n);
  memoPow10[n] = result;
  return result;
}

// ============================================================
// Utility: parseDecimal
// ============================================================

function parseDecimal(x: DecimalInput): { sign: number; mantissa: bigint; exponent: number; sci?: boolean } {
  if (typeof x === "object" && x !== null && "_value" in x) {
    const v = (x as _Decimal)._value;
    return { sign: v < 0n ? -1 : 1, mantissa: v, exponent: -(x as _Decimal)._scale, sci: (x as _Decimal)._sci };
  }

  let str = typeof x === "string" ? x.trim() : String(x);
  if (!str) throw new Error("Empty string");
  if (str === "Infinity" || str === "-Infinity" || str === "NaN") throw new Error(`Cannot represent ${str} as Decimal`);

  const sign = str.charCodeAt(0) === 45 ? -1 : 1; // '-'
  if (str.charCodeAt(0) === 43 || str.charCodeAt(0) === 45) str = str.slice(1); // '+', '-'

  let exp = 0;
  let sci: boolean | undefined = undefined;
  const eIdx = str.indexOf("e") !== -1 ? str.indexOf("e") : str.indexOf("E");
  if (eIdx !== -1) {
    exp = Number(str.slice(eIdx + 1));
    str = str.slice(0, eIdx);
    sci = true;
  }

  const dot = str.indexOf(".");
  if (dot !== -1) {
    exp -= str.length - 1 - dot;
    str = str.slice(0, dot) + str.slice(dot + 1);
  }

  const mantissa = BigInt(str || "0");
  return { sign, mantissa: sign === -1 ? -mantissa : mantissa, exponent: exp, sci };
}

const SQRT_CACHE_SIZE = 256;
const sqrtCache = new Map<string, _Decimal>();

const POW_CACHE_SIZE = 256;
const powCache = new Map<string, _Decimal>();

// ============================================================
// Utility: scaleToPrecision & getRawValue
// ============================================================

function scaleToPrecision(mantissa: bigint, exponent: number, precision: number, round = true) {
  if (mantissa === 0n) return { mantissa: 0n, scale: precision };

  const shift = exponent + precision;
  if (shift >= 0) return { mantissa: mantissa * pow10(shift), scale: precision };

  const absShift = -shift;
  const divisor = pow10(absShift);
  const negative = mantissa < 0n;
  const abs = negative ? -mantissa : mantissa;

  let result = abs / divisor;

  if (round) {
    const remainder = abs % divisor;
    const half = divisor / 2n;
    if (remainder > half || (remainder === half && result % 2n !== 0n)) {
      result += 1n;
    }
  }

  return { mantissa: negative ? -result : result, scale: precision };
}

function getRawValue(x: DecimalInput): { _value: bigint; _scale: number } {
  if (typeof x === "object" && x !== null && "_value" in x) return x as unknown as _Decimal;
  const parsed = parseDecimal(x);
  const scaled = scaleToPrecision(parsed.mantissa, parsed.exponent, _Decimal.precision);
  return { _value: scaled.mantissa, _scale: scaled.scale };
}

// ============================================================
// Utility: formatDecimal
// ============================================================

function formatDecimal(value: bigint, scale: number, sci?: boolean, sd?: number): string {
  if (sci) {
    const sign = value < 0n ? "-" : "";
    const absStr = value < 0n ? (-value).toString() : value.toString();
    const len = absStr.length;
    let valDot = absStr.slice(1);
    const exponent = len - 1 - scale;

    if (sd !== undefined && sd > 0) {
      const dotLen = valDot.length;
      if (dotLen < sd - 1) {
        valDot = valDot.padEnd(sd - 1, "0");
      } else if (dotLen > sd - 1) {
        const roundDigit = Number(valDot[sd - 1]);
        valDot = valDot.slice(0, sd - 1);

        if (roundDigit >= 5) {
          let carry = 1;
          let newValDot = "";
          for (let i = valDot.length - 1; i >= 0; i--) {
            const digit = Number(valDot[i]) + carry;
            if (digit === 10) {
              newValDot = "0" + newValDot;
              carry = 1;
            } else {
              newValDot = String(digit) + newValDot;
              carry = 0;
            }
          }
          if (carry === 1) return sign + "1." + newValDot + "e" + (exponent + 1 >= 0 ? "+" : "") + (exponent + 1);
          valDot = newValDot;
        }
      }
    } else {
      let end = valDot.length;
      while (end > 0 && valDot.charCodeAt(end - 1) === 48) end--;
      valDot = valDot.slice(0, end);
    }
    return sign + absStr[0] + (valDot.length ? "." + valDot : "") + "e" + (exponent >= 0 ? "+" : "") + exponent;
  }

  if (value === 0n) return "0";

  const sign = value < 0n ? "-" : "";
  if (scale < 0) {
    value = value * pow10(-scale);
    scale = 0;
  }

  let str = String(value < 0n ? -value : value);
  if (str.length <= scale) str = str.padStart(scale + 1, "0");

  if (scale === 0) return sign + str;

  const intPart = str.slice(0, str.length - scale);
  let decPart = str.slice(str.length - scale);

  let end = decPart.length;
  while (end > 0 && decPart.charCodeAt(end - 1) === 48) end--; // 48 is '0'
  decPart = decPart.slice(0, end);

  return decPart.length > 0 ? sign + intPart + "." + decPart : sign + intPart;
}

// ============================================================
// Transcendental Series Algorithms
// ============================================================
// ============================================================
// Transcendental Series Algorithms (Uncapped)
// ============================================================

function atanhSeries(u: bigint, scale: bigint): bigint {
  let sum = 0n;
  let uPower = u;
  const uSq = u * u;
  const scaleSq = scale * scale;
  let k2_1 = 1n;
  while (true) {
    const term = uPower / k2_1;
    if (term === 0n) break; // Dynamically loops until convergence
    sum += term;
    uPower = (uPower * uSq) / scaleSq;
    k2_1 += 2n;
  }
  return sum;
}

function expSeries(r: bigint, scale: bigint): bigint {
  let sum = scale;
  let term = scale;
  let i = 1n;
  while (true) {
    term = (term * r) / (scale * i);
    if (term === 0n) break; // Dynamically loops until convergence
    sum += term;
    i += 1n;
  }
  return sum;
}

// ============================================================
// Transcendental: Dynamic Ln(2) and Ln(10)
// ============================================================

let cachedLn2: { precision: number; value: bigint } = { precision: 0, value: 0n };
export function getLn2(precision: number): bigint {
  if (cachedLn2.precision >= precision) {
    const diff = cachedLn2.precision - precision;
    if (diff === 0) return cachedLn2.value;
    const shift = pow10(diff);
    return (cachedLn2.value + shift / 2n) / shift;
  }
  
  const working = precision + 5;
  const scale = pow10(working);
  // ln(2) = 2 * atanh(1/3)
  const u = scale / 3n;
  const ln2Working = atanhSeries(u, scale) * 2n;
  
  cachedLn2 = { precision: working, value: ln2Working };
  const shift = pow10(5);
  return (ln2Working + shift / 2n) / shift;
}

let cachedLn10: { precision: number; value: bigint } = { precision: 0, value: 0n };
export function getLn10(precision: number): bigint {
  if (cachedLn10.precision >= precision) {
    const diff = cachedLn10.precision - precision;
    if (diff === 0) return cachedLn10.value;
    const shift = pow10(diff);
    return (cachedLn10.value + shift / 2n) / shift;
  }
  
  const working = precision + 5;
  const scale = pow10(working);
  // Fast convergence: ln(10) = 3 * ln(2) + 2 * atanh(1/9)
  const ln2 = getLn2(working); 
  const u = scale / 9n;
  const ln10Working = 3n * ln2 + atanhSeries(u, scale) * 2n;
  
  cachedLn10 = { precision: working, value: ln10Working };
  const shift = pow10(5);
  return (ln10Working + shift / 2n) / shift;
}

// ============================================================
// LRU Micro-Caches for Backtester Repetitions
// ============================================================

const EXP_CACHE_SIZE = 128;
const expCache = new Map<string, _Decimal>();

const LN_CACHE_SIZE = 128;
const lnCache = new Map<string, _Decimal>();
// ============================================================
// Transcendental: exp(x)
// ============================================================

function computeExp(decimal: _Decimal, precision: number): _Decimal {
  const cacheKey = `${decimal._value}_${decimal._scale}_${precision}`;
  const cached = expCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const working = precision + 12;
  
  // 1. Calculate required precision for ln(2) modulo division
  let valStr = decimal._value.toString();
  if (valStr.startsWith("-")) valStr = valStr.slice(1);
  let intDigits = valStr.length - decimal._scale;
  if (intDigits < 0) intDigits = 0;

  const ln2Precision = working + intDigits;
  const ln2_full = getLn2(ln2Precision);

  // 2. Scale up to exactly match ln2_full
  let xScaledFull: bigint;
  if (ln2Precision >= decimal._scale) {
    xScaledFull = decimal._value * pow10(ln2Precision - decimal._scale);
  } else {
    xScaledFull = decimal._value / pow10(decimal._scale - ln2Precision);
  }

  // 3. Argument Reduction: x = k * ln(2) + r
  let kBig = xScaledFull / ln2_full;
  let rem_full = xScaledFull % ln2_full;
  const half = ln2_full / 2n;

  if (xScaledFull >= 0n) {
    if (rem_full >= half) {
      kBig += 1n;
      rem_full -= ln2_full;
    }
  } else {
    if (rem_full <= -half) {
      kBig -= 1n;
      rem_full += ln2_full;
    }
  }

  // 4. Drop remainder down to working precision
  const scaleDownShift = ln2Precision - working;
  let r = rem_full;
  const scale = pow10(working);
  if (scaleDownShift > 0) {
    const scaleDown = pow10(scaleDownShift);
    r = rem_full / scaleDown;
    const remainder = rem_full % scaleDown;
    // Banker's Rounding
    if (remainder > scaleDown / 2n || (remainder === scaleDown / 2n && r % 2n !== 0n)) {
      r += 1n;
    } else if (remainder < -scaleDown / 2n || (remainder === -scaleDown / 2n && r % 2n !== 0n)) {
      r -= 1n;
    }
  }

  // 5. Deep reduction for incredibly fast Taylor convergence
  const reductionSteps = 8; // Divide angle by 2^8 = 256
  const divisor = 1n << BigInt(reductionSteps);
  r = r / divisor;

  let result = expSeries(r, scale);

  // 6. Squaring Step to reconstruct e^r
  for (let s = 0; s < reductionSteps; s++) {
    result = (result * result + scale / 2n) / scale;
  }

  // 7. Reapply kBig (Bitwise Shift for 2^k)
  if (kBig > 0n) {
    result <<= kBig;
  } else if (kBig < 0n) {
    const shift = -kBig;
    const halfShift = 1n << (shift - 1n);
    result = (result + halfShift) >> shift; // Half-up rounded shift
  }

  const roundFactor = pow10(working - precision);
  const finalResult = DecimalPool.get((result + roundFactor / 2n) / roundFactor, precision);

  if (expCache.size >= EXP_CACHE_SIZE) {
    const firstKey = expCache.keys().next().value;
    if (firstKey !== undefined) expCache.delete(firstKey);
  }
  expCache.set(cacheKey, finalResult);

  return finalResult;
}

// ============================================================
// Transcendental: ln(x)
// ============================================================

function computeLn(decimal: _Decimal, precision: number): _Decimal {
  if (decimal._value === 0n) throw new Error("ln(0) is undefined");
  if (decimal._value < 0n) throw new Error("ln(negative) is undefined");

  const cacheKey = `${decimal._value}_${decimal._scale}_${precision}`;
  const cached = lnCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const working = precision + 15;
  const scale = pow10(working);

  // 1. O(1) Exponent extraction: Count digits instead of dividing by 10 in a loop
  const valStr = decimal._value.toString();
  const n10 = BigInt(valStr.length - 1 - decimal._scale);

  // 2. Bring mantissa m into the range [1, 10)
  const shift = working - (valStr.length - 1);
  let m: bigint;
  if (shift >= 0) {
    m = decimal._value * pow10(shift);
  } else {
    const scaleDown = pow10(-shift);
    m = decimal._value / scaleDown;
    const remainder = decimal._value % scaleDown;
    if (remainder > scaleDown / 2n || (remainder === scaleDown / 2n && m % 2n !== 0n)) {
      m += 1n;
    }
  }

  // 3. Deep range reduction using powers of 2 to bring m incredibly close to 1
  let n2 = 0n;
  while (m >= (scale * 125n) / 100n) { // m > 1.25
    m /= 2n;
    n2++;
  }
  while (m <= (scale * 80n) / 100n) { // m < 0.80
    m *= 2n;
    n2--;
  }

  // 4. Transform for atanh
  const uNum = (m - scale) * scale;
  const uDen = m + scale;
  const u = uNum / uDen;

  const lnM = atanhSeries(u, scale) * 2n;
  const ln2Scaled = getLn2(working);
  const ln10Scaled = getLn10(working);

  // 5. Reconstruct: ln(x) = ln(m) + n10 * ln(10) + n2 * ln(2)
  const result = lnM + n10 * ln10Scaled + n2 * ln2Scaled;
  
  const roundFactor = pow10(working - precision);
  const finalResult = DecimalPool.get((result + roundFactor / 2n) / roundFactor, precision);

  if (lnCache.size >= LN_CACHE_SIZE) {
    const firstKey = lnCache.keys().next().value;
    if (firstKey !== undefined) lnCache.delete(firstKey);
  }
  lnCache.set(cacheKey, finalResult);

  return finalResult;
}

let cachedPi: { precision: number; value: bigint } = { precision: 0, value: 0n };

function arccotSeries(x: bigint, scale: bigint): bigint {
  let n = 1n;
  let term = scale / x;
  let sum = term;
  const xSq = x * x;
  let sign = -1n;

  while (term !== 0n) {
    term /= xSq;
    if (term === 0n) break;
    const addTerm = term / (n + 2n);
    if (addTerm === 0n) break;
    sum += sign * addTerm;
    sign = -sign;
    n += 2n;
  }
  return sum;
}

export function getPi(precision: number): bigint {
  // Return cached scaled-down version if we already computed enough digits
  if (cachedPi.precision >= precision) {
    const diff = cachedPi.precision - precision;
    if (diff === 0) return cachedPi.value;
    const shift = pow10(diff);
    return (cachedPi.value + shift / 2n) / shift;
  }

  // Calculate to target precision + 5 guard digits
  const working = precision + 5;
  const scale = pow10(working);

  const p1 = arccotSeries(5n, scale);
  const p2 = arccotSeries(239n, scale);

  const piWorking = 16n * p1 - 4n * p2;

  cachedPi = {
    precision: working,
    value: piWorking,
  };

  // Scale back down by the guard digits
  const shift = pow10(5);
  return (piWorking + shift / 2n) / shift;
}

function cosTaylor(x: bigint, ogScale: bigint): bigint {
  x *= ogScale;
  let scale = ogScale * ogScale;
  let sum = scale;
  let term = scale;
  const minus_xSq = -(x * x);
  const scaleSq = scale * scale;
  let i2 = 0n;

  while (true) {
    i2 += 2n;
    term = (term * minus_xSq) / (scaleSq * (i2 - 1n) * i2);
    if (term === 0n) break;
    sum += term;
  }

  return sum / ogScale;
}

function computeCos(decimal: _Decimal, precision: number, subtractHalfPi = false): _Decimal {
  // 1. Calculate required precision for PI to ensure flawless argument reduction
  // We need extra digits equal to the integer magnitude of the input angle
  let valStr = decimal._value.toString();
  if (valStr.startsWith("-")) valStr = valStr.slice(1);
  let intDigits = valStr.length - decimal._scale;
  if (intDigits < 0) intDigits = 0;

  const working = precision + 12;
  const piPrecision = working + intDigits; // Magnitude + Working Precision

  // 2. Fetch dynamically scaled Pi
  const pi_full = getPi(piPrecision);
  const halfPi_full = pi_full / 2n;

  // 3. Scale the input angle to match `piPrecision`
  let target_full: bigint;
  if (piPrecision >= decimal._scale) {
    target_full = decimal._value * pow10(piPrecision - decimal._scale);
  } else {
    target_full = decimal._value / pow10(decimal._scale - piPrecision);
  }

  // sin(x) is fundamentally cos(x - pi/2)
  if (subtractHalfPi) {
    target_full -= halfPi_full;
  }

  // 4. Reduce by PI multiples safely
  let k = target_full / pi_full;
  let rem_full = target_full % pi_full;

  if (rem_full > halfPi_full) {
    k += 1n;
    rem_full -= pi_full;
  } else if (rem_full < -halfPi_full) {
    k -= 1n;
    rem_full += pi_full;
  }

  const negate = k % 2n !== 0n;

  // 5. Drop remainder down to standard working precision
  let rem = rem_full;
  const scaleDownShift = piPrecision - working;
  const scale = pow10(working);

  if (scaleDownShift > 0) {
    const scaleDown = pow10(scaleDownShift);
    rem = rem_full / scaleDown;
    const remainder = rem_full % scaleDown;
    // Banker's Rounding
    if (remainder > scaleDown / 2n || (remainder === scaleDown / 2n && rem % 2n !== 0n)) {
      rem += 1n;
    } else if (remainder < -scaleDown / 2n || (remainder === -scaleDown / 2n && rem % 2n !== 0n)) {
      rem -= 1n;
    }
  }

  // 6. Double Angle Formula scaling: Halve angle until it's very small (< 0.125 rad)
  let halvings = 0;
  while (rem > scale / 8n || rem < -scale / 8n) {
    rem /= 2n;
    halvings++;
  }

  // 7. Evaluate Taylor Series on the extremely small angle
  let cosVal = cosTaylor(rem, scale);

  // 8. Reconstruct via Double Angle Formula: cos(2x) = 2*cos^2(x) - 1
  for (let i = 0; i < halvings; i++) {
    cosVal = (2n * cosVal * cosVal + scale / 2n) / scale - scale;
  }

  if (negate) cosVal = -cosVal;

  // 9. Round and output via Pool
  const roundFactor = pow10(12);
  const finalResult = (cosVal + (cosVal < 0n ? -roundFactor / 2n : roundFactor / 2n)) / roundFactor;

  return DecimalPool.get(finalResult, precision);
}

function taylorAsin(X: bigint, scale: bigint): bigint {
  let sum = X;
  let term = X;
  const xSq = X * X;
  const scaleSq = scale * scale;
  let k = 1n;

  while (true) {
    term = (term * xSq) / scaleSq;
    term = (term * (2n * k - 1n)) / (2n * k);
    const termToAdd = term / (2n * k + 1n);
    if (termToAdd === 0n) break;
    sum += termToAdd;
    k++;
  }
  return sum;
}

function customSqrt(S: bigint): bigint {
  const hexLength = S.toString(16).length;
  let x0 = 1n << BigInt(hexLength * 2);

  let x1 = (x0 + S / x0) / 2n;

  // Newton's method: converges incredibly fast now that x0 is close to the root
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + S / x0) / 2n;
  }

  return x0;
}

function asinSeries(x: bigint, scale: bigint, pi_scaled: bigint): bigint {
  const isNegative = x < 0n;
  const val = isNegative ? -x : x;

  if (val > scale) throw new Error("asin(x) where |x| > 1 is undefined");

  const halfPi = pi_scaled / 2n;

  let result: bigint;
  if (val === scale) {
    result = halfPi;
  } else if (val > (scale * 707n) / 1000n) {
    // Math fix: Use pi/2 - asin(sqrt(1 - x^2)) to avoid slow convergence near 1
    const valSq = val * val;
    const scaleSq = scale * scale;
    const inner = scaleSq - valSq;
    const root = customSqrt(inner);
    result = halfPi - taylorAsin(root, scale);
  } else {
    result = taylorAsin(val, scale);
  }

  return isNegative ? -result : result;
}

function acosSeries(x: bigint, scale: bigint, pi_scaled: bigint): bigint {
  const halfPi = pi_scaled / 2n;
  return halfPi - asinSeries(x, scale, pi_scaled);
}

function atanSeries(x: bigint, scale: bigint, pi_scaled: bigint): bigint {
  const isNegative = x < 0n;
  let val = isNegative ? -x : x;

  if (val === scale) {
    return isNegative ? -pi_scaled / 4n : pi_scaled / 4n; // +/- pi/4
  }

  let invert = false;

  // OPTIMIZATION: If value is greater than 1, invert it.
  // atan(x) = pi/2 - atan(1/x)
  // This prevents squaring astronomically large numbers in the inner argument.
  if (val > scale) {
    val = (scale * scale) / val;
    invert = true;
  }

  // atan(x) = asin( x / sqrt(scale^2 + x^2) )
  const xSq = val * val;
  const scaleSq = scale * scale;
  const denom = customSqrt(scaleSq + xSq);

  const innerArg = (val * scale) / denom;
  let result = asinSeries(innerArg, scale, pi_scaled);

  if (invert) {
    const halfPi = pi_scaled / 2n;
    result = halfPi - result;
  }

  return isNegative ? -result : result;
}

// ============================================================
// DecimalPool & Class Definition
// ============================================================

export class _Decimal {
  static precision = 20;
  static sci = false;
  _value!: bigint;
  _scale!: number;
  _sci?: boolean;

  constructor(input: DecimalInput) {
    if (typeof input === "object" && input !== null && "_value" in input) return (input as _Decimal).clone();
    const parsed = parseDecimal(input);
    const scaled = scaleToPrecision(parsed.mantissa, parsed.exponent, _Decimal.precision);
    this._value = scaled.mantissa;
    this._scale = scaled.scale;
  }

  [Symbol.dispose]() {
    if (DecimalPool.freeCount < DecimalPool.free.length) {
      DecimalPool.free[DecimalPool.freeCount++] = this;
    }
  }

  // --- Aliases assigned below class body ---
  declare sum: (other: DecimalInput) => _Decimal;
  declare plus: (other: DecimalInput) => _Decimal;
  declare minus: (other: DecimalInput) => _Decimal;
  declare sub: (other: DecimalInput) => _Decimal;
  declare mul: (other: DecimalInput) => _Decimal;
  declare times: (other: DecimalInput) => _Decimal;
  declare div: (other: DecimalInput) => _Decimal;
  declare divide: (other: DecimalInput) => _Decimal;
  add(other: DecimalInput): _Decimal {
    const isObj = typeof other === "object" && other !== null && (other as any)._scale !== undefined;
    const bVal = isObj ? (other as _Decimal)._value : getRawValue(other)._value;
    const bScale = isObj ? (other as _Decimal)._scale : getRawValue(other)._scale;

    // FAST PATH: Identical scales (Zero pow10 overhead)
    if (this._scale === bScale) {
      return DecimalPool.get(this._value + bVal, this._scale);
    }

    // SLOW PATH: Scale alignment
    if (this._scale > bScale) {
      return DecimalPool.get(this._value + bVal * pow10(this._scale - bScale), this._scale);
    }
    return DecimalPool.get(this._value * pow10(bScale - this._scale) + bVal, bScale);
  }

  _sub(other: DecimalInput): _Decimal {
    const isObj = typeof other === "object" && other !== null && (other as any)._scale !== undefined;
    const bVal = isObj ? (other as _Decimal)._value : getRawValue(other)._value;
    const bScale = isObj ? (other as _Decimal)._scale : getRawValue(other)._scale;

    if (this._scale === bScale) {
      return DecimalPool.get(this._value - bVal, this._scale);
    }

    if (this._scale > bScale) {
      return DecimalPool.get(this._value - bVal * pow10(this._scale - bScale), this._scale);
    }
    return DecimalPool.get(this._value * pow10(bScale - this._scale) - bVal, bScale);
  }

  _times(other: DecimalInput): _Decimal {
    const isObj = typeof other === "object" && other !== null && (other as any)._scale !== undefined;
    const bVal = isObj ? (other as _Decimal)._value : getRawValue(other)._value;
    const bScale = isObj ? (other as _Decimal)._scale : getRawValue(other)._scale;

    const product = this._value * bVal;
    const combinedScale = this._scale + bScale;

    // FAST PATH: Result fits within precision limits natively
    if (combinedScale <= _Decimal.precision) {
      return DecimalPool.get(product, combinedScale);
    }

    const scaled = scaleToPrecision(product, -combinedScale, _Decimal.precision);
    return DecimalPool.get(scaled.mantissa, scaled.scale);
  }

  _div(other: DecimalInput): _Decimal {
    const isObj = typeof other === "object" && other !== null && (other as any)._scale !== undefined;
    const bVal = isObj ? (other as _Decimal)._value : getRawValue(other)._value;
    const bScale = isObj ? (other as _Decimal)._scale : getRawValue(other)._scale;

    if (bVal === 0n) throw new Error("Division by zero");

    // ONE-STEP ALIGNMENT: Shift = Precision + Scale_B - Scale_A
    const shift = _Decimal.precision + bScale - this._scale;
    let numerator = this._value;
    let divisor = bVal;

    if (shift >= 0) {
      numerator *= pow10(shift);
    } else {
      divisor *= pow10(-shift);
    }

    const quotient = numerator / divisor;
    const remainder = numerator % divisor;

    let rounded = quotient;
    if (remainder !== 0n) {
      const absB = divisor < 0n ? -divisor : divisor;
      const absRem = remainder < 0n ? -remainder : remainder;
      const half = absB / 2n;

      // Banker's Rounding
      if (absRem > half || (absRem === half && quotient % 2n !== 0n)) {
        rounded += numerator < 0n !== divisor < 0n ? -1n : 1n;
      }
    }

    return DecimalPool.get(rounded, _Decimal.precision);
  }
  sign(): number {
    return this._value > 0n ? 1 : this._value < 0n ? -1 : 0;
  }
  neg(): _Decimal {
    return DecimalPool.get(-this._value, this._scale, this._sci);
  }
  abs(): _Decimal {
    return DecimalPool.get(this._value < 0n ? -this._value : this._value, this._scale, this._sci);
  }

  sqrt(): _Decimal {
    if (this._value < 0n) throw new Error("sqrt(negative) is undefined");
    if (this._value === 0n) return DecimalPool.get(0n, _Decimal.precision);

    // 1. Fast LRU Cache Check (Included precision in the key for safety)
    const cacheKey = `${this._value}_${this._scale}_${_Decimal.precision}`;
    const cached = sqrtCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const finalVal = customSqrt(this._value * pow10(this._scale));
    const scaled = scaleToPrecision(finalVal, -this._scale, _Decimal.precision);

    const result = DecimalPool.get(scaled.mantissa, scaled.scale);

    // Cache store
    if (sqrtCache.size >= SQRT_CACHE_SIZE) {
      const firstKey = sqrtCache.keys().next().value;
      if (firstKey !== undefined) sqrtCache.delete(firstKey);
    }
    sqrtCache.set(cacheKey, result);

    return result;
  }

  pow(exponent: DecimalInput): _Decimal {
    const expDec = Decimal(exponent);

    if (this.isZero()) {
      if (expDec.isZero()) return DecimalPool.get(pow10(_Decimal.precision), _Decimal.precision);
      if (expDec.isNegative()) throw new Error("Division by zero");
      return DecimalPool.get(0n, _Decimal.precision);
    }

    // 1. Fast LRU Cache Check
    const cacheKey = `${this._value}_${this._scale}_${expDec._value}_${expDec._scale}`;
    const cached = powCache.get(cacheKey);
    if (cached !== undefined) return cached;

    let result: _Decimal;

    if (this.isNegative()) {
      if (!expDec.isInteger()) throw new Error("Negative base with non-integer exponent is undefined");
      const isEven = (expDec._value / pow10(expDec._scale)) % 2n === 0n;
      const res = Decimal.exp(this.neg().ln().times(expDec));
      result = isEven ? res : res.neg();
    } else {
      result = this.ln().times(expDec).exp();
    }

    // Cache store
    if (powCache.size >= POW_CACHE_SIZE) {
      const firstKey = powCache.keys().next().value;
      if (firstKey !== undefined) powCache.delete(firstKey);
    }
    powCache.set(cacheKey, result);

    return result;
  }

  ln(): _Decimal {
    return computeLn(this, _Decimal.precision);
  }
  exp(): _Decimal {
    return computeExp(this, _Decimal.precision);
  }

  toFixed(sd: number): _Decimal {
    return this.toPrecision(sd);
  }
  toPrecision(p: number): _Decimal {
    const scaled = scaleToPrecision(this._value, -this._scale, p);
    return DecimalPool.get(scaled.mantissa, scaled.scale);
  }

  _compare(other: DecimalInput): number {
    const b = getRawValue(other);
    if (this._scale === b._scale) return this._value < b._value ? -1 : this._value > b._value ? 1 : 0;
    const maxS = this._scale > b._scale ? this._scale : b._scale;
    const aVal = this._value * pow10(maxS - this._scale);
    const bVal = b._value * pow10(maxS - b._scale);
    return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
  }

  lt(other: DecimalInput): boolean {
    return this._compare(other) < 0;
  }
  gt(other: DecimalInput): boolean {
    return this._compare(other) > 0;
  }
  lte(other: DecimalInput): boolean {
    return this._compare(other) <= 0;
  }
  gte(other: DecimalInput): boolean {
    return this._compare(other) >= 0;
  }
  eq(other: DecimalInput): boolean {
    return this._compare(other) === 0;
  }
  neq(other: DecimalInput): boolean {
    return this._compare(other) !== 0;
  }

  compare(other: DecimalInput): number {
    return this._compare(other);
  }

  isNaN(): boolean {
    return false;
  }
  isNegative(): boolean {
    return this._value < 0n;
  }
  isPositive(): boolean {
    return this._value > 0n;
  }
  isZero(): boolean {
    return this._value === 0n;
  }

  round(): _Decimal {
    return this.toPrecision(0);
  }

  floor(): _Decimal {
    if (this._scale <= 0) return this.clone();
    const divisor = pow10(this._scale);
    let q = this._value / divisor;
    if (this._value < 0n && this._value % divisor !== 0n) q -= 1n;
    return DecimalPool.get(q, 0);
  }

  ceil(): _Decimal {
    if (this._scale <= 0) return this.clone();
    const divisor = pow10(this._scale);
    let q = this._value / divisor;
    if (this._value > 0n && this._value % divisor !== 0n) q += 1n;
    return DecimalPool.get(q, 0);
  }

  isInteger(): boolean {
    if (this._scale <= 0) return true;
    return this._value % pow10(this._scale) === 0n;
  }

  cos(): _Decimal {
    return computeCos(this, this._scale, false);
  }

  sin(): _Decimal {
    return computeCos(this, this._scale, true);
  }

  tan(): _Decimal {
    const c = this.cos();
    if (c.isZero()) throw new Error("tan(x) is undefined for multiples of pi/2");
    return this.sin().div(c);
  }

  acos(): _Decimal {
    if (this.gt(1) || this.lt(-1)) throw new Error("acos(x) out of domain [-1, 1]");
    const working = _Decimal.precision + 15;
    const scale = pow10(working);
    const xScaled = (this._value * scale) / pow10(this._scale);

    const pi_scaled = getPi(working); // Dynamic Pi
    const resultScaled = acosSeries(xScaled, scale, pi_scaled);

    const roundFactor = pow10(15);
    const finalResult = (resultScaled + (resultScaled < 0n ? -roundFactor / 2n : roundFactor / 2n)) / roundFactor;
    return DecimalPool.get(finalResult, _Decimal.precision);
  }

  asin(): _Decimal {
    if (this.gt(1) || this.lt(-1)) throw new Error("asin(x) out of domain [-1, 1]");
    const working = _Decimal.precision + 15;
    const scale = pow10(working);
    const xScaled = (this._value * scale) / pow10(this._scale);

    const pi_scaled = getPi(working); // Dynamic Pi
    const resultScaled = asinSeries(xScaled, scale, pi_scaled);

    const roundFactor = pow10(15);
    const finalResult = (resultScaled + (resultScaled < 0n ? -roundFactor / 2n : roundFactor / 2n)) / roundFactor;
    return DecimalPool.get(finalResult, _Decimal.precision);
  }

  atan(): _Decimal {
    const working = _Decimal.precision + 15;
    const scale = pow10(working);
    const xScaled = (this._value * scale) / pow10(this._scale);

    const pi_scaled = getPi(working); // Dynamic Pi
    const resultScaled = atanSeries(xScaled, scale, pi_scaled);

    const roundFactor = pow10(15);
    const finalResult = (resultScaled + (resultScaled < 0n ? -roundFactor / 2n : roundFactor / 2n)) / roundFactor;
    return DecimalPool.get(finalResult, _Decimal.precision);
  }

  toString(sci = this._sci, sd?: number): string {
    return formatDecimal(this._value, this._scale, sci ?? _Decimal.sci, sd);
  }
  toNumber(): number {
    return Number(this.toString());
  }
  valueOf(): number {
    return this.toNumber();
  }
  toJSON(): string {
    return this.toString();
  }
  clone(): _Decimal {
    return DecimalPool.get(this._value, this._scale, this._sci);
  }

  // Static Methods
  static ln(x: DecimalInput): _Decimal {
    return Decimal(x).ln();
  }
  static exp(x: DecimalInput): _Decimal {
    return Decimal(x).exp();
  }
  static sqrt(x: DecimalInput): _Decimal {
    return Decimal(x).sqrt();
  }
  static cos(x: DecimalInput): _Decimal {
    return Decimal(x).cos();
  }
  static sin(x: DecimalInput): _Decimal {
    return Decimal(x).sin();
  }
  static tan(x: DecimalInput): _Decimal {
    return Decimal(x).tan();
  }
  static acos(x: DecimalInput): _Decimal {
    return Decimal(x).acos();
  }
  static asin(x: DecimalInput): _Decimal {
    return Decimal(x).asin();
  }
  static atan(x: DecimalInput): _Decimal {
    return Decimal(x).atan();
  }
  static pow(base: DecimalInput, exponent: DecimalInput): _Decimal {
    return Decimal(base).pow(exponent);
  }

  static min(...args: DecimalInput[]): _Decimal {
    if (args.length === 0) throw new Error("min requires at least 1 argument");
    let m = Decimal(args[0]);
    for (let i = 1; i < args.length; i++) {
      const next = Decimal(args[i]);
      if (next.lt(m)) m = next;
    }
    return m;
  }

  static max(...args: DecimalInput[]): _Decimal {
    if (args.length === 0) throw new Error("max requires at least 1 argument");
    let m = Decimal(args[0]);
    for (let i = 1; i < args.length; i++) {
      const next = Decimal(args[i]);
      if (next.gt(m)) m = next;
    }
    return m;
  }

  static random(): _Decimal {
    let digits = "";
    for (let i = 0; i < _Decimal.precision; i++) digits += Math.floor(Math.random() * 10);
    return DecimalPool.get(BigInt(digits), _Decimal.precision);
  }

  static abs(x: DecimalInput): _Decimal {
    return Decimal(x).abs();
  }
  static isPositive(x: DecimalInput): boolean {
    return getRawValue(x)._value > 0n;
  }
  static isNegative(x: DecimalInput): boolean {
    return getRawValue(x)._value < 0n;
  }

  static add(...args: DecimalInput[]): _Decimal {
    if (args.length === 0) return DecimalPool.get(0n, 0);
    let r = Decimal(args[0]);
    for (let i = 1; i < args.length; i++) r = r.add(args[i]);
    return r;
  }

  static times(...args: DecimalInput[]): _Decimal {
    if (args.length === 0) return DecimalPool.get(pow10(_Decimal.precision), _Decimal.precision);
    let r = Decimal(args[0]);
    for (let i = 1; i < args.length; i++) r = r.times(args[i]);
    return r;
  }

  static sub(a: DecimalInput, b: DecimalInput): _Decimal {
    return Decimal(a).sub(b);
  }
  static div(a: DecimalInput, b: DecimalInput): _Decimal {
    return Decimal(a).div(b);
  }
  static setPrecision(p: number): void {
    _Decimal.precision = p;
  }
  static setNotation(sci: boolean): void {
    _Decimal.sci = sci;
  }

  static setPoolSize(size: number): void {
    if (size < 0) throw new Error("Pool size must be non-negative");
    if (size > DecimalPool.free.length) {
      for (let i = DecimalPool.free.length; i < size; i++) {
        DecimalPool.free[i] = Object.create(_Decimal.prototype);
      }
    } else {
      DecimalPool.free.length = size;
      if (DecimalPool.freeCount > size) DecimalPool.freeCount = size;
    }
  }
}

// Assign Aliases statically instead of creating excess functions
_Decimal.prototype.sum = _Decimal.prototype.add;
_Decimal.prototype.plus = _Decimal.prototype.add;
_Decimal.prototype.sub = _Decimal.prototype._sub;
_Decimal.prototype.minus = _Decimal.prototype._sub;
_Decimal.prototype.times = _Decimal.prototype._times;
_Decimal.prototype.mul = _Decimal.prototype._times;
_Decimal.prototype.div = _Decimal.prototype._div;
_Decimal.prototype.divide = _Decimal.prototype._div;

const DecimalPool = {
  free: new Array<any>(10000),
  freeCount: 10000,
  get(val: bigint, scale: number, sci?: boolean): _Decimal {
    if (this.freeCount > 0) {
      const f = this.free[--this.freeCount];
      f._value = val;
      f._scale = scale;
      f._sci = sci;
      return f;
    }
    const f = Object.create(_Decimal.prototype);
    f._value = val;
    f._scale = scale;
    f._sci = sci;
    return f;
  },
};
for (let i = 0; i < 10000; i++) {
  DecimalPool.free[i] = Object.create(_Decimal.prototype);
}

export const Decimal = function (input: DecimalInput) {
  if (typeof input === "object" && input !== null && "_value" in input) return (input as _Decimal).clone();
  const parsed = parseDecimal(input);
  const scaled = scaleToPrecision(parsed.mantissa, parsed.exponent, _Decimal.precision);
  return DecimalPool.get(scaled.mantissa, scaled.scale, parsed.sci);
} as unknown as typeof _Decimal & ((input: DecimalInput) => _Decimal);

Object.getOwnPropertyNames(_Decimal).forEach((key) => {
  if (key !== "length" && key !== "prototype" && key !== "name") {
    (Decimal as any)[key] = (_Decimal as any)[key];
  }
});

export type Decimal = _Decimal;
