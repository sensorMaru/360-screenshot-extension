const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildAxisPositions,
  buildCaptureGrid,
  validateCaptureBudget
} = require("../extension/src/shared/capturePlan.js");

test("buildAxisPositions includes start and clamped end", () => {
  assert.deepEqual(buildAxisPositions(1000, 400, 64), [0, 336, 600]);
});

test("buildAxisPositions returns a single zero for non-scrollable axis", () => {
  assert.deepEqual(buildAxisPositions(300, 400, 64), [0]);
});

test("buildAxisPositions never leaves gaps for viewports smaller than minimum step", () => {
  const positions = buildAxisPositions(120, 40, 8);

  assert.deepEqual(positions, [0, 32, 64, 80]);
  for (let index = 1; index < positions.length; index += 1) {
    assert.ok(
      positions[index] - positions[index - 1] <= 40,
      `gap between ${positions[index - 1]} and ${positions[index]} exceeds viewport`
    );
  }
});

test("buildAxisPositions clamps excessive overlap while keeping positive progress", () => {
  assert.deepEqual(buildAxisPositions(12, 5, 64), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test("buildCaptureGrid uses snake traversal and real end positions", () => {
  const grid = buildCaptureGrid({
    scrollWidth: 1000,
    scrollHeight: 900,
    clientWidth: 400,
    clientHeight: 300,
    overlapX: 64,
    overlapY: 64,
    maxTiles: 20
  });

  assert.deepEqual(grid.tiles.map((tile) => [tile.x, tile.y]), [
    [0, 0], [336, 0], [600, 0],
    [600, 236], [336, 236], [0, 236],
    [0, 472], [336, 472], [600, 472],
    [600, 600], [336, 600], [0, 600]
  ]);
  assert.equal(grid.columns, 3);
  assert.equal(grid.rows, 4);
});

test("buildCaptureGrid rejects captures above tile budget", () => {
  assert.throws(
    () => buildCaptureGrid({
      scrollWidth: 5000,
      scrollHeight: 5000,
      clientWidth: 300,
      clientHeight: 300,
      overlapX: 64,
      overlapY: 64,
      maxTiles: 10
    }),
    /Tile count 441 exceeds maximum 10/
  );
});

test("validateCaptureBudget rejects excessive output dimensions", () => {
  assert.throws(
    () => validateCaptureBudget({
      scrollWidth: 40000,
      scrollHeight: 200,
      devicePixelRatio: 1,
      maxDimension: 32767,
      maxArea: 250_000_000
    }),
    /Output width 40000 exceeds maximum 32767/
  );
});

test("validateCaptureBudget rejects excessive output area", () => {
  assert.throws(
    () => validateCaptureBudget({
      scrollWidth: 20000,
      scrollHeight: 20000,
      devicePixelRatio: 1,
      maxDimension: 32767,
      maxArea: 250_000_000
    }),
    /Output area 400000000 exceeds maximum 250000000/
  );
});
