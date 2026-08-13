# 360 Screenshot Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome Extension MVP that lets the user pick a native DOM scroll container and capture it as a two-axis stitched PNG.

**Architecture:** Use a no-build Manifest V3 extension so the first version can be loaded directly with `chrome://extensions`. Keep two-axis planning and geometry math in small shared modules that can be tested with Node's built-in test runner. Let the content script own DOM selection, target scrolling, tile cropping, and canvas stitching; let the background service worker own privileged `captureVisibleTab` and `downloads` calls.

**Tech Stack:** Chrome Extension Manifest V3, plain JavaScript, DOM APIs, Canvas 2D, Node.js built-in `node:test`, local HTML fixture.

## Global Constraints

- Base direction: recreate the minimal shape of `tarushvkodes/scroll-shot/extension`; do not vendor the whole repository.
- Deployment: load the `extension` folder as an unpacked Chrome extension.
- Supported target: regular web pages where the target content is inside a DOM element with native `scrollLeft` and/or `scrollTop`.
- Supported axes: horizontal-only, vertical-only, and two-axis scrollable containers.
- Output: PNG download to Downloads.
- MVP target selection: manual target selection by clicking a scrollable pane.
- Unsupported in MVP: Figma, whiteboards, maps, or canvas apps that pan by internal transforms.
- Unsupported in MVP: arbitrary macOS app windows.
- Unsupported in MVP: OCR, annotation, PDF export, clipboard history, or image editor features.
- Unsupported in MVP: perfect handling for virtualized grids that replace DOM content while scrolling.
- Unsupported in MVP: capturing a scroll container whose own visible box extends substantially outside the browser viewport.
- Initial constants: `OVERLAP_X = 64`, `OVERLAP_Y = 64`, `CAPTURE_DELAY_MS = 550`, `MAX_TILES = 400`, `SCROLL_TOLERANCE = 2`.
- Initial output limits: maximum dimension `32767` pixels, maximum area `250_000_000` pixels.
- Capture reliability: wait at least `500` ms between visible-tab captures and retry quota failures.
- Placement rule: draw tiles using actual `scrollLeft` and `scrollTop`, not requested positions.

---

## File Structure

- `package.json`
  - Defines `npm test` using Node's built-in test runner.
- `extension/manifest.json`
  - Manifest V3 config, permissions, content scripts, and popup.
- `extension/popup.html`
  - Minimal popup UI with `Pick area`, `Capture`, and status text.
- `extension/src/popup.css`
  - Popup styling.
- `extension/src/popup.js`
  - Sends `pick` and `capture` messages to the active tab.
- `extension/src/background.js`
  - Handles `captureVisible` and `download` messages.
- `extension/src/shared/capturePlan.js`
  - Pure functions for axis positions, snake traversal, tile budgets, and output sizing. Exports through both `module.exports` and `window.ScreenshotCapturePlan`.
- `extension/src/shared/geometry.js`
  - Pure functions for viewport crop rectangles and scaled canvas rectangles. Exports through both `module.exports` and `window.ScreenshotGeometry`.
- `extension/src/content.js`
  - Content script for pick mode, target validation, two-axis capture orchestration, canvas stitching, cleanup, and status overlay.
- `tests/capturePlan.test.js`
  - Node tests for grid planning, edge inclusion, snake traversal, and budget validation.
- `tests/geometry.test.js`
  - Node tests for crop and placement math.
- `fixtures/two-axis-scroll.html`
  - Manual verification page with a two-axis table-like grid.
- `README.md`
  - Install and manual test instructions.

---

### Task 1: Extension Skeleton

**Files:**
- Create: `package.json`
- Create: `extension/manifest.json`
- Create: `extension/popup.html`
- Create: `extension/src/popup.css`
- Create: `extension/src/popup.js`
- Create: `extension/src/background.js`
- Create: `extension/src/content.js`
- Create: `tests/manifest.test.js`

**Interfaces:**
- Consumes: none.
- Produces:
  - Popup messages: `{ type: "pick" }`, `{ type: "capture" }`
  - Background messages: `{ type: "captureVisible" }`, `{ type: "download", dataUrl: string, filename: string }`

- [ ] **Step 1: Write the failing manifest smoke test**

Create `tests/manifest.test.js`:

```javascript
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("manifest is Manifest V3 and wires the extension entry points", () => {
  const manifestPath = path.join(__dirname, "..", "extension", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.action.default_popup, "popup.html");
  assert.equal(manifest.background.service_worker, "src/background.js");
  assert.deepEqual(manifest.permissions.sort(), ["activeTab", "downloads", "scripting"].sort());
  assert.deepEqual(manifest.content_scripts[0].js, ["src/content.js"]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/manifest.test.js`

Expected: FAIL because `package.json` and `extension/manifest.json` do not exist yet.

- [ ] **Step 3: Create `package.json`**

Create `package.json`:

```json
{
  "name": "360-screenshot-extension",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "test": "node --test"
  }
}
```

- [ ] **Step 4: Create the Manifest V3 config**

Create `extension/manifest.json`:

```json
{
  "manifest_version": 3,
  "name": "360 Screenshot",
  "version": "0.1.0",
  "description": "Capture two-axis scrolling screenshots from selected DOM containers.",
  "permissions": ["activeTab", "downloads", "scripting"],
  "action": {
    "default_title": "360 Screenshot",
    "default_popup": "popup.html"
  },
  "background": {
    "service_worker": "src/background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["src/content.js"],
      "run_at": "document_idle"
    }
  ]
}
```

- [ ] **Step 5: Create the popup UI**

Create `extension/popup.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="src/popup.css">
    <title>360 Screenshot</title>
  </head>
  <body>
    <main class="popup">
      <div class="title">360 Screenshot</div>
      <button id="pick" type="button">Pick area</button>
      <button id="capture" type="button">Capture</button>
      <p id="state" aria-live="polite">Ready</p>
    </main>
    <script src="src/popup.js"></script>
  </body>
</html>
```

Create `extension/src/popup.css`:

```css
body {
  margin: 0;
  min-width: 220px;
  font: 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #17202a;
  background: #f8fafc;
}

.popup {
  display: grid;
  gap: 8px;
  padding: 12px;
}

.title {
  font-weight: 700;
}

button {
  border: 1px solid #c9d4e2;
  border-radius: 6px;
  background: #ffffff;
  color: #17202a;
  min-height: 34px;
  cursor: pointer;
}

button:disabled {
  opacity: 0.55;
  cursor: default;
}

#state {
  min-height: 18px;
  margin: 0;
  color: #52606d;
}
```

- [ ] **Step 6: Create popup message handling**

Create `extension/src/popup.js`:

```javascript
const captureButton = document.querySelector("#capture");
const pickButton = document.querySelector("#pick");
const state = document.querySelector("#state");

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToContent(type) {
  const tab = await activeTab();
  if (!tab?.id) {
    state.textContent = "No active tab";
    return;
  }

  state.textContent = type === "pick" ? "Pick mode" : "Capturing";
  captureButton.disabled = true;
  pickButton.disabled = true;

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type });
    if (response?.error) throw new Error(response.error);
    if (type === "capture") window.close();
    state.textContent = type === "pick" ? "Click a scroll area" : "Started";
  } catch (error) {
    state.textContent = "Reload page";
  } finally {
    captureButton.disabled = false;
    pickButton.disabled = false;
  }
}

captureButton.addEventListener("click", () => sendToContent("capture"));
pickButton.addEventListener("click", () => sendToContent("pick"));
```

- [ ] **Step 7: Create background APIs**

Create `extension/src/background.js`:

```javascript
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "captureVisible") {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" }, (dataUrl) => {
      sendResponse({ dataUrl, error: chrome.runtime.lastError?.message });
    });
    return true;
  }

  if (message.type === "download") {
    chrome.downloads.download({
      url: message.dataUrl,
      filename: message.filename,
      saveAs: false
    }, (downloadId) => {
      sendResponse({ downloadId, error: chrome.runtime.lastError?.message });
    });
    return true;
  }

  sendResponse({ error: `Unknown message type: ${message.type}` });
  return false;
});
```

- [ ] **Step 8: Create temporary content script stub**

Create `extension/src/content.js`:

```javascript
(() => {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "pick" || message.type === "capture") {
      sendResponse({ error: "Capture logic is not implemented yet" });
      return false;
    }

    sendResponse({ error: `Unknown message type: ${message.type}` });
    return false;
  });
})();
```

- [ ] **Step 9: Run test to verify it passes**

Run: `npm test -- tests/manifest.test.js`

Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add package.json extension tests/manifest.test.js
git commit -m "feat: add extension skeleton"
```

---

### Task 2: Capture Plan Module

**Files:**
- Create: `extension/src/shared/capturePlan.js`
- Create: `tests/capturePlan.test.js`
- Modify: `extension/manifest.json`
- Modify: `tests/manifest.test.js`

**Interfaces:**
- Consumes: none.
- Produces:
  - `DEFAULT_CAPTURE_CONSTANTS`
  - `buildAxisPositions(totalSize: number, viewportSize: number, overlap: number): number[]`
  - `buildCaptureGrid(input: CaptureGridInput): CaptureTile[]`
  - `validateCaptureBudget(input: CaptureBudgetInput): CaptureBudget`
  - `CaptureTile`: `{ x: number, y: number, row: number, column: number }`

- [ ] **Step 1: Write failing tests for axis positions, snake traversal, and limits**

Create `tests/capturePlan.test.js`:

```javascript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/capturePlan.test.js`

Expected: FAIL because `extension/src/shared/capturePlan.js` does not exist.

- [ ] **Step 3: Implement capture planning**

Create `extension/src/shared/capturePlan.js`:

```javascript
(function attachCapturePlan(root) {
  "use strict";

  const DEFAULT_CAPTURE_CONSTANTS = {
    OVERLAP_X: 64,
    OVERLAP_Y: 64,
    CAPTURE_DELAY_MS: 550,
    MAX_TILES: 400,
    SCROLL_TOLERANCE: 2,
    MAX_CANVAS_DIMENSION: 32767,
    MAX_CANVAS_AREA: 250_000_000
  };

  function integer(value, fallback = 0) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(0, Math.round(number));
  }

  function buildAxisPositions(totalSize, viewportSize, overlap) {
    const total = integer(totalSize);
    const viewport = integer(viewportSize);
    const safeOverlap = integer(overlap);

    if (viewport <= 0 || total <= viewport) return [0];

    const maxScroll = total - viewport;
    const step = Math.max(80, viewport - safeOverlap);
    const positions = [0];
    let next = step;

    while (next < maxScroll) {
      positions.push(next);
      next += step;
    }

    if (positions[positions.length - 1] !== maxScroll) {
      positions.push(maxScroll);
    }

    return positions;
  }

  function buildCaptureGrid(input) {
    const overlapX = input.overlapX ?? DEFAULT_CAPTURE_CONSTANTS.OVERLAP_X;
    const overlapY = input.overlapY ?? DEFAULT_CAPTURE_CONSTANTS.OVERLAP_Y;
    const maxTiles = input.maxTiles ?? DEFAULT_CAPTURE_CONSTANTS.MAX_TILES;
    const xPositions = buildAxisPositions(input.scrollWidth, input.clientWidth, overlapX);
    const yPositions = buildAxisPositions(input.scrollHeight, input.clientHeight, overlapY);
    const tileCount = xPositions.length * yPositions.length;

    if (tileCount > maxTiles) {
      throw new Error(`Tile count ${tileCount} exceeds maximum ${maxTiles}`);
    }

    const tiles = [];
    for (let row = 0; row < yPositions.length; row += 1) {
      const xs = row % 2 === 0 ? xPositions : [...xPositions].reverse();
      for (let column = 0; column < xs.length; column += 1) {
        tiles.push({ x: xs[column], y: yPositions[row], row, column });
      }
    }

    return {
      tiles,
      rows: yPositions.length,
      columns: xPositions.length,
      xPositions,
      yPositions
    };
  }

  function validateCaptureBudget(input) {
    const ratio = Number(input.devicePixelRatio || 1);
    const width = Math.round(integer(input.scrollWidth) * ratio);
    const height = Math.round(integer(input.scrollHeight) * ratio);
    const maxDimension = input.maxDimension ?? DEFAULT_CAPTURE_CONSTANTS.MAX_CANVAS_DIMENSION;
    const maxArea = input.maxArea ?? DEFAULT_CAPTURE_CONSTANTS.MAX_CANVAS_AREA;
    const area = width * height;

    if (width > maxDimension) {
      throw new Error(`Output width ${width} exceeds maximum ${maxDimension}`);
    }
    if (height > maxDimension) {
      throw new Error(`Output height ${height} exceeds maximum ${maxDimension}`);
    }
    if (area > maxArea) {
      throw new Error(`Output area ${area} exceeds maximum ${maxArea}`);
    }

    return { width, height, area };
  }

  const api = {
    DEFAULT_CAPTURE_CONSTANTS,
    buildAxisPositions,
    buildCaptureGrid,
    validateCaptureBudget
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotCapturePlan = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
```

- [ ] **Step 4: Wire capture plan into the manifest**

Modify the content script list in `extension/manifest.json`:

```json
"js": [
  "src/shared/capturePlan.js",
  "src/content.js"
]
```

Modify the assertion in `tests/manifest.test.js`:

```javascript
assert.deepEqual(manifest.content_scripts[0].js, [
  "src/shared/capturePlan.js",
  "src/content.js"
]);
```

- [ ] **Step 5: Run capture plan tests**

Run: `npm test -- tests/capturePlan.test.js`

Expected: PASS.

- [ ] **Step 6: Run all tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add extension/src/shared/capturePlan.js tests/capturePlan.test.js extension/manifest.json tests/manifest.test.js
git commit -m "feat: add two-axis capture planning"
```

---

### Task 3: Geometry Module

**Files:**
- Create: `extension/src/shared/geometry.js`
- Create: `tests/geometry.test.js`
- Modify: `extension/manifest.json`
- Modify: `tests/manifest.test.js`

**Interfaces:**
- Consumes: none.
- Produces:
  - `clampRectToViewport(rect, viewport): Rect`
  - `scaleRect(rect, devicePixelRatio): Rect`
  - `computeTileDraw(input): TileDraw`
  - `Rect`: `{ left: number, top: number, width: number, height: number }`
  - `TileDraw`: `{ source: Rect, destination: Rect }`

- [ ] **Step 1: Write failing geometry tests**

Create `tests/geometry.test.js`:

```javascript
const test = require("node:test");
const assert = require("node:assert/strict");

const {
  clampRectToViewport,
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/geometry.test.js`

Expected: FAIL because `extension/src/shared/geometry.js` does not exist.

- [ ] **Step 3: Implement geometry helpers**

Create `extension/src/shared/geometry.js`:

```javascript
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
    scaleRect,
    computeTileDraw
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotGeometry = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
```

- [ ] **Step 4: Wire geometry into the manifest**

Modify the content script list in `extension/manifest.json`:

```json
"js": [
  "src/shared/capturePlan.js",
  "src/shared/geometry.js",
  "src/content.js"
]
```

Modify the assertion in `tests/manifest.test.js`:

```javascript
assert.deepEqual(manifest.content_scripts[0].js, [
  "src/shared/capturePlan.js",
  "src/shared/geometry.js",
  "src/content.js"
]);
```

- [ ] **Step 5: Run geometry tests**

Run: `npm test -- tests/geometry.test.js`

Expected: PASS.

- [ ] **Step 6: Run all tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add extension/src/shared/geometry.js tests/geometry.test.js extension/manifest.json tests/manifest.test.js
git commit -m "feat: add capture geometry helpers"
```

---

### Task 4: DOM Target Selection

**Files:**
- Modify: `extension/src/content.js`
- Create: `fixtures/two-axis-scroll.html`
- Modify: `README.md`

**Interfaces:**
- Consumes:
  - Popup message `{ type: "pick" }`
  - `ScreenshotCapturePlan.DEFAULT_CAPTURE_CONSTANTS.SCROLL_TOLERANCE`
- Produces:
  - `STATE.pickedPath: string | null`
  - `findTarget(): Element | null`
  - `isScrollable(element): boolean`
  - User-visible status overlay text

- [ ] **Step 1: Replace content script stub with pick-mode implementation**

Modify `extension/src/content.js`:

```javascript
(() => {
  "use strict";

  const PLAN = window.ScreenshotCapturePlan;
  const CONSTANTS = PLAN.DEFAULT_CAPTURE_CONSTANTS;

  const STATE = {
    lastPointer: null,
    pickedPath: null,
    picking: false
  };

  function cssPath(element) {
    if (!element || element === document.documentElement) return "html";
    const parts = [];
    let node = element;
    while (node && node.nodeType === Node.ELEMENT_NODE && node !== document.documentElement) {
      let part = node.localName;
      if (node.id) {
        part += `#${CSS.escape(node.id)}`;
        parts.unshift(part);
        break;
      }
      const parent = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((child) => child.localName === node.localName);
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(" > ");
  }

  function resolvePath(path) {
    try {
      return path ? document.querySelector(path) : null;
    } catch {
      return null;
    }
  }

  function isScrollable(element) {
    if (!element || element === document.body || element === document.documentElement) return false;
    const style = getComputedStyle(element);
    const overflowX = style.overflowX;
    const overflowY = style.overflowY;
    const canX = ["auto", "scroll", "overlay"].includes(overflowX);
    const canY = ["auto", "scroll", "overlay"].includes(overflowY);
    const scrollsX = element.scrollWidth > element.clientWidth + CONSTANTS.SCROLL_TOLERANCE;
    const scrollsY = element.scrollHeight > element.clientHeight + CONSTANTS.SCROLL_TOLERANCE;
    return (canX && scrollsX) || (canY && scrollsY);
  }

  function findScrollableAncestor(element) {
    let node = element;
    while (node && node !== document.documentElement) {
      if (isScrollable(node)) return node;
      node = node.parentElement;
    }
    return null;
  }

  function findTarget() {
    const picked = resolvePath(STATE.pickedPath);
    if (isScrollable(picked)) return picked;

    if (STATE.lastPointer) {
      const underPointer = document.elementsFromPoint(STATE.lastPointer.x, STATE.lastPointer.y);
      for (const element of underPointer) {
        const scrollable = findScrollableAncestor(element);
        if (scrollable) return scrollable;
      }
    }

    return null;
  }

  function showStatus(text) {
    let status = document.getElementById("__screenshot_360_status");
    if (!status) {
      status = document.createElement("div");
      status.id = "__screenshot_360_status";
      Object.assign(status.style, {
        position: "fixed",
        top: "18px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "2147483647",
        padding: "10px 14px",
        borderRadius: "8px",
        background: "rgba(18, 24, 38, 0.94)",
        color: "white",
        font: "600 13px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
        pointerEvents: "none",
        boxShadow: "0 10px 30px rgba(0,0,0,.22)"
      });
      document.documentElement.appendChild(status);
    }
    status.textContent = text;
  }

  function hideStatus() {
    document.getElementById("__screenshot_360_status")?.remove();
  }

  function startPickMode() {
    STATE.picking = true;
    showStatus("Click a scrollable area");
  }

  document.addEventListener("mousemove", (event) => {
    STATE.lastPointer = { x: event.clientX, y: event.clientY };
  }, true);

  document.addEventListener("click", (event) => {
    if (!STATE.picking) return;
    event.preventDefault();
    event.stopPropagation();
    const scrollable = findScrollableAncestor(event.target);
    if (!scrollable) {
      showStatus("No scrollable area under click");
      setTimeout(hideStatus, 1600);
      return;
    }
    STATE.pickedPath = cssPath(scrollable);
    STATE.picking = false;
    showStatus("Area selected");
    setTimeout(hideStatus, 900);
  }, true);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "pick") {
      startPickMode();
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "capture") {
      const target = findTarget();
      if (!target) {
        sendResponse({ error: "Pick a scrollable area first" });
        return false;
      }
      showStatus("Capture logic is ready for wiring");
      setTimeout(hideStatus, 1200);
      sendResponse({ ok: true });
      return false;
    }

    sendResponse({ error: `Unknown message type: ${message.type}` });
    return false;
  });
})();
```

- [ ] **Step 2: Create the manual two-axis fixture**

Create `fixtures/two-axis-scroll.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Two-Axis Scroll Fixture</title>
    <style>
      body {
        margin: 0;
        font: 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #f6f8fb;
        color: #17202a;
      }

      main {
        padding: 24px;
      }

      h1 {
        margin: 0 0 16px;
        font-size: 20px;
      }

      .scrollbox {
        width: min(900px, calc(100vw - 48px));
        height: 560px;
        overflow: auto;
        border: 1px solid #9aa8ba;
        background: white;
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(24, 160px);
        width: max-content;
      }

      .cell {
        min-height: 88px;
        border-right: 1px solid #d6dde8;
        border-bottom: 1px solid #d6dde8;
        padding: 10px;
        box-sizing: border-box;
        background: linear-gradient(135deg, #ffffff, #eef6f2);
      }

      .cell:nth-child(6n) {
        background: linear-gradient(135deg, #fff7ed, #edf2ff);
      }

      .label {
        font-weight: 700;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Two-Axis Scroll Fixture</h1>
      <section id="fixture-scrollbox" class="scrollbox" aria-label="Two-axis scroll area">
        <div class="grid" id="fixture-grid"></div>
      </section>
    </main>
    <script>
      const grid = document.querySelector("#fixture-grid");
      for (let row = 1; row <= 40; row += 1) {
        for (let col = 1; col <= 24; col += 1) {
          const cell = document.createElement("div");
          cell.className = "cell";
          cell.innerHTML = `<div class="label">R${row} C${col}</div><div>marker ${row}-${col}</div>`;
          grid.appendChild(cell);
        }
      }
    </script>
  </body>
</html>
```

- [ ] **Step 3: Create README install instructions**

Create `README.md`:

```markdown
# 360 Screenshot

Chrome Extension MVP for two-axis screenshots of selected DOM scroll containers.

## Load Locally

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select the `extension` folder in this repository.

## Manual Fixture

Open `fixtures/two-axis-scroll.html` in Chrome after loading the extension.

1. Click the extension icon.
2. Click Pick area.
3. Click the fixture scroll box.
4. Click Capture.

The MVP supports DOM containers that scroll with native `scrollLeft` and
`scrollTop`.
```

- [ ] **Step 4: Run all automated tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 5: Manual pick-mode verification**

Run: `open fixtures/two-axis-scroll.html`

In Chrome:

1. Load `extension` as an unpacked extension.
2. Open the fixture file.
3. Click the extension icon.
4. Click `Pick area`.
5. Click inside the fixture scrollbox.

Expected: a status overlay says `Area selected`.

- [ ] **Step 6: Commit**

```bash
git add extension/src/content.js fixtures/two-axis-scroll.html README.md
git commit -m "feat: add DOM scroll target selection"
```

---

### Task 5: Two-Axis Capture And Stitching

**Files:**
- Modify: `extension/src/content.js`
- Modify: `extension/src/background.js`
- Modify: `README.md`

**Interfaces:**
- Consumes:
  - `ScreenshotCapturePlan.buildCaptureGrid(input)`
  - `ScreenshotCapturePlan.validateCaptureBudget(input)`
  - `ScreenshotGeometry.computeTileDraw(input)`
  - Background message `{ type: "captureVisible" }`
  - Background message `{ type: "download", dataUrl: string, filename: string }`
- Produces:
  - `captureTarget(target: Element): Promise<void>`
  - Downloaded file named `360-screenshot-YYYYMMDD-HHMMSS.png`

- [ ] **Step 1: Add quota retry to background capture**

Modify the `captureVisible` branch in `extension/src/background.js` so it calls `captureVisibleWithRetry`:

```javascript
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function captureVisibleWithRetry(windowId) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const result = await new Promise((resolve) => {
      chrome.tabs.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
        resolve({ dataUrl, error: chrome.runtime.lastError?.message });
      });
    });

    if (!result.error) return result;
    if (!/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota/i.test(result.error)) {
      return result;
    }
    await sleep(600);
  }

  return { error: "Visible-tab capture was rate-limited after retries" };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "captureVisible") {
    captureVisibleWithRetry(sender.tab.windowId).then(sendResponse);
    return true;
  }

  if (message.type === "download") {
    chrome.downloads.download({
      url: message.dataUrl,
      filename: message.filename,
      saveAs: false
    }, (downloadId) => {
      sendResponse({ downloadId, error: chrome.runtime.lastError?.message });
    });
    return true;
  }

  sendResponse({ error: `Unknown message type: ${message.type}` });
  return false;
});
```

- [ ] **Step 2: Add capture helpers to content script**

Add these functions inside `extension/src/content.js`, after `hideStatus`:

```javascript
const GEOMETRY = window.ScreenshotGeometry;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function timestamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function targetRectInViewport(target) {
  const rect = target.getBoundingClientRect();
  return {
    left: Math.max(0, rect.left),
    top: Math.max(0, rect.top),
    width: Math.min(window.innerWidth, rect.right) - Math.max(0, rect.left),
    height: Math.min(window.innerHeight, rect.bottom) - Math.max(0, rect.top)
  };
}

function dataUrlToImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Captured image could not be decoded"));
    image.src = dataUrl;
  });
}

async function captureVisible() {
  const response = await chrome.runtime.sendMessage({ type: "captureVisible" });
  if (response?.error) throw new Error(response.error);
  if (!response?.dataUrl) throw new Error("Visible-tab capture returned no data");
  return response.dataUrl;
}

async function downloadDataUrl(dataUrl) {
  const response = await chrome.runtime.sendMessage({
    type: "download",
    dataUrl,
    filename: `360-screenshot-${timestamp()}.png`
  });
  if (response?.error) throw new Error(response.error);
}
```

- [ ] **Step 3: Add capture orchestration to content script**

Add this function inside `extension/src/content.js`, after the helper functions from Step 2:

```javascript
async function captureTarget(target) {
  const original = {
    left: target.scrollLeft,
    top: target.scrollTop,
    scrollBehavior: target.style.scrollBehavior
  };

  const devicePixelRatio = window.devicePixelRatio || 1;
  const budget = PLAN.validateCaptureBudget({
    scrollWidth: target.scrollWidth,
    scrollHeight: target.scrollHeight,
    devicePixelRatio,
    maxDimension: CONSTANTS.MAX_CANVAS_DIMENSION,
    maxArea: CONSTANTS.MAX_CANVAS_AREA
  });

  const grid = PLAN.buildCaptureGrid({
    scrollWidth: target.scrollWidth,
    scrollHeight: target.scrollHeight,
    clientWidth: target.clientWidth,
    clientHeight: target.clientHeight,
    overlapX: CONSTANTS.OVERLAP_X,
    overlapY: CONSTANTS.OVERLAP_Y,
    maxTiles: CONSTANTS.MAX_TILES
  });

  const canvas = document.createElement("canvas");
  canvas.width = budget.width;
  canvas.height = budget.height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const captured = new Set();

  try {
    target.style.scrollBehavior = "auto";

    for (let index = 0; index < grid.tiles.length; index += 1) {
      const tile = grid.tiles[index];
      showStatus(`Capturing ${index + 1}/${grid.tiles.length}`);

      target.scrollLeft = tile.x;
      target.scrollTop = tile.y;
      await sleep(CONSTANTS.CAPTURE_DELAY_MS);

      const actualScrollLeft = Math.round(target.scrollLeft);
      const actualScrollTop = Math.round(target.scrollTop);
      const key = `${actualScrollLeft}:${actualScrollTop}`;
      if (captured.has(key)) continue;
      captured.add(key);

      hideStatus();
      await sleep(80);
      const image = await dataUrlToImage(await captureVisible());
      const targetRect = targetRectInViewport(target);
      const draw = GEOMETRY.computeTileDraw({
        targetRect,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        actualScrollLeft,
        actualScrollTop,
        devicePixelRatio
      });

      if (draw.source.width <= 0 || draw.source.height <= 0) {
        throw new Error("Selected area is outside the visible browser viewport");
      }

      ctx.drawImage(
        image,
        draw.source.left,
        draw.source.top,
        draw.source.width,
        draw.source.height,
        draw.destination.left,
        draw.destination.top,
        draw.destination.width,
        draw.destination.height
      );

      await sleep(520);
    }

    showStatus("Saving PNG");
    await downloadDataUrl(canvas.toDataURL("image/png"));
    showStatus("Saved to Downloads");
    await sleep(1400);
  } finally {
    target.scrollLeft = original.left;
    target.scrollTop = original.top;
    target.style.scrollBehavior = original.scrollBehavior;
    hideStatus();
  }
}
```

- [ ] **Step 4: Wire capture message to `captureTarget`**

Replace the `capture` branch in `extension/src/content.js` with:

```javascript
if (message.type === "capture") {
  const target = findTarget();
  if (!target) {
    sendResponse({ error: "Pick a scrollable area first" });
    return false;
  }

  captureTarget(target).catch((error) => {
    showStatus(`Capture error: ${error.message}`);
    setTimeout(hideStatus, 3000);
  });

  sendResponse({ ok: true });
  return false;
}
```

- [ ] **Step 5: Update README with expected MVP behavior**

Append to `README.md`:

```markdown
## MVP Behavior

The extension captures the selected DOM container by changing `scrollLeft` and
`scrollTop`, taking visible-tab screenshots, cropping the visible container
region, and drawing each tile into a PNG by actual scroll position.

The selected container should be visible inside the browser viewport while
capturing. Canvas-based infinite whiteboards and maps are outside the first MVP.
```

- [ ] **Step 6: Run all automated tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 7: Manual fixture verification**

Run: `open fixtures/two-axis-scroll.html`

In Chrome:

1. Reload the unpacked extension.
2. Open the fixture page.
3. Pick the fixture scrollbox.
4. Capture.
5. Open the downloaded PNG.

Expected:

- Top-left cell `R1 C1` is present.
- Bottom-right region includes row `R40` and column `C24`.
- The image is wider and taller than the visible scrollbox.
- No all-white tile-sized gaps appear.
- The fixture scrollbox returns to its original scroll position.

- [ ] **Step 8: Commit**

```bash
git add extension/src/content.js extension/src/background.js README.md
git commit -m "feat: capture two-axis DOM scroll containers"
```

---

### Task 6: Final Verification And Notes

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: completed extension from Tasks 1-5.
- Produces: final usage notes and verification record.

- [ ] **Step 1: Add limitations and troubleshooting to README**

Append to `README.md`:

```markdown
## Limitations

- Chrome internal pages such as `chrome://extensions` cannot be captured.
- The first MVP supports native DOM scrolling containers, not canvas pan/zoom
  apps.
- Very large captures stop before stitching when the output canvas exceeds
  browser limits.
- Virtualized grids may show repeated or missing content because the DOM changes
  while scrolling.

## Troubleshooting

- If Capture says to pick an area first, click Pick area and choose the actual
  scrollable pane, not a child cell.
- If the output is cropped, resize the browser so the selected scrollbox is
  fully visible before capturing.
- If capture is slow, that is expected. Chrome rate-limits visible-tab capture,
  so the extension waits between tiles.
```

- [ ] **Step 2: Run automated tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 3: Check repository status**

Run: `git status --short`

Expected: only `README.md` is modified.

- [ ] **Step 4: Commit README notes**

```bash
git add README.md
git commit -m "docs: document MVP usage and limits"
```

- [ ] **Step 5: Final manual release check**

In Chrome:

1. Open `chrome://extensions`.
2. Reload the unpacked `extension`.
3. Open `fixtures/two-axis-scroll.html`.
4. Pick the scrollbox.
5. Capture.
6. Confirm the downloaded image covers both axes.

Expected: extension completes capture, downloads a PNG, and restores scroll position.

---

## Self-Review

### Spec Coverage

- GitHub research and reuse strategy: covered by the design spec and this plan's base direction.
- Chrome Extension MVP: Tasks 1, 4, and 5.
- Manual DOM target selection: Task 4.
- Native DOM `scrollLeft` and `scrollTop`: Tasks 2 and 5.
- Two-axis grid planning: Task 2.
- Actual-position stitching: Tasks 3 and 5.
- PNG download: Tasks 1 and 5.
- Output size limits: Task 2 and Task 5.
- Capture rate-limit handling: Task 5.
- Fixture verification: Tasks 4, 5, and 6.

### Placeholder Scan

The plan contains no unresolved placeholders, open-ended implementation steps, or references to undefined functions.

### Type Consistency

- `buildCaptureGrid` returns `tiles`, `rows`, `columns`, `xPositions`, and `yPositions`; Task 5 consumes `grid.tiles`.
- `validateCaptureBudget` returns `width`, `height`, and `area`; Task 5 consumes `width` and `height`.
- `computeTileDraw` returns `{ source, destination }`; Task 5 consumes both rectangles with matching `left`, `top`, `width`, and `height` keys.
