const baseUrl = process.env.QWEN_TEST_URL || "http://127.0.0.1:8890";
const model = process.env.QWEN_TEST_MODEL || "qwen4-35b-a3b-gsq-rco-iq3_xxs";
const maxTokens = Number(process.env.QWEN_TEST_MAX_TOKENS || 1200);

const samples = [];
let running = true;
let lastState = null;

async function pollStatus() {
  while (running) {
    try {
      const response = await fetch(`${baseUrl}/api/status`, { signal: AbortSignal.timeout(3000) });
      const state = await response.json();
      const live = state.backend?.metricsJson?.live;
      const llamaBusySlots = state.backend?.slots?.filter((slot) => slot.is_processing).length ?? null;
      const llamaBusyMetric = Number(
        state.backend?.metrics?.["llamacpp:n_busy_slots_per_decode"] ?? 0,
      );
      const busySlots = live?.slots
        ? live.slots.filter((slot) => slot.state !== "idle").length
        : llamaBusySlots;
      const sample = {
        at: Date.now(),
        running: live?.running ?? Math.max(busySlots || 0, llamaBusyMetric),
        queued: live?.queued ?? Number(
          state.backend?.metrics?.["llamacpp:requests_deferred"] ?? 0,
        ),
        admitted: live?.admitting ?? null,
        busySlots,
        slotStates: live?.slots?.map((slot) => slot.state)
          ?? state.backend?.slots?.map((slot) => slot.is_processing ? "decoding" : "idle")
          ?? [],
      };
      samples.push(sample);
      lastState = sample;
    } catch (error) {
      samples.push({ at: Date.now(), error: error.message });
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

function request(label) {
  const startedAt = Date.now();
  return fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Qwen-Test": `parallel-${label}`,
    },
    body: JSON.stringify({
      model,
      messages: [{
        role: "user",
        content: `Write a numbered list from 1 to 100 about ${label}, one short line each.`,
      }],
      max_tokens: maxTokens,
      temperature: 0.2,
      reasoning_effort: "off",
    }),
    signal: AbortSignal.timeout(180000),
  }).then(async (response) => ({
    label,
    status: response.status,
    body: await response.json(),
    startedAt,
    endedAt: Date.now(),
  }));
}

const poller = pollStatus();
const results = await Promise.all([request("harbor"), request("forest")]);
running = false;
await poller;

const measured = samples.filter((sample) => Number(sample.busySlots) > 0);
const maxRunning = Math.max(0, ...samples.map((sample) => sample.running || 0));
const maxBusySlots = Math.max(0, ...samples.map((sample) => sample.busySlots || 0));
const overlapMs = Math.max(0,
  Math.min(...results.map((item) => item.endedAt)) - Math.max(...results.map((item) => item.startedAt)));

console.log(JSON.stringify({
  model,
  maxTokens,
  requests: results.map((item) => ({
    label: item.label,
    status: item.status,
    durationSeconds: Number(((item.endedAt - item.startedAt) / 1000).toFixed(3)),
    outputTokens: item.body.usage?.completion_tokens ?? null,
    finishReason: item.body.choices?.[0]?.finish_reason ?? null,
  })),
  overlapSeconds: Number((overlapMs / 1000).toFixed(3)),
  maxRunning,
  maxBusySlots,
  observedTwoBusy: samples.some((sample) => Number(sample.busySlots) >= 2),
  observedQueue: samples.some((sample) => Number(sample.queued) > 0),
  observedSlotStates: [...new Set(measured.map((sample) => JSON.stringify(sample.slotStates)))],
  activeSamples: measured.length,
  totalSamples: samples.length,
  lastState,
}, null, 2));
