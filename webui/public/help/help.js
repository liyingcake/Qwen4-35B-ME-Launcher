/* Nested, hover-delayed help popups.
 * A term is any element with data-term="<id>"; its text opens a rounded panel after
 * 1000 ms of hover (or at once on click), and may contain further terms that open
 * their own panels on top. The whole visible chain shares one close timer: moving
 * into any parent or child panel cancels it, and it starts only after the pointer
 * leaves every help term and popup. */
(function () {
  const HOVER_DELAY = 1000;
  const LEAVE_GRACE = 3000;
  let terms = null;
  let sourceLabels = { doc: "官方文档", exp: "使用经验", guess: "推测" };
  let loadPromise = null;
  const stack = [];
  let closeTimer = null;

  function loadTerms() {
    if (loadPromise) return loadPromise;
    loadPromise = fetch("/help/terms.zh-CN.json", { cache: "no-cache" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data || !data.terms) return null;
        terms = data.terms;
        if (data.sourceLabels) sourceLabels = data.sourceLabels;
        return terms;
      })
      .catch(() => null);
    return loadPromise;
  }

  function shortLabel(id) {
    const entry = terms && terms[id];
    if (!entry) return id;
    const head = String(entry.title || id).split(/[·（(]/)[0].trim();
    return head || id;
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }

  /* "{term-id}" becomes a nested green term; everything else is escaped. */
  function bodyHtml(text) {
    return String(text)
      .split(/(\{[a-z0-9-]+\})/gi)
      .map((chunk) => {
        const match = /^\{([a-z0-9-]+)\}$/i.exec(chunk);
        if (!match) return escapeHtml(chunk);
        const id = match[1];
        const known = terms && terms[id];
        if (!known) return escapeHtml(id);
        return `<span class="term" data-term="${id}">${escapeHtml(shortLabel(id))}</span>`;
      })
      .join("");
  }

  function sourceHtml(entry) {
    const kind = entry.source === "exp" ? "exp" : entry.source === "guess" ? "guess" : "doc";
    let label = sourceLabels[kind] || kind;
    if (kind === "guess" && entry.confidence) label += `（置信度：${entry.confidence}）`;
    return `<div class="help-source"><span class="help-badge ${kind}">${escapeHtml(label)}</span><span>来源</span></div>`;
  }

  function position(el, anchor) {
    const rect = anchor.getBoundingClientRect();
    const width = el.offsetWidth || 300;
    const height = el.offsetHeight || 120;
    const nested = Boolean(anchor.closest && anchor.closest(".help-popup"));
    let left = rect.left + (nested ? 18 : 0);
    let top = rect.bottom + 8 + (nested ? 10 : 0);
    if (left + width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - width - 12);
    if (top + height > window.innerHeight - 12) top = Math.max(12, rect.top - height - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  function closeFrom(index) {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    while (stack.length > index) {
      const entry = stack.pop();
      entry.el.remove();
    }
  }

  function scheduleClose() {
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closeTimer = null;
      closeFrom(0);
    }, LEAVE_GRACE);
  }

  function cancelClose() {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function isInsideHelp(target) {
    return Boolean(
      target &&
      target.closest &&
      (target.closest(".help-popup") || target.closest(".term"))
    );
  }

  function open(termId, anchorEl) {
    const entry = terms && terms[termId];
    if (!entry) return null;
    const existingIndex = stack.findIndex((item) => item.id === termId && item.anchor === anchorEl);
    if (existingIndex >= 0) {
      cancelClose();
      return stack[existingIndex];
    }
    cancelClose();
    // A term inside a panel opens above its own panel; a page term replaces the stack.
    const parentPopup = anchorEl && anchorEl.closest ? anchorEl.closest(".help-popup") : null;
    if (parentPopup) {
      const parentIndex = stack.findIndex((item) => item.el === parentPopup);
      closeFrom(parentIndex + 1);
    } else {
      closeFrom(0);
    }
    const el = document.createElement("div");
    el.className = "help-popup";
    el.innerHTML = `<h4>${escapeHtml(entry.title || shortLabel(termId))}</h4><p>${bodyHtml(entry.body || "")}</p>${sourceHtml(entry)}`;
    el.addEventListener("mouseenter", () => cancelClose());
    el.addEventListener("mouseleave", (event) => {
      if (!isInsideHelp(event.relatedTarget)) scheduleClose();
    });
    el.addEventListener("click", (event) => event.stopPropagation());
    document.body.append(el);
    position(el, anchorEl || document.body);
    const item = { id: termId, anchor: anchorEl, el };
    stack.push(item);
    for (const el2 of el.querySelectorAll(".term")) bindTerm(el2);
    return item;
  }

  function bindTerm(el2) {
    if (el2.dataset.helpBound) return;
    el2.dataset.helpBound = "1";
    let hoverTimer = null;
    el2.addEventListener("mouseenter", () => {
      cancelClose();
      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        hoverTimer = null;
        open(el2.dataset.term, el2);
      }, HOVER_DELAY);
    });
    el2.addEventListener("mouseleave", (event) => {
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      if (!isInsideHelp(event.relatedTarget)) scheduleClose();
    });
    el2.addEventListener("click", (event) => {
      event.stopPropagation();
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      cancelClose();
      open(el2.dataset.term, el2);
    });
  }

  function termHtml(id, label) {
    return `<span class="term" data-term="${id}">${escapeHtml(label || shortLabel(id))}</span>`;
  }

  function bind(root) {
    for (const el2 of (root || document).querySelectorAll("[data-term]")) bindTerm(el2);
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeFrom(0);
  });
  window.addEventListener("scroll", () => closeFrom(0), true);
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".help-popup") && !event.target.closest("[data-term]")) closeFrom(0);
  });

  const ready = loadTerms().then(() => {
    bind(document);
    return true;
  });

  window.HelpUI = { ready, bind, term: termHtml, open, close: () => closeFrom(0) };
})();
