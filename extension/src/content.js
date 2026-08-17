(() => {
  "use strict";

  const CONTENT_VERSION = "2026-08-17-screen-preflight";
  if (window.__screenshot360ContentLoaded === CONTENT_VERSION) return;
  window.__screenshot360ContentLoaded = CONTENT_VERSION;

  const INSTANCE_ID = `${CONTENT_VERSION}:${Date.now()}:${Math.random()}`;
  window.__screenshot360ActiveInstance = INSTANCE_ID;

  const PLAN = window.ScreenshotCapturePlan;
  const TARGET = window.ScreenshotScrollTarget;
  const VIEWPORT = window.ScreenshotViewportPlan;
  const ALIGN = window.ScreenshotImageAlign;
  const DIAGNOSTICS = window.ScreenshotViewportDiagnostics;
  const CONSTANTS = PLAN.DEFAULT_CAPTURE_CONSTANTS;
  const VIEWPORT_CONSTANTS = VIEWPORT.DEFAULT_VIEWPORT_CAPTURE_CONSTANTS;

  const STATE = {
    lastPointer: null,
    pickedElement: null,
    pickedPath: null,
    hasExplicitSelection: false,
    capturing: false,
    viewportCapture: null,
    viewportMarkerFrame: null,
    viewportOverlayFrame: null,
    viewportPanDrag: null,
    viewportRectDraft: null,
    inspecting: false,
    picking: false
  };

  function isActiveInstance() {
    return window.__screenshot360ActiveInstance === INSTANCE_ID;
  }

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

  function scrollTargetOptions() {
    return {
      getStyle: (element) => getComputedStyle(element),
      tolerance: CONSTANTS.SCROLL_TOLERANCE
    };
  }

  function isScrollable(element) {
    return TARGET.isScrollable(element, scrollTargetOptions());
  }

  function findScrollableAncestor(element) {
    return TARGET.findScrollableAncestor(element, scrollTargetOptions());
  }

  function findScrollableAtPoint(x, y) {
    return TARGET.findScrollableAtPoint(document, x, y, scrollTargetOptions());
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
      return findScrollableAtPoint(STATE.lastPointer.x, STATE.lastPointer.y);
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

  function positionViewportCaptureOverlay(host) {
    const rect = host.getBoundingClientRect();
    Object.assign(host.style, VIEWPORT.viewportOverlayPositionStyle({
      avoidRect: viewportOverlayAvoidRect(),
      inset: 18,
      overlayHeight: Math.round(rect.height || 180),
      overlayWidth: Math.round(rect.width || 320),
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth
    }));
  }

  function viewportOverlayAvoidRect(session = STATE.viewportCapture) {
    if (!session?.freeform) return null;
    const currentTile = freeformCurrentTile(session);
    const currentFrame = currentTile?.frameRect || session.virtualFrame || freeformBaseFrame(session);
    return currentFrame ? freeformScreenRect(session, currentFrame) : null;
  }

  function viewportOverlayRect() {
    const host = document.getElementById("__screenshot_360_viewport_overlay");
    if (host?.isConnected) {
      const rect = host.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      };
    }

    const legacy = document.getElementById("__screenshot_360_viewport_overlay_legacy");
    if (!legacy?.isConnected) return null;
    const rect = legacy.getBoundingClientRect();
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    };
  }

  function isEventInsideViewportOverlay(event) {
    const rect = viewportOverlayRect();
    return Boolean(rect && VIEWPORT.isPointInsideRect({
      x: event.clientX,
      y: event.clientY
    }, rect));
  }

  function startViewportOverlayPositioning() {
    if (STATE.viewportOverlayFrame) return;
    const tick = () => {
      const host = document.getElementById("__screenshot_360_viewport_overlay");
      if (!isActiveInstance() || !host || !STATE.viewportCapture) {
        STATE.viewportOverlayFrame = null;
        return;
      }
      positionViewportCaptureOverlay(host);
      STATE.viewportOverlayFrame = requestAnimationFrame(tick);
    };
    STATE.viewportOverlayFrame = requestAnimationFrame(tick);
  }

  function showViewportCaptureOverlay(session, text) {
    let host = document.getElementById("__screenshot_360_viewport_overlay");
    if (!host) {
      host = document.createElement("div");
      host.id = "__screenshot_360_viewport_overlay";
      Object.assign(host.style, {
        position: "fixed",
        zIndex: "2147483647",
        width: "min(320px, calc(100vw - 36px))",
        maxWidth: "calc(100vw - 36px)",
        maxHeight: "calc(100vh - 36px)",
        pointerEvents: "auto",
        isolation: "isolate"
      });

      const shadow = host.attachShadow({ mode: "open" });
      shadow.innerHTML = `
        <style>
          :host {
            all: initial;
          }

          .panel {
            box-sizing: border-box;
            display: grid;
            gap: 10px;
            width: 100%;
            max-height: calc(100vh - 36px);
            overflow: auto;
            padding: 12px;
            border-radius: 8px;
            background: rgba(18, 24, 38, 0.96);
            color: white;
            font: 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            box-shadow: 0 10px 30px rgba(0,0,0,.24);
            pointer-events: auto;
          }

          .text {
            line-height: 1.4;
          }

          .hint {
            color: rgba(255,255,255,.72);
            font-size: 12px;
            line-height: 1.35;
          }

          .minimap {
            display: none;
            gap: 8px;
            padding: 8px;
            border: 1px solid rgba(148, 163, 184, 0.28);
            border-radius: 6px;
            background: rgba(15, 23, 42, 0.58);
          }

          .minimap[data-visible="true"] {
            display: grid;
          }

          .minimap-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            min-width: 0;
            color: rgba(255,255,255,.82);
            font-size: 11px;
            line-height: 1.2;
          }

          .minimap-title {
            font-weight: 700;
          }

          .minimap-coord {
            color: rgba(203, 213, 225, 0.92);
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
          }

          .minimap-grid {
            display: grid;
            gap: 3px;
            align-items: center;
            justify-content: start;
            max-width: 100%;
            overflow: auto;
            padding-bottom: 1px;
          }

          .minimap-cell {
            box-sizing: border-box;
            width: 16px;
            height: 16px;
            border: 1px solid rgba(148, 163, 184, 0.34);
            border-radius: 3px;
            background: rgba(30, 41, 59, 0.72);
          }

          .minimap-cell[data-state="captured"] {
            border-color: rgba(34, 197, 94, 0.88);
            background: rgba(187, 247, 208, 0.62);
          }

          .minimap-cell[data-state="pending"] {
            border-color: rgba(239, 68, 68, 0.94);
            background: rgba(239, 68, 68, 0.28);
          }

          .minimap-cell[data-current="true"] {
            outline: 2px solid rgba(96, 165, 250, 0.96);
            outline-offset: 1px;
          }

          .actions {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
            gap: 8px;
          }

          button {
            box-sizing: border-box;
            min-width: 0;
            min-height: 34px;
            border: 1px solid rgba(255,255,255,.32);
            border-radius: 6px;
            background: rgba(255,255,255,.12);
            color: white;
            cursor: pointer;
            font: 600 12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          }

          button:disabled {
            cursor: default;
            opacity: 0.55;
          }
        </style>
        <div class="panel">
          <div id="text" class="text"></div>
          <div id="hint" class="hint">Space / Enter: capture step · Esc: cancel</div>
          <div id="minimap" class="minimap" aria-label="Capture coverage map">
            <div class="minimap-top">
              <span class="minimap-title">Coverage</span>
              <span id="minimap-coord" class="minimap-coord"></span>
            </div>
            <div id="minimap-grid" class="minimap-grid"></div>
          </div>
          <div class="actions">
            <button id="next" type="button">Capture step</button>
            <button id="cancel" type="button">Cancel</button>
          </div>
        </div>
      `;

      const runOnce = (action) => {
        const now = performance.now();
        if (now - session.lastOverlayActionAt < 280) return;
        session.lastOverlayActionAt = now;
        action();
      };
      const stopPageEvent = (event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      for (const eventName of ["pointerdown", "mousedown", "mouseup", "click", "dblclick", "wheel"]) {
        host.addEventListener(eventName, stopPageEvent);
      }
      const captureNext = (event) => {
        stopPageEvent(event);
        runOnce(() => {
          const active = STATE.viewportCapture;
          const primaryAction = VIEWPORT.viewportPrimaryAction({
            auto: active?.auto,
            freeform: active?.freeform,
            hasPending: active?.freeform ? Boolean(freeformLatestPendingTile(active)) : false,
            nextIndex: active?.nextIndex || 0,
            screenshotsLength: active?.screenshots?.length || 0,
            totalSteps: active?.plan?.totalSteps || 0
          });
          const action = primaryAction === "save" ? saveViewportCapture : captureViewportStep;
          action().catch((error) => {
            showStatus(`Manual capture error: ${error.message}`);
            setTimeout(hideStatus, 3000);
          });
        });
      };
      const cancel = (event) => {
        stopPageEvent(event);
        runOnce(cancelViewportCapture);
      };
      shadow.querySelector("#next").addEventListener("pointerdown", captureNext);
      shadow.querySelector("#next").addEventListener("click", captureNext);
      shadow.querySelector("#cancel").addEventListener("pointerdown", cancel);
      shadow.querySelector("#cancel").addEventListener("click", cancel);
      document.documentElement.appendChild(host);
    }

    positionViewportCaptureOverlay(host);
    startViewportOverlayPositioning();
    const shadow = host.shadowRoot;
    shadow.querySelector("#text").textContent = text;
    updateViewportMiniMap(host, session);
    const pending = session.freeform ? freeformLatestPendingTile(session) : null;
    shadow.querySelector("#hint").textContent = session.auto ?
      "Pan the sheet, wait for auto capture. Enter: save · Space: capture now · Esc: cancel" :
      session.freeform ?
        "Arrow keys: next tile · Space / Enter: save · Esc: cancel" :
        "Space / Enter: capture step · Esc: cancel";
    const button = shadow.querySelector("#next");
    button.disabled = session.busy;
    const primaryAction = VIEWPORT.viewportPrimaryAction({
      auto: session.auto,
      freeform: session.freeform,
      hasPending: Boolean(pending),
      nextIndex: session.nextIndex,
      screenshotsLength: session.screenshots.length,
      totalSteps: session.plan.totalSteps
    });
    button.textContent = primaryAction === "save" ? "Save PNG" :
      session.auto ? "Capture first" :
      session.freeform ? pending ? "Retry tile" : "Capture tile" :
      "Capture step";
  }

  function viewportMiniMapModel(session) {
    if (!session?.freeform) return null;
    const currentTile = freeformCurrentTile(session);
    const currentFrame = currentTile?.frameRect || session.virtualFrame || freeformBaseFrame(session);
    return VIEWPORT.freeformMiniMapModel({
      canvasOffset: session.canvasOffset,
      currentFrame,
      livePan: session.livePan,
      screenshots: session.screenshots,
      tileHeight: session.captureRect?.height || currentFrame?.height,
      tileWidth: session.captureRect?.width || currentFrame?.width
    });
  }

  function updateViewportMiniMap(host, session) {
    const shadow = host?.shadowRoot;
    const miniMap = shadow?.querySelector("#minimap");
    if (!miniMap) return;
    if (!session?.freeform || session.screenshots.length === 0) {
      miniMap.dataset.visible = "false";
      return;
    }

    const model = viewportMiniMapModel(session);
    const grid = shadow.querySelector("#minimap-grid");
    const coord = shadow.querySelector("#minimap-coord");
    if (!model || !grid || !coord) {
      miniMap.dataset.visible = "false";
      return;
    }

    miniMap.dataset.visible = "true";
    const columns = model.bounds.maxColumn - model.bounds.minColumn + 1;
    grid.style.gridTemplateColumns = `repeat(${columns}, 16px)`;
    grid.replaceChildren(...model.cells.map((cell) => {
      const node = document.createElement("div");
      node.className = "minimap-cell";
      node.dataset.state = cell.state;
      node.dataset.current = cell.current ? "true" : "false";
      node.title = `Tile ${cell.column}, ${cell.row}: ${cell.state}`;
      return node;
    }));
    coord.textContent = model.current ?
      `tile ${model.current.column}, ${model.current.row} · pan ${model.pan.x}, ${model.pan.y}` :
      `pan ${model.pan.x}, ${model.pan.y}`;
  }

  function prepareViewportChromeForCapture(session) {
    const overlay = document.getElementById("__screenshot_360_viewport_overlay");
    const overlayRect = overlay?.isConnected ? overlay.getBoundingClientRect() : null;
    const captureRect = viewportOverlayAvoidRect(session);
    const hideOverlay = VIEWPORT.viewportOverlayShouldHideForCapture({
      captureRect,
      freeform: session?.freeform,
      overlayRect: overlayRect ? {
        left: overlayRect.left,
        top: overlayRect.top,
        width: overlayRect.width,
        height: overlayRect.height
      } : null
    });
    if (hideOverlay) {
      hideViewportCaptureOverlay();
    } else if (overlay) {
      overlay.style.visibility = "visible";
    }
    hideViewportCaptureMarker();
  }

  function hideViewportCaptureMarker() {
    if (STATE.viewportMarkerFrame) {
      cancelAnimationFrame(STATE.viewportMarkerFrame);
      STATE.viewportMarkerFrame = null;
    }
    document.getElementById("__screenshot_360_viewport_marker")?.remove();
  }

  function positionViewportCaptureMarker(host) {
    const session = STATE.viewportCapture;
    if (session?.freeform) {
      Object.assign(host.style, {
        left: "0",
        top: "0",
        width: `${window.innerWidth}px`,
        height: `${window.innerHeight}px`,
        border: "0"
      });
      host.querySelectorAll([
        "[data-screenshot-360-tile]",
        "[data-screenshot-360-source]",
        "[data-screenshot360-tile]",
        "[data-screenshot360-source]"
      ].join(",")).forEach((node) => node.remove());
      session.screenshots.forEach((screenshot, index) => {
        const rect = freeformScreenRect(session, screenshot.frameRect || session.captureRect);
        const isCaptured = Boolean(screenshot.captured);
        const isLatest = index === session.screenshots.length - 1;
        const markerStyle = VIEWPORT.freeformMarkerStyle({ captured: isCaptured, latest: isLatest });
        const tile = document.createElement("div");
        tile.setAttribute("data-screenshot-360-tile", "true");
        Object.assign(tile.style, {
          position: "absolute",
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          border: markerStyle.border,
          background: markerStyle.background,
          boxSizing: "border-box",
          zIndex: isLatest ? "2" : "0"
        });
        tile.title = `${isCaptured ? "Captured" : "Pending"} tile ${index + 1}`;
        host.appendChild(tile);
      });
      const sourceFrame = session.sourceMarkerFrame || {
        left: session.captureRect.left,
        top: session.captureRect.top,
        width: session.captureRect.width,
        height: session.captureRect.height
      };
      if (sourceFrame) {
        const sourceRect = freeformScreenRect(session, sourceFrame);
        const source = document.createElement("div");
        source.setAttribute("data-screenshot-360-source", "true");
        Object.assign(source.style, {
          position: "absolute",
          left: `${sourceRect.left}px`,
          top: `${sourceRect.top}px`,
          width: `${sourceRect.width}px`,
          height: `${sourceRect.height}px`,
          border: "2px dashed rgba(59, 130, 246, 0.9)",
          boxSizing: "border-box",
          zIndex: "1"
        });
        source.title = "Current capture frame";
        host.appendChild(source);
      }
      return;
    }

    Object.assign(host.style, {
      left: "0",
      top: "0",
      width: `${window.innerWidth}px`,
      height: `${window.innerHeight}px`,
      border: "3px solid rgba(239, 68, 68, 0.92)"
    });
  }

  function markerLabel(direction) {
    if (direction === "right") return "Captured. Pan right from this edge.";
    if (direction === "left") return "Captured. Pan left from this edge.";
    if (direction === "down") return "Captured. Pan down from this edge.";
    if (direction === "up") return "Captured. Pan up from this edge.";
    if (direction === "custom") return "Captured coverage. Pan content, then use an arrow key.";
    return "Captured view boundary.";
  }

  function canTrackFreeformPan(session = STATE.viewportCapture) {
    return VIEWPORT.canTrackFreeformPan({
      freeform: session?.freeform,
      screenshotsLength: session?.screenshots?.length || 0
    });
  }

  function isFreeformViewportCaptureActive() {
    const session = STATE.viewportCapture;
    return Boolean(canTrackFreeformPan(session) && !session.busy);
  }

  function isFreeformCanvasPanEvent(event) {
    if (!canTrackFreeformPan()) return false;
    if (isEventInsideViewportOverlay(event)) return false;
    return event.button === 0 || event.button === 1;
  }

  function freeformCapturedTiles(session) {
    return (session?.screenshots || []).filter((screenshot) => screenshot?.captured);
  }

  function freeformLatestPendingTile(session) {
    if (!session?.freeform) return null;
    for (let index = session.screenshots.length - 1; index >= 0; index -= 1) {
      const screenshot = session.screenshots[index];
      if (screenshot && !screenshot.captured) return screenshot;
    }
    return null;
  }

  function freeformLatestCapturedTile(session) {
    if (!session?.freeform) return null;
    for (let index = session.screenshots.length - 1; index >= 0; index -= 1) {
      const screenshot = session.screenshots[index];
      if (screenshot?.captured) return screenshot;
    }
    return null;
  }

  function freeformCurrentTile(session) {
    return freeformLatestPendingTile(session) || freeformLatestCapturedTile(session);
  }

  function freeformBaseFrame(session) {
    const rect = session?.sourceMarkerFrame || session?.captureRect;
    if (!rect) return null;
    return {
      left: Math.round(rect.left || 0),
      top: Math.round(rect.top || 0),
      width: Math.max(1, Math.round(rect.width || 1)),
      height: Math.max(1, Math.round(rect.height || 1))
    };
  }

  function freeformPanOffset(session) {
    return {
      x: Math.round((session?.canvasOffset?.x || 0) + (session?.livePan?.x || 0)),
      y: Math.round((session?.canvasOffset?.y || 0) + (session?.livePan?.y || 0))
    };
  }

  function freeformScreenRect(session, frameRect) {
    const targetFrame = frameRect || session?.virtualFrame || freeformBaseFrame(session);
    if (!targetFrame) return null;
    const panOffset = freeformPanOffset(session);
    return {
      left: Math.round((targetFrame.left || 0) + panOffset.x),
      top: Math.round((targetFrame.top || 0) + panOffset.y),
      width: Math.max(1, Math.round(targetFrame.width || 1)),
      height: Math.max(1, Math.round(targetFrame.height || 1))
    };
  }

  function freeformTileFitsViewport(session, frameRect) {
    const rect = freeformScreenRect(session, frameRect);
    if (!rect) return false;
    return GEOMETRY.isRectFullyInsideViewport(rect, {
      width: window.innerWidth,
      height: window.innerHeight
    });
  }

  function ensureFreeformPendingTile(session, frameRect, direction) {
    const existing = freeformLatestPendingTile(session);
    if (existing) {
      if (frameRect) existing.frameRect = { ...frameRect };
      if (direction) existing.direction = direction;
      return existing;
    }
    const tile = {
      captured: false,
      direction: direction || "custom",
      frameRect: frameRect ? { ...frameRect } : null,
      markerRect: null,
      image: null,
      canvas: null,
      imageData: null,
      alignmentData: null,
      sourceRect: null,
      width: null,
      height: null
    };
    session.screenshots.push(tile);
    return tile;
  }

  function freeformRetryCapture(session) {
    if (!session?.freeform || session.busy) return;
    const pending = freeformLatestPendingTile(session);
    if (!pending) return;
    captureViewportStep().catch((error) => {
      showStatus(`Manual capture error: ${error.message}`);
      setTimeout(hideStatus, 3000);
    });
  }

  function scheduleFreeformRetryCapture() {
    const session = STATE.viewportCapture;
    if (!session?.freeform) return;
    if (session.freeformRetryTimer) clearTimeout(session.freeformRetryTimer);
    session.freeformRetryTimer = setTimeout(() => {
      const active = STATE.viewportCapture;
      if (!active?.freeform || active.busy) return;
      const pending = freeformLatestPendingTile(active);
      if (!pending) return;
      captureViewportStep().catch((error) => {
        showStatus(`Manual capture error: ${error.message}`);
        setTimeout(hideStatus, 3000);
      });
    }, 140);
  }

  function updateFreeformLivePan(offset) {
    const session = STATE.viewportCapture;
    if (!session?.freeform) return;
    session.livePan = {
      x: Math.round(offset.x || 0),
      y: Math.round(offset.y || 0)
    };
    const marker = document.getElementById("__screenshot_360_viewport_marker");
    if (marker) positionViewportCaptureMarker(marker);
    updateViewportCaptureOverlay();
  }

  function clearFreeformPanDrag(pointerId = null) {
    if (!STATE.viewportPanDrag) return;
    if (pointerId !== null && STATE.viewportPanDrag.pointerId !== pointerId) return;
    STATE.viewportPanDrag = null;
  }

  function commitFreeformLivePan(session) {
    if (!session?.freeform) return;
    const panOffset = session.livePan || { x: 0, y: 0 };
    clearFreeformPanDrag();
    if (!panOffset.x && !panOffset.y) return;

    session.canvasOffset = {
      x: Math.round((session.canvasOffset?.x || 0) + panOffset.x),
      y: Math.round((session.canvasOffset?.y || 0) + panOffset.y)
    };
    session.livePan = { x: 0, y: 0 };
    updateViewportCaptureOverlay();
  }

  function showViewportCaptureMarker(direction) {
    let host = document.getElementById("__screenshot_360_viewport_marker");
    if (!host) {
      host = document.createElement("div");
      host.id = "__screenshot_360_viewport_marker";
      Object.assign(host.style, {
        position: "fixed",
        zIndex: "2147483646",
        pointerEvents: "none",
        boxSizing: "border-box",
        border: "3px solid rgba(239, 68, 68, 0.92)"
      });

      const label = document.createElement("div");
      label.id = "__screenshot_360_viewport_marker_label";
      Object.assign(label.style, {
        position: "absolute",
        left: "10px",
        top: "10px",
        zIndex: "1",
        padding: "6px 8px",
        borderRadius: "6px",
        background: "rgba(239, 68, 68, 0.92)",
        color: "white",
        font: "700 12px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
      });
      host.appendChild(label);
      document.documentElement.appendChild(host);
    }

    const marker = VIEWPORT.viewportMarkerForDirection({ direction });
    Object.assign(host.style, {
      borderTopWidth: marker.emphasisEdge === "top" ? "8px" : "3px",
      borderRightWidth: marker.emphasisEdge === "right" ? "8px" : "3px",
      borderBottomWidth: marker.emphasisEdge === "bottom" ? "8px" : "3px",
      borderLeftWidth: marker.emphasisEdge === "left" ? "8px" : "3px"
    });
    host.querySelector("#__screenshot_360_viewport_marker_label").textContent = markerLabel(direction);
    positionViewportCaptureMarker(host);
    if (!STATE.viewportMarkerFrame) {
      const tick = () => {
        const active = document.getElementById("__screenshot_360_viewport_marker");
        if (!isActiveInstance() || !active || !STATE.viewportCapture) {
          STATE.viewportMarkerFrame = null;
          return;
        }
        positionViewportCaptureMarker(active);
        STATE.viewportMarkerFrame = requestAnimationFrame(tick);
      };
      STATE.viewportMarkerFrame = requestAnimationFrame(tick);
    }
  }

  function showLegacyViewportCaptureOverlay(session, text) {
    let overlay = document.getElementById("__screenshot_360_viewport_overlay_legacy");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "__screenshot_360_viewport_overlay_legacy";
      Object.assign(overlay.style, {
        position: "fixed",
        right: "18px",
        bottom: "18px",
        zIndex: "2147483647",
        display: "grid",
        gap: "8px",
        width: "260px",
        padding: "12px",
        borderRadius: "8px",
        background: "rgba(18, 24, 38, 0.96)",
        color: "white",
        font: "13px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
        boxShadow: "0 10px 30px rgba(0,0,0,.24)"
      });
      overlay.innerHTML = `
        <div id="__screenshot_360_viewport_text"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button id="__screenshot_360_viewport_next" type="button">Capture step</button>
          <button id="__screenshot_360_viewport_cancel" type="button">Cancel</button>
        </div>
      `;
      overlay.querySelectorAll("button").forEach((button) => {
        Object.assign(button.style, {
          minHeight: "32px",
          border: "1px solid rgba(255,255,255,.32)",
          borderRadius: "6px",
          background: "rgba(255,255,255,.12)",
          color: "white",
          cursor: "pointer"
        });
      });
      overlay.querySelector("#__screenshot_360_viewport_next").addEventListener("click", () => {
        const active = STATE.viewportCapture;
        const primaryAction = VIEWPORT.viewportPrimaryAction({
          auto: active?.auto,
          freeform: active?.freeform,
          hasPending: active?.freeform ? Boolean(freeformLatestPendingTile(active)) : false,
          nextIndex: active?.nextIndex || 0,
          screenshotsLength: active?.screenshots?.length || 0,
          totalSteps: active?.plan?.totalSteps || 0
        });
        const action = primaryAction === "save" ? saveViewportCapture : captureViewportStep;
        action().catch((error) => {
          showStatus(`Manual capture error: ${error.message}`);
          setTimeout(hideStatus, 3000);
        });
      });
      overlay.querySelector("#__screenshot_360_viewport_cancel").addEventListener("click", cancelViewportCapture);
      document.documentElement.appendChild(overlay);
    }

    overlay.querySelector("#__screenshot_360_viewport_text").textContent = text;
    const button = overlay.querySelector("#__screenshot_360_viewport_next");
    button.disabled = session.busy;
    const primaryAction = VIEWPORT.viewportPrimaryAction({
      auto: session.auto,
      freeform: session.freeform,
      hasPending: Boolean(session.freeform && freeformLatestPendingTile(session)),
      nextIndex: session.nextIndex,
      screenshotsLength: session.screenshots.length,
      totalSteps: session.plan.totalSteps
    });
    button.textContent = primaryAction === "save" ? "Save PNG" :
      session.auto ? "Capture first" :
      session.freeform && freeformLatestPendingTile(session) ? "Retry tile" :
      session.freeform ? "Capture tile" :
      "Capture step";
  }

  function hideViewportCaptureOverlay() {
    if (STATE.viewportOverlayFrame) {
      cancelAnimationFrame(STATE.viewportOverlayFrame);
      STATE.viewportOverlayFrame = null;
    }
    document.getElementById("__screenshot_360_viewport_overlay")?.remove();
    document.getElementById("__screenshot_360_viewport_overlay_legacy")?.remove();
  }

  function showViewportZoomBlocker() {
    let blocker = document.getElementById("__screenshot_360_zoom_blocker");
    if (blocker) return;
    blocker = document.createElement("div");
    blocker.id = "__screenshot_360_zoom_blocker";
    Object.assign(blocker.style, {
      position: "fixed",
      right: "0",
      bottom: "0",
      zIndex: "2147483645",
      width: "240px",
      height: "96px",
      pointerEvents: "auto",
      background: "transparent",
      cursor: "default"
    });
    for (const eventName of ["pointerdown", "mousedown", "mouseup", "click", "dblclick", "wheel"]) {
      blocker.addEventListener(eventName, (event) => {
        event.preventDefault();
        event.stopPropagation();
        showStatus("Zoom is disabled during manual capture");
        setTimeout(hideStatus, 1200);
      }, { capture: true, passive: false });
    }
    document.documentElement.appendChild(blocker);
  }

  function hideViewportZoomBlocker() {
    document.getElementById("__screenshot_360_zoom_blocker")?.remove();
  }

  function hideViewportRectPicker() {
    STATE.viewportRectDraft = null;
    document.getElementById("__screenshot_360_rect_picker")?.remove();
  }

  function positionViewportRectBox(box, rect) {
    Object.assign(box.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`
    });
  }

  function showViewportRectPicker() {
    hideViewportRectPicker();
    const host = document.createElement("div");
    host.id = "__screenshot_360_rect_picker";
    Object.assign(host.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      cursor: "crosshair",
      background: "rgba(15, 23, 42, 0.08)",
      userSelect: "none"
    });

    const box = document.createElement("div");
    Object.assign(box.style, {
      position: "fixed",
      border: "3px solid rgba(239, 68, 68, 0.95)",
      background: "rgba(239, 68, 68, 0.12)",
      boxSizing: "border-box",
      pointerEvents: "none"
    });

    const hint = document.createElement("div");
    hint.textContent = "Drag the first capture tile";
    Object.assign(hint.style, {
      position: "fixed",
      left: "50%",
      top: "18px",
      transform: "translateX(-50%)",
      padding: "8px 10px",
      borderRadius: "7px",
      background: "rgba(18, 24, 38, 0.96)",
      color: "white",
      font: "700 12px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
      pointerEvents: "none"
    });

    host.append(box, hint);
    document.documentElement.appendChild(host);
    showStatus("Drag the first capture tile");
  }

  function updateViewportRectDraft(event) {
    const draft = STATE.viewportRectDraft;
    if (!draft) return;
    draft.rect = VIEWPORT.normalizeCaptureRect({
      startX: draft.startX,
      startY: draft.startY,
      endX: event.clientX,
      endY: event.clientY
    }, {
      width: window.innerWidth,
      height: window.innerHeight
    });
    positionViewportRectBox(draft.box, draft.rect);
  }

  function finishViewportRectDraft() {
    const draft = STATE.viewportRectDraft;
    if (!draft) return;
    const rect = draft.rect;
    hideViewportRectPicker();
    if (!rect || rect.width < 40 || rect.height < 40) {
      showStatus("Capture tile is too small");
      setTimeout(hideStatus, 1600);
      return;
    }
    startViewportFreeformCapture(rect);
  }

  function hideStatus() {
    document.getElementById("__screenshot_360_status")?.remove();
  }

  function describeElement(element) {
    if (!element || element.nodeType !== Node.ELEMENT_NODE) return null;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const className = typeof element.className === "string" ? element.className : "";

    return {
      tag: element.localName,
      id: element.id || "",
      className: className.slice(0, 120),
      role: element.getAttribute("role") || "",
      ariaLabel: element.getAttribute("aria-label") || "",
      overflowX: style.overflowX,
      overflowY: style.overflowY,
      position: style.position,
      scrollWidth: Math.round(element.scrollWidth || 0),
      scrollHeight: Math.round(element.scrollHeight || 0),
      clientWidth: Math.round(element.clientWidth || 0),
      clientHeight: Math.round(element.clientHeight || 0),
      scrollLeft: Math.round(element.scrollLeft || 0),
      scrollTop: Math.round(element.scrollTop || 0),
      rect: {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      },
      scrollable: isScrollable(element),
      path: cssPath(element)
    };
  }

  function inspectPoint(x, y) {
    const stack = document.elementsFromPoint(x, y)
      .slice(0, 12)
      .map(describeElement)
      .filter(Boolean);

    const nearby = [];
    for (const element of document.querySelectorAll("*")) {
      if (!isScrollable(element)) continue;
      const rect = element.getBoundingClientRect();
      if (
        x < rect.left - 40 ||
        y < rect.top - 40 ||
        x > rect.left + rect.width + 40 ||
        y > rect.top + rect.height + 40
      ) {
        continue;
      }
      nearby.push(describeElement(element));
      if (nearby.length >= 12) break;
    }

    return {
      point: { x: Math.round(x), y: Math.round(y) },
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      },
      stack,
      nearbyScrollable: nearby
    };
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  function canvasElementAtPoint(x, y) {
    return document.elementsFromPoint(x, y)
      .find((element) => element.localName === "canvas");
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
    let response;
    try {
      response = await chrome.runtime.sendMessage({ type: "captureVisible" });
    } catch (error) {
      if (/Extension context invalidated/i.test(error.message || "")) {
        cancelViewportCapture();
        throw new Error("Extension was reloaded. Refresh this page once, then start Manual canvas again.");
      }
      throw error;
    }
    if (response?.error) throw new Error(response.error);
    if (!response?.dataUrl) throw new Error("Visible-tab capture returned no data");
    return response.dataUrl;
  }

  async function downloadDataUrl(dataUrl, input = {}) {
    let response;
    try {
      response = await chrome.runtime.sendMessage({
        type: "download",
        dataUrl,
        filename: input.filename || `360-screenshot-${timestamp()}.png`
      });
    } catch (error) {
      if (/Extension context invalidated/i.test(error.message || "")) {
        cancelViewportCapture();
        throw new Error("Extension was reloaded. Refresh this page once, then start Manual canvas again.");
      }
      throw error;
    }
    if (response?.error) throw new Error(response.error);
  }

  function viewportStepInstruction(session) {
    if (session.auto) {
      if (session.screenshots.length === 0) {
        return "Auto pan: capturing the first view.";
      }
      return `Auto pan: ${session.screenshots.length} views captured. Pan the sheet, then pause; capture will run automatically.`;
    }

    if (session.freeform) {
      const captured = freeformCapturedTiles(session).length;
      const pending = freeformLatestPendingTile(session);
      if (pending) {
        return `${captured} tiles captured. Pan the content until the red tile fits, then retry capture.`;
      }
      return `${captured} tiles captured. Use arrow keys to add the next tile.`;
    }

    if (session.nextIndex >= session.plan.totalSteps) {
      return "All steps captured. Click Save PNG.";
    }

    const step = session.plan.steps[session.nextIndex];
    const progress = `${session.nextIndex + 1}/${session.plan.totalSteps}`;
    if (session.nextIndex === 0) {
      return `Step ${progress}: keep the top-left area visible, then click Capture step.`;
    }

    const previous = session.plan.steps[session.nextIndex - 1];
    const direction = step.row > previous.row ?
      "pan down by one screen" :
      step.column > previous.column ? "pan right by one screen" : "pan left by one screen";
    return `Step ${progress}: ${direction}, then click Capture step.`;
  }

  function viewportStepDirection(session, index) {
    if (index <= 0) return "origin";
    if (session.screenshots[index]?.direction) return session.screenshots[index].direction;
    const step = session.plan.steps[index];
    const previous = session.plan.steps[index - 1];
    if (step.row > previous.row) return "down";
    if (step.row < previous.row) return "up";
    if (step.column > previous.column) return "right";
    return "left";
  }

  function viewportSourceRect(session, imageData) {
    if (!session.freeform) {
      return {
        sourceX: 0,
        sourceY: 0,
        sourceWidth: imageData.width,
        sourceHeight: imageData.height
      };
    }

    const rect = session.virtualFrame ? freeformScreenRect(session, session.virtualFrame) : session.captureRect;
    const ratio = session.devicePixelRatio;
    return {
      sourceX: Math.round(rect.left * ratio),
      sourceY: Math.round(rect.top * ratio),
      sourceWidth: Math.round(rect.width * ratio),
      sourceHeight: Math.round(rect.height * ratio)
    };
  }

  function cropImageDataToRect(imageData, rect) {
    const sourceX = Math.max(0, Math.min(imageData.width - 1, rect.sourceX));
    const sourceY = Math.max(0, Math.min(imageData.height - 1, rect.sourceY));
    const sourceWidth = Math.max(1, Math.min(rect.sourceWidth, imageData.width - sourceX));
    const sourceHeight = Math.max(1, Math.min(rect.sourceHeight, imageData.height - sourceY));
    return ALIGN.cropImageData(imageData, {
      left: sourceX,
      top: sourceY,
      right: imageData.width - sourceX - sourceWidth,
      bottom: imageData.height - sourceY - sourceHeight
    });
  }

  function updateViewportCaptureOverlay() {
    const session = STATE.viewportCapture;
    if (!session) return;
    showViewportCaptureOverlay(session, viewportStepInstruction(session));
  }

  function assertViewportZoomUnchanged(session) {
    const currentScreen = captureScreenSnapshot();
    session.currentScreen = currentScreen;
    const changes = DIAGNOSTICS.screenSnapshotChanges(session.initialScreen, currentScreen);
    if (changes.length > 0) {
      const fields = changes.slice(0, 3).map((change) => change.field).join(", ");
      throw new Error(`Screen parameters changed during manual capture (${fields}). Reset zoom or keep the window on the same screen, then restart this capture.`);
    }
  }

  function captureScreenSnapshot() {
    return DIAGNOSTICS.screenSnapshot({
      devicePixelRatio: window.devicePixelRatio || 1,
      visualViewport: {
        width: window.visualViewport?.width || window.innerWidth,
        height: window.visualViewport?.height || window.innerHeight,
        scale: window.visualViewport?.scale || 1,
        offsetLeft: window.visualViewport?.offsetLeft || 0,
        offsetTop: window.visualViewport?.offsetTop || 0
      },
      viewport: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        outerWidth: window.outerWidth,
        outerHeight: window.outerHeight
      },
      screen: {
        width: window.screen?.width,
        height: window.screen?.height,
        availWidth: window.screen?.availWidth,
        availHeight: window.screen?.availHeight,
        colorDepth: window.screen?.colorDepth,
        pixelDepth: window.screen?.pixelDepth,
        orientation: {
          type: window.screen?.orientation?.type,
          angle: window.screen?.orientation?.angle
        }
      },
      window: {
        screenX: window.screenX,
        screenY: window.screenY
      },
      document: {
        clientWidth: document.documentElement?.clientWidth,
        clientHeight: document.documentElement?.clientHeight
      }
    });
  }

  function screenSnapshotStatusText(snapshot) {
    const dpr = snapshot.devicePixelRatio || 1;
    const screenWidth = snapshot.screen?.width || "?";
    const screenHeight = snapshot.screen?.height || "?";
    const viewportWidth = snapshot.viewport?.innerWidth || "?";
    const viewportHeight = snapshot.viewport?.innerHeight || "?";
    return `Screen checked: DPR ${dpr}, screen ${screenWidth}x${screenHeight}, viewport ${viewportWidth}x${viewportHeight}`;
  }

  function cancelViewportCapture() {
    if (STATE.viewportCapture?.autoTimer) {
      clearTimeout(STATE.viewportCapture.autoTimer);
    }
    if (STATE.viewportCapture?.freeformRetryTimer) {
      clearTimeout(STATE.viewportCapture.freeformRetryTimer);
    }
    STATE.viewportCapture = null;
    hideViewportCaptureOverlay();
    hideViewportCaptureMarker();
    hideViewportZoomBlocker();
    hideViewportRectPicker();
    showStatus("Manual capture cancelled");
    setTimeout(hideStatus, 1200);
  }

  function createViewportCaptureSession(input, options = {}) {
    if (STATE.capturing || STATE.viewportCapture) {
      throw new Error("Capture already in progress");
    }

    const initialScreen = captureScreenSnapshot();
    const devicePixelRatio = initialScreen.devicePixelRatio || 1;
    const freeform = Boolean(options.freeform);
    const captureRect = options.captureRect || null;
    const plan = VIEWPORT.buildViewportCapturePlan({
      columns: freeform ? 1 : input.columns,
      rows: freeform ? 1 : input.rows,
      maxSteps: VIEWPORT_CONSTANTS.MAX_VIEWPORT_STEPS
    });
    const budget = VIEWPORT.inferCaptureDimensions({
      viewportWidth: captureRect?.width || window.innerWidth,
      viewportHeight: captureRect?.height || window.innerHeight,
      columns: plan.columns,
      rows: plan.rows,
      devicePixelRatio,
      maxDimension: VIEWPORT_CONSTANTS.MAX_CANVAS_DIMENSION,
      maxArea: VIEWPORT_CONSTANTS.MAX_CANVAS_AREA
    });

    STATE.viewportCapture = {
      busy: false,
      captureRect,
      canvasOffset: { x: 0, y: 0 },
      canvas: null,
      ctx: null,
      devicePixelRatio,
      freeform,
      initialScreen,
      currentScreen: initialScreen,
      lastOverlayActionAt: 0,
      nextIndex: 0,
      plan,
      screenshots: [],
      sourceMarkerFrame: freeform ? {
        left: Math.round(captureRect.left || 0),
        top: Math.round(captureRect.top || 0),
        width: captureRect.width,
        height: captureRect.height
      } : null,
      sourceHeight: null,
      sourceWidth: null,
      estimatedHeight: budget.height,
      estimatedWidth: budget.width,
      livePan: { x: 0, y: 0 },
      freeformRetryTimer: null,
      virtualFrame: freeform ? {
        left: Math.round(captureRect.left || 0),
        top: Math.round(captureRect.top || 0),
        width: captureRect.width,
        height: captureRect.height
      } : null,
      viewOrigin: freeform ? {
        left: 0,
        top: 0
      } : null,
      visualViewportScale: initialScreen.visualViewport?.scale || 1
    };
    showViewportZoomBlocker();
    showStatus(screenSnapshotStatusText(initialScreen));
    setTimeout(hideStatus, 1800);
    updateViewportCaptureOverlay();
  }

  function startViewportCapture(input) {
    createViewportCaptureSession(input);
  }

  function startViewportFreeformCapture(captureRect) {
    createViewportCaptureSession({}, { captureRect, freeform: true });
    captureViewportStep("custom").catch((error) => {
      showStatus(`Manual capture error: ${error.message}`);
      setTimeout(hideStatus, 3000);
    });
  }

  function startViewportFreeformPicker() {
    if (STATE.capturing || STATE.viewportCapture) {
      throw new Error("Capture already in progress");
    }
    const snapshot = captureScreenSnapshot();
    showStatus(screenSnapshotStatusText(snapshot));
    setTimeout(hideStatus, 1800);
    showViewportRectPicker();
  }

  function startViewportAutoCapture() {
    if (STATE.capturing || STATE.viewportCapture) {
      throw new Error("Capture already in progress");
    }

    const initialScreen = captureScreenSnapshot();
    STATE.viewportCapture = {
      auto: true,
      autoIdleMs: 700,
      autoTimer: null,
      busy: false,
      canvas: null,
      ctx: null,
      devicePixelRatio: initialScreen.devicePixelRatio || 1,
      estimatedHeight: null,
      estimatedWidth: null,
      initialScreen,
      currentScreen: initialScreen,
      lastOverlayActionAt: 0,
      nextIndex: 0,
      plan: {
        columns: null,
        rows: null,
        totalSteps: null,
        steps: []
      },
      screenshots: [],
      sourceHeight: null,
      sourceWidth: null,
      visualViewportScale: initialScreen.visualViewport?.scale || 1
    };
    showViewportZoomBlocker();
    showStatus(screenSnapshotStatusText(initialScreen));
    setTimeout(hideStatus, 1800);
    updateViewportCaptureOverlay();
    captureViewportStep().catch((error) => {
      showStatus(`Manual capture error: ${error.message}`);
      setTimeout(hideStatus, 3000);
    });
  }

  function capturedImageData(image) {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, width, height);
  }

  function alignmentImageData(imageData) {
    return ALIGN.cropImageData(imageData, {
      top: Math.round(imageData.height * 0.18),
      right: Math.round(imageData.width * 0.04),
      bottom: Math.round(imageData.height * 0.06),
      left: Math.round(imageData.width * 0.04)
    });
  }

  function viewportFixedTrim(previous, current, offset) {
    const fixed = ALIGN.fixedEdgeInsets(previous.imageData, current.imageData, {
      maxTop: Math.round(current.height * 0.18),
      maxRight: Math.round(current.width * 0.04),
      maxBottom: Math.round(current.height * 0.06),
      maxLeft: Math.round(current.width * 0.04),
      sampleStep: 16,
      threshold: 3
    });
    const trim = { top: 0, right: 0, bottom: 0, left: 0 };
    if (Math.abs(offset.deltaY || 0) > Math.abs(offset.deltaX || 0)) {
      trim.left = fixed.left;
      trim.right = fixed.right;
      trim.top = offset.deltaY < 0 ? fixed.top : 0;
      trim.bottom = offset.deltaY > 0 ? fixed.bottom : 0;
    } else {
      trim.top = fixed.top;
      trim.bottom = fixed.bottom;
    }
    return trim;
  }

  function buildManualDiagnosticsDataUrl(session, placement, output) {
    const diagnostics = DIAGNOSTICS.buildViewportDiagnostics({
      url: location.href,
      title: document.title,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: session.devicePixelRatio
      },
      initialScreen: session.initialScreen,
      currentScreen: captureScreenSnapshot(),
      plan: session.plan,
      placements: placement.placements,
      bounds: placement.bounds,
      screenshots: session.screenshots,
      output
    });
    const text = JSON.stringify(diagnostics, null, 2);
    return `data:application/json;charset=utf-8,${encodeURIComponent(text)}`;
  }

  function placeFreeformViewportScreenshots(session) {
    return VIEWPORT.placeFreeformTiles({
      devicePixelRatio: session.devicePixelRatio,
      screenshots: freeformCapturedTiles(session)
    });
  }

  function placeViewportScreenshots(session) {
    if (session.screenshots.length === 0) {
      throw new Error("No manual capture steps were recorded");
    }

    if (session.freeform) {
      return placeFreeformViewportScreenshots(session);
    }

    const placements = [{
      x: 0,
      y: 0,
      offset: { deltaX: 0, deltaY: 0, overlap: 0, score: 0 },
      fixedTrim: null,
      region: null
    }];
    for (let index = 1; index < session.screenshots.length; index += 1) {
      const previous = session.screenshots[index - 1];
      const current = session.screenshots[index];
      const offset = current.offset || (() => {
        const direction = viewportStepDirection(session, index);
        return ALIGN.findPanOffset(previous.alignmentData, current.alignmentData, {
          direction,
          sampleStep: 8,
          minOverlapRatio: 0.16
        });
      })();
      const previousPlacement = placements[index - 1];
      placements.push({
        x: previousPlacement.x + offset.deltaX,
        y: previousPlacement.y + offset.deltaY,
        offset,
        fixedTrim: viewportFixedTrim(previous, current, offset),
        regions: null
      });
      placements[index].regions = ALIGN.uncoveredContentRegions(current, {
        x: placements[index].x,
        y: placements[index].y,
        trim: placements[index].fixedTrim,
        priorBounds: session.screenshots.slice(0, index).map((screenshot, priorIndex) => ({
          x: placements[priorIndex].x,
          y: placements[priorIndex].y,
          width: screenshot.width,
          height: screenshot.height
        }))
      });
      placements[index].region = placements[index].regions[0] || null;
    }

    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;
    for (let index = 0; index < session.screenshots.length; index += 1) {
      const placement = placements[index];
      const screenshot = session.screenshots[index];
      minX = Math.min(minX, placement.x);
      minY = Math.min(minY, placement.y);
      maxX = Math.max(maxX, placement.x + screenshot.width);
      maxY = Math.max(maxY, placement.y + screenshot.height);
    }

    return {
      placements,
      bounds: {
        minX,
        minY,
        width: maxX - minX,
        height: maxY - minY
      }
    };
  }

  function stitchViewportScreenshots(session) {
    const placement = placeViewportScreenshots(session);
    const screenshots = session.freeform ? freeformCapturedTiles(session) : session.screenshots;
    const budget = VIEWPORT.inferCaptureDimensions({
      viewportWidth: placement.bounds.width,
      viewportHeight: placement.bounds.height,
      columns: 1,
      rows: 1,
      devicePixelRatio: 1,
      maxDimension: VIEWPORT_CONSTANTS.MAX_CANVAS_DIMENSION,
      maxArea: VIEWPORT_CONSTANTS.MAX_CANVAS_AREA
    });

    const canvas = document.createElement("canvas");
    canvas.width = budget.width;
    canvas.height = budget.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let index = 0; index < screenshots.length; index += 1) {
      const screenshot = screenshots[index];
      const current = placement.placements[index];
      if (!current.region) {
        ctx.drawImage(
          screenshot.canvas || screenshot.image,
          current.x - placement.bounds.minX,
          current.y - placement.bounds.minY
        );
        continue;
      }

      for (const region of current.regions || [current.region]) {
        if (!region) continue;
        ctx.drawImage(
          screenshot.canvas || screenshot.image,
          region.sourceX,
          region.sourceY,
          region.sourceWidth,
          region.sourceHeight,
          current.x + region.destOffsetX - placement.bounds.minX,
          current.y + region.destOffsetY - placement.bounds.minY,
          region.sourceWidth,
          region.sourceHeight
        );
      }
    }

    return { canvas, placement };
  }

  async function saveViewportCapture() {
    const session = STATE.viewportCapture;
    if (!session || session.busy) return;
    if (session.freeform && freeformLatestPendingTile(session)) {
      throw new Error("Pan the content until the red tile is fully visible before saving");
    }
    if (session.screenshots.length === 0) {
      throw new Error("No manual capture steps were recorded");
    }
    assertViewportZoomUnchanged(session);

    if (session.autoTimer) {
      clearTimeout(session.autoTimer);
      session.autoTimer = null;
    }
    if (session.freeformRetryTimer) {
      clearTimeout(session.freeformRetryTimer);
      session.freeformRetryTimer = null;
    }

    session.busy = true;
    updateViewportCaptureOverlay();
    try {
      showStatus("Saving PNG");
      hideViewportCaptureMarker();
      const result = stitchViewportScreenshots(session);
      const name = `360-screenshot-${timestamp()}`;
      await downloadDataUrl(result.canvas.toDataURL("image/png"), { filename: `${name}.png` });
      await downloadDataUrl(buildManualDiagnosticsDataUrl(session, result.placement, {
        width: result.canvas.width,
        height: result.canvas.height
      }), { filename: `${name}-diagnostics.json` });
      STATE.viewportCapture = null;
      hideViewportCaptureOverlay();
      hideViewportZoomBlocker();
      showStatus("Saved to Downloads");
      setTimeout(hideStatus, 1400);
    } finally {
      if (STATE.viewportCapture) {
        session.busy = false;
        updateViewportCaptureOverlay();
      }
    }
  }

  async function captureViewportStep(directionOverride = null) {
    const session = STATE.viewportCapture;
    if (!session || session.busy) return;

    if (!session.auto && !session.freeform && session.nextIndex >= session.plan.totalSteps) {
      await saveViewportCapture();
      return;
    }

    assertViewportZoomUnchanged(session);
    let freeformTarget = null;
    let freeformDirection = null;
    if (session.freeform) {
      const pending = freeformLatestPendingTile(session);
      const baseFrame = freeformBaseFrame(session);
      if (pending) {
        freeformTarget = pending;
        freeformDirection = pending.direction || directionOverride || "custom";
      } else if (session.screenshots.length === 0) {
        if (!baseFrame) throw new Error("Manual capture frame is not ready");
        freeformDirection = "custom";
        freeformTarget = ensureFreeformPendingTile(session, baseFrame, freeformDirection);
      } else if (directionOverride) {
        const previous = freeformLatestCapturedTile(session) || freeformCurrentTile(session);
        const previousFrame = previous?.frameRect || baseFrame;
        if (!previousFrame) throw new Error("Start by capturing the first custom tile");
        freeformDirection = directionOverride;
        freeformTarget = ensureFreeformPendingTile(
          session,
          VIEWPORT.freeformAdvanceFrame(previousFrame, freeformDirection),
          freeformDirection
        );
      } else {
        return;
      }
      session.virtualFrame = { ...freeformTarget.frameRect };
    }

    commitFreeformLivePan(session);
    session.busy = true;
    updateViewportCaptureOverlay();
    try {
      prepareViewportChromeForCapture(session);
      await sleep(120);
      assertViewportZoomUnchanged(session);
      const image = await dataUrlToImage(await captureVisible());
      const imageData = capturedImageData(image);
      if (session.freeform) {
        const screenRect = freeformScreenRect(session, freeformTarget.frameRect);
        const fits = Boolean(screenRect) && freeformTileFitsViewport(session, freeformTarget.frameRect);
        freeformTarget.screenRect = screenRect ? { ...screenRect } : null;
        freeformTarget.markerRect = screenRect ? { ...screenRect } : null;
        freeformTarget.sourceRect = screenRect ? {
          sourceX: Math.round(screenRect.left * session.devicePixelRatio),
          sourceY: Math.round(screenRect.top * session.devicePixelRatio),
          sourceWidth: Math.round(screenRect.width * session.devicePixelRatio),
          sourceHeight: Math.round(screenRect.height * session.devicePixelRatio)
        } : null;
        if (fits) {
          const tileData = cropImageDataToRect(imageData, freeformTarget.sourceRect);
          const tileCanvas = ALIGN.imageDataToCanvas(tileData);
          freeformTarget.captured = true;
          freeformTarget.image = image;
          freeformTarget.canvas = tileCanvas;
          freeformTarget.imageData = tileData;
          freeformTarget.alignmentData = alignmentImageData(tileData);
          freeformTarget.width = tileData.width;
          freeformTarget.height = tileData.height;
          session.virtualFrame = { ...freeformTarget.frameRect };
          if (!freeformLatestPendingTile(session)) {
            showViewportCaptureMarker("custom");
          }
        } else {
          freeformTarget.captured = false;
          freeformTarget.image = null;
          freeformTarget.canvas = null;
          freeformTarget.imageData = null;
          freeformTarget.alignmentData = null;
          freeformTarget.width = freeformTarget.frameRect?.width || session.captureRect.width;
          freeformTarget.height = freeformTarget.frameRect?.height || session.captureRect.height;
          showStatus("Pan content until the red tile is fully visible");
          setTimeout(hideStatus, 1400);
        }
      } else {
        const sourceRect = viewportSourceRect(session, imageData);
        const tileData = cropImageDataToRect(imageData, sourceRect);
        const tileCanvas = ALIGN.imageDataToCanvas(tileData);
        const current = {
          alignmentData: alignmentImageData(tileData),
          canvas: tileCanvas,
          frameRect: null,
          imageData: tileData,
          markerRect: null,
          sourceRect,
          width: tileData.width,
          height: tileData.height
        };
        if (session.nextIndex > 0) {
          const previous = session.screenshots[session.nextIndex - 1];
          const instructedDirection = directionOverride || viewportStepDirection(session, session.nextIndex);
          const inferred = session.auto ?
            ALIGN.findBestPanOffset(previous.alignmentData, current.alignmentData, {
              directions: ["right", "left", "down", "up"],
              sampleStep: 8,
              minOverlapRatio: 0.16
            }) :
            {
              direction: instructedDirection,
              ...ALIGN.findPanOffset(previous.alignmentData, current.alignmentData, {
                direction: instructedDirection,
                sampleStep: 8,
                minOverlapRatio: 0.16
              })
            };
          VIEWPORT.validateStepOffset({
            direction: inferred.direction,
            offset: inferred,
            viewportWidth: current.width,
            viewportHeight: current.height
          });
          session.screenshots.push({
            image,
            direction: inferred.direction,
            offset: inferred,
            ...current
          });
        } else {
          session.screenshots.push({
            image,
            ...current
          });
        }
        if (session.auto) {
          session.plan.steps.push({
            column: null,
            row: null,
            index: session.nextIndex,
            direction: session.nextIndex > 0 ? session.screenshots[session.nextIndex].direction : "origin"
          });
        }
      }
      session.nextIndex = session.screenshots.length;
      if (STATE.viewportCapture) {
        const nextDirection = session.freeform ? "custom" :
          !session.auto && session.nextIndex < session.plan.totalSteps ?
          viewportStepDirection(session, session.nextIndex) :
          "origin";
        showViewportCaptureMarker(nextDirection);
      }
      await sleep(320);
    } finally {
      if (STATE.viewportCapture) {
        session.busy = false;
        updateViewportCaptureOverlay();
      }
    }
  }

  function scheduleAutoViewportCapture() {
    const session = STATE.viewportCapture;
    if (!session?.auto || session.busy || session.screenshots.length === 0) return;

    if (session.autoTimer) clearTimeout(session.autoTimer);
    session.autoTimer = setTimeout(() => {
      const active = STATE.viewportCapture;
      if (!active?.auto || active.busy || active.screenshots.length === 0) return;
      captureViewportStep().catch((error) => {
        showStatus(`Manual capture error: ${error.message}`);
        setTimeout(hideStatus, 3000);
      });
    }, session.autoIdleMs);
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
    STATE.inspecting = false;
    showStatus("Click a scrollable area");
  }

  function startInspectMode() {
    STATE.inspecting = true;
    STATE.picking = false;
    showStatus("Click the table area to inspect");
  }

  document.addEventListener("mousemove", (event) => {
    if (!isActiveInstance()) return;
    STATE.lastPointer = { x: event.clientX, y: event.clientY };
  }, true);

  document.addEventListener("keydown", (event) => {
    if (!isActiveInstance()) return;
    if (STATE.viewportRectDraft && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hideViewportRectPicker();
      hideStatus();
      return;
    }
    if (!STATE.viewportCapture) return;
    if (VIEWPORT.isZoomShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      showStatus("Zoom is disabled during manual capture");
      setTimeout(hideStatus, 1400);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelViewportCapture();
      return;
    }
    if (STATE.viewportCapture.freeform && event.key.startsWith("Arrow")) {
      event.preventDefault();
      event.stopPropagation();
      const session = STATE.viewportCapture;
      try {
        const pending = freeformLatestPendingTile(session);
        if (pending) {
          captureViewportStep().catch((error) => {
            showStatus(`Manual capture error: ${error.message}`);
            setTimeout(hideStatus, 3000);
          });
          return;
        }
        const move = VIEWPORT.keyboardCaptureMove({
          key: event.key,
          frame: session.virtualFrame || session.captureRect || {
            left: 0,
            top: 0,
            width: window.innerWidth,
            height: window.innerHeight
          }
        });
        if (!move) return;
        captureViewportStep(move.direction).catch((error) => {
          showStatus(`Manual capture error: ${error.message}`);
          setTimeout(hideStatus, 3000);
        });
      } catch (error) {
        showStatus(error.message);
        setTimeout(hideStatus, 1600);
      }
      return;
    }
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const session = STATE.viewportCapture;
      const pending = session.freeform ? freeformLatestPendingTile(session) : null;
      const primaryAction = VIEWPORT.viewportPrimaryAction({
        auto: session.auto,
        freeform: session.freeform,
        hasPending: Boolean(pending),
        nextIndex: session.nextIndex,
        screenshotsLength: session.screenshots.length,
        totalSteps: session.plan.totalSteps
      });
      const action = primaryAction === "save" ? saveViewportCapture : captureViewportStep;
      action().catch((error) => {
        showStatus(`Manual capture error: ${error.message}`);
        setTimeout(hideStatus, 3000);
      });
    }
  }, true);

  document.addEventListener("wheel", (event) => {
    if (!isActiveInstance()) return;
    const session = STATE.viewportCapture;
    if (session && VIEWPORT.isZoomWheel(event)) {
      event.preventDefault();
      event.stopPropagation();
      showStatus("Zoom is disabled during manual capture");
      setTimeout(hideStatus, 1400);
      return;
    }
    if (isEventInsideViewportOverlay(event)) return;
    if (canTrackFreeformPan(session)) {
      updateFreeformLivePan(VIEWPORT.wheelPanOffset({
        current: session.livePan,
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        pageHeight: window.innerHeight
      }));
      if (!session.busy) scheduleFreeformRetryCapture();
    }
    if (!session?.auto || session.busy || session.screenshots.length === 0) return;
    if (Math.abs(event.deltaX || 0) + Math.abs(event.deltaY || 0) < 2) return;
    scheduleAutoViewportCapture();
  }, { capture: true, passive: false });

  document.addEventListener("pointerdown", (event) => {
    if (!isActiveInstance()) return;
    if (isFreeformCanvasPanEvent(event)) {
      STATE.viewportPanDrag = {
        pointerId: event.pointerId,
        button: event.button,
        origin: { ...STATE.viewportCapture.livePan },
        start: { x: event.clientX, y: event.clientY }
      };
    }

    const host = document.getElementById("__screenshot_360_rect_picker");
    if (!host || event.target !== host) return;
    event.preventDefault();
    event.stopPropagation();
    const box = host.firstElementChild;
    STATE.viewportRectDraft = {
      box,
      startX: event.clientX,
      startY: event.clientY,
      rect: {
        left: event.clientX,
        top: event.clientY,
        width: 0,
        height: 0
      }
    };
    positionViewportRectBox(box, STATE.viewportRectDraft.rect);
  }, true);

  document.addEventListener("pointermove", (event) => {
    if (!isActiveInstance()) return;
    if (STATE.viewportPanDrag && isEventInsideViewportOverlay(event)) {
      clearFreeformPanDrag(event.pointerId);
      return;
    }
    if (STATE.viewportPanDrag?.pointerId === event.pointerId && canTrackFreeformPan()) {
      updateFreeformLivePan(VIEWPORT.dragPanOffset({
        origin: STATE.viewportPanDrag.origin,
        start: STATE.viewportPanDrag.start,
        current: { x: event.clientX, y: event.clientY }
      }));
    }
    if (!STATE.viewportRectDraft) return;
    event.preventDefault();
    event.stopPropagation();
    updateViewportRectDraft(event);
  }, true);

  document.addEventListener("pointercancel", (event) => {
    if (!isActiveInstance()) return;
    clearFreeformPanDrag(event.pointerId);
  }, true);

  document.addEventListener("pointerleave", (event) => {
    if (!isActiveInstance()) return;
    clearFreeformPanDrag(event.pointerId);
  }, true);

  document.addEventListener("pointerup", (event) => {
    if (!isActiveInstance()) return;
    clearFreeformPanDrag(event.pointerId);
    if (!STATE.viewportRectDraft) return;
    event.preventDefault();
    event.stopPropagation();
    updateViewportRectDraft(event);
    finishViewportRectDraft();
  }, true);

  document.addEventListener("pointerup", (event) => {
    if (!isActiveInstance()) return;
    if (STATE.viewportRectDraft) return;
    const session = STATE.viewportCapture;
    if (!session?.freeform || session.busy) return;
    if (!freeformLatestPendingTile(session)) return;
    clearFreeformPanDrag(event.pointerId);
    scheduleFreeformRetryCapture();
  }, true);

  document.addEventListener("click", (event) => {
    if (!isActiveInstance()) return;
    if (!STATE.picking && !STATE.inspecting) return;
    event.preventDefault();
    event.stopPropagation();

    if (STATE.inspecting) {
      STATE.inspecting = false;
      const report = inspectPoint(event.clientX, event.clientY);
      const text = JSON.stringify(report, null, 2);
      console.log("[360 Screenshot inspect]", report);
      copyText(text).then((copied) => {
        showStatus(copied ? "Inspect report copied" : "Inspect report logged to console");
        setTimeout(hideStatus, 2200);
      });
      return;
    }

    const scrollable = findScrollableAtPoint(event.clientX, event.clientY) ||
      findScrollableAncestor(event.target);
    if (!scrollable) {
      if (canvasElementAtPoint(event.clientX, event.clientY)) {
        showStatus("Canvas sheet detected; DOM capture is not supported yet");
        setTimeout(hideStatus, 2400);
        return;
      }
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
    if (!isActiveInstance()) return false;
    if (message.type === "ping") {
      sendResponse({ ok: true, version: CONTENT_VERSION });
      return false;
    }

    if (message.type === "pick") {
      startPickMode();
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "inspect") {
      startInspectMode();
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

    if (message.type === "viewportCaptureStart") {
      try {
        if (message.mode === "freeform") {
          startViewportFreeformPicker();
        } else {
          startViewportCapture(message);
        }
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ error: error.message });
      }
      return false;
    }

    if (message.type === "viewportAutoCaptureStart") {
      try {
        startViewportAutoCapture();
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ error: error.message });
      }
      return false;
    }

    sendResponse({ error: `Unknown message type: ${message.type}` });
    return false;
  });
})();
