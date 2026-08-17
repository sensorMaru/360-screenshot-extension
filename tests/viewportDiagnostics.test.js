const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildViewportDiagnostics,
  screenSnapshot,
  screenSnapshotChanges
} = require("../extension/src/shared/viewportDiagnostics.js");

test("buildViewportDiagnostics records manual capture placement evidence", () => {
  const diagnostics = buildViewportDiagnostics({
    url: "https://example.test/sheet",
    title: "Cloud sheet",
    viewport: {
      width: 100,
      height: 80,
      devicePixelRatio: 2
    },
    plan: {
      columns: 2,
      rows: 2,
      totalSteps: 4,
      steps: [
        { index: 0, column: 0, row: 0 },
        { index: 1, column: 1, row: 0 }
      ]
    },
    placements: [
      {
        x: 0,
        y: 0,
        offset: { deltaX: 0, deltaY: 0, overlap: 0, score: 0 },
        region: null,
        fixedTrim: null
      },
      {
        x: 74,
        y: 0,
        offset: { deltaX: 74, deltaY: 0, overlap: 26, score: 2.5 },
        region: {
          sourceX: 74,
          sourceY: 12,
          sourceWidth: 26,
          sourceHeight: 64,
          destOffsetX: 74,
          destOffsetY: 12
        },
        regions: [{
          sourceX: 74,
          sourceY: 12,
          sourceWidth: 26,
          sourceHeight: 64,
          destOffsetX: 74,
          destOffsetY: 12
        }],
        fixedTrim: { top: 12, right: 0, bottom: 4, left: 0 }
      }
    ],
    bounds: {
      minX: 0,
      minY: 0,
      width: 174,
      height: 80
    },
    screenshots: [
      { width: 100, height: 80 },
      { width: 100, height: 80 }
    ],
    output: {
      width: 174,
      height: 80
    }
  });

  assert.equal(diagnostics.mode, "manual-canvas");
  assert.equal(diagnostics.url, "https://example.test/sheet");
  assert.equal(diagnostics.grid.columns, 2);
  assert.deepEqual(diagnostics.output, { width: 174, height: 80 });
  assert.deepEqual(diagnostics.steps[1], {
    index: 1,
    planColumn: 1,
    planRow: 0,
    screenshotWidth: 100,
    screenshotHeight: 80,
    placedX: 74,
    placedY: 0,
    detectedDeltaX: 74,
    detectedDeltaY: 0,
    overlap: 26,
    score: 2.5,
    fixedTrim: { top: 12, right: 0, bottom: 4, left: 0 },
    drawRegion: {
      sourceX: 74,
      sourceY: 12,
      sourceWidth: 26,
      sourceHeight: 64,
      destOffsetX: 74,
      destOffsetY: 12
    },
    drawRegions: [{
      sourceX: 74,
      sourceY: 12,
      sourceWidth: 26,
      sourceHeight: 64,
      destOffsetX: 74,
      destOffsetY: 12
    }]
  });
});

test("screenSnapshot records screen and viewport parameters", () => {
  const snapshot = screenSnapshot({
    capturedAt: "2026-08-17T08:00:00.000Z",
    devicePixelRatio: 2,
    visualViewport: { width: 735, height: 417.5, scale: 1, offsetLeft: 0, offsetTop: 0 },
    viewport: { innerWidth: 735, innerHeight: 418, outerWidth: 1470, outerHeight: 900 },
    screen: {
      width: 1470,
      height: 956,
      availWidth: 1470,
      availHeight: 919,
      colorDepth: 30,
      pixelDepth: 30,
      orientation: { type: "landscape-primary", angle: 0 }
    },
    window: { screenX: 0, screenY: 25 },
    document: { clientWidth: 735, clientHeight: 418 }
  });

  assert.equal(snapshot.devicePixelRatio, 2);
  assert.deepEqual(snapshot.viewport, {
    innerWidth: 735,
    innerHeight: 418,
    outerWidth: 1470,
    outerHeight: 900
  });
  assert.equal(snapshot.screen.width, 1470);
  assert.equal(snapshot.screen.orientationType, "landscape-primary");
  assert.equal(snapshot.window.screenY, 25);
});

test("screenSnapshotChanges reports capture-breaking display changes", () => {
  const initial = screenSnapshot({
    devicePixelRatio: 1,
    visualViewport: { width: 1200, height: 800, scale: 1 },
    viewport: { innerWidth: 1200, innerHeight: 800 },
    screen: { width: 1920, height: 1080, availWidth: 1920, availHeight: 1040 }
  });
  const current = screenSnapshot({
    devicePixelRatio: 2,
    visualViewport: { width: 1100, height: 800, scale: 1 },
    viewport: { innerWidth: 1100, innerHeight: 800 },
    screen: { width: 1470, height: 956, availWidth: 1470, availHeight: 919 }
  });

  assert.deepEqual(screenSnapshotChanges(initial, current).map((change) => change.field), [
    "devicePixelRatio",
    "visualViewport.width",
    "viewport.innerWidth",
    "screen.width",
    "screen.height",
    "screen.availWidth",
    "screen.availHeight"
  ]);
});
