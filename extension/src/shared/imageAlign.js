(function attachImageAlign(root) {
  "use strict";

  const DEFAULT_ALIGNMENT_OPTIONS = {
    MAX_OFFSET_RATIO: 0.95,
    MIN_OVERLAP_RATIO: 0.18,
    SAMPLE_STEP: 6
  };

  function byteDiff(dataA, indexA, dataB, indexB) {
    return Math.abs(dataA[indexA] - dataB[indexB]) +
      Math.abs(dataA[indexA + 1] - dataB[indexB + 1]) +
      Math.abs(dataA[indexA + 2] - dataB[indexB + 2]);
  }

  function averageRowDiff(previous, current, y, sampleStep) {
    const width = Math.min(previous.width, current.width);
    let total = 0;
    let count = 0;
    for (let x = 0; x < width; x += sampleStep) {
      const indexA = (y * previous.width + x) * 4;
      const indexB = (y * current.width + x) * 4;
      total += byteDiff(previous.data, indexA, current.data, indexB);
      count += 1;
    }
    return count > 0 ? total / count : Number.POSITIVE_INFINITY;
  }

  function averageColumnDiff(previous, current, x, sampleStep) {
    const height = Math.min(previous.height, current.height);
    let total = 0;
    let count = 0;
    for (let y = 0; y < height; y += sampleStep) {
      const indexA = (y * previous.width + x) * 4;
      const indexB = (y * current.width + x) * 4;
      total += byteDiff(previous.data, indexA, current.data, indexB);
      count += 1;
    }
    return count > 0 ? total / count : Number.POSITIVE_INFINITY;
  }

  function contiguousFixedTop(previous, current, maxRows, sampleStep, threshold) {
    const limit = Math.min(maxRows, previous.height, current.height);
    let rows = 0;
    for (let y = 0; y < limit; y += 1) {
      if (averageRowDiff(previous, current, y, sampleStep) > threshold) break;
      rows += 1;
    }
    return rows;
  }

  function contiguousFixedBottom(previous, current, maxRows, sampleStep, threshold) {
    const limit = Math.min(maxRows, previous.height, current.height);
    let rows = 0;
    for (let offset = 0; offset < limit; offset += 1) {
      const y = previous.height - 1 - offset;
      if (averageRowDiff(previous, current, y, sampleStep) > threshold) break;
      rows += 1;
    }
    return rows;
  }

  function contiguousFixedLeft(previous, current, maxColumns, sampleStep, threshold) {
    const limit = Math.min(maxColumns, previous.width, current.width);
    let columns = 0;
    for (let x = 0; x < limit; x += 1) {
      if (averageColumnDiff(previous, current, x, sampleStep) > threshold) break;
      columns += 1;
    }
    return columns;
  }

  function contiguousFixedRight(previous, current, maxColumns, sampleStep, threshold) {
    const limit = Math.min(maxColumns, previous.width, current.width);
    let columns = 0;
    for (let offset = 0; offset < limit; offset += 1) {
      const x = previous.width - 1 - offset;
      if (averageColumnDiff(previous, current, x, sampleStep) > threshold) break;
      columns += 1;
    }
    return columns;
  }

  function scoreHorizontal(previous, current, deltaX, sampleStep) {
    const overlap = previous.width - Math.abs(deltaX);
    if (overlap <= 0) return Number.POSITIVE_INFINITY;

    const previousStartX = deltaX > 0 ? deltaX : 0;
    const currentStartX = deltaX > 0 ? 0 : -deltaX;
    const height = Math.min(previous.height, current.height);
    let total = 0;
    let count = 0;

    for (let y = 0; y < height; y += sampleStep) {
      for (let x = 0; x < overlap; x += sampleStep) {
        const indexA = (y * previous.width + previousStartX + x) * 4;
        const indexB = (y * current.width + currentStartX + x) * 4;
        total += byteDiff(previous.data, indexA, current.data, indexB);
        count += 1;
      }
    }

    return count > 0 ? total / count : Number.POSITIVE_INFINITY;
  }

  function scoreVertical(previous, current, deltaY, sampleStep) {
    const overlap = previous.height - Math.abs(deltaY);
    if (overlap <= 0) return Number.POSITIVE_INFINITY;

    const previousStartY = deltaY > 0 ? deltaY : 0;
    const currentStartY = deltaY > 0 ? 0 : -deltaY;
    const width = Math.min(previous.width, current.width);
    let total = 0;
    let count = 0;

    for (let y = 0; y < overlap; y += sampleStep) {
      for (let x = 0; x < width; x += sampleStep) {
        const indexA = ((previousStartY + y) * previous.width + x) * 4;
        const indexB = ((currentStartY + y) * current.width + x) * 4;
        total += byteDiff(previous.data, indexA, current.data, indexB);
        count += 1;
      }
    }

    return count > 0 ? total / count : Number.POSITIVE_INFINITY;
  }

  function searchRange(size, options) {
    const maxOffset = Math.max(1, Math.round(size * (options.maxOffsetRatio ?? DEFAULT_ALIGNMENT_OPTIONS.MAX_OFFSET_RATIO)));
    const minOverlap = Math.max(1, Math.round(size * (options.minOverlapRatio ?? DEFAULT_ALIGNMENT_OPTIONS.MIN_OVERLAP_RATIO)));
    return {
      maxOffset: Math.min(maxOffset, size - minOverlap),
      minOverlap
    };
  }

  function findPanOffset(previous, current, input = {}) {
    const direction = input.direction || "right";
    const sampleStep = Math.max(1, Math.round(input.sampleStep ?? DEFAULT_ALIGNMENT_OPTIONS.SAMPLE_STEP));
    const horizontal = direction === "left" || direction === "right";
    const size = horizontal ? Math.min(previous.width, current.width) : Math.min(previous.height, current.height);
    const range = searchRange(size, {
      maxOffsetRatio: input.maxOffsetRatio,
      minOverlapRatio: input.minOverlapRatio
    });
    const sign = direction === "left" || direction === "up" ? -1 : 1;
    let best = {
      deltaX: 0,
      deltaY: 0,
      overlap: size,
      score: Number.POSITIVE_INFINITY
    };

    for (let offset = 1; offset <= range.maxOffset; offset += 1) {
      const signedOffset = offset * sign;
      const score = horizontal ?
        scoreHorizontal(previous, current, signedOffset, sampleStep) :
        scoreVertical(previous, current, signedOffset, sampleStep);
      if (score < best.score) {
        best = {
          deltaX: horizontal ? signedOffset : 0,
          deltaY: horizontal ? 0 : signedOffset,
          overlap: size - offset,
          score
        };
      }
    }

    best.score = Math.round(best.score * 1000) / 1000;
    return best;
  }

  function findBestPanOffset(previous, current, input = {}) {
    const directions = Array.isArray(input.directions) && input.directions.length > 0 ?
      input.directions :
      ["right", "left", "down", "up"];
    let best = null;

    for (const direction of directions) {
      const offset = findPanOffset(previous, current, {
        ...input,
        direction
      });
      const candidate = {
        direction,
        ...offset
      };
      if (!best || candidate.score < best.score) {
        best = candidate;
      }
    }

    return best;
  }

  function clampInset(value, size) {
    return Math.min(Math.max(0, Math.round(value || 0)), Math.max(0, size - 1));
  }

  function cropImageData(imageData, insets = {}) {
    const left = clampInset(insets.left, imageData.width);
    const right = clampInset(insets.right, imageData.width - left);
    const top = clampInset(insets.top, imageData.height);
    const bottom = clampInset(insets.bottom, imageData.height - top);
    const width = Math.max(1, imageData.width - left - right);
    const height = Math.max(1, imageData.height - top - bottom);
    const data = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y += 1) {
      const sourceStart = ((top + y) * imageData.width + left) * 4;
      const targetStart = y * width * 4;
      data.set(imageData.data.subarray(sourceStart, sourceStart + width * 4), targetStart);
    }

    return { data, width, height };
  }

  function imageDataToCanvas(imageData, input = {}) {
    const canvas = input.createCanvas ? input.createCanvas() : document.createElement("canvas");
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext("2d");
    const nativeImageData = ctx.createImageData(imageData.width, imageData.height);
    nativeImageData.data.set(imageData.data);
    ctx.putImageData(nativeImageData, 0, 0);
    return canvas;
  }

  function fixedEdgeInsets(previous, current, input = {}) {
    const sampleStep = Math.max(1, Math.round(input.sampleStep ?? DEFAULT_ALIGNMENT_OPTIONS.SAMPLE_STEP));
    const threshold = input.threshold ?? 3;
    return {
      top: contiguousFixedTop(previous, current, Math.round(input.maxTop || 0), sampleStep, threshold),
      right: contiguousFixedRight(previous, current, Math.round(input.maxRight || 0), sampleStep, threshold),
      bottom: contiguousFixedBottom(previous, current, Math.round(input.maxBottom || 0), sampleStep, threshold),
      left: contiguousFixedLeft(previous, current, Math.round(input.maxLeft || 0), sampleStep, threshold)
    };
  }

  function trimmedRegion(region, trim = {}) {
    const left = Math.min(region.sourceWidth - 1, Math.max(0, Math.round(trim.left || 0)));
    const right = Math.min(region.sourceWidth - left - 1, Math.max(0, Math.round(trim.right || 0)));
    const top = Math.min(region.sourceHeight - 1, Math.max(0, Math.round(trim.top || 0)));
    const bottom = Math.min(region.sourceHeight - top - 1, Math.max(0, Math.round(trim.bottom || 0)));
    return {
      sourceX: region.sourceX + left,
      sourceY: region.sourceY + top,
      sourceWidth: region.sourceWidth - left - right,
      sourceHeight: region.sourceHeight - top - bottom,
      destOffsetX: region.destOffsetX + left,
      destOffsetY: region.destOffsetY + top
    };
  }

  function newContentRegion(size, offset, trim = {}) {
    const deltaX = Math.round(offset.deltaX || 0);
    const deltaY = Math.round(offset.deltaY || 0);
    let region;
    if (Math.abs(deltaX) >= Math.abs(deltaY) && deltaX !== 0) {
      const width = Math.min(size.width, Math.max(1, Math.abs(deltaX)));
      region = deltaX > 0 ? {
        sourceX: size.width - width,
        sourceY: 0,
        sourceWidth: width,
        sourceHeight: size.height,
        destOffsetX: size.width - width,
        destOffsetY: 0
      } : {
        sourceX: 0,
        sourceY: 0,
        sourceWidth: width,
        sourceHeight: size.height,
        destOffsetX: 0,
        destOffsetY: 0
      };
      return trimmedRegion(region, trim);
    }

    if (deltaY !== 0) {
      const height = Math.min(size.height, Math.max(1, Math.abs(deltaY)));
      region = deltaY > 0 ? {
        sourceX: 0,
        sourceY: size.height - height,
        sourceWidth: size.width,
        sourceHeight: height,
        destOffsetX: 0,
        destOffsetY: size.height - height
      } : {
        sourceX: 0,
        sourceY: 0,
        sourceWidth: size.width,
        sourceHeight: height,
        destOffsetX: 0,
        destOffsetY: 0
      };
      return trimmedRegion(region, trim);
    }

    region = {
      sourceX: 0,
      sourceY: 0,
      sourceWidth: size.width,
      sourceHeight: size.height,
      destOffsetX: 0,
      destOffsetY: 0
    };
    return trimmedRegion(region, trim);
  }

  function subtractRect(source, blocker) {
    const left = Math.max(source.x, blocker.x);
    const top = Math.max(source.y, blocker.y);
    const right = Math.min(source.x + source.width, blocker.x + blocker.width);
    const bottom = Math.min(source.y + source.height, blocker.y + blocker.height);

    if (left >= right || top >= bottom) return [source];

    const pieces = [];
    const sourceRight = source.x + source.width;
    const sourceBottom = source.y + source.height;
    if (source.y < top) {
      pieces.push({ x: source.x, y: source.y, width: source.width, height: top - source.y });
    }
    if (bottom < sourceBottom) {
      pieces.push({ x: source.x, y: bottom, width: source.width, height: sourceBottom - bottom });
    }
    if (source.x < left) {
      pieces.push({ x: source.x, y: top, width: left - source.x, height: bottom - top });
    }
    if (right < sourceRight) {
      pieces.push({ x: right, y: top, width: sourceRight - right, height: bottom - top });
    }
    return pieces.filter((piece) => piece.width > 0 && piece.height > 0);
  }

  function uncoveredContentRegions(size, input = {}) {
    const trim = input.trim || {};
    const left = clampInset(trim.left, size.width);
    const right = clampInset(trim.right, size.width - left);
    const top = clampInset(trim.top, size.height);
    const bottom = clampInset(trim.bottom, size.height - top);
    const originX = Math.round(input.x || 0);
    const originY = Math.round(input.y || 0);
    let uncovered = [{
      x: originX + left,
      y: originY + top,
      width: Math.max(1, size.width - left - right),
      height: Math.max(1, size.height - top - bottom)
    }];

    for (const bounds of input.priorBounds || []) {
      uncovered = uncovered.flatMap((region) => subtractRect(region, bounds));
      if (uncovered.length === 0) break;
    }

    return uncovered.map((region) => ({
      sourceX: region.x - originX,
      sourceY: region.y - originY,
      sourceWidth: region.width,
      sourceHeight: region.height,
      destOffsetX: region.x - originX,
      destOffsetY: region.y - originY
    }));
  }

  const api = {
    DEFAULT_ALIGNMENT_OPTIONS,
    cropImageData,
    fixedEdgeInsets,
    findBestPanOffset,
    findPanOffset,
    imageDataToCanvas,
    newContentRegion,
    uncoveredContentRegions
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotImageAlign = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
