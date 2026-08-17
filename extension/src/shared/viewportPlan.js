(function attachViewportPlan(root) {
  "use strict";

  const DEFAULT_VIEWPORT_CAPTURE_CONSTANTS = {
    MAX_CANVAS_DIMENSION: 32767,
    MAX_CANVAS_AREA: 250_000_000,
    MAX_VIEWPORT_STEPS: 64
  };

  function integer(value, fallback = 0) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(0, Math.round(number));
  }

  function positiveInteger(value, fallback = 1) {
    return Math.max(1, integer(value, fallback));
  }

  function normalizeCaptureRect(input = {}, viewport = {}) {
    const viewportWidth = positiveInteger(viewport.width);
    const viewportHeight = positiveInteger(viewport.height);
    const startX = Math.round(Number(input.startX || 0));
    const startY = Math.round(Number(input.startY || 0));
    const endX = Math.round(Number(input.endX || 0));
    const endY = Math.round(Number(input.endY || 0));
    const left = Math.max(0, Math.min(startX, endX));
    const top = Math.max(0, Math.min(startY, endY));
    const right = Math.min(viewportWidth, Math.max(startX, endX));
    const bottom = Math.min(viewportHeight, Math.max(startY, endY));
    return {
      left,
      top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top)
    };
  }

  function captureDirectionForKey(key) {
    const directions = {
      ArrowRight: "right",
      ArrowLeft: "left",
      ArrowDown: "down",
      ArrowUp: "up"
    };
    return directions[key] || null;
  }

  function keyboardCaptureMove(input = {}) {
    const frame = input.frame || {};
    const direction = captureDirectionForKey(input.key);
    if (!direction) return null;

    const width = positiveInteger(frame.width);
    const height = positiveInteger(frame.height);
    const next = {
      left: Math.round(frame.left || 0),
      top: Math.round(frame.top || 0),
      width,
      height
    };

    if (direction === "right") next.left += width;
    if (direction === "left") next.left -= width;
    if (direction === "down") next.top += height;
    if (direction === "up") next.top -= height;

    return { direction, frame: next };
  }

  function freeformAdvanceFrame(frame = {}, direction = "") {
    const width = positiveInteger(frame.width);
    const height = positiveInteger(frame.height);
    const next = {
      left: Math.round(frame.left || 0),
      top: Math.round(frame.top || 0),
      width,
      height
    };

    if (direction === "right") next.left += width;
    if (direction === "left") next.left -= width;
    if (direction === "down") next.top += height;
    if (direction === "up") next.top -= height;

    return next;
  }

  function freeformCaptureDirection(input = {}) {
    const nextIndex = integer(input.nextIndex || 0);
    const direction = input.direction || null;
    if (nextIndex === 0) return direction || "custom";
    if (!direction || !["right", "left", "down", "up"].includes(direction)) {
      throw new Error("Use an arrow key to capture the next custom tile");
    }
    return direction;
  }

  function contentAnchoredScreenRect(input = {}) {
    const sourceRect = input.sourceRect || {};
    const tileFrame = input.tileFrame || {};
    const viewOrigin = input.viewOrigin || input.activeFrame || {};
    const panOffset = input.panOffset || {};
    const width = positiveInteger(tileFrame.width || sourceRect.width);
    const height = positiveInteger(tileFrame.height || sourceRect.height);

    return {
      left: Math.round(sourceRect.left || 0) +
        Math.round(tileFrame.left || 0) -
        Math.round(viewOrigin.left || 0) +
        Math.round(panOffset.x || 0),
      top: Math.round(sourceRect.top || 0) +
        Math.round(tileFrame.top || 0) -
        Math.round(viewOrigin.top || 0) +
        Math.round(panOffset.y || 0),
      width,
      height
    };
  }

  function offsetRect(input = {}, offset = {}) {
    return {
      left: Math.round(Number(input.left || 0) + Number(offset.x || 0)),
      top: Math.round(Number(input.top || 0) + Number(offset.y || 0)),
      width: positiveInteger(input.width),
      height: positiveInteger(input.height)
    };
  }

  function commitPanToStickers(input = {}) {
    const panOffset = input.panOffset || {};
    return {
      screenshots: (input.screenshots || []).map((screenshot) => ({
        ...screenshot,
        markerRect: screenshot.markerRect ? offsetRect(screenshot.markerRect, panOffset) : screenshot.markerRect
      })),
      sourceMarkerRect: input.sourceMarkerRect ? offsetRect(input.sourceMarkerRect, panOffset) : input.sourceMarkerRect,
      livePan: { x: 0, y: 0 }
    };
  }

  function dragPanOffset(input = {}) {
    const origin = input.origin || {};
    const start = input.start || {};
    const current = input.current || {};
    return {
      x: Math.round(Number(origin.x || 0) + Number(current.x || 0) - Number(start.x || 0)),
      y: Math.round(Number(origin.y || 0) + Number(current.y || 0) - Number(start.y || 0))
    };
  }

  function wheelPanOffset(input = {}) {
    const current = input.current || {};
    const lineHeight = positiveInteger(input.lineHeight || 16);
    const pageHeight = positiveInteger(input.pageHeight || 800);
    const deltaMode = integer(input.deltaMode || 0);
    const factor = deltaMode === 1 ? lineHeight : deltaMode === 2 ? pageHeight : 1;
    return {
      x: Math.round(Number(current.x || 0) - Number(input.deltaX || 0) * factor),
      y: Math.round(Number(current.y || 0) - Number(input.deltaY || 0) * factor)
    };
  }

  function canTrackFreeformPan(input = {}) {
    return Boolean(input.freeform && integer(input.screenshotsLength || 0) > 0);
  }

  function freeformMarkerStyle(input = {}) {
    const captured = Boolean(input.captured);
    const latest = Boolean(input.latest);
    return {
      border: captured ?
        latest ? "4px solid rgba(34, 197, 94, 0.96)" : "2px solid rgba(34, 197, 94, 0.55)" :
        latest ? "4px solid rgba(239, 68, 68, 0.96)" : "2px solid rgba(239, 68, 68, 0.5)",
      background: captured ?
        latest ? "rgba(187, 247, 208, 0.26)" : "rgba(187, 247, 208, 0.18)" :
        "transparent"
    };
  }

  function freeformMiniMapModel(input = {}) {
    const tileWidth = positiveInteger(input.tileWidth || input.currentFrame?.width || 1);
    const tileHeight = positiveInteger(input.tileHeight || input.currentFrame?.height || 1);
    const canvasOffset = input.canvasOffset || {};
    const livePan = input.livePan || {};
    const pan = {
      x: Math.round(Number(canvasOffset.x || 0) + Number(livePan.x || 0)),
      y: Math.round(Number(canvasOffset.y || 0) + Number(livePan.y || 0))
    };
    const frames = [];
    const currentFrame = input.currentFrame || null;

    (input.screenshots || []).forEach((screenshot, index) => {
      const frame = screenshot?.frameRect;
      if (!frame) return;
      frames.push({
        captured: Boolean(screenshot.captured),
        column: Math.round(Number(frame.left || 0) / tileWidth),
        index,
        pending: !screenshot.captured,
        row: Math.round(Number(frame.top || 0) / tileHeight)
      });
    });

    const current = currentFrame ? {
      column: Math.round(Number(currentFrame.left || 0) / tileWidth),
      row: Math.round(Number(currentFrame.top || 0) / tileHeight)
    } : null;
    if (current) frames.push({ ...current, current: true, index: null });

    if (frames.length === 0) {
      return {
        bounds: { minColumn: 0, maxColumn: 0, minRow: 0, maxRow: 0 },
        cells: [],
        current,
        pan,
        tile: { width: tileWidth, height: tileHeight }
      };
    }

    const minColumn = Math.min(...frames.map((frame) => frame.column));
    const maxColumn = Math.max(...frames.map((frame) => frame.column));
    const minRow = Math.min(...frames.map((frame) => frame.row));
    const maxRow = Math.max(...frames.map((frame) => frame.row));
    const byPosition = new Map();
    for (const frame of frames) {
      if (frame.current) continue;
      byPosition.set(`${frame.column}:${frame.row}`, frame);
    }

    const cells = [];
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let column = minColumn; column <= maxColumn; column += 1) {
        const frame = byPosition.get(`${column}:${row}`);
        cells.push({
          column,
          row,
          state: frame ? frame.captured ? "captured" : "pending" : "empty",
          index: frame ? frame.index : null,
          current: Boolean(current && current.column === column && current.row === row)
        });
      }
    }

    return {
      bounds: { minColumn, maxColumn, minRow, maxRow },
      cells,
      current,
      pan,
      tile: { width: tileWidth, height: tileHeight }
    };
  }

  function placeFreeformTiles(input = {}) {
    const screenshots = (input.screenshots || []).filter((screenshot) => screenshot?.captured !== false);
    if (screenshots.length === 0) {
      throw new Error("No manual capture steps were recorded");
    }

    const ratio = Number(input.devicePixelRatio || 1);
    const scale = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
    const placements = [];
    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;

    screenshots.forEach((screenshot, index) => {
      const frame = screenshot.frameRect || {
        left: 0,
        top: 0,
        width: screenshot.width,
        height: screenshot.height
      };
      const x = Math.round(Number(frame.left || 0) * scale);
      const y = Math.round(Number(frame.top || 0) * scale);
      const width = positiveInteger(screenshot.width || Number(frame.width || 1) * scale);
      const height = positiveInteger(screenshot.height || Number(frame.height || 1) * scale);
      const previous = placements[index - 1];
      const offset = index === 0 ? {
        deltaX: 0,
        deltaY: 0,
        overlap: 0,
        score: 0
      } : {
        deltaX: x - previous.x,
        deltaY: y - previous.y,
        overlap: 0,
        score: 0
      };

      placements.push({
        x,
        y,
        offset,
        fixedTrim: null,
        region: {
          sourceX: 0,
          sourceY: 0,
          sourceWidth: width,
          sourceHeight: height,
          destOffsetX: 0,
          destOffsetY: 0
        },
        regions: [{
          sourceX: 0,
          sourceY: 0,
          sourceWidth: width,
          sourceHeight: height,
          destOffsetX: 0,
          destOffsetY: 0
        }]
      });

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + width);
      maxY = Math.max(maxY, y + height);
    });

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

  function inferCaptureDimensions(input) {
    const ratio = Number(input.devicePixelRatio || 1);
    const width = Math.round(positiveInteger(input.viewportWidth) * positiveInteger(input.columns) * ratio);
    const height = Math.round(positiveInteger(input.viewportHeight) * positiveInteger(input.rows) * ratio);
    const maxDimension = input.maxDimension ?? DEFAULT_VIEWPORT_CAPTURE_CONSTANTS.MAX_CANVAS_DIMENSION;
    const maxArea = input.maxArea ?? DEFAULT_VIEWPORT_CAPTURE_CONSTANTS.MAX_CANVAS_AREA;
    const area = width * height;

    if (width > maxDimension) {
      throw new Error(`Viewport capture width ${width} exceeds maximum ${maxDimension}`);
    }
    if (height > maxDimension) {
      throw new Error(`Viewport capture height ${height} exceeds maximum ${maxDimension}`);
    }
    if (area > maxArea) {
      throw new Error(`Viewport capture area ${area} exceeds maximum ${maxArea}`);
    }

    return { width, height, area };
  }

  function buildViewportCapturePlan(input) {
    const columns = positiveInteger(input.columns);
    const rows = positiveInteger(input.rows);
    const maxSteps = input.maxSteps ?? DEFAULT_VIEWPORT_CAPTURE_CONSTANTS.MAX_VIEWPORT_STEPS;
    const totalSteps = columns * rows;

    if (totalSteps > maxSteps) {
      throw new Error(`Viewport step count ${totalSteps} exceeds maximum ${maxSteps}`);
    }

    const steps = [];
    for (let row = 0; row < rows; row += 1) {
      const start = row % 2 === 0 ? 0 : columns - 1;
      const end = row % 2 === 0 ? columns : -1;
      const delta = row % 2 === 0 ? 1 : -1;

      for (let column = start; column !== end; column += delta) {
        steps.push({ column, row, index: steps.length });
      }
    }

    return { columns, rows, totalSteps, steps };
  }

  function validateStepOffset(input) {
    const direction = input.direction || "origin";
    if (direction === "origin") return;

    const offset = input.offset || {};
    const horizontal = direction === "left" || direction === "right";
    const viewportSize = horizontal ?
      positiveInteger(input.viewportWidth) :
      positiveInteger(input.viewportHeight);
    const expectedSign = direction === "left" || direction === "up" ? -1 : 1;
    const movement = Math.round(horizontal ? offset.deltaX || 0 : offset.deltaY || 0);
    const crossMovement = Math.abs(Math.round(horizontal ? offset.deltaY || 0 : offset.deltaX || 0));
    const minimumMovement = Math.max(1, Math.round(viewportSize * 0.28));
    const axisName = horizontal ? "horizontally" : "vertically";

    if (movement * expectedSign < minimumMovement) {
      throw new Error(`Pan farther ${direction} before capturing this step`);
    }
    if (crossMovement > Math.max(24, Math.round(viewportSize * 0.12))) {
      throw new Error(`Pan ${axisName} for this step; cross-axis movement is too large`);
    }
  }

  function viewportMarkerForDirection(input = {}) {
    const direction = input.direction || "origin";
    const edges = {
      right: "right",
      left: "left",
      down: "bottom",
      up: "top"
    };
    return {
      outline: true,
      emphasisEdge: edges[direction] || null
    };
  }

  function isZoomShortcut(event = {}) {
    if (!event.metaKey && !event.ctrlKey) return false;
    const key = String(event.key || "").toLowerCase();
    return key === "+" || key === "=" || key === "-" || key === "_" || key === "0";
  }

  function isZoomWheel(event = {}) {
    return Boolean((event.ctrlKey || event.metaKey) && Number.isFinite(Number(event.deltaY)));
  }

  function isPointInsideRect(point = {}, rect = {}) {
    const x = Number(point.x);
    const y = Number(point.y);
    const left = Number(rect.left);
    const top = Number(rect.top);
    const width = Number(rect.width);
    const height = Number(rect.height);
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(left) ||
      !Number.isFinite(top) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      return false;
    }
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  function viewportOverlayPositionStyle(input = {}) {
    const inset = positiveInteger(input.inset || 18);
    const style = {
      bottom: `${inset}px`,
      left: "auto",
      right: `${inset}px`,
      top: "auto",
      transform: "none"
    };
    const avoidRect = input.avoidRect;
    if (!avoidRect) return style;

    const overlayWidth = positiveInteger(input.overlayWidth || 320);
    const overlayHeight = positiveInteger(input.overlayHeight || 180);
    const viewportWidth = positiveInteger(input.viewportWidth || 1);
    const viewportHeight = positiveInteger(input.viewportHeight || 1);
    const candidates = [
      { bottom: inset, left: viewportWidth - inset - overlayWidth, right: inset, top: viewportHeight - inset - overlayHeight, width: overlayWidth, height: overlayHeight },
      { bottom: inset, left: inset, right: viewportWidth - inset - overlayWidth, top: viewportHeight - inset - overlayHeight, width: overlayWidth, height: overlayHeight },
      { bottom: viewportHeight - inset - overlayHeight, left: viewportWidth - inset - overlayWidth, right: inset, top: inset, width: overlayWidth, height: overlayHeight },
      { bottom: viewportHeight - inset - overlayHeight, left: inset, right: viewportWidth - inset - overlayWidth, top: inset, width: overlayWidth, height: overlayHeight }
    ];
    const fits = candidates.find((candidate) => !rectsOverlap(candidate, avoidRect)) || candidates[0];
    return {
      bottom: fits.bottom === inset ? `${inset}px` : "auto",
      left: fits.left === inset ? `${inset}px` : "auto",
      right: fits.right === inset ? `${inset}px` : "auto",
      top: fits.top === inset ? `${inset}px` : "auto",
      transform: "none"
    };
  }

  function rectsOverlap(a = {}, b = {}) {
    const leftA = Number(a.left);
    const topA = Number(a.top);
    const rightA = leftA + Number(a.width || 0);
    const bottomA = topA + Number(a.height || 0);
    const leftB = Number(b.left);
    const topB = Number(b.top);
    const rightB = leftB + Number(b.width || 0);
    const bottomB = topB + Number(b.height || 0);
    return leftA < rightB && rightA > leftB && topA < bottomB && bottomA > topB;
  }

  function viewportPrimaryAction(input = {}) {
    const screenshotsLength = integer(input.screenshotsLength || 0);
    if (input.auto) return screenshotsLength > 0 ? "save" : "capture";
    if (input.freeform) {
      if (input.hasPending) return "capture";
      return screenshotsLength > 0 ? "save" : "capture";
    }
    return input.nextIndex >= input.totalSteps ? "save" : "capture";
  }

  function viewportOverlayShouldHideForCapture(input = {}) {
    if (!input.freeform) return true;
    const captureRect = input.captureRect;
    const overlayRect = input.overlayRect;
    if (!captureRect || !overlayRect) return true;
    return rectsOverlap(captureRect, overlayRect);
  }

  const api = {
    DEFAULT_VIEWPORT_CAPTURE_CONSTANTS,
    buildViewportCapturePlan,
    canTrackFreeformPan,
    commitPanToStickers,
    contentAnchoredScreenRect,
    dragPanOffset,
    freeformMarkerStyle,
    freeformMiniMapModel,
    freeformCaptureDirection,
    freeformAdvanceFrame,
    inferCaptureDimensions,
    isPointInsideRect,
    isZoomShortcut,
    isZoomWheel,
    keyboardCaptureMove,
    normalizeCaptureRect,
    offsetRect,
    placeFreeformTiles,
    viewportPrimaryAction,
    viewportOverlayPositionStyle,
    viewportOverlayShouldHideForCapture,
    viewportMarkerForDirection,
    validateStepOffset,
    wheelPanOffset
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotViewportPlan = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
