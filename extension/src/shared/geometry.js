(function attachGeometry(root) {
  "use strict";

  function rect(left, top, width, height) {
    return {
      left: Math.round(left),
      top: Math.round(top),
      width: Math.max(0, Math.round(width)),
      height: Math.max(0, Math.round(height))
    };
  }

  function clampRectToViewport(input, viewport) {
    const sourceLeft = Math.max(0, input.left);
    const sourceTop = Math.max(0, input.top);
    const sourceRight = Math.min(viewport.width, input.left + input.width);
    const sourceBottom = Math.min(viewport.height, input.top + input.height);

    return rect(
      sourceLeft,
      sourceTop,
      sourceRight - sourceLeft,
      sourceBottom - sourceTop
    );
  }

  function scaleRect(input, devicePixelRatio) {
    const ratio = Number(devicePixelRatio || 1);
    return rect(
      input.left * ratio,
      input.top * ratio,
      input.width * ratio,
      input.height * ratio
    );
  }

  function isRectFullyInsideViewport(input, viewport) {
    return input.left >= 0 &&
      input.top >= 0 &&
      input.left + input.width <= viewport.width &&
      input.top + input.height <= viewport.height;
  }

  function computeTileDraw(input) {
    const cssSource = clampRectToViewport(input.targetRect, input.viewport);
    const source = scaleRect(cssSource, input.devicePixelRatio);
    const ratio = Number(input.devicePixelRatio || 1);

    return {
      source,
      destination: rect(
        input.actualScrollLeft * ratio,
        input.actualScrollTop * ratio,
        source.width,
        source.height
      )
    };
  }

  const api = {
    clampRectToViewport,
    isRectFullyInsideViewport,
    scaleRect,
    computeTileDraw
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotGeometry = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
