import http from "node:http";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  generateApiKey,
  isAuthorizedApiRequest,
  isAllowedManagerOrigin,
  isAllowedManagerRequest,
  isLoopbackHostname,
} from "./security.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QWEN_ROOT = path.resolve(process.env.QWEN_ROOT || path.join(__dirname, ".."));
const AI_PARENT = path.resolve(QWEN_ROOT, "..");
const AI_ROOT = path.resolve(
  process.env.QWEN_AI_ROOT ||
    (path.basename(AI_PARENT).toLowerCase() === "models" ? path.join(AI_PARENT, "..") : AI_PARENT),
);
const STRATA_ROOT = path.resolve(process.env.STRATA_ROOT || path.join(AI_ROOT, "Strata"));
const STRATA_PYTHON = path.join(STRATA_ROOT, "terminal", "current", "python", "python.exe");
const STRATA_CLI = path.join(STRATA_ROOT, "terminal", "current", "strata.py");
const STRATA_MODEL_DIR = path.join(STRATA_ROOT, "models", "qwen4-35b-a3b");
const STRATA_ISTA_MODEL_DIR = path.join(STRATA_ROOT, "models", "qwen4-35b-a3b-ista");
const STRATA_COMPONENTS = path.join(STRATA_ROOT, "components");
const ATOMIC_UNCENSORED_DIR = path.join(
  QWEN_ROOT,
  "AtomicChat--Qwen4-35B-A3B-Uncensored-GGUF",
);
const BASALT_ROOT = path.resolve(process.env.BASALT_ROOT || path.join(AI_ROOT, "Basalt"));
const BASALT_EXE = path.resolve(
  process.env.BASALT_EXE || path.join(BASALT_ROOT, "current", "bin", "basalt.exe"),
);
const BASALT_MODEL = path.resolve(
  process.env.BASALT_MODEL ||
    path.join(BASALT_ROOT, "models", "Qwen4-35B-A3B-NVFP4.basalt"),
);
const LLAMA_RUNTIME = path.resolve(
  process.env.LLAMA_RUNTIME_DIR ||
    path.join(AI_ROOT, "Unsloth", "llama.cpp", "build", "bin", "Release"),
);
const LLAMA_EXE = path.resolve(
  process.env.LLAMA_SERVER_EXE || path.join(LLAMA_RUNTIME, "llama-server.exe"),
);
const CUDA_RUNTIME = path.resolve(
  process.env.CUDA_RUNTIME_DIR ||
    path.join(AI_ROOT, "Unsloth", "studio", "unsloth_studio", "Lib", "site-packages", "torch", "lib"),
);
const UNSLOTH_MODEL_DIR = path.resolve(
  process.env.UNSLOTH_MODEL_DIR ||
    path.join(AI_ROOT, "Unsloth", "models", "Qwen4-35B-A3B-GGUF"),
);
const DEFAULT_WEIGHT_PATHS = Object.freeze({
  strataDir: STRATA_MODEL_DIR,
  strataIstaDir: STRATA_ISTA_MODEL_DIR,
  istaIq3Dir: path.join(QWEN_ROOT, "ISTA-DASLab--Qwen4-35B-A3B-GSQ-RCO-GGUF"),
  basaltModel: BASALT_MODEL,
  unslothDir: UNSLOTH_MODEL_DIR,
  atomicDir: ATOMIC_UNCENSORED_DIR,
});
const WEIGHT_PATH_DEFINITIONS = [
  {
    key: "strataDir",
    label: "Strata 原厂 Balanced / Compact / Ultra 目录",
    kind: "directory",
    note: "目录内放 .strata pack、PLE lookup、MTP 与 Vision 文件。",
  },
  {
    key: "strataIstaDir",
    label: "Strata · IQ3_XXS 权重目录",
    kind: "directory",
    note: "目录内放 GSQ-RCO IQ3_XXS 的两个 GGUF 分片。",
  },
  {
    key: "istaIq3Dir",
    label: "ISTA IQ3_XXS（llama.cpp）目录",
    kind: "directory",
    note: "目录内放两个主分片、BF16 n-gram 与视觉 mmproj。",
  },
  {
    key: "basaltModel",
    label: "Basalt NVFP4 权重文件",
    kind: "file",
    note: "选择单个 .basalt 自包含权重文件。",
  },
  {
    key: "unslothDir",
    label: "Unsloth IQ4_XS 权重目录",
    kind: "directory",
    note: "目录内放 IQ4_XS 分片与 mmproj-BF16.gguf。",
  },
  {
    key: "atomicDir",
    label: "AtomicChat Uncensored 权重目录",
    kind: "directory",
    note: "目录内放 IQ2_XS 两个分片与 BF16 mmproj。",
  },
];
const BACKEND_PORT = Number(process.env.QWEN_BACKEND_PORT || 18889);
const MANAGER_PORT = Number(process.env.QWEN_WEBUI_PORT || 8890);
const MANAGER_HOST = process.env.QWEN_WEBUI_HOST || "127.0.0.1";
if (!isLoopbackHostname(MANAGER_HOST)) {
  throw new Error(
    "QWEN_WEBUI_HOST 只允许 127.0.0.1、localhost 或 ::1；Qwen4-35B-ME-Launcher 不对局域网或公网开放管理界面。",
  );
}
const STATE_FILE = path.join(__dirname, "state.json");
const SETTINGS_FILE = path.join(__dirname, "settings.json");
const WEIGHT_ORDER_FILE = path.join(QWEN_ROOT, "WEIGHT-ORDER.txt");
const LOG_DIR = path.join(__dirname, "logs");
const PUBLIC_DIR = path.join(__dirname, "public");

const CONTEXT_PRESETS = [32768, 65536, 131072, 262144, 524288, 645120, 819200, 1048576];
const ENGINE_NUMBER_LIMITS = {
  vramReserveMib: [0, 16384],
  kvResident: [0, 2097152],
  ramReserveMib: [0, 262144],
  residentBudgetGib: [0, 512],
  promptCache: [0, 128],
  checkpointPoolMib: [0, 262144],
  conversationCacheMib: [0, 262144],
  pleInflight: [1, 1024],
  pleRowCache: [0, 8388608],
  conversationDiskMib: [0, 1048576],
  conversationDiskQueueMib: [0, 262144],
  stallSeconds: [0, 3600],
  spec: [0, 64],
  minFreeVramMib: [0, 16384],
};
const ENGINE_ENUMS = {
  pleIo: ["direct", "ram"],
  drafter: ["dflash2", "mtp"],
  fitMaxTokens: ["true", "false"],
};
const REASONING_BUDGET = {
  off: 0,
  low: 16384,
  medium: 32768,
  high: 65536,
  xhigh: 65536,
  max: 65536,
};

function normalizeEngine(raw, runtime) {
  const out = {};
  if (runtime !== "basalt" || !raw || typeof raw !== "object") return out;
  for (const [key, [min, max]] of Object.entries(ENGINE_NUMBER_LIMITS)) {
    const value = raw[key];
    if (value === "" || value === null || value === undefined) continue;
    const number = Number(value);
    if (!Number.isFinite(number)) continue;
    out[key] = Math.round(Math.min(max, Math.max(min, number)));
  }
  for (const [key, allowed] of Object.entries(ENGINE_ENUMS)) {
    const value = raw[key];
    if (typeof value === "string" && allowed.includes(value)) out[key] = value;
  }
  return out;
}

const KV_PRESETS = {
  k8v4: { k: "q8_0", v: "q4_0", label: "K8V4", note: "K int8 / V rotated 4-bit" },
  int8: { k: "q8_0", v: "q8_0", label: "K8V8", note: "K/V int8" },
  nvfp4: { k: "q8_0", v: "q4_0", label: "NVFP4", note: "Basalt 4-bit KV", basaltOnly: true },
  q4_0: { k: "q4_0", v: "q4_0", label: "Q4_0", note: "rotated 4-bit KV", basaltOnly: true },
  k8v5: { k: "q8_0", v: "q5_1", label: "K8V5", note: "K int8 / V 5-bit (experimental)", basaltOnly: true },
  fp16: { k: "f16", v: "f16", label: "F16", note: "最高质量，占用最大" },
};

const LORAS = [
  {
    id: "multilingual",
    title: "多语言修复",
    subtitle: "降低中文/日文等跨文字串字",
    file: path.join(
      QWEN_ROOT,
      "Adapters",
      "LPFchan--Multilingual-Fix-v3.2",
      "qwen4-35b-a3b-multilingual-fix.gguf",
    ),
  },
  {
    id: "pi",
    title: "Pi Agent 070",
    subtitle: "工具调用与终端任务适配",
    file: path.join(QWEN_ROOT, "Adapters", "AtomicChat--Pi070", "adapter.gguf"),
  },
];

const MODELS = [
  {
    id: "strata-balanced",
    runtime: "strata",
    label: "Strata Balanced",
    subtitle: "24 GB 显存档，质量/速度平衡",
    detail: "22.64 GB pack + Q8 lookup + MTP + Vision",
    pathKey: "strataDir",
    sourceUrl: "https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata",
    installed: () =>
      exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Balanced.strata"), 22636199936) &&
      exactFile(weightFile("strataDir", "Qwen4-35B-A3B-PLE-Q8_0.gguf"), 21760423792) &&
      exactFile(weightFile("strataDir", "Qwen4-35B-A3B-MTP.strata"), 375226368) &&
      exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Vision.strata"), 893190144),
    ready: () => exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Balanced.strata"), 22636199936),
    build: "Balanced",
    alias: "Qwen4-35B-A3B-Strata-Balanced",
  },
  {
    id: "strata-compact",
    runtime: "strata",
    label: "Strata Compact",
    subtitle: "12 GB 显存档，质量有让步",
    detail: "11.49 GB pack，适合更小显存",
    pathKey: "strataDir",
    sourceUrl: "https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata",
    installed: () => exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Compact.strata"), 11489329152),
    ready: () => exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Compact.strata"), 11489329152),
    build: "Compact",
    alias: "Qwen4-35B-A3B-Strata-Compact",
  },
  {
    id: "strata-ultra",
    runtime: "strata",
    label: "Strata Ultra",
    subtitle: "32 GB 显存档，最接近原版",
    detail: "28.08 GB pack，24 GB 卡会依赖专家换出",
    pathKey: "strataDir",
    sourceUrl: "https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata",
    installed: () => exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Ultra.strata"), 28078309376),
    ready: () => exactFile(weightFile("strataDir", "Qwen4-35B-A3B-Ultra.strata"), 28078309376),
    build: "Ultra",
    alias: "Qwen4-35B-A3B-Strata-Ultra",
  },
  {
    id: "ista-iq3-xxs",
    runtime: "llama",
    label: "ISTA IQ3_XXS",
    subtitle: "llama.cpp 兼容与 LoRA 路线",
    detail: "53.46 GiB 含 BF16 n-gram 表",
    pathKey: "istaIq3Dir",
    recommended: true,
    sourceUrl: "https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF",
    installed: () =>
      exactFile(
        weightFile("istaIq3Dir", "Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf"),
        15537914144,
      ),
    ready: () =>
      exactFile(
        weightFile("istaIq3Dir", "Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf"),
        15537914144,
      ),
    alias: "Qwen4-35B-A3B-ISTA-IQ3_XXS",
  },
  {
    id: "strata-ista-iq3-xxs",
    runtime: "strata",
    label: "Strata · IQ3_XXS",
    subtitle: "固定 KV + Pinned RAM 省显存档",
    detail: "GSQ-RCO IQ3_XXS；优先专家常驻，KV 20480 cells",
    pathKey: "strataIstaDir",
    recommended: true,
    sourceUrl: "https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF",
    installed: () =>
      exactFile(
        weightFile("strataIstaDir", "Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf"),
        15537914144,
      ) &&
      exactFile(
        weightFile("strataIstaDir", "Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00002-of-00002.gguf"),
        40960917696,
      ),
    ready: () =>
      exactFile(
        weightFile("strataIstaDir", "Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf"),
        15537914144,
      ),
    build: "GSQ-RCO-IQ3_XXS",
    modelPathKey: "strataIstaDir",
    alias: "Qwen4-35B-A3B-Strata-IQ3_XXS",
  },
  {
    id: "basalt-nvfp4",
    runtime: "basalt",
    label: "Basalt NVFP4",
    subtitle: "Blackwell FP4 原生路线",
    detail: "34.4 GB，自包含权重、视觉、MTP 与 DFlash2",
    pathKey: "basaltModel",
    recommended: true,
    sourceUrl: "https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt",
    installed: () => exactFile(resolvedWeightPaths().basaltModel, 34384266513),
    ready: () => exactFile(resolvedWeightPaths().basaltModel, 34384266513),
    alias: "qwen4-35b-a3b-basalt",
  },
  {
    id: "unsloth-iq4-xs",
    runtime: "llama",
    label: "Unsloth IQ4_XS",
    subtitle: "旧版兼容回退",
    detail: "30.68 GiB，首分片是旧修订",
    pathKey: "unslothDir",
    sourceUrl: "https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF",
    installed: () =>
      exactFile(
        weightFile("unslothDir", "Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf"),
        20516282464,
      ),
    ready: () =>
      exactFile(
        weightFile("unslothDir", "Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf"),
        20516282464,
      ),
    alias: "Qwen4-35B-A3B-Unsloth-IQ4_XS",
  },
  {
    id: "atomic-uncensored-iq2-xs",
    runtime: "llama",
    label: "AtomicChat Uncensored",
    subtitle: "AD-IQ2_XS · 低显存 512K 路线",
    detail: "22.58 GiB 分片权重 + BF16 视觉；改变原版拒答与对齐行为",
    pathKey: "atomicDir",
    sourceUrl: "https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF",
    installed: () =>
      exactFile(resolvedAtomicWeightPaths().main, 12709689632) &&
      exactFile(resolvedAtomicWeightPaths().ple, 11520258240) &&
      exactFile(resolvedAtomicWeightPaths().mmproj, 902822048),
    ready: () =>
      exactFile(resolvedAtomicWeightPaths().main, 12709689632) &&
      exactFile(resolvedAtomicWeightPaths().ple, 11520258240) &&
      exactFile(resolvedAtomicWeightPaths().mmproj, 902822048),
    alias: "Qwen4-35B-A3B-Atomic-Uncensored-IQ2_XS",
  },
];

const PROFILES = [
  {
    id: "strata-balanced",
    title: "Strata Balanced",
    note: "原厂平衡档：K8V4；示例机长上下文约为 17.7 tok/s",
    config: { runtime: "strata", modelId: "strata-balanced", context: 524288, parallel: 2, kv: "k8v4" },
  },
  {
    id: "llama-standard",
    title: "ISTA 标准",
    note: "llama.cpp，K8V4，无 LoRA",
    config: { runtime: "llama", modelId: "ista-iq3-xxs", context: 524288, parallel: 2, kv: "k8v4" },
  },
  {
    id: "basalt-nvfp4",
    title: "Basalt NVFP4",
    note: "Blackwell 原生 FP4 与 DFlash2",
    config: {
      runtime: "basalt",
      modelId: "basalt-nvfp4",
      context: 524288,
      parallel: 2,
      kv: "k8v4",
      tuningProfile: "standard",
      memoryProfile: "auto",
    },
  },
  {
    id: "strata-iq3-pinned",
    title: "Strata · IQ3_XXS 省显存",
    note: "实测首选：固定 KV、11.5G Pinned RAM、DFlash2 0.50",
    config: {
      runtime: "strata",
      modelId: "strata-ista-iq3-xxs",
      context: 524288,
      parallel: 2,
      kv: "int8",
      tuningProfile: "strata-pinned",
    },
  },
  {
    id: "basalt-nvfp4-fast",
    title: "Basalt · NVFP4 极速",
    note: "int8 Elastic KV、DFlash2、单卡最高吞吐",
    config: {
      runtime: "basalt",
      modelId: "basalt-nvfp4",
      context: 524288,
      parallel: 2,
      kv: "int8",
      tuningProfile: "basalt-dflash2",
      memoryProfile: "auto",
    },
  },
  {
    id: "basalt-8g32g",
    title: "Basalt · 8G 显存 / 32G 内存",
    note: "同一权重；128K、1 并行、专家缓存自动、KV 流式驻留、CPU 视觉",
    config: {
      runtime: "basalt",
      modelId: "basalt-nvfp4",
      context: 131072,
      parallel: 1,
      kv: "int8",
      mtp: "off",
      vision: "cpu",
      tuningProfile: "standard",
      memoryProfile: "basalt-8g32g",
      basaltExpertCache: 0,
    },
  },
  {
    id: "llama-8g32g",
    title: "ISTA · 8G 显存 / 32G 内存",
    note: "llama.cpp，--cpu-moe 专家留内存、128K、1 并行、CPU 视觉",
    config: {
      runtime: "llama",
      modelId: "ista-iq3-xxs",
      context: 131072,
      parallel: 1,
      kv: "int8",
      mtp: "off",
      vision: "cpu",
      memoryProfile: "llama-8g32g",
    },
  },
  {
    id: "atomic-uncensored-iq2",
    title: "AtomicChat Uncensored · IQ2_XS",
    note: "22.58 GiB、PLE 懒加载、512K / 2 并行；K8V4 实测约 9.5 tok/s",
    config: {
      runtime: "llama",
      modelId: "atomic-uncensored-iq2-xs",
      context: 524288,
      parallel: 2,
      kv: "k8v4",
      mtp: "off",
      vision: "cpu",
    },
  },
  {
    id: "llama-multilingual",
    title: "ISTA + 多语言修复",
    note: "适合中文与多语种输出",
    config: {
      runtime: "llama",
      modelId: "ista-iq3-xxs",
      context: 524288,
      parallel: 2,
      kv: "k8v4",
      loraIds: ["multilingual"],
    },
  },
  {
    id: "llama-pi",
    title: "ISTA + Pi Agent",
    note: "适合 agent、编码与工具调用",
    config: {
      runtime: "llama",
      modelId: "ista-iq3-xxs",
      context: 524288,
      parallel: 2,
      kv: "k8v4",
      loraIds: ["pi"],
    },
  },
  {
    id: "llama-both-loras",
    title: "ISTA + 双 LoRA",
    note: "多语言修复与 Pi Agent 同时挂载",
    config: {
      runtime: "llama",
      modelId: "ista-iq3-xxs",
      context: 524288,
      parallel: 2,
      kv: "k8v4",
      loraIds: ["multilingual", "pi"],
    },
  },
];

const DEFAULT_CONFIG = {
  runtime: "strata",
  modelId: "strata-balanced",
  context: 524288,
  parallel: 2,
  kv: "k8v4",
  contextMode: "per-slot",
  reasoningEffort: "high",
  mtp: "auto",
  vision: "cpu",
  loraIds: [],
  tuningProfile: "standard",
  memoryProfile: "auto",
  basaltExpertCache: 0,
  strataExpertCache: 0,
  engine: {},
};
const DEFAULT_SETTINGS = {
  strictRequestGuard: true,
  apiKey: "",
  weightPaths: {},
};

let savedConfig = loadConfig();
let settings = loadSettings();
let manager = {
  status: "offline",
  runtime: savedConfig.runtime,
  config: savedConfig,
  pid: null,
  startedAt: null,
  lastError: null,
  logPath: null,
  command: null,
  child: null,
  stratаLaunchProc: null,
};
let logLines = [];
let history = [];
let chatTestSequence = 0;
let weightPathPickerBusy = false;
let previousCpu = cpuSnapshot();

fs.mkdirSync(LOG_DIR, { recursive: true });

function exactFile(filePath, bytes) {
  try {
    return fs.statSync(filePath).isFile() && fs.statSync(filePath).size === bytes;
  } catch {
    return false;
  }
}

function modelAvailable(model) {
  try {
    return Boolean(model.installed());
  } catch {
    return false;
  }
}

function publicModels() {
  return MODELS.map((model) => ({
    id: model.id,
    runtime: model.runtime,
    label: model.label,
    subtitle: model.subtitle,
    detail: model.detail,
    installed: modelAvailable(model),
    recommended: Boolean(model.recommended),
    pathKey: model.pathKey,
    alias: model.alias,
    sourceUrl: model.sourceUrl || null,
  }));
}

function publicLoras() {
  return LORAS.map((lora) => ({
    id: lora.id,
    title: lora.title,
    subtitle: lora.subtitle,
    installed: exactFile(lora.file, lora.id === "pi" ? 205792 : 18527744),
  }));
}

function loadConfig() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    return validateConfig({ ...DEFAULT_CONFIG, ...parsed });
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(config) {
  const temp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(config, null, 2));
  fs.renameSync(temp, STATE_FILE);
}

function normalizeApiKey(value) {
  const key = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z0-9_-]{12}$/.test(key) ? key : "";
}

function resolveWeightPathInput(value) {
  if (typeof value !== "string") return "";
  const cleaned = value.trim().replace(/^"(.*)"$/, "$1");
  if (!cleaned) return "";
  return path.isAbsolute(cleaned) ? path.normalize(cleaned) : path.resolve(QWEN_ROOT, cleaned);
}

function normalizeWeightPaths(input) {
  const output = {};
  if (!input || typeof input !== "object") return output;
  for (const definition of WEIGHT_PATH_DEFINITIONS) {
    const resolved = resolveWeightPathInput(input[definition.key]);
    const defaultPath = DEFAULT_WEIGHT_PATHS[definition.key];
    if (resolved && resolved.toLowerCase() !== defaultPath.toLowerCase()) {
      output[definition.key] = resolved;
    }
  }
  return output;
}

function loadSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
    return {
      strictRequestGuard: parsed.strictRequestGuard !== false,
      apiKey: normalizeApiKey(parsed.apiKey),
      weightPaths: normalizeWeightPaths(parsed.weightPaths),
    };
  } catch {
    return { ...DEFAULT_SETTINGS, weightPaths: {} };
  }
}

function saveSettings(nextSettings) {
  const temp = `${SETTINGS_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(nextSettings, null, 2));
  fs.renameSync(temp, SETTINGS_FILE);
}

function publicSecuritySettings() {
  return {
    strictRequestGuard: settings.strictRequestGuard,
    apiKeyEnabled: Boolean(settings.apiKey),
    apiKeyLength: 12,
  };
}

function resolvedWeightPaths() {
  return { ...DEFAULT_WEIGHT_PATHS, ...(settings.weightPaths || {}) };
}

function publicWeightPathSettings() {
  const values = resolvedWeightPaths();
  const overrides = settings.weightPaths || {};
  return {
    values,
    defaults: DEFAULT_WEIGHT_PATHS,
    fields: WEIGHT_PATH_DEFINITIONS.map((definition) => ({
      ...definition,
      value: values[definition.key],
      defaultValue: DEFAULT_WEIGHT_PATHS[definition.key],
      overridden: Boolean(overrides[definition.key]),
    })),
  };
}

function weightFile(directoryKey, filename) {
  return path.join(resolvedWeightPaths()[directoryKey], filename);
}

function resolvedAtomicWeightPaths() {
  const dir = resolvedWeightPaths().atomicDir;
  return {
    dir,
    main: path.join(dir, "Qwen4-35B-A3B-Uncensored-AD-IQ2_XS-00001-of-00002.gguf"),
    ple: path.join(dir, "Qwen4-35B-A3B-Uncensored-AD-IQ2_XS-00002-of-00002.gguf"),
    mmproj: path.join(dir, "mmproj-Qwen4-35B-A3B-BF16.gguf"),
  };
}

function createWeightOrder(input = {}) {
  const recommendationRequested =
    input.mode === "recommend" || input.modelId === "ai-recommend";
  const model = recommendationRequested
    ? null
    : MODELS.find((item) => item.id === input.modelId);
  if (!recommendationRequested && !model) throw new Error("未知权重方案");
  const targetPath = recommendationRequested
    ? resolveWeightPathInput(input.targetPath) || "由 AI 结合 C盘/D盘/其他盘与当前项目根目录（默认）后询问用户确认"
    : resolveWeightPathInput(input.targetPath) || resolvedWeightPaths()[model.pathKey];
  const definition = recommendationRequested
    ? null
    : WEIGHT_PATH_DEFINITIONS.find((item) => item.key === model.pathKey);
  const notes =
    typeof input.notes === "string"
      ? input.notes.trim().replace(/\r\n/g, "\n").slice(0, 4000)
      : "";
  const selected = input.selectedConfig && typeof input.selectedConfig === "object"
    ? input.selectedConfig
    : {};
  const safeScalar = (value, fallback = "未指定") =>
    ["string", "number", "boolean"].includes(typeof value) ? String(value) : fallback;
  const createdAt = new Date().toISOString();
  const lines = [
    "Qwen4-35B-ME-Launcher 权重订单",
    "协议版本: 1",
    "状态: WAITING_FOR_AI",
    `创建时间: ${createdAt}`,
    "",
    "=== 人类选择 ===",
    `选择模式: ${recommendationRequested ? "AI_RECOMMEND" : "EXPLICIT_SCHEME"}`,
    `方案名称: ${recommendationRequested ? "为我推荐（人类尚未确定）" : model.label}`,
    `模型 ID: ${recommendationRequested ? "ai-recommend" : model.id}`,
    `运行时: ${recommendationRequested ? "由 AI 根据实际环境推荐" : model.runtime}`,
    `推荐方案: ${recommendationRequested ? "待 AI 评估" : model.recommended ? "是" : "否"}`,
    `当前安装状态: ${recommendationRequested ? "由 AI 检查现有环境后判断" : modelAvailable(model) ? "已检测到完整权重" : "未检测到或不完整"}`,
    `目标位置类型: ${recommendationRequested ? "由 AI 推荐目录或文件" : definition?.kind === "file" ? "单文件" : "目录"}`,
    `目标路径: ${targetPath}`,
    "安装位置确认: 尚未确认；AI 必须在下载或复制前提醒人类选择 C盘、D盘、其他盘或当前项目根目录（默认）",
    "已有权重处理: 先询问人类是否已经下载；经许可后复用、复制或让 AI 搜索候选目录，禁止擅自大量复制、移动或删除",
    `界面路径设置键: ${recommendationRequested ? "待 AI 推荐后配置" : model.pathKey}`,
    `来源或模型卡: ${recommendationRequested ? "请比较项目资料、官方模型卡和必要的当前公开资料" : model.sourceUrl || "请根据项目文档和公开资料确认"}`,
    `方案说明: ${recommendationRequested ? "人类拿不准，请结合真实硬件、已有环境、空间与性能目标推荐" : model.detail}`,
    "",
    "=== 界面当前配置 ===",
    `运行模式: ${safeScalar(selected.runtime, recommendationRequested ? "由 AI 推荐" : model.runtime)}`,
    `上下文档位: ${safeScalar(selected.context)}`,
    `并行数: ${safeScalar(selected.parallel)}`,
    `KV 格式: ${safeScalar(selected.kv)}`,
    `推理档位: ${safeScalar(selected.reasoningEffort)}`,
    `资源方案: ${safeScalar(selected.memoryProfile)}`,
    `调优方案: ${safeScalar(selected.tuningProfile)}`,
    "",
    "=== 人类备注 ===",
    notes || "无",
    "",
    "=== 给管理本项目的 AI ===",
    ...(recommendationRequested
      ? [
          "特别说明: 本订单模式是 AI_RECOMMEND。人类拿不准或尚未确定方案；你必须先完成",
          "硬件与现有环境评估，再给出首选和至少一个有意义的备选，说明各自大小、显存/",
          "内存、速度、质量取舍及为什么适合这台机器。不得把“为我推荐”当成已批准下载。",
        ]
      : []),
    "1. 这是用户通过 WebUI 生成的预约订单；不要忽略它，也不要立即开始下载。",
    "2. 先只读检查实际硬件、驱动、磁盘、运行时和现有权重，核对目标路径。",
    "3. 安装前主动提醒用户选择权重存放位置：C盘、D盘、其他盘，或当前项目根目录（默认）；",
    "   结合剩余空间、速度和目录习惯给建议，得到确认后再写入。已有权重时先问用户要复用、",
    "   复制、移动，还是授权 AI 搜索候选位置；未经确认不要大量复制、移动或删除。",
    "4. 根据项目资料、官方模型卡及必要的当前公开网络资料，先给出下载大小、",
    "   预计显存/内存需求、可行参数档位、性能风险与预计耗时。",
    "5. 明确等待用户批准；只有用户许可后才下载、校验哈希、放置权重并配置路径。",
    "6. 资料不足或硬件不匹配时先说明不确定项和方案取舍，不要编造性能数字。",
    "7. 完成后复核文件大小/哈希，启动对应方案，并把状态更新为 COMPLETED 或 FAILED。",
    "8. 用户也可以直接截图想部署的模式；以截图可见参数、本订单和实际环境共同判断。",
    "",
  ];
  const temp = `${WEIGHT_ORDER_FILE}.tmp`;
  fs.writeFileSync(temp, `${lines.join("\n")}\n`, "utf8");
  fs.renameSync(temp, WEIGHT_ORDER_FILE);
  return {
    ok: true,
    file: "WEIGHT-ORDER.txt",
    createdAt,
    modelId: recommendationRequested ? "ai-recommend" : model.id,
    label: recommendationRequested ? "为我推荐" : model.label,
    targetPath,
  };
}

function pickNativeWeightPath(definition, initialPath) {
  const script = String.raw`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$mode = $env:QWEN_PICK_MODE
$title = $env:QWEN_PICK_TITLE
$initial = $env:QWEN_PICK_INITIAL
if ($mode -eq 'file') {
  $dialog = New-Object System.Windows.Forms.OpenFileDialog
  $dialog.Title = $title
  $dialog.Filter = 'Qwen 权重 (*.basalt;*.gguf;*.strata;*.safetensors)|*.basalt;*.gguf;*.strata;*.safetensors|All files (*.*)|*.*'
  if ($initial -and (Test-Path -LiteralPath $initial -PathType Container)) {
    $dialog.InitialDirectory = $initial
  } elseif ($initial -and (Test-Path -LiteralPath $initial -PathType Leaf)) {
    $dialog.InitialDirectory = Split-Path -Parent $initial
    $dialog.FileName = Split-Path -Leaf $initial
  } elseif ($initial -and (Test-Path -LiteralPath (Split-Path -Parent $initial) -PathType Container)) {
    $dialog.InitialDirectory = Split-Path -Parent $initial
  }
  if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Out.Write($dialog.FileName)
  }
} else {
  $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
  $dialog.Description = $title
  $dialog.ShowNewFolderButton = $true
  if ($initial -and (Test-Path -LiteralPath $initial -PathType Container)) {
    $dialog.SelectedPath = $initial
  } elseif ($initial -and (Test-Path -LiteralPath (Split-Path -Parent $initial) -PathType Container)) {
    $dialog.SelectedPath = Split-Path -Parent $initial
  }
  if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Out.Write($dialog.SelectedPath)
  }
}`;
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-STA", "-Command", script],
      {
        env: {
          ...process.env,
          QWEN_PICK_MODE: definition.kind,
          QWEN_PICK_TITLE: definition.label,
          QWEN_PICK_INITIAL: initialPath || "",
        },
        encoding: "utf8",
        timeout: 300000,
        windowsHide: true,
      },
      (error, stdout) => {
        if (error) {
          reject(new Error(`无法打开系统路径选择器：${error.message}`));
          return;
        }
        resolve(stdout.trim());
      },
    );
  });
}

function validateConfig(input = {}) {
  const merged = { ...DEFAULT_CONFIG, ...input };
  const runtime = String(merged.runtime || "");
  if (!["strata", "llama", "basalt"].includes(runtime)) throw new Error("不支持的运行时");

  const model = MODELS.find((item) => item.id === merged.modelId);
  if (!model || model.runtime !== runtime) throw new Error("模型与运行时不匹配");
  if (!modelAvailable(model)) throw new Error(`${model.label} 尚未完整安装`);

  const context = Number(merged.context);
  if (!CONTEXT_PRESETS.includes(context)) throw new Error("不支持的上下文档位");
  const parallel = Number(merged.parallel);
  if (!Number.isInteger(parallel) || parallel < 1 || parallel > 16) {
    throw new Error("并行数必须在 1 到 16 之间");
  }
  if (!KV_PRESETS[merged.kv]) throw new Error("不支持的 KV 格式");
  if (!["total", "per-slot"].includes(merged.contextMode)) throw new Error("上下文模式无效");
  if (!["off", "low", "medium", "high", "xhigh", "max"].includes(merged.reasoningEffort)) {
    throw new Error("推理档位无效");
  }
  if (!["off", "on", "auto"].includes(merged.mtp)) throw new Error("MTP 模式无效");
  if (!["off", "on", "gpu", "cpu"].includes(merged.vision)) throw new Error("视觉模式无效");
  if (!["standard", "strata-pinned", "basalt-dflash2"].includes(merged.tuningProfile)) {
    throw new Error("调优档位无效");
  }
  if (!["auto", "basalt-8g32g", "llama-8g32g"].includes(merged.memoryProfile)) {
    throw new Error("内存方案无效");
  }
  if (runtime !== "basalt" && KV_PRESETS[merged.kv].basaltOnly) {
    throw new Error(`${KV_PRESETS[merged.kv].label} 仅 Basalt 支持`);
  }
  const basaltExpertCache = Number(merged.basaltExpertCache || 0);
  const strataExpertCache = Number(merged.strataExpertCache || 0);
  for (const [label, value] of [
    ["Basalt GPU 专家槽", basaltExpertCache],
    ["Strata GPU 专家预算", strataExpertCache],
  ]) {
    if (!Number.isInteger(value) || value < 0 || value > 10240) {
      throw new Error(`${label}必须在 0 到 10240 之间，0 表示自动`);
    }
  }

  const requestedLoraIds = Array.isArray(merged.loraIds) ? merged.loraIds : [];
  const loraIds = runtime === "llama" ? requestedLoraIds : [];
  const unknownLora = loraIds.find((id) => !LORAS.some((lora) => lora.id === id));
  if (unknownLora) throw new Error(`未知 LoRA: ${unknownLora}`);

  const tuningProfile =
    (runtime === "strata" && merged.tuningProfile === "strata-pinned") ||
    (runtime === "basalt" && merged.tuningProfile === "basalt-dflash2")
      ? merged.tuningProfile
      : "standard";
  const memoryProfile =
    runtime === "basalt" && merged.memoryProfile === "basalt-8g32g"
      ? "basalt-8g32g"
      : runtime === "llama" && merged.memoryProfile === "llama-8g32g"
        ? "llama-8g32g"
      : "auto";

  return {
    runtime,
    modelId: model.id,
    context,
    parallel,
    kv: tuningProfile === "strata-pinned" || memoryProfile === "basalt-8g32g"
      ? "int8"
      : merged.kv,
    contextMode: runtime === "llama" ? merged.contextMode : "per-slot",
    reasoningEffort: merged.reasoningEffort,
    mtp: merged.mtp,
    vision: merged.vision,
    loraIds: [...new Set(loraIds)],
    tuningProfile,
    memoryProfile,
    basaltExpertCache: runtime === "basalt" ? basaltExpertCache : 0,
    strataExpertCache: runtime === "strata" ? strataExpertCache : 0,
    engine: normalizeEngine(merged.engine, runtime),
  };
}

function selectedModel(config = manager.config) {
  const model = MODELS.find((item) => item.id === config.modelId);
  if (!model) throw new Error("模型不存在");
  return model;
}

function contextValues(config) {
  if (["strata", "basalt"].includes(config.runtime)) {
    return { total: config.context * config.parallel, perSlot: config.context, engineContext: config.context };
  }
  if (config.contextMode === "per-slot") {
    return { total: config.context * config.parallel, perSlot: config.context, engineContext: config.context };
  }
  return {
    total: config.context,
    perSlot: Math.floor(config.context / config.parallel),
    engineContext: config.context,
  };
}

function compatibleReasoningEffort(effort) {
  if (effort === "max" || effort === "xhigh") return "xhigh";
  if (effort === "medium") return "high";
  return effort;
}

function buildStrataArgs(config, restart = false) {
  const model = selectedModel(config);
  const args = [
    STRATA_CLI,
    "launch",
    "--model",
    model.build,
    "--data-dir",
    STRATA_ROOT,
    "--context",
    String(config.context),
    "--parallel",
    String(config.parallel),
    "--kv",
    config.kv,
    "--vision",
    config.vision,
    "--mtp",
    config.mtp,
    "--effort",
    compatibleReasoningEffort(config.reasoningEffort),
    "--drafting",
    "auto",
    "--access",
    "local",
    "--port",
    String(BACKEND_PORT),
    "--no-api-key",
    "--no-tui",
    "--yes",
  ];
  if (model.modelPathKey) {
    args.splice(2, 0, "--model-path", resolvedWeightPaths()[model.modelPathKey]);
  }
  if (config.tuningProfile === "strata-pinned") {
    const kvIndex = args.indexOf("--kv");
    args[kvIndex + 1] = "int8";
    const draftIndex = args.indexOf("--drafting");
    args[draftIndex + 1] = "dflash2";
    args.push(
      "--set",
      "STRATA_KV_GROW=0",
      "--set",
      "kv-resident=20480",
      "--set",
      "adapt-async=1",
      "--set",
      "draft-conf=0.5",
      "--set",
      "resident-budget-gib=11.5",
      "--set",
      "pool-workers=6",
    );
  }
  if (config.strataExpertCache > 0) {
    args.push("--set", `expert-cache=${config.strataExpertCache}`);
  }
  if (restart) args.push("--restart");
  return { args, model, display: formatCommand(STRATA_PYTHON, args) };
}

function buildLlamaArgs(config) {
  const model = selectedModel(config);
  let modelPath;
  let extra = [];
  let mmproj;
  if (model.id === "ista-iq3-xxs") {
    const dir = resolvedWeightPaths().istaIq3Dir;
    modelPath = path.join(dir, "Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf");
    extra = [
      "--ple",
      path.join(dir, "Qwen4-35B-A3B-ngram-BF16.gguf"),
    ];
    mmproj = path.join(dir, "mmproj-Qwen4-35B-A3B-BF16.gguf");
  } else if (model.id === "atomic-uncensored-iq2-xs") {
    const atomic = resolvedAtomicWeightPaths();
    modelPath = atomic.main;
    mmproj = atomic.mmproj;
    extra = [
      "--lazy-mode",
      "on",
      "-ot",
      "per_layer_token_embd=CPU",
      "--moe-cache-mib",
      "6144",
      "--no-warmup",
    ];
  } else {
    const dir = resolvedWeightPaths().unslothDir;
    modelPath = path.join(dir, "Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf");
    mmproj = path.join(dir, "mmproj-BF16.gguf");
    extra = ["--lazy-mode", "off", "-ot", "per_layer_token_embd=CPU", "--moe-cache-mib", "6144"];
  }

  const kv = KV_PRESETS[config.kv];
  const args = [
    "--model",
    modelPath,
    ...extra,
    "--mmproj",
    mmproj,
    "--alias",
    model.alias,
    "--host",
    "127.0.0.1",
    "--port",
    String(BACKEND_PORT),
    "--ctx-size",
    String(config.context),
    "--parallel",
    String(config.parallel),
    "--n-gpu-layers",
    "999",
    "--flash-attn",
    "on",
    "--load-mode",
    "mmap",
    "--no-context-shift",
    "--jinja",
    "--metrics",
    "--slots",
    "--props",
    "--no-webui",
    "--reasoning-effort",
    compatibleReasoningEffort(config.reasoningEffort),
    "--spec-type",
    "draft-mtp",
    "--spec-draft-n-max",
    "3",
    "--cache-type-k",
    kv.k,
    "--cache-type-v",
    kv.v,
    "--temp",
    "1.0",
    "--top-p",
    "0.95",
    "--top-k",
    "20",
    "--min-p",
    "0.0",
  ];
  if (model.id === "atomic-uncensored-iq2-xs") {
    args[args.indexOf("--temp") + 1] = "0.35";
    args[args.indexOf("--top-p") + 1] = "0.9";
    args.push("--repeat-penalty", "1.0");
  }
  if (config.memoryProfile === "llama-8g32g") {
    args.push("--cpu-moe");
    args[args.indexOf("--n-gpu-layers") + 1] = "99";
  }
  if (config.vision === "cpu" || config.vision === "off") args.push("--no-mmproj-offload");
  if (config.contextMode === "per-slot") {
    const contextIndex = args.indexOf("--ctx-size");
    args.splice(contextIndex, 2);
    args.push("--kv-unified", "--kv-unified-per-slot", String(config.context));
  }
  if (config.mtp === "off") {
    const specIndex = args.indexOf("--spec-type");
    if (specIndex >= 0) args.splice(specIndex, 2);
    const maxIndex = args.indexOf("--spec-draft-n-max");
    if (maxIndex >= 0) args.splice(maxIndex, 2);
  }
  const loraPaths = config.loraIds
    .map((id) => LORAS.find((lora) => lora.id === id))
    .filter(Boolean)
    .map((lora) => lora.file);
  if (loraPaths.length) args.push("--lora", loraPaths.join(","));
  return { args, model, display: formatCommand(LLAMA_EXE, args) };
}

function buildBasaltArgs(config) {
  const model = selectedModel(config);
  const args = [
    "serve",
    "--model",
    resolvedWeightPaths().basaltModel,
    "--alias",
    model.alias,
    "--host",
    "127.0.0.1",
    "--port",
    String(BACKEND_PORT),
    "--max-running",
    String(config.parallel),
    "--max-context",
    String(config.context),
    "--kv",
    config.kv,
    "--vision",
    config.vision === "off" ? "off" : config.vision === "cpu" ? "cpu" : "dynamic",
    "--reasoning-effort",
    config.reasoningEffort === "off" ? "none" : config.reasoningEffort,
    "--reasoning-budget-tokens",
    String(REASONING_BUDGET[config.reasoningEffort] ?? 0),
    "--gpu",
    "0",
  ];
  if (config.tuningProfile === "basalt-dflash2") {
    args.push("--drafter", "dflash2", "--spec", "5");
  } else if (config.mtp === "on") {
    args.push("--drafter", "mtp");
  } else if (config.mtp === "off") {
    args.push("--spec", "0");
  }
  if (config.basaltExpertCache > 0) {
    args.push("--expert-cache", String(config.basaltExpertCache));
  }
  if (config.memoryProfile === "basalt-8g32g") {
    args.push(
      "--vram-reserve-mib",
      "768",
      "--resident-budget-gib",
      "18",
      "--ram-reserve-mib",
      "4096",
      "--kv-resident",
      "20480",
      "--ple-io",
      "direct",
      "--ple-inflight",
      "64",
      "--ple-row-cache",
      "262144",
      "--prompt-cache",
      "2",
      "--checkpoint-pool-mib",
      "1024",
      "--prefill-cpu-share",
      "0.7",
      "--stall-seconds",
      "180",
    );
  }
  const engine = config.engine || {};
  const dropFlag = (name) => {
    const index = args.indexOf(name);
    if (index >= 0) args.splice(index, 2);
  };
  const setFlag = (name, value) => {
    dropFlag(name);
    args.push(name, String(value));
  };
  const flagFor = {
    vramReserveMib: "--vram-reserve-mib",
    kvResident: "--kv-resident",
    ramReserveMib: "--ram-reserve-mib",
    residentBudgetGib: "--resident-budget-gib",
    promptCache: "--prompt-cache",
    checkpointPoolMib: "--checkpoint-pool-mib",
    conversationCacheMib: "--conversation-cache-mib",
    pleIo: "--ple-io",
    pleInflight: "--ple-inflight",
    pleRowCache: "--ple-row-cache",
    conversationDiskMib: "--conversation-cache-disk-mib",
    conversationDiskQueueMib: "--conversation-cache-disk-queue-mib",
    stallSeconds: "--stall-seconds",
    drafter: "--drafter",
    spec: "--spec",
    minFreeVramMib: "--min-free-vram-mib",
  };
  for (const [key, flag] of Object.entries(flagFor)) {
    if (engine[key] !== undefined) setFlag(flag, engine[key]);
  }
  if (engine.fitMaxTokens === "true" && !args.includes("--fit-max-tokens")) {
    args.push("--fit-max-tokens");
  }
  return { args, model, display: formatCommand(BASALT_EXE, args) };
}

function formatCommand(executable, args) {
  const quote = (value) => (/[\s"]/g.test(value) ? `"${value.replaceAll('"', '\\"')}"` : value);
  return [executable, ...args].map(quote).join(" ");
}

function childEnv() {
  return {
    ...process.env,
    PATH: `${CUDA_RUNTIME};${LLAMA_RUNTIME};${process.env.PATH || ""}`,
    PYTHONUTF8: "1",
    PYTHONPATH: BASALT_ROOT,
    STRATA_DATA_DIR: STRATA_ROOT,
    STRATA_HOME: path.join(STRATA_ROOT, "data"),
    STRATA_COMPONENTS_DIR: STRATA_COMPONENTS,
  };
}

function logTimestamp() {
  return new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
}

function recordLog(text, source = "manager") {
  const clean = String(text).replace(/\r/g, "");
  if (!clean) return;
  for (const line of clean.split("\n")) {
    if (!line.trim()) continue;
    logLines.push(`${new Date().toLocaleTimeString()} [${source}] ${line}`);
  }
  if (logLines.length > 1200) logLines = logLines.slice(-1200);
}

function attachProcessLogs(proc, source, logStream) {
  for (const [stream, name] of [[proc.stdout, "out"], [proc.stderr, "err"]]) {
    if (!stream) continue;
    stream.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      logStream.write(text);
      recordLog(text, `${source}:${name}`);
    });
  }
}

async function startStrata(config) {
  if (manager.stratаLaunchProc || (await backendOnline())) {
    throw new Error("已有服务在运行，请先停止或使用重启");
  }
  const built = buildStrataArgs(config);
  const logPath = path.join(LOG_DIR, `strata-launch-${logTimestamp()}.log`);
  const logStream = fs.createWriteStream(logPath, { flags: "a" });
  const proc = spawn(STRATA_PYTHON, built.args, {
    cwd: path.dirname(STRATA_CLI),
    env: childEnv(),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  manager = {
    ...manager,
    status: "starting",
    runtime: "strata",
    config,
    pid: proc.pid,
    startedAt: new Date().toISOString(),
    lastError: null,
    logPath,
    command: built.display,
    child: proc,
    stratаLaunchProc: proc,
  };
  saveConfig(config);
  logLines = [];
  recordLog(`启动 ${built.model.label}`);
  attachProcessLogs(proc, "strata-launch", logStream);
  proc.once("error", (error) => {
    manager.status = "error";
    manager.lastError = error.message;
    recordLog(error.stack || error.message, "manager");
  });
  proc.once("exit", (code) => {
    logStream.end();
    manager.stratаLaunchProc = null;
    if (manager.child === proc) manager.child = null;
    if (code !== 0) {
      manager.status = "error";
      manager.lastError = `Strata launch 退出码 ${code}`;
    }
  });
}

function startLlama(config) {
  if (manager.child) throw new Error("已有服务在运行");
  const built = buildLlamaArgs(config);
  const logPath = path.join(LOG_DIR, `llama-${logTimestamp()}.log`);
  const logStream = fs.createWriteStream(logPath, { flags: "a" });
  const proc = spawn(LLAMA_EXE, built.args, {
    cwd: LLAMA_RUNTIME,
    env: childEnv(),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  manager = {
    ...manager,
    status: "starting",
    runtime: "llama",
    config,
    pid: proc.pid,
    startedAt: new Date().toISOString(),
    lastError: null,
    logPath,
    command: built.display,
    child: proc,
    stratаLaunchProc: null,
  };
  saveConfig(config);
  logLines = [];
  recordLog(`启动 ${built.model.label}`);
  attachProcessLogs(proc, "llama", logStream);
  proc.once("error", (error) => {
    manager.status = "error";
    manager.lastError = error.message;
    recordLog(error.stack || error.message, "manager");
  });
  proc.once("exit", (code) => {
    logStream.end();
    manager.child = null;
    manager.pid = null;
    if (code !== 0 && manager.status !== "stopping") {
      manager.status = "error";
      manager.lastError = `llama-server 退出码 ${code}`;
    } else {
      manager.status = "offline";
    }
  });
}

function startBasalt(config) {
  if (manager.child) throw new Error("已有服务在运行");
  const built = buildBasaltArgs(config);
  const logPath = path.join(LOG_DIR, `basalt-${logTimestamp()}.log`);
  const logStream = fs.createWriteStream(logPath, { flags: "a" });
  const basaltPath = `${path.join(STRATA_ROOT, "terminal", "current", "python")};${CUDA_RUNTIME};${path.join(BASALT_ROOT, "current", "bin")};${process.env.PATH || ""}`;
  const proc = spawn(BASALT_EXE, built.args, {
    cwd: path.join(BASALT_ROOT, "current"),
    env: { ...childEnv(), PATH: basaltPath },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  manager = {
    ...manager,
    status: "starting",
    runtime: "basalt",
    config,
    pid: proc.pid,
    startedAt: new Date().toISOString(),
    lastError: null,
    logPath,
    command: built.display,
    child: proc,
    stratаLaunchProc: null,
  };
  saveConfig(config);
  logLines = [];
  recordLog(`启动 ${built.model.label}`);
  attachProcessLogs(proc, "basalt", logStream);
  proc.once("error", (error) => {
    manager.status = "error";
    manager.lastError = error.message;
    recordLog(error.stack || error.message, "manager");
  });
  proc.once("exit", (code) => {
    logStream.end();
    manager.child = null;
    manager.pid = null;
    if (code !== 0 && manager.status !== "stopping") {
      manager.status = "error";
      manager.lastError = `Basalt 退出码 ${code}`;
    } else {
      manager.status = "offline";
    }
  });
}

async function start(configInput, restart = false) {
  const config = validateConfig(configInput);
  if (restart) await stop();
  if (config.runtime === "strata") await startStrata(config);
  else if (config.runtime === "basalt") startBasalt(config);
  else startLlama(config);
  return { ok: true, status: manager.status, command: manager.command };
}

async function stop() {
  manager.status = "stopping";
  if (manager.runtime === "strata" || manager.stratаLaunchProc) {
    await runStrataStop();
    manager.status = "offline";
    manager.pid = null;
    manager.command = null;
    return;
  }
  const child = manager.child;
  if (!child) {
    const listenerPids = await backendListenerPids();
    for (const listenerPid of listenerPids) {
      await runCommand("taskkill.exe", ["/PID", String(listenerPid), "/T", "/F"], 10000).catch(() => {});
    }
    manager.status = (await backendOnline()) ? "error" : "offline";
    manager.lastError = manager.status === "error" ? "端口仍被其它进程占用" : null;
    return;
  }
  const targetPid = child.pid;
  try {
    child.kill();
    await Promise.race([
      once(child, "exit"),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch {}
  if (targetPid) {
    await runCommand("taskkill.exe", ["/PID", String(targetPid), "/T", "/F"], 10000).catch(() => {});
  }
  for (const listenerPid of await backendListenerPids()) {
    if (listenerPid !== targetPid) {
      await runCommand("taskkill.exe", ["/PID", String(listenerPid), "/T", "/F"], 10000).catch(() => {});
    }
  }
  manager.child = null;
  manager.pid = null;
  manager.status = "offline";
  manager.command = null;
}

async function backendListenerPids() {
  try {
    const { stdout } = await runCommand(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `Get-NetTCPConnection -LocalPort ${BACKEND_PORT} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique`,
      ],
      6000,
    );
    return stdout
      .split(/\r?\n/)
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value > 0);
  } catch {
    return [];
  }
}

async function runStrataStop() {
  await runCommand(
    STRATA_PYTHON,
    [STRATA_CLI, "launch", "--stop", "--yes", "--data-dir", STRATA_ROOT],
    90000,
    childEnv(),
  ).catch((error) => {
    recordLog(error.message, "strata-stop");
  });
}

function runCommand(file, args, timeout = 10000, env = process.env) {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout, env, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          reject(error);
          return;
        }
        resolve({ stdout, stderr });
      },
    );
  });
}

async function backendOnline() {
  try {
    const response = await fetch(`http://127.0.0.1:${BACKEND_PORT}/health`, {
      signal: AbortSignal.timeout(1200),
    });
    return response.ok || response.status === 204;
  } catch {
    return false;
  }
}

async function fetchJsonBackend(route) {
  const response = await fetch(`http://127.0.0.1:${BACKEND_PORT}${route}`, {
    signal: AbortSignal.timeout(1800),
  });
  if (!response.ok) throw new Error(`${route} HTTP ${response.status}`);
  return response.json();
}

async function fetchTextBackend(route) {
  const response = await fetch(`http://127.0.0.1:${BACKEND_PORT}${route}`, {
    signal: AbortSignal.timeout(1800),
  });
  if (!response.ok) throw new Error(`${route} HTTP ${response.status}`);
  return response.text();
}

async function backendDetails() {
  const [props, health, metricsRaw, slots] = await Promise.all([
    fetchJsonBackend("/props").catch(() => null),
    fetchJsonBackend("/health").catch(() => null),
    fetchTextBackend("/metrics").catch(() => ""),
    fetchJsonBackend("/slots").catch(() => []),
  ]);
  let metricsJson = null;
  try {
    metricsJson = metricsRaw ? JSON.parse(metricsRaw) : null;
  } catch {}
  const metrics = {};
  for (const line of metricsJson ? [] : metricsRaw.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([^\s]+)\s+(-?[\d.eE+-]+)$/);
    if (match) metrics[match[1]] = Number(match[2]);
  }
  const lastRequest = metricsJson?.requests?.[0];
  const generation = metricsJson
    ? metricsJson.live?.tok_s_mean ||
      metricsJson.hardware?.tok_s ||
      lastRequest?.decode_tok_s ||
      null
    : metrics["llamacpp:predicted_tokens_seconds"] ??
      metrics["predicted_tokens_seconds"] ??
      metrics["decode_tokens_per_second"] ??
      metrics["strata_decode_tok_s"] ??
      null;
  const requests = metricsJson
    ? metricsJson.live?.running ?? metricsJson.live?.slots?.active ?? 0
    : metrics["llamacpp:requests_processing"] ??
      metrics["requests_processing"] ??
      metrics["strata_requests_running"] ??
      0;
  const propsView = props
    ? {
        model: props.model_alias || props.model || null,
        ftype: props.model_ftype || null,
        nCtx: props.default_generation_settings?.n_ctx ?? props.n_ctx ?? null,
        slots: props.total_slots ?? null,
        vision: props.modalities?.vision ?? null,
        build: props.build_info ?? null,
      }
    : health
      ? {
          model: health.model || null,
          ftype: null,
          nCtx: health.max_context ?? null,
          slots:
            metricsJson?.live?.parallel ??
            metricsJson?.live?.slots?.total ??
            null,
          vision: Boolean(health.images || metricsJson?.engine?.images),
          build: metricsJson?.engine?.version || health.service || null,
        }
      : null;
  return {
    props: propsView,
    health,
    metrics,
    metricsJson,
    generation,
    requests,
    slots: metricsJson?.live?.slots ?? slots,
  };
}

function cpuSnapshot() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    total += Object.values(cpu.times).reduce((sum, value) => sum + value, 0);
    idle += cpu.times.idle;
  }
  return { idle, total };
}

function cpuPercent() {
  const current = cpuSnapshot();
  const idle = current.idle - previousCpu.idle;
  const total = current.total - previousCpu.total;
  previousCpu = current;
  return total > 0 ? Math.max(0, Math.min(100, (1 - idle / total) * 100)) : 0;
}

async function gpuStats() {
  try {
    const { stdout } = await runCommand(
      "nvidia-smi.exe",
      [
        "--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu,power.draw",
        "--format=csv,noheader,nounits",
      ],
      3000,
    );
    const values = stdout
      .trim()
      .split("\n")[0]
      .split(",")
      .map((item) => item.trim());
    return {
      name: values[0],
      totalMiB: Number(values[1]),
      usedMiB: Number(values[2]),
      freeMiB: Number(values[3]),
      utilization: Number(values[4]),
      temperature: Number(values[5]),
      power: values[6],
    };
  } catch {
    return null;
  }
}

function latestLogText(limit = 180) {
  if (logLines.length) return logLines.slice(-limit).join("\n");
  if (!manager.logPath) return "";
  try {
    return fs.readFileSync(manager.logPath, "utf8").split(/\r?\n/).slice(-limit).join("\n");
  } catch {
    return "";
  }
}

async function runChatTest(input = {}) {
  if (!(await backendOnline())) {
    throw new Error("模型服务未运行");
  }

  const message = String(input.message || "").trim();
  if (!message) throw new Error("测试问题不能为空");
  const maxTokens = Math.max(1, Math.min(131072, Number(input.maxTokens) || 16384));
  const temperature = Math.max(0, Math.min(2, Number(input.temperature ?? 0.2)));
  const reasoningEffort = ["off", "low", "high", "xhigh"].includes(input.reasoningEffort)
    ? input.reasoningEffort
    : "off";
  const model = selectedModel(manager.config).alias;
  const testId = ++chatTestSequence;
  const initialGpu = await gpuStats();
  const startedAt = Date.now();

  let sampling = true;
  let vramStart = initialGpu?.usedMiB ?? null;
  let vramPeak = initialGpu?.usedMiB ?? 0;
  let vramEnd = initialGpu?.usedMiB ?? null;
  let ramStart = os.freemem() / 2 ** 30;
  let ramPeakUsed = (os.totalmem() - os.freemem()) / 2 ** 30;
  let ramMinFree = ramStart;
  let sampleCount = initialGpu ? 1 : 0;

  const sampler = (async () => {
    while (sampling) {
      const [gpu] = await Promise.all([
        gpuStats(),
        new Promise((resolve) => setTimeout(resolve, 250)),
      ]);
      const freeGiB = os.freemem() / 2 ** 30;
      const usedGiB = (os.totalmem() - os.freemem()) / 2 ** 30;
      if (gpu) {
        vramStart ??= gpu.usedMiB;
        vramPeak = Math.max(vramPeak, gpu.usedMiB);
        vramEnd = gpu.usedMiB;
      }
      ramMinFree = Math.min(ramMinFree, freeGiB);
      ramPeakUsed = Math.max(ramPeakUsed, usedGiB);
      sampleCount += 1;
    }
  })();

  try {
    const upstream = await fetch(`http://127.0.0.1:${BACKEND_PORT}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: message }],
        max_tokens: maxTokens,
        temperature,
        reasoning_effort: reasoningEffort,
        stream: false,
      }),
      signal: AbortSignal.timeout(1800000),
    });
    const text = await upstream.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`后端返回非 JSON (${upstream.status}): ${text.slice(0, 300)}`);
    }
    if (!upstream.ok) {
      throw new Error(data.error?.message || data.error || `HTTP ${upstream.status}`);
    }

    const choice = data.choices?.[0] || {};
    const usage = data.usage || {};
    const timings = data.timings || {};
    const wallMs = Date.now() - startedAt;
    const promptMs = Number(timings.prompt_ms) || 0;
    const decodeMs = Number(timings.predicted_ms) || 0;
    const promptTokens = Number(usage.prompt_tokens) || Number(timings.prompt_n) || 0;
    const outputTokens = Number(usage.completion_tokens) || Number(timings.predicted_n) || 0;
    const promptTokPerSec = Number(timings.prompt_per_second)
      || (promptMs > 0 ? promptTokens / (promptMs / 1000) : 0);
    const decodeTokPerSec = Number(timings.predicted_per_second)
      || (decodeMs > 0 ? outputTokens / (decodeMs / 1000) : 0);
    const outputTokPerSec = wallMs > 0 ? outputTokens / (wallMs / 1000) : 0;
    sampling = false;
    await sampler;
    const finalGpu = await gpuStats();
    const finalFreeGiB = os.freemem() / 2 ** 30;
    const finalUsedGiB = (os.totalmem() - os.freemem()) / 2 ** 30;
    ramMinFree = Math.min(ramMinFree, finalFreeGiB);
    ramPeakUsed = Math.max(ramPeakUsed, finalUsedGiB);
    if (finalGpu) {
      vramStart ??= finalGpu.usedMiB;
      vramPeak = Math.max(vramPeak, finalGpu.usedMiB);
      vramEnd = finalGpu.usedMiB;
      sampleCount += 1;
    }

    return {
      ok: true,
      id: testId,
      createdAt: new Date().toISOString(),
      model,
      prompt: message,
      content: choice.message?.content || "",
      reasoning: choice.message?.reasoning_content || choice.message?.reasoning || "",
      finishReason: choice.finish_reason || null,
      metrics: {
        wallMs,
        ttftMs: promptMs,
        promptMs,
        decodeMs,
        promptTokens,
        outputTokens,
        promptTokPerSec: Number(promptTokPerSec.toFixed(3)),
        decodeTokPerSec: Number(decodeTokPerSec.toFixed(3)),
        outputTokPerSec: Number(outputTokPerSec.toFixed(3)),
        draftTokens: Number(timings.draft_n) || 0,
        draftAccepted: Number(timings.draft_n_accepted) || 0,
        vramStartMiB: vramStart,
        vramPeakMiB: vramPeak || null,
        vramEndMiB: vramEnd,
        ramStartGiB: Number(ramStart.toFixed(3)),
        ramPeakUsedGiB: Number(ramPeakUsed.toFixed(3)),
        ramMinFreeGiB: Number(ramMinFree.toFixed(3)),
        sampleCount,
      },
    };
  } finally {
    sampling = false;
    await sampler;
  }
}

async function statusPayload() {
  const online = await backendOnline();
  if (manager.status === "starting" && online) manager.status = "running";
  if (manager.status === "running" && !online && !manager.stratаLaunchProc && !manager.child) {
    manager.status = "offline";
  }
  if (online && ["offline", "error"].includes(manager.status)) manager.status = "running";

  const [gpu, backend] = await Promise.all([
    gpuStats(),
    online ? backendDetails() : Promise.resolve(null),
  ]);
  if (online && backend?.metricsJson?.engine?.arch === "qwen4exp_q4_lite") {
    manager.runtime = "strata";
    const runningName = String(backend.metricsJson.engine.model || "").toLowerCase();
    if (runningName.includes("balanced") && modelAvailable(MODELS.find((item) => item.id === "strata-balanced"))) {
      manager.config = {
        ...manager.config,
        runtime: "strata",
        modelId: "strata-balanced",
      };
    }
  }
  if (online && manager.runtime === "basalt" && backend?.health?.loaded === false) {
    manager.status = "starting";
  }
  if (online && !manager.command) {
    try {
      manager.command =
        manager.config.runtime === "strata"
          ? buildStrataArgs(manager.config).display
          : manager.config.runtime === "basalt"
            ? buildBasaltArgs(manager.config).display
            : buildLlamaArgs(manager.config).display;
    } catch {}
  }

  if (gpu) {
    history.push({
      at: Date.now(),
      usedMiB: gpu.usedMiB,
      utilization: gpu.utilization,
    });
    if (history.length > 90) history = history.slice(-90);
  }

  const cpu = Math.round(cpuPercent());
  return {
    manager: {
      status: manager.status,
      runtime: manager.runtime,
      pid: manager.pid,
      startedAt: manager.startedAt,
      lastError: manager.lastError,
      logPath: manager.logPath,
      command: manager.command,
    },
    config: manager.config,
    context: contextValues(manager.config),
    models: publicModels(),
    loras: publicLoras(),
    profiles: PROFILES,
    contextPresets: CONTEXT_PRESETS,
    kvPresets: KV_PRESETS,
    provider: {
      baseUrl: `http://127.0.0.1:${MANAGER_PORT}/v1`,
      backendUrl: `http://127.0.0.1:${BACKEND_PORT}/v1`,
      model: backend?.props?.model || selectedModel(manager.config).alias,
      online,
    },
    weightPaths: publicWeightPathSettings(),
    security: publicSecuritySettings(),
    gpu,
    host: {
      cpu,
      totalRamGiB: Math.round(os.totalmem() / 2 ** 30),
      freeRamGiB: Math.round((os.freemem() / 2 ** 30) * 10) / 10,
      uptimeSeconds: os.uptime(),
    },
    backend,
    history,
    logTail: latestLogText(),
  };
}

function corsHeaders(request) {
  const origin = request.headers.origin;
  if (typeof origin !== "string" || !origin) return {};
  if (settings.strictRequestGuard && !isAllowedManagerOrigin(origin, MANAGER_PORT)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
  };
}

function sendJson(response, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...(response.qwenCorsHeaders || {}),
    ...extraHeaders,
  });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 1024 * 1024) throw new Error("请求体过大");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function proxyToBackend(request, response) {
  const upstreamHeaders = { ...request.headers, host: `127.0.0.1:${BACKEND_PORT}` };
  delete upstreamHeaders.authorization;
  delete upstreamHeaders["x-api-key"];
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: BACKEND_PORT,
      path: request.url,
      method: request.method,
      headers: upstreamHeaders,
    },
    (upstreamResponse) => {
      const headers = { ...upstreamResponse.headers };
      delete headers["access-control-allow-origin"];
      delete headers["access-control-allow-headers"];
      delete headers["access-control-allow-methods"];
      delete headers.vary;
      response.writeHead(upstreamResponse.statusCode || 502, {
        ...headers,
        ...(response.qwenCorsHeaders || {}),
      });
      upstreamResponse.pipe(response);
    },
  );
  upstream.on("error", (error) => {
    if (!response.headersSent) {
      sendJson(response, 503, { error: "模型服务未运行", detail: error.message });
    } else {
      response.destroy(error);
    }
  });
  request.pipe(upstream);
}

function serveStatic(response, requestPath) {
  const relative = requestPath === "/" ? "index.html" : requestPath.replace(/^\/+/, "");
  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, "index.html")) {
    response.writeHead(403, response.qwenCorsHeaders || {});
    response.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404, response.qwenCorsHeaders || {});
      response.end("Not found");
      return;
    }
    const ext = path.extname(filePath);
    const types = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".svg": "image/svg+xml",
    };
    response.writeHead(200, {
      "Content-Type": types[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=300",
      ...(response.qwenCorsHeaders || {}),
    });
    response.end(data);
  });
}

const server = http.createServer(async (request, response) => {
  response.qwenCorsHeaders = corsHeaders(request);
  if (
    !isAllowedManagerRequest(request, MANAGER_PORT, {
      enforceHostOrigin: settings.strictRequestGuard,
    })
  ) {
    sendJson(response, 403, {
      error: settings.strictRequestGuard
        ? "严格来源校验已开启：管理界面只允许本机同源访问"
        : "管理界面只允许回环连接访问",
    });
    return;
  }
  const url = new URL(request.url || "/", "http://127.0.0.1");
  try {
    if (request.method === "OPTIONS") {
      const origin = request.headers.origin;
      const headers = {
        Allow: "GET, POST, OPTIONS",
        "Cache-Control": "no-store",
        ...(response.qwenCorsHeaders || {}),
      };
      if (origin && response.qwenCorsHeaders?.["Access-Control-Allow-Origin"] === origin) {
        headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-API-Key";
        headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
      }
      response.writeHead(204, headers);
      response.end();
      return;
    }
    if (url.pathname === "/api/status" && request.method === "GET") {
      sendJson(response, 200, await statusPayload());
      return;
    }
    if (url.pathname === "/api/settings/security" && request.method === "POST") {
      const body = await readJson(request);
      if (typeof body.strictRequestGuard !== "boolean") {
        throw new Error("strictRequestGuard 必须是布尔值");
      }
      settings = { ...settings, strictRequestGuard: body.strictRequestGuard };
      saveSettings(settings);
      sendJson(response, 200, { ok: true, security: publicSecuritySettings() });
      return;
    }
    if (url.pathname === "/api/settings/api-key/generate" && request.method === "POST") {
      settings = { ...settings, apiKey: generateApiKey() };
      saveSettings(settings);
      sendJson(response, 200, {
        ok: true,
        apiKey: settings.apiKey,
        security: publicSecuritySettings(),
      });
      return;
    }
    if (url.pathname === "/api/settings/api-key/set" && request.method === "POST") {
      const body = await readJson(request);
      const apiKey = normalizeApiKey(body.apiKey);
      if (!apiKey) throw new Error("API Key 必须是 12 位字母、数字、下划线或连字符");
      settings = { ...settings, apiKey };
      saveSettings(settings);
      sendJson(response, 200, { ok: true, security: publicSecuritySettings() });
      return;
    }
    if (url.pathname === "/api/settings/api-key/clear" && request.method === "POST") {
      settings = { ...settings, apiKey: "" };
      saveSettings(settings);
      sendJson(response, 200, { ok: true, security: publicSecuritySettings() });
      return;
    }
    if (url.pathname === "/api/settings/weight-paths" && request.method === "POST") {
      const body = await readJson(request);
      settings = {
        ...settings,
        weightPaths: body.reset === true ? {} : normalizeWeightPaths(body.paths),
      };
      saveSettings(settings);
      sendJson(response, 200, { ok: true, weightPaths: publicWeightPathSettings() });
      return;
    }
    if (url.pathname === "/api/weight-paths/pick" && request.method === "POST") {
      const body = await readJson(request);
      const definition = WEIGHT_PATH_DEFINITIONS.find((item) => item.key === body.key);
      if (!definition) throw new Error("未知的权重路径设置项");
      if (weightPathPickerBusy) throw new Error("已有路径选择窗口正在打开");
      weightPathPickerBusy = true;
      try {
        const initial =
          resolveWeightPathInput(body.initial) || resolvedWeightPaths()[definition.key];
        const selectedPath = await pickNativeWeightPath(definition, initial);
        sendJson(response, 200, { ok: true, path: selectedPath || null });
      } finally {
        weightPathPickerBusy = false;
      }
      return;
    }
    if (url.pathname === "/api/weight-order" && request.method === "POST") {
      const order = createWeightOrder(await readJson(request));
      sendJson(response, 200, order);
      return;
    }
    if (url.pathname === "/api/start" && request.method === "POST") {
      const result = await start(await readJson(request), false);
      sendJson(response, 200, result);
      return;
    }
    if (url.pathname === "/api/restart" && request.method === "POST") {
      const result = await start(await readJson(request), true);
      sendJson(response, 200, result);
      return;
    }
    if (url.pathname === "/api/stop" && request.method === "POST") {
      await stop();
      sendJson(response, 200, { ok: true, status: manager.status });
      return;
    }
    if (url.pathname === "/api/logs" && request.method === "GET") {
      const limit = Math.max(20, Math.min(500, Number(url.searchParams.get("lines") || 180)));
      sendJson(response, 200, { logPath: manager.logPath, lines: latestLogText(limit) });
      return;
    }
    if (url.pathname === "/api/test" && request.method === "POST") {
      if (!(await backendOnline())) {
        sendJson(response, 503, { error: "模型服务未运行" });
        return;
      }
      const started = Date.now();
      const upstream = await fetch(`http://127.0.0.1:${BACKEND_PORT}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: selectedModel(manager.config).alias,
          messages: [{ role: "user", content: "只输出：服务连接正常" }],
          max_tokens: 32,
          temperature: 0.2,
          reasoning_effort: "off",
        }),
        signal: AbortSignal.timeout(120000),
      });
      const data = await upstream.json();
      sendJson(response, upstream.status, {
        ok: upstream.ok,
        elapsedMs: Date.now() - started,
        content: data.choices?.[0]?.message?.content || "",
        usage: data.usage || null,
      });
      return;
    }
    if (url.pathname === "/api/chat-test" && request.method === "POST") {
      const result = await runChatTest(await readJson(request));
      sendJson(response, 200, result);
      return;
    }
    if (
      url.pathname === "/health" ||
      url.pathname === "/metrics" ||
      url.pathname === "/props" ||
      url.pathname === "/slots" ||
      url.pathname === "/v1" ||
      url.pathname.startsWith("/v1/")
    ) {
      if (!isAuthorizedApiRequest(request, settings.apiKey)) {
        sendJson(
          response,
          401,
          { error: "需要有效的 API Key" },
          { "WWW-Authenticate": 'Bearer realm="Qwen4-35B-ME-Launcher"' },
        );
        return;
      }
      if (!(await backendOnline())) {
        sendJson(response, 503, { error: "模型服务未运行" });
      } else {
        proxyToBackend(request, response);
      }
      return;
    }
    serveStatic(response, url.pathname);
  } catch (error) {
    sendJson(response, 400, { error: error.message, detail: error.stderr?.trim() || null });
  }
});

server.listen(MANAGER_PORT, MANAGER_HOST, async () => {
  recordLog(`Qwen4-35B-ME-Launcher 已启动：http://${MANAGER_HOST}:${MANAGER_PORT}`);
  if (await backendOnline()) manager.status = "running";
});

async function shutdown() {
  if (manager.runtime !== "strata" && manager.child) await stop().catch(() => {});
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
