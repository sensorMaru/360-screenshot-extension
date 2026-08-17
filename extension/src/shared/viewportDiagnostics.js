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

  function screenSnapshot(input = {}) {
    const viewport = input.viewport || {};
    const screen = input.screen || {};
    const visualViewport = input.visualViewport || {};
    const windowBox = input.window || {};
    const documentBox = input.document || {};
    const orientation = screen.orientation || {};

    return {
      capturedAt: input.capturedAt || new Date().toISOString(),
      devicePixelRatio: numberOrNull(input.devicePixelRatio),
      visualViewport: {
        width: numberOrNull(visualViewport.width),
        height: numberOrNull(visualViewport.height),
        scale: numberOrNull(visualViewport.scale),
        offsetLeft: numberOrNull(visualViewport.offsetLeft),
        offsetTop: numberOrNull(visualViewport.offsetTop)
      },
      viewport: {
        innerWidth: numberOrNull(viewport.innerWidth),
        innerHeight: numberOrNull(viewport.innerHeight),
        outerWidth: numberOrNull(viewport.outerWidth),
        outerHeight: numberOrNull(viewport.outerHeight)
      },
      screen: {
        width: numberOrNull(screen.width),
        height: numberOrNull(screen.height),
        availWidth: numberOrNull(screen.availWidth),
        availHeight: numberOrNull(screen.availHeight),
        colorDepth: numberOrNull(screen.colorDepth),
        pixelDepth: numberOrNull(screen.pixelDepth),
        orientationType: orientation.type || null,
        orientationAngle: numberOrNull(orientation.angle)
      },
      window: {
        screenX: numberOrNull(windowBox.screenX),
        screenY: numberOrNull(windowBox.screenY)
      },
      document: {
        clientWidth: numberOrNull(documentBox.clientWidth),
        clientHeight: numberOrNull(documentBox.clientHeight)
      }
    };
  }

  function changedNumber(label, before, after, tolerance, changes) {
    const a = numberOrNull(before);
    const b = numberOrNull(after);
    if (a === null || b === null) return;
    if (Math.abs(a - b) > tolerance) {
      changes.push({ field: label, before: a, after: b });
    }
  }

  function changedValue(label, before, after, changes) {
    if (before === null || typeof before === "undefined" || after === null || typeof after === "undefined") return;
    if (before !== after) {
      changes.push({ field: label, before, after });
    }
  }

  function screenSnapshotChanges(before, after) {
    const changes = [];
    if (!before || !after) return changes;

    changedNumber("devicePixelRatio", before.devicePixelRatio, after.devicePixelRatio, 0.01, changes);
    changedNumber("visualViewport.scale", before.visualViewport?.scale, after.visualViewport?.scale, 0.01, changes);
    changedNumber("visualViewport.width", before.visualViewport?.width, after.visualViewport?.width, 1, changes);
    changedNumber("visualViewport.height", before.visualViewport?.height, after.visualViewport?.height, 1, changes);
    changedNumber("viewport.innerWidth", before.viewport?.innerWidth, after.viewport?.innerWidth, 1, changes);
    changedNumber("viewport.innerHeight", before.viewport?.innerHeight, after.viewport?.innerHeight, 1, changes);
    changedNumber("screen.width", before.screen?.width, after.screen?.width, 1, changes);
    changedNumber("screen.height", before.screen?.height, after.screen?.height, 1, changes);
    changedNumber("screen.availWidth", before.screen?.availWidth, after.screen?.availWidth, 1, changes);
    changedNumber("screen.availHeight", before.screen?.availHeight, after.screen?.availHeight, 1, changes);
    changedValue("screen.orientationType", before.screen?.orientationType, after.screen?.orientationType, changes);
    return changes;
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
      environment: {
        initialScreen: input.initialScreen || null,
        currentScreen: input.currentScreen || null,
        screenChanges: screenSnapshotChanges(input.initialScreen, input.currentScreen)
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

  const api = { buildViewportDiagnostics, screenSnapshot, screenSnapshotChanges };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotViewportDiagnostics = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
