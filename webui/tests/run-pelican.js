import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const baseUrl = process.env.QWEN_TEST_URL || "http://127.0.0.1:8890/v1";
const model = process.env.QWEN_TEST_MODEL || "qwen4-35b-a3b-gsq-rco-iq3_xxs";
const coldStart = process.env.QWEN_TEST_COLD === "1";
const managerBase = baseUrl.replace(/\/v1\/?$/, "");
const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
const outDir = path.join(__dirname, "..", "public", "tests", `pelican-${stamp}`);
fs.mkdirSync(outDir, { recursive: true });

const prompt = [
  "Create one self-contained SVG illustration of a pelican riding a bicycle.",
  "Use viewBox='0 0 800 600' and a white background.",
  "The pelican and bicycle must be immediately recognizable.",
  "Use simple SVG shapes, paths, strokes, and fills only.",
  "Return only a complete valid SVG document.",
  "Do not use Markdown fences, HTML, scripts, external images, or explanations.",
].join(" ");

function gpuSnapshot() {
  return new Promise((resolve) => {
    execFile(
      "nvidia-smi.exe",
      [
        "--query-gpu=memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu,power.draw",
        "--format=csv,noheader,nounits",
      ],
      { timeout: 2500, windowsHide: true },
      (error, stdout) => {
        if (error) {
          resolve(null);
          return;
        }
        const values = stdout.trim().split("\n")[0].split(",").map((value) => value.trim());
        resolve({
          totalMiB: Number(values[0]),
          usedMiB: Number(values[1]),
          freeMiB: Number(values[2]),
          utilization: Number(values[3]),
          temperature: Number(values[4]),
          powerW: Number.isFinite(Number(values[5])) ? Number(values[5]) : null,
        });
      },
    );
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const samples = [];
const totalRamGiB = os.totalmem() / 2 ** 30;
let continueSampling = true;
let lastGpu = null;

async function sampler() {
  while (continueSampling) {
    const elapsed = (Date.now() - startedAt) / 1000;
    const gpu = await gpuSnapshot();
    if (gpu) lastGpu = gpu;
    samples.push({
      timeSeconds: Number(elapsed.toFixed(3)),
      vramUsedMiB: gpu?.usedMiB ?? null,
      vramTotalMiB: gpu?.totalMiB ?? null,
      gpuUtilization: gpu?.utilization ?? null,
      gpuTemperature: gpu?.temperature ?? null,
      powerW: gpu?.powerW ?? null,
      ramUsedGiB: Number(((os.totalmem() - os.freemem()) / 2 ** 30).toFixed(3)),
      ramTotalGiB: Number(totalRamGiB.toFixed(3)),
    });
    await sleep(500);
  }
}

const requestBody = {
  model,
  messages: [{ role: "user", content: prompt }],
  max_tokens: 3000,
  temperature: 0.35,
  top_p: 0.9,
  reasoning_effort: "off",
};

const startedAt = Date.now();
const samplerPromise = sampler();
let response;
let responseText;
let coldStartSeconds = null;
if (coldStart) {
  const statusResponse = await fetch(`${managerBase}/api/status`, { signal: AbortSignal.timeout(15000) });
  const status = await statusResponse.json();
  const restartResponse = await fetch(`${managerBase}/api/restart`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(status.config),
    signal: AbortSignal.timeout(120000),
  });
  if (!restartResponse.ok) throw new Error(`restart HTTP ${restartResponse.status}: ${await restartResponse.text()}`);
  const coldStartBegan = Date.now();
  for (;;) {
    await sleep(500);
    if ((Date.now() - coldStartBegan) / 1000 > 180) throw new Error("cold start timeout");
    try {
      const current = await fetch(`${managerBase}/api/status`, { signal: AbortSignal.timeout(3000) });
      const state = await current.json();
      if (state.provider?.online && state.manager?.status === "running") {
        coldStartSeconds = Number(((Date.now() - coldStartBegan) / 1000).toFixed(3));
        break;
      }
    } catch {}
  }
}
const requestStart = Date.now();
try {
  const httpResponse = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(180000),
  });
  responseText = await httpResponse.text();
  response = JSON.parse(responseText);
  if (!httpResponse.ok) throw new Error(`HTTP ${httpResponse.status}: ${responseText}`);
} finally {
  const requestSeconds = (Date.now() - requestStart) / 1000;
  await sleep(1200);
  continueSampling = false;
  await samplerPromise;
  fs.writeFileSync(path.join(outDir, "response.json"), JSON.stringify({
    request: requestBody,
    response,
    httpSeconds: requestSeconds,
  }, null, 2));
}

const content = response?.choices?.[0]?.message?.content || "";
const svgStart = content.search(/<svg\b/i);
if (svgStart < 0) {
  fs.writeFileSync(path.join(outDir, "model-output.txt"), content);
  throw new Error("模型没有返回 <svg> 内容");
}

function completeSvgFragment(source) {
  const closingSvg = source.search(/<\/svg>/i);
  if (closingSvg >= 0) return source.slice(0, closingSvg + 6);

  // A 3K-token model response can end in the middle of the final tag.
  let fragment = source.slice(0, source.lastIndexOf(">") + 1);
  const stack = [];
  const tagPattern = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!doctype[^>]*>|<\/?([a-zA-Z][\w:.-]*)\b[^>]*>/gi;
  for (const match of fragment.matchAll(tagPattern)) {
    if (match[1]) {
      const name = match[1].toLowerCase();
      if (match[0].startsWith("</")) {
        const openIndex = stack.lastIndexOf(name);
        if (openIndex >= 0) stack.splice(openIndex, 1);
      } else if (!match[0].endsWith("/>")) {
        stack.push(name);
      }
    }
  }
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    fragment += `</${stack[index]}>`;
  }
  return fragment;
}

const rawSvg = completeSvgFragment(content.slice(svgStart));
let svg = rawSvg
  .replace(/<script[\s\S]*?<\/script>/gi, "")
  .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")
  .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
  .replace(/\s(?:href|xlink:href)\s*=\s*(["'])https?:\/\/[\s\S]*?\1/gi, "");
fs.writeFileSync(path.join(outDir, "result.svg"), svg);
fs.writeFileSync(path.join(outDir, "model-output.txt"), content);

const csvHeader = [
  "time_s",
  "vram_used_mib",
  "vram_total_mib",
  "gpu_util_percent",
  "gpu_temperature_c",
  "power_w",
  "ram_used_gib",
  "ram_total_gib",
];
const csvRows = samples.map((sample) => [
  sample.timeSeconds,
  sample.vramUsedMiB,
  sample.vramTotalMiB,
  sample.gpuUtilization,
  sample.gpuTemperature,
  sample.powerW,
  sample.ramUsedGiB,
  sample.ramTotalGiB,
]);
fs.writeFileSync(
  path.join(outDir, "memory.csv"),
  [csvHeader, ...csvRows].map((row) => row.join(",")).join("\n"),
);

const usage = response.usage || {};
const latencies = response.timings || {};
const summary = {
  createdAt: new Date().toISOString(),
  model,
  prompt,
  outputTokens: usage.completion_tokens ?? null,
  promptTokens: usage.prompt_tokens ?? null,
  httpSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(3)),
  coldStartSeconds,
  vramCapMiB: lastGpu?.totalMiB ?? Math.max(...samples.map((item) => item.vramUsedMiB || 0)),
  ramCapGiB: Number(totalRamGiB.toFixed(3)),
  maxVramUsedMiB: Math.max(...samples.map((item) => item.vramUsedMiB || 0)),
  maxRamUsedGiB: Number(Math.max(...samples.map((item) => item.ramUsedGiB || 0)).toFixed(3)),
  sampleCount: samples.length,
  timings: latencies,
};
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));

function chartSvg(rows, valueField, cap, unit, accent) {
  const width = 900;
  const height = 260;
  const left = 54;
  const right = 18;
  const top = 20;
  const bottom = 34;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxTime = Math.max(1, ...rows.map((row) => row.timeSeconds || 0));
  const points = rows
    .map((row) => {
      const value = Number(row[valueField]);
      if (!Number.isFinite(value)) return null;
      const x = left + (row.timeSeconds / maxTime) * plotWidth;
      const y = top + plotHeight - Math.min(1, value / cap) * plotHeight;
      return [x, y];
    })
    .filter(Boolean);
  const polyline = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = points.length
    ? `M ${points[0][0].toFixed(1)} ${top + plotHeight} L ${polyline.replaceAll(",", " ")} L ${points.at(-1)[0].toFixed(1)} ${top + plotHeight} Z`
    : "";
  const grid = [0, 1, 2, 3, 4]
    .map((index) => {
      const y = top + plotHeight * index / 4;
      const label = (cap * (1 - index / 4)).toFixed(index === 4 ? 0 : 1);
      return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="rgba(143,168,181,.18)"/>`
        + `<text x="45" y="${y + 4}" text-anchor="end" fill="#8fa8b5" font-size="11">${label}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">
    <defs><linearGradient id="fill-${valueField}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${accent}" stop-opacity=".28"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </linearGradient></defs>
    <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="#08141b"/>
    ${grid}
    <text x="${width - right}" y="14" text-anchor="end" fill="#8fa8b5" font-size="11">MAX ${cap} ${unit}</text>
    <text x="${left}" y="${height - 10}" fill="#8fa8b5" font-size="11">0s</text>
    <text x="${width - right}" y="${height - 10}" text-anchor="end" fill="#8fa8b5" font-size="11">${maxTime.toFixed(1)}s</text>
    ${points.length ? `<path d="${area}" fill="url(#fill-${valueField})"/><polyline points="${polyline}" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>` : ""}
  </svg>`;
}

const vramChart = chartSvg(samples, "vramUsedMiB", summary.vramCapMiB, "MiB", "#57e0e7");
const ramChart = chartSvg(samples, "ramUsedGiB", summary.ramCapGiB, "GiB", "#7aa8ff");

const report = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Qwen4 Pelican Test</title>
<style>
  :root { color-scheme: dark; --bg:#071018; --panel:#0d1b25; --line:#203745; --text:#edf7fb; --muted:#8fa8b5; --cyan:#57e0e7; --blue:#7aa8ff; }
  body { margin:0; background:linear-gradient(160deg,#071018,#091720); color:var(--text); font-family:"Segoe UI","Microsoft YaHei",sans-serif; }
  main { max-width:1100px; margin:auto; padding:28px; }
  h1 { margin:0 0 6px; font-size:24px; } .sub { color:var(--muted); margin-bottom:22px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
  .panel { border:1px solid var(--line); background:var(--panel); border-radius:16px; padding:16px; }
  .wide { grid-column:1/-1; } img { width:100%; height:auto; display:block; background:white; border-radius:12px; }
  .stats { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-top:14px; }
  .stat { background:#09151d; border:1px solid var(--line); border-radius:12px; padding:12px; }
  .stat b { display:block; font-size:21px; margin-top:6px; } .muted { color:var(--muted); font-size:12px; }
  svg[role="img"] { width:100%; height:auto; display:block; } pre { white-space:pre-wrap; color:var(--muted); font-size:11px; }
  @media(max-width:760px){ .grid{grid-template-columns:1fr}.stats{grid-template-columns:1fr 1fr}main{padding:16px} }
</style>
<main>
  <h1>Qwen4 · Pelican Riding a Bicycle</h1>
  <div class="sub">模型：${model} · ${coldStart ? `冷启动 ${coldStartSeconds}s + ` : ""}提示词：纯 SVG · ${new Date().toLocaleString()}</div>
  <div class="grid">
    <section class="panel wide"><img src="result.svg" alt="Model-generated pelican riding a bicycle SVG"></section>
    <section class="panel">
      <div class="muted">VRAM 曲线 / 上限 ${summary.vramCapMiB} MiB</div>
      ${vramChart}
    </section>
    <section class="panel">
      <div class="muted">系统内存曲线 / 上限 ${summary.ramCapGiB.toFixed(1)} GiB</div>
      ${ramChart}
    </section>
    <section class="panel wide">
      <div class="stats">
        <div class="stat"><span class="muted">Prompt tokens</span><b>${summary.promptTokens ?? "—"}</b></div>
        <div class="stat"><span class="muted">Output tokens</span><b>${summary.outputTokens ?? "—"}</b></div>
        <div class="stat"><span class="muted">VRAM 峰值</span><b>${Math.round(summary.maxVramUsedMiB / 1024 * 10) / 10} GiB</b></div>
        <div class="stat"><span class="muted">RAM 峰值</span><b>${summary.maxRamUsedGiB.toFixed(1)} GiB</b></div>
      </div>
    </section>
  </div>
</main>
</html>`;
fs.writeFileSync(path.join(outDir, "report.html"), report);

console.log(JSON.stringify({
  ok: true,
  outDir,
  reportUrl: `http://127.0.0.1:8890/tests/${path.basename(outDir)}/report.html`,
  summary,
}, null, 2));
