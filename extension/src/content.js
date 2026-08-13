(() => {
  "use strict";

  const PLAN = window.ScreenshotCapturePlan;
  const CONSTANTS = PLAN.DEFAULT_CAPTURE_CONSTANTS;

  const STATE = {
    lastPointer: null,
    pickedElement: null,
    pickedPath: null,
    hasExplicitSelection: false,
    capturing: false,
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
    if (STATE.pickedElement?.isConnected && isScrollable(STATE.pickedElement)) {
      return STATE.pickedElement;
    }

    const picked = resolvePath(STATE.pickedPath);
    if (isScrollable(picked)) {
      STATE.pickedElement = picked;
      return picked;
    }

    if (STATE.hasExplicitSelection && STATE.lastPointer) {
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

  const GEOMETRY = window.ScreenshotGeometry;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function timestamp() {
    const date = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  }

  function targetContentRect(target) {
    const rect = target.getBoundingClientRect();
    return {
      left: rect.left + target.clientLeft,
      top: rect.top + target.clientTop,
      width: target.clientWidth,
      height: target.clientHeight
    };
  }

  function assertTargetContentViewportVisible(target) {
    const targetRect = targetContentRect(target);
    const viewport = { width: window.innerWidth, height: window.innerHeight };

    if (!GEOMETRY.isRectFullyInsideViewport(targetRect, viewport)) {
      throw new Error("Selected scrollable area must be fully visible in the browser viewport before capture");
    }

    return targetRect;
  }

  function dataUrlToImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Captured image could not be decoded"));
      image.src = dataUrl;
    });
  }

  async function captureVisible() {
    const response = await chrome.runtime.sendMessage({ type: "captureVisible" });
    if (response?.error) throw new Error(response.error);
    if (!response?.dataUrl) throw new Error("Visible-tab capture returned no data");
    return response.dataUrl;
  }

  async function downloadDataUrl(dataUrl) {
    const response = await chrome.runtime.sendMessage({
      type: "download",
      dataUrl,
      filename: `360-screenshot-${timestamp()}.png`
    });
    if (response?.error) throw new Error(response.error);
  }

  async function captureTarget(target) {
    assertTargetContentViewportVisible(target);

    const original = {
      left: target.scrollLeft,
      top: target.scrollTop,
      scrollBehavior: target.style.scrollBehavior
    };

    const devicePixelRatio = window.devicePixelRatio || 1;
    const budget = PLAN.validateCaptureBudget({
      scrollWidth: target.scrollWidth,
      scrollHeight: target.scrollHeight,
      devicePixelRatio,
      maxDimension: CONSTANTS.MAX_CANVAS_DIMENSION,
      maxArea: CONSTANTS.MAX_CANVAS_AREA
    });

    const grid = PLAN.buildCaptureGrid({
      scrollWidth: target.scrollWidth,
      scrollHeight: target.scrollHeight,
      clientWidth: target.clientWidth,
      clientHeight: target.clientHeight,
      overlapX: CONSTANTS.OVERLAP_X,
      overlapY: CONSTANTS.OVERLAP_Y,
      maxTiles: CONSTANTS.MAX_TILES
    });

    const canvas = document.createElement("canvas");
    canvas.width = budget.width;
    canvas.height = budget.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const captured = new Set();

    try {
      target.style.scrollBehavior = "auto";

      for (let index = 0; index < grid.tiles.length; index += 1) {
        const tile = grid.tiles[index];
        showStatus(`Capturing ${index + 1}/${grid.tiles.length}`);

        target.scrollLeft = tile.x;
        target.scrollTop = tile.y;
        await sleep(CONSTANTS.CAPTURE_DELAY_MS);

        const actualScrollLeft = Math.round(target.scrollLeft);
        const actualScrollTop = Math.round(target.scrollTop);
        const key = `${actualScrollLeft}:${actualScrollTop}`;
        if (captured.has(key)) continue;
        captured.add(key);

        hideStatus();
        await sleep(80);
        const image = await dataUrlToImage(await captureVisible());
        const targetRect = targetContentRect(target);
        const draw = GEOMETRY.computeTileDraw({
          targetRect,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          actualScrollLeft,
          actualScrollTop,
          devicePixelRatio
        });

        if (draw.source.width <= 0 || draw.source.height <= 0) {
          throw new Error("Selected area is outside the visible browser viewport");
        }

        ctx.drawImage(
          image,
          draw.source.left,
          draw.source.top,
          draw.source.width,
          draw.source.height,
          draw.destination.left,
          draw.destination.top,
          draw.destination.width,
          draw.destination.height
        );

        await sleep(520);
      }

      showStatus("Saving PNG");
      await downloadDataUrl(canvas.toDataURL("image/png"));
      showStatus("Saved to Downloads");
      await sleep(1400);
    } finally {
      target.scrollLeft = original.left;
      target.scrollTop = original.top;
      target.style.scrollBehavior = original.scrollBehavior;
      hideStatus();
    }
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
    STATE.pickedElement = scrollable;
    STATE.hasExplicitSelection = true;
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
      if (STATE.capturing) {
        showStatus("Capture already in progress");
        setTimeout(hideStatus, 1600);
        sendResponse({ error: "Capture already in progress" });
        return false;
      }

      const target = findTarget();
      if (!target) {
        sendResponse({ error: "Pick a scrollable area first" });
        return false;
      }

      STATE.capturing = true;
      captureTarget(target)
        .catch((error) => {
          showStatus(`Capture error: ${error.message}`);
          setTimeout(hideStatus, 3000);
        })
        .finally(() => {
          STATE.capturing = false;
        });

      sendResponse({ ok: true });
      return false;
    }

    sendResponse({ error: `Unknown message type: ${message.type}` });
    return false;
  });
})();
