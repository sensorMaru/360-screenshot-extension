(function attachCapturePlan(root) {
  "use strict";

  const DEFAULT_CAPTURE_CONSTANTS = {
    OVERLAP_X: 64,
    OVERLAP_Y: 64,
    CAPTURE_DELAY_MS: 550,
    MAX_TILES: 400,
    SCROLL_TOLERANCE: 2,
    MAX_CANVAS_DIMENSION: 32767,
    MAX_CANVAS_AREA: 250_000_000
  };

  function integer(value, fallback = 0) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(0, Math.round(number));
  }

  function buildAxisPositions(totalSize, viewportSize, overlap) {
    const total = integer(totalSize);
    const viewport = integer(viewportSize);
    const safeOverlap = integer(overlap);

    if (viewport <= 0 || total <= viewport) return [0];

    const maxScroll = total - viewport;
    const clampedOverlap = Math.min(safeOverlap, Math.max(0, viewport - 1));
    const step = Math.max(1, viewport - clampedOverlap);
    const positions = [0];
    let next = step;

    while (next < maxScroll) {
      positions.push(next);
      next += step;
    }

    if (positions[positions.length - 1] !== maxScroll) {
      positions.push(maxScroll);
    }

    return positions;
  }

  function buildCaptureGrid(input) {
    const overlapX = input.overlapX ?? DEFAULT_CAPTURE_CONSTANTS.OVERLAP_X;
    const overlapY = input.overlapY ?? DEFAULT_CAPTURE_CONSTANTS.OVERLAP_Y;
    const maxTiles = input.maxTiles ?? DEFAULT_CAPTURE_CONSTANTS.MAX_TILES;
    const xPositions = buildAxisPositions(input.scrollWidth, input.clientWidth, overlapX);
    const yPositions = buildAxisPositions(input.scrollHeight, input.clientHeight, overlapY);
    const tileCount = xPositions.length * yPositions.length;

    if (tileCount > maxTiles) {
      throw new Error(`Tile count ${tileCount} exceeds maximum ${maxTiles}`);
    }

    const tiles = [];
    for (let row = 0; row < yPositions.length; row += 1) {
      const xs = row % 2 === 0 ? xPositions : [...xPositions].reverse();
      for (let column = 0; column < xs.length; column += 1) {
        tiles.push({ x: xs[column], y: yPositions[row], row, column });
      }
    }

    return {
      tiles,
      rows: yPositions.length,
      columns: xPositions.length,
      xPositions,
      yPositions
    };
  }

  function validateCaptureBudget(input) {
    const ratio = Number(input.devicePixelRatio || 1);
    const width = Math.round(integer(input.scrollWidth) * ratio);
    const height = Math.round(integer(input.scrollHeight) * ratio);
    const maxDimension = input.maxDimension ?? DEFAULT_CAPTURE_CONSTANTS.MAX_CANVAS_DIMENSION;
    const maxArea = input.maxArea ?? DEFAULT_CAPTURE_CONSTANTS.MAX_CANVAS_AREA;
    const area = width * height;

    if (width > maxDimension) {
      throw new Error(`Output width ${width} exceeds maximum ${maxDimension}`);
    }
    if (height > maxDimension) {
      throw new Error(`Output height ${height} exceeds maximum ${maxDimension}`);
    }
    if (area > maxArea) {
      throw new Error(`Output area ${area} exceeds maximum ${maxArea}`);
    }

    return { width, height, area };
  }

  const api = {
    DEFAULT_CAPTURE_CONSTANTS,
    buildAxisPositions,
    buildCaptureGrid,
    validateCaptureBudget
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotCapturePlan = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
