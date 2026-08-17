const test = require("node:test");
const assert = require("node:assert/strict");

const {
  cropImageData,
  imageDataToCanvas,
  fixedEdgeInsets,
  findBestPanOffset,
  findPanOffset,
  newContentRegion,
  uncoveredContentRegions
} = require("../extension/src/shared/imageAlign.js");

function makeImage(width, height, offsetX = 0, offsetY = 0) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const value = ((x + offsetX) * 17 + (y + offsetY) * 31) % 251;
      data[index] = value;
      data[index + 1] = (value * 3) % 251;
      data[index + 2] = (value * 7) % 251;
      data[index + 3] = 255;
    }
  }
  return { data, width, height };
}

test("findPanOffset detects a right pan smaller than one viewport", () => {
  const previous = makeImage(80, 40, 0, 0);
  const current = makeImage(80, 40, 30, 0);

  assert.deepEqual(findPanOffset(previous, current, {
    direction: "right",
    sampleStep: 4,
    minOverlapRatio: 0.2
  }), {
    deltaX: 30,
    deltaY: 0,
    overlap: 50,
    score: 0
  });
});

test("findPanOffset detects a down pan smaller than one viewport", () => {
  const previous = makeImage(64, 64, 0, 0);
  const current = makeImage(64, 64, 0, 22);

  assert.deepEqual(findPanOffset(previous, current, {
    direction: "down",
    sampleStep: 4,
    minOverlapRatio: 0.2
  }), {
    deltaX: 0,
    deltaY: 22,
    overlap: 42,
    score: 0
  });
});

test("findPanOffset returns negative offsets for left and up pans", () => {
  const previous = makeImage(80, 80, 30, 22);
  const current = makeImage(80, 80, 0, 22);
  const up = makeImage(80, 80, 30, 0);

  assert.equal(findPanOffset(previous, current, {
    direction: "left",
    sampleStep: 4,
    minOverlapRatio: 0.2
  }).deltaX, -30);
  assert.equal(findPanOffset(previous, up, {
    direction: "up",
    sampleStep: 4,
    minOverlapRatio: 0.2
  }).deltaY, -22);
});

test("findBestPanOffset chooses the strongest pan direction from image overlap", () => {
  const previous = makeImage(96, 72, 40, 30);
  const current = makeImage(96, 72, 40, 0);

  assert.deepEqual(findBestPanOffset(previous, current, {
    directions: ["right", "left", "down", "up"],
    sampleStep: 4,
    minOverlapRatio: 0.2
  }), {
    direction: "up",
    deltaX: 0,
    deltaY: -30,
    overlap: 42,
    score: 0
  });
});

test("cropImageData removes fixed edge bands before matching", () => {
  const previous = makeImage(80, 60, 0, 0);
  const current = makeImage(80, 60, 0, 18);

  for (let x = 0; x < 80; x += 1) {
    for (let y = 0; y < 12; y += 1) {
      const previousIndex = (y * previous.width + x) * 4;
      const currentIndex = (y * current.width + x) * 4;
      previous.data[previousIndex] = 240;
      previous.data[previousIndex + 1] = 240;
      previous.data[previousIndex + 2] = 240;
      current.data[currentIndex] = 240;
      current.data[currentIndex + 1] = 240;
      current.data[currentIndex + 2] = 240;
    }
  }

  const croppedPrevious = cropImageData(previous, { top: 12 });
  const croppedCurrent = cropImageData(current, { top: 12 });

  assert.equal(croppedPrevious.width, 80);
  assert.equal(croppedPrevious.height, 48);
  assert.equal(findPanOffset(croppedPrevious, croppedCurrent, {
    direction: "down",
    sampleStep: 4,
    minOverlapRatio: 0.2
  }).deltaY, 18);
});

test("imageDataToCanvas converts cropped image data into a drawable canvas-like target", () => {
  const source = makeImage(8, 6);
  const cropped = cropImageData(source, { left: 2, top: 1, right: 1, bottom: 2 });
  const calls = [];
  const canvas = imageDataToCanvas(cropped, {
    createCanvas: () => ({
      getContext: () => ({
        createImageData: (width, height) => ({
          data: new Uint8ClampedArray(width * height * 4),
          width,
          height
        }),
        putImageData: (imageData, x, y) => calls.push({ imageData, x, y })
      })
    })
  });

  assert.equal(canvas.width, 5);
  assert.equal(canvas.height, 3);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].imageData.width, 5);
  assert.equal(calls[0].imageData.height, 3);
  assert.equal(calls[0].imageData.data[0], cropped.data[0]);
});


test("newContentRegion keeps only newly exposed strips", () => {
  assert.deepEqual(newContentRegion({ width: 100, height: 80 }, { deltaX: 30, deltaY: 0 }), {
    sourceX: 70,
    sourceY: 0,
    sourceWidth: 30,
    sourceHeight: 80,
    destOffsetX: 70,
    destOffsetY: 0
  });

  assert.deepEqual(newContentRegion({ width: 100, height: 80 }, { deltaX: 0, deltaY: -24 }), {
    sourceX: 0,
    sourceY: 0,
    sourceWidth: 100,
    sourceHeight: 24,
    destOffsetX: 0,
    destOffsetY: 0
  });
});

test("newContentRegion can trim fixed bands from exposed strips", () => {
  assert.deepEqual(newContentRegion(
    { width: 100, height: 80 },
    { deltaX: 30, deltaY: 0 },
    { top: 10, bottom: 5 }
  ), {
    sourceX: 70,
    sourceY: 10,
    sourceWidth: 30,
    sourceHeight: 65,
    destOffsetX: 70,
    destOffsetY: 10
  });

  assert.deepEqual(newContentRegion(
    { width: 100, height: 80 },
    { deltaX: 0, deltaY: 24 },
    { left: 8, right: 6, bottom: 5 }
  ), {
    sourceX: 8,
    sourceY: 56,
    sourceWidth: 86,
    sourceHeight: 19,
    destOffsetX: 8,
    destOffsetY: 56
  });
});

test("fixedEdgeInsets detects repeated screen-position fixed bands", () => {
  const previous = makeImage(80, 60, 0, 0);
  const current = makeImage(80, 60, 23, 17);

  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 80; x += 1) {
      const previousIndex = (y * previous.width + x) * 4;
      const currentIndex = (y * current.width + x) * 4;
      previous.data[previousIndex] = 40 + y;
      previous.data[previousIndex + 1] = 80 + x;
      previous.data[previousIndex + 2] = 120;
      current.data[currentIndex] = previous.data[previousIndex];
      current.data[currentIndex + 1] = previous.data[previousIndex + 1];
      current.data[currentIndex + 2] = previous.data[previousIndex + 2];
    }
  }

  assert.deepEqual(fixedEdgeInsets(previous, current, {
    maxTop: 12,
    maxRight: 0,
    maxBottom: 0,
    maxLeft: 0,
    sampleStep: 4,
    threshold: 1
  }), {
    top: 7,
    right: 0,
    bottom: 0,
    left: 0
  });
});

test("uncoveredContentRegions returns only the area not covered by previous placements", () => {
  assert.deepEqual(uncoveredContentRegions(
    { width: 100, height: 80 },
    {
      x: 30,
      y: 20,
      trim: { top: 8, right: 4, bottom: 6, left: 2 },
      priorBounds: [
        { x: 0, y: 0, width: 100, height: 80 },
        { x: 70, y: 0, width: 100, height: 80 }
      ]
    }
  ), [
    {
      sourceX: 2,
      sourceY: 60,
      sourceWidth: 94,
      sourceHeight: 14,
      destOffsetX: 2,
      destOffsetY: 60
    }
  ]);
});
