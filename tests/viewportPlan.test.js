const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildViewportCapturePlan,
  commitPanToStickers,
  contentAnchoredScreenRect,
  dragPanOffset,
  canTrackFreeformPan,
  freeformMarkerStyle,
  freeformMiniMapModel,
  placeFreeformTiles,
  freeformCaptureDirection,
  freeformAdvanceFrame,
  keyboardCaptureMove,
  normalizeCaptureRect,
  inferCaptureDimensions,
  isPointInsideRect,
  isZoomShortcut,
  isZoomWheel,
  viewportPrimaryAction,
  viewportOverlayPositionStyle,
  viewportOverlayShouldHideForCapture,
  offsetRect,
  viewportMarkerForDirection,
  validateStepOffset,
  wheelPanOffset
} = require("../extension/src/shared/viewportPlan.js");

test("inferCaptureDimensions keeps the requested canvas area when within limits", () => {
  assert.deepEqual(inferCaptureDimensions({
    viewportWidth: 1200,
    viewportHeight: 800,
    columns: 3,
    rows: 2,
    devicePixelRatio: 1,
    maxDimension: 32767,
    maxArea: 250_000_000
  }), {
    width: 3600,
    height: 1600,
    area: 5_760_000
  });
});

test("inferCaptureDimensions rejects huge viewport capture outputs", () => {
  assert.throws(
    () => inferCaptureDimensions({
      viewportWidth: 5000,
      viewportHeight: 5000,
      columns: 4,
      rows: 4,
      devicePixelRatio: 2,
      maxDimension: 32767,
      maxArea: 250_000_000
    }),
    /Viewport capture width 40000 exceeds maximum 32767/
  );
});

test("buildViewportCapturePlan uses snake traversal for manual pan capture", () => {
  const plan = buildViewportCapturePlan({
    columns: 3,
    rows: 2
  });

  assert.deepEqual(plan.steps.map((step) => [step.column, step.row]), [
    [0, 0], [1, 0], [2, 0],
    [2, 1], [1, 1], [0, 1]
  ]);
  assert.equal(plan.totalSteps, 6);
});

test("validateStepOffset rejects tiny manual pans for the instructed direction", () => {
  assert.throws(() => validateStepOffset({
    direction: "down",
    offset: { deltaX: 0, deltaY: 165 },
    viewportWidth: 2560,
    viewportHeight: 1352
  }), /Pan farther down/);
});

test("validateStepOffset accepts substantial manual pans below a full screen", () => {
  assert.doesNotThrow(() => validateStepOffset({
    direction: "right",
    offset: { deltaX: 768, deltaY: 0 },
    viewportWidth: 2560,
    viewportHeight: 1352
  }));
});

test("viewportMarkerForDirection emphasizes the next manual pan edge", () => {
  assert.deepEqual(viewportMarkerForDirection({ direction: "right" }), {
    outline: true,
    emphasisEdge: "right"
  });
  assert.deepEqual(viewportMarkerForDirection({ direction: "down" }), {
    outline: true,
    emphasisEdge: "bottom"
  });
  assert.deepEqual(viewportMarkerForDirection({ direction: "origin" }), {
    outline: true,
    emphasisEdge: null
  });
});

test("zoom guards detect browser zoom shortcuts and pinch wheel gestures", () => {
  assert.equal(isZoomShortcut({ metaKey: true, key: "=" }), true);
  assert.equal(isZoomShortcut({ ctrlKey: true, key: "-" }), true);
  assert.equal(isZoomShortcut({ metaKey: true, key: "0" }), true);
  assert.equal(isZoomShortcut({ metaKey: false, ctrlKey: false, key: "=" }), false);
  assert.equal(isZoomWheel({ ctrlKey: true, deltaY: -120 }), true);
  assert.equal(isZoomWheel({ metaKey: true, deltaY: -120 }), true);
  assert.equal(isZoomWheel({ ctrlKey: false, deltaY: -120 }), false);
});

test("normalizeCaptureRect converts a drag into a clamped custom tile", () => {
  assert.deepEqual(normalizeCaptureRect({
    startX: 320,
    startY: 280,
    endX: 80,
    endY: 40
  }, {
    width: 300,
    height: 240
  }), {
    left: 80,
    top: 40,
    width: 220,
    height: 200
  });
});

test("isPointInsideRect detects pointer positions over the capture overlay", () => {
  const rect = { left: 100, top: 50, width: 320, height: 160 };

  assert.equal(isPointInsideRect({ x: 100, y: 50 }, rect), true);
  assert.equal(isPointInsideRect({ x: 419, y: 209 }, rect), true);
  assert.equal(isPointInsideRect({ x: 420, y: 120 }, rect), false);
  assert.equal(isPointInsideRect({ x: 240, y: 210 }, rect), false);
});

test("viewportOverlayPositionStyle anchors the capture controls to the bottom right", () => {
  assert.deepEqual(viewportOverlayPositionStyle({ inset: 18 }), {
    bottom: "18px",
    left: "auto",
    right: "18px",
    top: "auto",
    transform: "none"
  });
});

test("viewportOverlayPositionStyle avoids the active capture tile when possible", () => {
  assert.deepEqual(viewportOverlayPositionStyle({
    avoidRect: { left: 650, top: 560, width: 330, height: 220 },
    inset: 18,
    overlayHeight: 180,
    overlayWidth: 320,
    viewportHeight: 800,
    viewportWidth: 1000
  }), {
    bottom: "18px",
    left: "18px",
    right: "auto",
    top: "auto",
    transform: "none"
  });
});

test("viewportPrimaryAction matches the manual capture button state", () => {
  assert.equal(viewportPrimaryAction({
    freeform: true,
    screenshotsLength: 2,
    hasPending: true
  }), "capture");
  assert.equal(viewportPrimaryAction({
    freeform: true,
    screenshotsLength: 2,
    hasPending: false
  }), "save");
  assert.equal(viewportPrimaryAction({
    auto: true,
    screenshotsLength: 1
  }), "save");
});

test("viewportOverlayShouldHideForCapture keeps a non-overlapping freeform overlay visible", () => {
  assert.equal(viewportOverlayShouldHideForCapture({
    freeform: true,
    captureRect: { left: 100, top: 100, width: 220, height: 160 },
    overlayRect: { left: 660, top: 520, width: 320, height: 180 }
  }), false);
  assert.equal(viewportOverlayShouldHideForCapture({
    freeform: true,
    captureRect: { left: 700, top: 560, width: 200, height: 120 },
    overlayRect: { left: 660, top: 520, width: 320, height: 180 }
  }), true);
  assert.equal(viewportOverlayShouldHideForCapture({
    freeform: false,
    captureRect: { left: 0, top: 0, width: 1000, height: 800 },
    overlayRect: { left: 660, top: 520, width: 320, height: 180 }
  }), true);
});

test("keyboardCaptureMove moves by the custom tile dimensions", () => {
  const frame = { left: 20, top: 30, width: 120, height: 80 };
  const viewport = { width: 400, height: 300 };

  assert.deepEqual(keyboardCaptureMove({ key: "ArrowRight", frame, viewport }), {
    direction: "right",
    frame: { left: 140, top: 30, width: 120, height: 80 }
  });
  assert.deepEqual(keyboardCaptureMove({ key: "ArrowDown", frame, viewport }), {
    direction: "down",
    frame: { left: 20, top: 110, width: 120, height: 80 }
  });
});

test("keyboardCaptureMove allows virtual moves outside the visible viewport", () => {
  assert.deepEqual(keyboardCaptureMove({
    key: "ArrowRight",
    frame: { left: 300, top: 20, width: 120, height: 80 },
    viewport: { width: 400, height: 300 }
  }), {
    direction: "right",
    frame: { left: 420, top: 20, width: 120, height: 80 }
  });
});

test("freeformCaptureDirection requires an arrow direction after the first tile", () => {
  assert.equal(freeformCaptureDirection({ nextIndex: 0 }), "custom");
  assert.equal(freeformCaptureDirection({ nextIndex: 2, direction: "down" }), "down");
  assert.throws(() => freeformCaptureDirection({ nextIndex: 1 }), /Use an arrow key/);
});

test("freeformAdvanceFrame moves by the custom tile dimensions", () => {
  const frame = { left: 200, top: 100, width: 120, height: 80 };

  assert.deepEqual(freeformAdvanceFrame(frame, "right"), {
    left: 320,
    top: 100,
    width: 120,
    height: 80
  });
  assert.deepEqual(freeformAdvanceFrame(frame, "down"), {
    left: 200,
    top: 180,
    width: 120,
    height: 80
  });
});

test("canTrackFreeformPan keeps recording movement during pending capture retry", () => {
  assert.equal(canTrackFreeformPan({
    freeform: true,
    busy: true,
    screenshotsLength: 2
  }), true);
  assert.equal(canTrackFreeformPan({
    freeform: true,
    busy: false,
    screenshotsLength: 0
  }), false);
  assert.equal(canTrackFreeformPan({
    freeform: false,
    busy: true,
    screenshotsLength: 2
  }), false);
});

test("freeformMarkerStyle fills captured tiles with translucent green", () => {
  const captured = freeformMarkerStyle({ captured: true, latest: false });
  const latestCaptured = freeformMarkerStyle({ captured: true, latest: true });
  const pending = freeformMarkerStyle({ captured: false, latest: true });

  assert.match(captured.border, /rgba\(34, 197, 94/);
  assert.match(latestCaptured.border, /rgba\(34, 197, 94/);
  assert.match(captured.background, /rgba\(187, 247, 208/);
  assert.match(latestCaptured.background, /rgba\(187, 247, 208/);
  assert.equal(pending.background, "transparent");
});

test("freeformMiniMapModel builds a local coverage matrix around captured tiles", () => {
  const model = freeformMiniMapModel({
    tileWidth: 120,
    tileHeight: 80,
    currentFrame: { left: 120, top: 80, width: 120, height: 80 },
    canvasOffset: { x: -30, y: 10 },
    livePan: { x: -5, y: 15 },
    screenshots: [
      { captured: true, frameRect: { left: 0, top: 0, width: 120, height: 80 } },
      { captured: true, frameRect: { left: 120, top: 0, width: 120, height: 80 } },
      { captured: false, frameRect: { left: 120, top: 80, width: 120, height: 80 } }
    ]
  });

  assert.deepEqual(model.bounds, { minColumn: 0, maxColumn: 1, minRow: 0, maxRow: 1 });
  assert.deepEqual(model.current, { column: 1, row: 1 });
  assert.deepEqual(model.pan, { x: -35, y: 25 });
  assert.equal(model.cells.length, 4);
  assert.deepEqual(model.cells.find((cell) => cell.column === 0 && cell.row === 0), {
    column: 0,
    row: 0,
    state: "captured",
    index: 0,
    current: false
  });
  assert.deepEqual(model.cells.find((cell) => cell.column === 1 && cell.row === 1), {
    column: 1,
    row: 1,
    state: "pending",
    index: 2,
    current: true
  });
});

test("placeFreeformTiles scales CSS tile coordinates on high-DPI displays", () => {
  const placement = placeFreeformTiles({
    devicePixelRatio: 2,
    screenshots: [
      {
        captured: true,
        frameRect: { left: 10, top: 20, width: 100, height: 50 },
        width: 200,
        height: 100
      },
      {
        captured: true,
        frameRect: { left: 110, top: 20, width: 100, height: 50 },
        width: 200,
        height: 100
      }
    ]
  });

  assert.equal(placement.placements[0].x, 20);
  assert.equal(placement.placements[0].y, 40);
  assert.equal(placement.placements[1].x, 220);
  assert.equal(placement.placements[1].offset.deltaX, 200);
  assert.deepEqual(placement.bounds, {
    minX: 0,
    minY: 0,
    width: 420,
    height: 140
  });
});

test("contentAnchoredScreenRect keeps captured frames attached to panned content", () => {
  assert.deepEqual(contentAnchoredScreenRect({
    sourceRect: { left: 200, top: 100, width: 120, height: 80 },
    tileFrame: { left: 0, top: 0, width: 120, height: 80 },
    viewOrigin: { left: 120, top: 0 },
    panOffset: { x: -30, y: 5 }
  }), {
    left: 50,
    top: 105,
    width: 120,
    height: 80
  });
});

test("contentAnchoredScreenRect keeps the active captured frame on the source tile", () => {
  assert.deepEqual(contentAnchoredScreenRect({
    sourceRect: { left: 200, top: 100, width: 120, height: 80 },
    tileFrame: { left: 120, top: 80, width: 120, height: 80 },
    viewOrigin: { left: 120, top: 80 },
    panOffset: { x: 0, y: 0 }
  }), {
    left: 200,
    top: 100,
    width: 120,
    height: 80
  });
});

test("contentAnchoredScreenRect places a new keyboard tile without moving the existing origin", () => {
  assert.deepEqual(contentAnchoredScreenRect({
    sourceRect: { left: 200, top: 100, width: 120, height: 80 },
    tileFrame: { left: 0, top: 80, width: 120, height: 80 },
    viewOrigin: { left: 0, top: 0 },
    panOffset: { x: 0, y: 0 }
  }), {
    left: 200,
    top: 180,
    width: 120,
    height: 80
  });
});

test("contentAnchoredScreenRect places adjacent virtual tiles in screen space", () => {
  assert.deepEqual(contentAnchoredScreenRect({
    sourceRect: { left: 200, top: 100, width: 120, height: 80 },
    tileFrame: { left: 120, top: 0, width: 120, height: 80 },
    viewOrigin: { left: 0, top: 0 },
    panOffset: { x: -40, y: 30 }
  }), {
    left: 280,
    top: 130,
    width: 120,
    height: 80
  });
  assert.deepEqual(contentAnchoredScreenRect({
    sourceRect: { left: 200, top: 100, width: 120, height: 80 },
    tileFrame: { left: 120, top: 80, width: 120, height: 80 },
    viewOrigin: { left: 0, top: 0 },
    panOffset: { x: -40, y: 30 }
  }), {
    left: 280,
    top: 210,
    width: 120,
    height: 80
  });
});

test("dragPanOffset tracks content movement from pointer drag", () => {
  assert.deepEqual(dragPanOffset({
    origin: { x: -120, y: 30 },
    start: { x: 400, y: 200 },
    current: { x: 340, y: 260 }
  }), {
    x: -180,
    y: 90
  });
});

test("offsetRect moves a captured marker by the committed pan", () => {
  assert.deepEqual(offsetRect({
    left: 200,
    top: 100,
    width: 120,
    height: 80
  }, {
    x: -30,
    y: 5
  }), {
    left: 170,
    top: 105,
    width: 120,
    height: 80
  });
});

test("offsetRect keeps a newly captured marker at the source tile after pan commit", () => {
  assert.deepEqual(offsetRect({
    left: 200,
    top: 100,
    width: 120,
    height: 80
  }, {
    x: 0,
    y: 0
  }), {
    left: 200,
    top: 100,
    width: 120,
    height: 80
  });
});

test("commitPanToStickers moves existing red and blue stickers together", () => {
  const firstCanvas = { id: "canvas-1" };
  const secondCanvas = { id: "canvas-2" };
  const result = commitPanToStickers({
    screenshots: [
      {
        canvas: firstCanvas,
        markerRect: { left: 200, top: 100, width: 120, height: 80 }
      },
      {
        canvas: secondCanvas,
        markerRect: { left: 320, top: 100, width: 120, height: 80 }
      }
    ],
    sourceMarkerRect: { left: 200, top: 100, width: 120, height: 80 },
    panOffset: { x: -40, y: 30 }
  });

  assert.deepEqual(result.screenshots.map((screenshot) => screenshot.markerRect), [
    { left: 160, top: 130, width: 120, height: 80 },
    { left: 280, top: 130, width: 120, height: 80 }
  ]);
  assert.equal(result.screenshots[0].canvas, firstCanvas);
  assert.equal(result.screenshots[1].canvas, secondCanvas);
  assert.deepEqual(result.sourceMarkerRect, { left: 160, top: 130, width: 120, height: 80 });
  assert.deepEqual(result.livePan, { x: 0, y: 0 });
});

test("wheelPanOffset tracks content movement opposite wheel deltas", () => {
  assert.deepEqual(wheelPanOffset({
    current: { x: 0, y: 20 },
    deltaX: 30,
    deltaY: -10,
    deltaMode: 0
  }), {
    x: -30,
    y: 30
  });
});
