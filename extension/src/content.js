(() => {
  "use strict";

  const PLAN = window.ScreenshotCapturePlan;
  const CONSTANTS = PLAN.DEFAULT_CAPTURE_CONSTANTS;

  const STATE = {
    lastPointer: null,
    pickedPath: null,
    picking: false
  };

  function cssPath(element) {
    if (!element || element === document.documentElement) return "html";
    const parts = [];
    let node = element;
    while (node && node.nodeType === Node.ELEMENT_NODE && node !== document.documentElement) {
      let part = node.localName;
      if (node.id) {
        part += `#${CSS.escape(node.id)}`;
        parts.unshift(part);
        break;
      }
      const parent = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((child) => child.localName === node.localName);
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(" > ");
  }

  function resolvePath(path) {
    try {
      return path ? document.querySelector(path) : null;
    } catch {
      return null;
    }
  }

  function isScrollable(element) {
    if (!element || element === document.body || element === document.documentElement) return false;
    const style = getComputedStyle(element);
    const overflowX = style.overflowX;
    const overflowY = style.overflowY;
    const canX = ["auto", "scroll", "overlay"].includes(overflowX);
    const canY = ["auto", "scroll", "overlay"].includes(overflowY);
    const scrollsX = element.scrollWidth > element.clientWidth + CONSTANTS.SCROLL_TOLERANCE;
    const scrollsY = element.scrollHeight > element.clientHeight + CONSTANTS.SCROLL_TOLERANCE;
    return (canX && scrollsX) || (canY && scrollsY);
  }

  function findScrollableAncestor(element) {
    let node = element;
    while (node && node !== document.documentElement) {
      if (isScrollable(node)) return node;
      node = node.parentElement;
    }
    return null;
  }

  function findTarget() {
    const picked = resolvePath(STATE.pickedPath);
    if (isScrollable(picked)) return picked;

    if (STATE.lastPointer) {
      const underPointer = document.elementsFromPoint(STATE.lastPointer.x, STATE.lastPointer.y);
      for (const element of underPointer) {
        const scrollable = findScrollableAncestor(element);
        if (scrollable) return scrollable;
      }
    }

    return null;
  }

  function showStatus(text) {
    let status = document.getElementById("__screenshot_360_status");
    if (!status) {
      status = document.createElement("div");
      status.id = "__screenshot_360_status";
      Object.assign(status.style, {
        position: "fixed",
        top: "18px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "2147483647",
        padding: "10px 14px",
        borderRadius: "8px",
        background: "rgba(18, 24, 38, 0.94)",
        color: "white",
        font: "600 13px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
        pointerEvents: "none",
        boxShadow: "0 10px 30px rgba(0,0,0,.22)"
      });
      document.documentElement.appendChild(status);
    }
    status.textContent = text;
  }

  function hideStatus() {
    document.getElementById("__screenshot_360_status")?.remove();
  }

  function startPickMode() {
    STATE.picking = true;
    showStatus("Click a scrollable area");
  }

  document.addEventListener("mousemove", (event) => {
    STATE.lastPointer = { x: event.clientX, y: event.clientY };
  }, true);

  document.addEventListener("click", (event) => {
    if (!STATE.picking) return;
    event.preventDefault();
    event.stopPropagation();
    const scrollable = findScrollableAncestor(event.target);
    if (!scrollable) {
      showStatus("No scrollable area under click");
      setTimeout(hideStatus, 1600);
      return;
    }
    STATE.pickedPath = cssPath(scrollable);
    STATE.picking = false;
    showStatus("Area selected");
    setTimeout(hideStatus, 900);
  }, true);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "pick") {
      startPickMode();
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "capture") {
      const target = findTarget();
      if (!target) {
        sendResponse({ error: "Pick a scrollable area first" });
        return false;
      }
      showStatus("Capture logic is ready for wiring");
      setTimeout(hideStatus, 1200);
      sendResponse({ ok: true });
      return false;
    }

    sendResponse({ error: `Unknown message type: ${message.type}` });
    return false;
  });
})();
