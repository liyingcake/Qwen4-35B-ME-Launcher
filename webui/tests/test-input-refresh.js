const endpoint = process.env.QWEN_CDP_ENDPOINT || "http://127.0.0.1:9230";
const tabs = await fetch(`${endpoint}/json`).then((response) => response.json());
const page = tabs.find((tab) => tab.type === "page" && tab.url.includes("127.0.0.1:8890"));
if (!page) throw new Error("Qwen4-35B-ME-Launcher page not found");

const socket = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
let sequence = 0;
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  if (message.error) request.reject(new Error(message.error.message));
  else request.resolve(message.result);
});
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

function call(method, params = {}) {
  const id = ++sequence;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const evaluated = await call("Runtime.evaluate", {
  expression: `(async () => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    const refreshRate = document.getElementById("refresh-rate");
    const initialRefreshMs = Number(refreshRate.value);
    refreshRate.value = "1000";
    refreshRate.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    const expert = document.getElementById("basalt-expert-cache");
    expert.focus();
    expert.value = "5120";
    expert.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const expertAfterRefresh = expert.value;

    const advancedToggle = document.getElementById("advanced-toggle");
    if (!advancedToggle.checked) advancedToggle.click();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const promptCache = document.getElementById("adv-promptCache");
    promptCache.focus();
    promptCache.value = "7";
    promptCache.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 1800));
    const promptCacheAfterRefresh = promptCache.value;

    expert.blur();
    promptCache.blur();
    return { initialRefreshMs, expertAfterRefresh, promptCacheAfterRefresh };
  })()`,
  awaitPromise: true,
  returnByValue: true,
});

const value = evaluated.result?.value;
if (
  value?.initialRefreshMs !== 500 ||
  value?.expertAfterRefresh !== "5120" ||
  value?.promptCacheAfterRefresh !== "7"
) {
  throw new Error(`Input refresh regression: ${JSON.stringify(value)}`);
}
console.log(JSON.stringify({ ok: true, ...value }, null, 2));
socket.close();
