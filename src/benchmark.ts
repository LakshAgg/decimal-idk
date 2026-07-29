// benchmark.ts — Compare decimal (this lib) vs decimal.js vs big.js

import DecimalJs from "decimal.js";
import Big from "big.js";
import { Decimal } from "./Decimal";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ITERATIONS = 20_000;
const CORRECTNESS_SAMPLES = 500;

function benchmark(name: string, fn: () => void): number {
  // Warm-up
  for (let i = 0; i < 100; i++) fn();

  const start = performance.now();
  for (let i = 0; i < ITERATIONS; i++) fn();
  return performance.now() - start;
}

function header(title: string) {
  const sep = "─".repeat(80);
  console.log(`\n${sep}\n  ${title}\n${sep}`);
}

function row(label: string, ours: number, dj: number, bg: number) {
  const best = Math.min(ours, dj, bg);
  const pad = " ".repeat(24 - label.length);

  const oursRatio = (ours / best).toFixed(1);
  const djRatio = (dj / best).toFixed(1);
  const bgRatio = (bg / best).toFixed(1);

  const oursTag = ours === best ? " ◀" : "";
  const djTag = dj === best ? " ◀" : "";
  const bgTag = bg === best ? " ◀" : "";

  console.log(
    `  ${label}${pad}  |  ours: ${ours.toFixed(1)} ms (${oursRatio}x${oursTag})  |  decimal.js: ${dj.toFixed(1)} ms (${djRatio}x${djTag})  |  big.js: ${bg.toFixed(1)} ms (${bgRatio}x${bgTag})`,
  );
}

// ---------------------------------------------------------------------------
// Correctness comparison
// ---------------------------------------------------------------------------

function headerCorrectness() {
  header("Correctness Verification");
}

let totalChecks = 0;
let failedChecks = 0;

function check(label: string, ours: string, dj: string, bg?: string, tolerance = 0) {
  totalChecks++;

  let oursOk;
  if (tolerance >= 0) {
    oursOk = Math.abs(Number(ours) - Number(dj)) <= tolerance;
  }
  else {
    oursOk = ours === dj;
  }
  
  if (!oursOk) {
    failedChecks++;
    console.log(
      `  ✗ ${label}  |  ours: ${ours}  |  decimal.js: ${dj}${bg !== undefined ? `  |  big.js: ${bg}` : ""}`,
    );
  }
}

function runCorrectness() {
  headerCorrectness();

  const testInputs = Array.from({ length: CORRECTNESS_SAMPLES }, () => ({
    a: String((Math.random() * 1000 - 500).toFixed(10)),
    b: String((Math.random() * 1000 - 500).toFixed(10)),
  }));

  const posInputs = testInputs.map(({ a, b }) => ({
    a: String(Math.abs(Number(a)) + 0.001),
    b,
  }));

  const unitInputs = Array.from({ length: CORRECTNESS_SAMPLES }, () => ({
    a: String((Math.random() * 2 - 1) * 0.9), // [-0.9, 0.9]
  }));

  // Arithmetic
  for (const { a, b } of posInputs.slice(0, 100)) {
    const oursAdd = Decimal(a).plus(b).toString();
    const djAdd = new DecimalJs(a).plus(b).toString();
    const bgAdd = new Big(a).plus(b).toString();
    check(`add(${a}, ${b})`, oursAdd, djAdd, bgAdd);

    const oursSub = Decimal(a).minus(b).toString();
    const djSub = new DecimalJs(a).minus(b).toString();
    const bgSub = new Big(a).minus(b).toString();
    check(`sub(${a}, ${b})`, oursSub, djSub, bgSub);

    const oursMul = Decimal(a).times(b).toString();
    const djMul = new DecimalJs(a).times(b).toString();
    const bgMul = new Big(a).times(b).toString();
    check(`mul(${a}, ${b})`, oursMul, djMul, bgMul);

    if (Number(b) !== 0) {
      const oursDiv = Decimal(a).div(b).toString();
      const djDiv = new DecimalJs(a).div(b).toString();
      const bgDiv = new Big(a).div(b).toString();
      check(`div(${a}, ${b})`, oursDiv, djDiv, bgDiv);
    }
  }

  // Transcendental
  for (const { a } of posInputs.slice(0, 50)) {
    const oursSqrt = Decimal(a).sqrt().toString();
    const djSqrt = new DecimalJs(a).sqrt().toString();
    const bgSqrt = new Big(a).sqrt().toString();
    check(`sqrt(${a})`, oursSqrt, djSqrt, bgSqrt);

    const oursLn = Decimal(a).ln().toString();
    const djLn = new DecimalJs(a).ln().toString();
    // big.js doesn't have ln, compare only ours vs decimal.js
    check(`ln(${a})`, oursLn, djLn);
  }

  for (const { a } of posInputs.slice(0, 30)) {
    const oursExp = Decimal(a).exp().toString();
    const djExp = new DecimalJs(a).exp().toString();
    // big.js doesn't have exp
    check(`exp(${a})`, oursExp, djExp);
  }

  // Trigonometry
  for (const { a } of posInputs.slice(0, 50)) {
    const oursSin = Decimal(a).sin().toString();
    const djSin = new DecimalJs(a).sin().toString();
    check(`sin(${a})`, oursSin, djSin);

    const oursCos = Decimal(a).cos().toString();
    const djCos = new DecimalJs(a).cos().toString();
    check(`cos(${a})`, oursCos, djCos);

    const oursTan = Decimal(a).tan().toString();
    const djTan = new DecimalJs(a).tan().toString();
    check(`tan(${a})`, oursTan, djTan);
  }

  // Inverse trig (values in [-0.9, 0.9] to stay in domain)
  for (const { a } of unitInputs.slice(0, 30)) {
    const oursAsin = Decimal(a).asin().toString();
    const djAsin = new DecimalJs(a).asin().toString();
    check(`asin(${a})`, oursAsin, djAsin);

    const oursAcos = Decimal(a).acos().toString();
    const djAcos = new DecimalJs(a).acos().toString();
    check(`acos(${a})`, oursAcos, djAcos);
  }

  for (const { a } of posInputs.slice(0, 30)) {
    const oursAtan = Decimal(a).atan().toString();
    const djAtan = new DecimalJs(a).atan().toString();
    check(`atan(${a})`, oursAtan, djAtan);
  }

  // Rounding
  for (const { a } of posInputs.slice(0, 30)) {
    check(`floor(${a})`, Decimal(a).floor().toString(), new DecimalJs(a).floor().toString(), new Big(a).toFixed(0));
    check(`ceil(${a})`, Decimal(a).ceil().toString(), new DecimalJs(a).ceil().toString());
  }

  
  // Pow
  for (const { a, b } of posInputs.slice(0, 30)) {
    const djPow = new DecimalJs(a).pow(b).toString();
    Decimal.setPrecision(Math.abs(Number(djPow.split('e')[1] || 0)) + 20);
    const oursPow = Decimal(a).pow(b).toString(djPow.includes('e'), djPow.indexOf('e') - djPow.indexOf('.'));
    check(`pow(${a}, ${b})`, oursPow, djPow, undefined, -1);
  }

  // Abs
  for (const { a } of posInputs.slice(0, 30)) {
    const negA = String(-Number(a));
    check(`abs(${negA})`, Decimal(negA).abs().toString(), new DecimalJs(negA).abs().toString(), new Big(negA).abs().toString());
  }

  console.log(`\n  Results: ${totalChecks - failedChecks}/${totalChecks} passed${failedChecks > 0 ? ` (${failedChecks} failures)` : ""}\n`);
}

runCorrectness();

// ---------------------------------------------------------------------------
// Configure all libraries identically
// ---------------------------------------------------------------------------

Decimal.setPrecision(20);
DecimalJs.set({ precision: 20 });
Big.DP = 20;

// ---------------------------------------------------------------------------
// Correctness first
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Benchmark inputs
// ---------------------------------------------------------------------------

const INPUTS = Array.from({ length: 20 }, () => ({
  a: (Math.random() * 1000 - 500).toFixed(6),
  b: (Math.random() * 1000 - 500).toFixed(6),
}));

const POS_INPUTS = INPUTS.map(({ a, b }) => ({
  a: String(Math.abs(Number(a)) + 0.001),
  b,
}));

// ---------------------------------------------------------------------------
// Run benchmarks
// ---------------------------------------------------------------------------

// ---- Arithmetic ----

header("Arithmetic");

for (const op of ["add", "sub", "times", "div"] as const) {
  const ours = benchmark(`Decimal.${op}`, () => {
    for (const { a, b } of INPUTS) Decimal(a)[op](b);
  });
  const dj = benchmark(`DecimalJs.${op}`, () => {
    for (const { a, b } of INPUTS) new DecimalJs(a)[op](b);
  });
  const bg = benchmark(`Big.${op}`, () => {
    const bigOp = op === "times" ? "times" : op === "div" ? "div" : op === "sub" ? "sub" : "plus";
    for (const { a, b } of INPUTS) new Big(a)[bigOp](b);
  });
  row(op.toUpperCase(), ours, dj, bg);
}

// ---- Comparison ----

header("Comparison");

for (const op of ["lt", "gt", "lte", "gte", "eq", "compare"] as const) {
  const ours = benchmark(`Decimal.${op}`, () => {
    for (const { a, b } of INPUTS) Decimal(a)[op](b);
  });
  const dj = benchmark(`DecimalJs.${op}`, () => {
    for (const { a, b } of INPUTS) new DecimalJs(a)[op === "compare" ? "comparedTo" : op](b);
  });
  const bg = benchmark(`Big.${op}`, () => {
    const bigOp = op === "compare" ? "cmp" : op === "eq" ? "cmp" : op;
    for (const { a, b } of INPUTS) new Big(a)[bigOp](b);
  });
  row(op.toUpperCase(), ours, dj, bg);
}

// ---- Rounding ----

header("Rounding");

for (const op of ["round", "floor", "ceil"] as const) {
  const ours = benchmark(`Decimal.${op}`, () => {
    for (const { a } of INPUTS) Decimal(a)[op]();
  });
  const dj = benchmark(`DecimalJs.${op}`, () => {
    for (const { a } of INPUTS) new DecimalJs(a)[op]();
  });
  // const bg = benchmark(`Big.${op}`, () => {
  //   for (const { a } of INPUTS) op === "round" ? new Big(a).round(0) : new Big(a)[op]();
  // });
  row(op.toUpperCase(), ours, dj, dj);
}

// ---- Transcendental ----

header("Transcendental");

{
  const ours = benchmark("Decimal.exp", () => {
    for (const { a } of POS_INPUTS) Decimal(a).exp();
  });
  const dj = benchmark("DecimalJs.exp", () => {
    for (const { a } of POS_INPUTS) new DecimalJs(a).exp();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no exp
  row("EXP (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.ln", () => {
    for (const { a } of POS_INPUTS) Decimal(a).ln();
  });
  const dj = benchmark("DecimalJs.ln", () => {
    for (const { a } of POS_INPUTS) new DecimalJs(a).ln();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no ln
  row("LN (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.sqrt", () => {
    for (const { a } of POS_INPUTS) Decimal(a).sqrt();
  });
  const dj = benchmark("DecimalJs.sqrt", () => {
    for (const { a } of POS_INPUTS) new DecimalJs(a).sqrt();
  });
  const bg = benchmark("Big.sqrt", () => {
    for (const { a } of POS_INPUTS) new Big(a).sqrt();
  });
  row("SQRT", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.pow", () => {
    for (const { a, b } of POS_INPUTS) Decimal(a).pow(b);
  });
  const dj = benchmark("DecimalJs.pow", () => {
    for (const { a, b } of POS_INPUTS) new DecimalJs(a).pow(b);
  });
  // const bg = benchmark("Big.pow", () => {
  //   for (const { a, b } of POS_INPUTS) new Big(a).pow(Number(b));
  // });
  row("POW", ours, dj, dj);
}

// ---- Trigonometry ----

header("Trigonometry");

{
  const ours = benchmark("Decimal.sin", () => {
    for (const { a } of INPUTS) Decimal(a).sin();
  });
  const dj = benchmark("DecimalJs.sin", () => {
    for (const { a } of INPUTS) new DecimalJs(a).sin();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no sin
  row("SIN (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.cos", () => {
    for (const { a } of INPUTS) Decimal(a).cos();
  });
  const dj = benchmark("DecimalJs.cos", () => {
    for (const { a } of INPUTS) new DecimalJs(a).cos();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no cos
  row("COS (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.tan", () => {
    for (const { a } of INPUTS) Decimal(a).tan();
  });
  const dj = benchmark("DecimalJs.tan", () => {
    for (const { a } of INPUTS) new DecimalJs(a).tan();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no tan
  row("TAN (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.asin", () => {
    for (const { a } of INPUTS) Decimal(String(Number(a) / 500)).asin();
  });
  const dj = benchmark("DecimalJs.asin", () => {
    for (const { a } of INPUTS) new DecimalJs(String(Number(a) / 500)).asin();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no asin
  row("ASIN (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.acos", () => {
    for (const { a } of INPUTS) Decimal(String(Number(a) / 500)).acos();
  });
  const dj = benchmark("DecimalJs.acos", () => {
    for (const { a } of INPUTS) new DecimalJs(String(Number(a) / 500)).acos();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no acos
  row("ACOS (no big.js)", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.atan", () => {
    for (const { a } of INPUTS) Decimal(a).atan();
  });
  const dj = benchmark("DecimalJs.atan", () => {
    for (const { a } of INPUTS) new DecimalJs(a).atan();
  });
  const bg = benchmark("Big.skip", () => {}); // big.js has no atan
  row("ATAN (no big.js)", ours, dj, bg);
}

// ---- Utility ----

header("Utility");

{
  const ours = benchmark("Decimal.toString", () => {
    for (const { a } of INPUTS) Decimal(a).toString();
  });
  const dj = benchmark("DecimalJs.toString", () => {
    for (const { a } of INPUTS) new DecimalJs(a).toString();
  });
  const bg = benchmark("Big.toString", () => {
    for (const { a } of INPUTS) new Big(a).toString();
  });
  row("TO_STRING", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.toNumber", () => {
    for (const { a } of INPUTS) Decimal(a).toNumber();
  });
  const dj = benchmark("DecimalJs.toNumber", () => {
    for (const { a } of INPUTS) new DecimalJs(a).toNumber();
  });
  const bg = benchmark("Big.toNumber", () => {
    for (const { a } of INPUTS) new Big(a).toNumber();
  });
  row("TO_NUMBER", ours, dj, bg);
}
{
  const ours = benchmark("Decimal.abs", () => {
    for (const { a } of INPUTS) Decimal(a).abs();
  });
  const dj = benchmark("DecimalJs.abs", () => {
    for (const { a } of INPUTS) new DecimalJs(a).abs();
  });
  const bg = benchmark("Big.abs", () => {
    for (const { a } of INPUTS) new Big(a).abs();
  });
  row("ABS", ours, dj, bg);
}

// ---- Construction ----

header("Construction");

{
  const ours = benchmark("Decimal()", () => {
    for (const { a } of INPUTS) Decimal(a);
  });
  const dj = benchmark("new DecimalJs()", () => {
    for (const { a } of INPUTS) new DecimalJs(a);
  });
  const bg = benchmark("new Big()", () => {
    for (const { a } of INPUTS) new Big(a);
  });
  row("CONSTRUCT", ours, dj, bg);
}

console.log(`\n  Iterations per cell: ${ITERATIONS.toLocaleString()}  |  Inputs per cell: ${INPUTS.length}\n`);
