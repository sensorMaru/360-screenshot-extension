(function attachViewportDiagnostics(root) {
  "use strict";

  function numberOrNull(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function cloneRegion(region) {
    if (!region) return null;
    return {
      sourceX: numberOrNull(region.sourceX),
      sourceY: numberOrNull(region.sourceY),
      sourceWidth: numberOrNull(region.sourceWidth),
      sourceHeight: numberOrNull(region.sourceHeight),
      destOffsetX: numberOrNull(region.destOffsetX),
      destOffsetY: numberOrNull(region.destOffsetY)
    };
  }

  function cloneRegions(regions) {
    if (!Array.isArray(regions)) return null;
    return regions.map(cloneRegion);
  }

  function cloneTrim(trim) {
    if (!trim) return null;
    return {
      top: numberOrNull(trim.top) || 0,
      right: numberOrNull(trim.right) || 0,
      bottom: numberOrNull(trim.bottom) || 0,
      left: numberOrNull(trim.left) || 0
    };
  }

  function buildViewportDiagnostics(input) {
    const plan = input.plan || {};
    const viewport = input.viewport || {};
    const placements = input.placements || [];
    const screenshots = input.screenshots || [];

    return {
      mode: "manual-canvas",
      createdAt: new Date().toISOString(),
      url: input.url || "",
      title: input.title || "",
      viewport: {
        width: numberOrNull(viewport.width),
        height: numberOrNull(viewport.height),
        devicePixelRatio: numberOrNull(viewport.devicePixelRatio)
      },
      grid: {
        columns: numberOrNull(plan.columns),
        rows: numberOrNull(plan.rows),
        totalSteps: numberOrNull(plan.totalSteps)
      },
      bounds: {
        minX: numberOrNull(input.bounds?.minX),
        minY: numberOrNull(input.bounds?.minY),
        width: numberOrNull(input.bounds?.width),
        height: numberOrNull(input.bounds?.height)
      },
      output: {
        width: numberOrNull(input.output?.width),
        height: numberOrNull(input.output?.height)
      },
      steps: placements.map((placement, index) => {
        const step = plan.steps?.[index] || {};
        const screenshot = screenshots[index] || {};
        return {
          index,
          planColumn: numberOrNull(step.column),
          planRow: numberOrNull(step.row),
          screenshotWidth: numberOrNull(screenshot.width),
          screenshotHeight: numberOrNull(screenshot.height),
          placedX: numberOrNull(placement.x),
          placedY: numberOrNull(placement.y),
          detectedDeltaX: numberOrNull(placement.offset?.deltaX),
          detectedDeltaY: numberOrNull(placement.offset?.deltaY),
          overlap: numberOrNull(placement.offset?.overlap),
          score: numberOrNull(placement.offset?.score),
          fixedTrim: cloneTrim(placement.fixedTrim),
          drawRegion: cloneRegion(placement.region),
          drawRegions: cloneRegions(placement.regions)
        };
      })
    };
  }

  const api = { buildViewportDiagnostics };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotViewportDiagnostics = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
