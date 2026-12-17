const endpoint = process.env.QWEN_CDP_ENDPOINT || "http://127.0.0.1:9229";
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
    await window.HelpUI.ready;
    window.HelpUI.close();
    const anchor = document.querySelector('[data-term="kv"]');
    window.HelpUI.open("kv", anchor);
    await new Promise((resolve) => setTimeout(resolve, 80));
    const parent = document.querySelector(".help-popup");
    const childAnchor = parent?.querySelector('[data-term="kv-cache"]');
    if (!parent || !childAnchor) throw new Error("Nested help anchors not found");
    window.HelpUI.open("kv-cache", childAnchor);
    await new Promise((resolve) => setTimeout(resolve, 80));
    const popups = [...document.querySelectorAll(".help-popup")];
    const child = popups[1];
    parent.dispatchEvent(new MouseEvent("mouseleave", { relatedTarget: child }));
    await new Promise((resolve) => setTimeout(resolve, 3300));
    const countInsideChain = document.querySelectorAll(".help-popup").length;
    child.dispatchEvent(new MouseEvent("mouseleave", { relatedTarget: document.body }));
    await new Promise((resolve) => setTimeout(resolve, 3300));
    const countAfterLeavingChain = document.querySelectorAll(".help-popup").length;
    window.HelpUI.close();
    const maxInput = document.getElementById("test-max-tokens");
    return {
      countInsideChain,
      countAfterLeavingChain,
      defaultMaxTokens: Number(maxInput?.value),
      maxTokensLimit: Number(maxInput?.max),
    };
  })()`,
  awaitPromise: true,
  returnByValue: true,
});

const value = evaluated.result?.value;
if (
  value?.countInsideChain !== 2 ||
  value?.countAfterLeavingChain !== 0 ||
  value?.defaultMaxTokens !== 16384 ||
  value?.maxTokensLimit !== 131072
) {
  throw new Error(`Help chain failed: ${JSON.stringify(value)}`);
}
console.log(JSON.stringify({ ok: true, ...value }, null, 2));
socket.close();
