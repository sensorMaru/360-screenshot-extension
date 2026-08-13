const test = require("node:test");
const assert = require("node:assert/strict");

const {
  clampRectToViewport,
  isRectFullyInsideViewport,
  scaleRect,
  computeTileDraw
} = require("../extension/src/shared/geometry.js");

test("clampRectToViewport keeps only visible bounds", () => {
  assert.deepEqual(
    clampRectToViewport(
      { left: -10, top: 20, width: 300, height: 200 },
      { width: 250, height: 180 }
    ),
    { left: 0, top: 20, width: 250, height: 160 }
  );
});

test("scaleRect converts css pixels to device pixels", () => {
  assert.deepEqual(
    scaleRect({ left: 10.2, top: 20.7, width: 100.2, height: 80.2 }, 2),
    { left: 20, top: 41, width: 200, height: 160 }
  );
});

test("isRectFullyInsideViewport accepts fully visible content viewport", () => {
  assert.equal(
    isRectFullyInsideViewport(
      { left: 10, top: 20, width: 300, height: 200 },
      { width: 800, height: 600 }
    ),
    true
  );
});

test("isRectFullyInsideViewport rejects content viewport clipped above or left", () => {
  assert.equal(
    isRectFullyInsideViewport(
      { left: -1, top: 20, width: 300, height: 200 },
      { width: 800, height: 600 }
    ),
    false
  );
  assert.equal(
    isRectFullyInsideViewport(
      { left: 10, top: -1, width: 300, height: 200 },
      { width: 800, height: 600 }
    ),
    false
  );
});

test("computeTileDraw maps a visible crop to actual scroll destination", () => {
  assert.deepEqual(
    computeTileDraw({
      targetRect: { left: 30, top: 40, width: 300, height: 200 },
      viewport: { width: 800, height: 600 },
      actualScrollLeft: 336,
      actualScrollTop: 236,
      devicePixelRatio: 2
    }),
    {
      source: { left: 60, top: 80, width: 600, height: 400 },
      destination: { left: 672, top: 472, width: 600, height: 400 }
    }
  );
});
