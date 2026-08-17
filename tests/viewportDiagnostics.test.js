const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildViewportDiagnostics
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
