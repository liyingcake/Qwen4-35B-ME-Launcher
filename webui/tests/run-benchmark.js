import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
const start = html.indexOf("const BENCHMARK_QUESTIONS = [");
const end = html.indexOf("\n    ];", start);
if (start < 0 || end < 0) throw new Error("Benchmark definitions not found");
const source = html.slice(start, end + "\n    ];".length);
const BENCHMARK_QUESTIONS = new Function(`${source}\nreturn BENCHMARK_QUESTIONS;`)();

const baseUrl = process.env.QWEN_TEST_URL || "http://127.0.0.1:8890";
const maxTokens = Number(process.env.QWEN_BENCH_MAX_TOKENS || 128);
const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
const testDir = path.join(__dirname, "..", "public", "tests");
fs.mkdirSync(testDir, { recursive: true });

function normalize(value) {
  return String(value || "").toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[，。；、,.!?！？：:（）()"'“”‘’]/g, "");
}

function hitAnswer(content, expected) {
  const normalized = normalize(content);
  return expected.some((item) => normalized.includes(normalize(item)));
}

const results = [];
for (let index = 0; index < BENCHMARK_QUESTIONS.length; index += 1) {
  const question = BENCHMARK_QUESTIONS[index];
  const response = await fetch(`${baseUrl}/api/chat-test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: question.prompt,
      maxTokens,
      temperature: 0.2,
      reasoningEffort: "off",
    }),
    signal: AbortSignal.timeout(180000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  const hit = hitAnswer(`${data.content}\n${data.reasoning}`, question.expect);
  const record = { index: index + 1, question, result: data, hit };
  results.push(record);
  console.log(
    `${String(index + 1).padStart(2, "0")} ${question.category.padEnd(6, " ")} `
    + `${hit ? "HIT " : "MISS"} ${data.metrics.decodeTokPerSec.toFixed(1).padStart(7)} tok/s `
    + `${String(data.metrics.wallMs).padStart(5)}ms  ${data.content.slice(0, 70).replaceAll("\n", " ")}`,
  );
}

const rates = results.map((record) => record.result.metrics.decodeTokPerSec);
const outputRates = results.map((record) => record.result.metrics.outputTokPerSec);
const hits = results.filter((record) => record.hit).length;
const summary = {
  createdAt: new Date().toISOString(),
  baseUrl,
  maxTokens,
  completed: results.length,
  keywordHits: hits,
  averageDecodeTokPerSec: rates.reduce((sum, value) => sum + value, 0) / rates.length,
  minDecodeTokPerSec: Math.min(...rates),
  maxDecodeTokPerSec: Math.max(...rates),
  averageOutputTokPerSec: outputRates.reduce((sum, value) => sum + value, 0) / outputRates.length,
  totalOutputTokens: results.reduce((sum, record) => sum + record.result.metrics.outputTokens, 0),
  totalWallMs: results.reduce((sum, record) => sum + record.result.metrics.wallMs, 0),
  results,
};
const outFile = path.join(testDir, `benchmark-${stamp}.json`);
fs.writeFileSync(outFile, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ ok: true, outFile, summary: { ...summary, results: undefined } }, null, 2));
