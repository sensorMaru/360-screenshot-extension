# 360 Screenshot Chrome Extension Design

Date: 2026-08-13

## Decision

Build the first MVP as a Chrome Extension based on the `extension` folder from
`tarushvkodes/scroll-shot`, then add two-axis DOM container capture.

Do not directly use an existing project as-is. No researched project currently
supports the exact combination we need: user-selected DOM scroll container,
horizontal and vertical automatic scrolling, visible-tab capture, and stitched
PNG export.

Do not start from a blank project either. `scroll-shot/extension` already has a
small Manifest V3 extension, DOM scroll target selection, visible-tab capture,
and download flow. Reusing that skeleton should reduce setup work while keeping
the core two-axis logic under our control.

## GitHub Research Summary

### Primary Starting Point

- Repository: https://github.com/tarushvkodes/scroll-shot
- License: MIT
- Last push observed: 2026-06-24
- Deployment: load the `extension` folder as an unpacked Chrome extension
- Reusable parts:
  - Manifest V3 Chrome extension structure
  - Popup with capture and pick actions
  - Content script for finding a DOM scroll target
  - `chrome.tabs.captureVisibleTab` bridge
  - PNG download flow
- Gaps:
  - Current extension captures mainly vertical scroll areas
  - Stitching is one-dimensional by `scrollTop`
  - Needs `scrollLeft`, two-axis grid planning, and two-dimensional canvas
    placement

### Reference Projects

- https://github.com/privatelinkio/longshot
  - Useful for Manifest V3 offscreen stitching, element selection, internal
    element capture, progress handling, and sticky element handling.
  - Not chosen as the base because the repository has no LICENSE file, although
    the README states MIT. Its implementation is also still mostly vertical.

- https://github.com/mrcoles/full-page-screen-capture-chrome-extension
  - Useful for the classic scroll-and-stitch approach and edge-size handling.
  - Not chosen as the base because it uses Manifest V2 and captures whole pages
    with `window.scrollTo`, not user-selected DOM containers.

- https://github.com/cleanor-app/full-page-screenshot-chrome-extension
  - Useful for a compact Manifest V3 implementation, conservative permissions,
    visible-tab capture retry, and download logic.
  - Not chosen as the base because selected-region capture only crops the
    current viewport and full-page capture is still vertical.

- https://github.com/Cavalier0410/ScrollSnip
  - Useful as future inspiration for two-dimensional traversal, actual-scroll
    stitching, and desktop-app capture.
  - Not chosen as the base because it is a Windows desktop tool, not a Chrome
    extension.

## MVP Scope

The MVP captures a user-selected DOM scroll container in two dimensions.

Supported:

- Chrome or Chromium-based browser
- Regular web pages where the target content is inside a DOM element with native
  `scrollLeft` and/or `scrollTop`
- Horizontal-only, vertical-only, and two-axis scrollable containers
- Scroll containers whose visible box is fully or mostly inside the current
  browser viewport
- PNG export to Downloads
- Manual target selection by clicking a scrollable pane

Not supported in MVP:

- Figma, whiteboards, maps, or canvas apps that pan by internal transforms
- Arbitrary macOS app windows
- OCR, annotation, PDF export, clipboard history, or image editor features
- Perfect handling for virtualized grids that replace DOM content while
  scrolling
- Capturing a scroll container whose own visible box extends substantially
  outside the browser viewport

## User Flow

1. User opens the target page.
2. User clicks the extension button.
3. User chooses `Pick area`.
4. User clicks the scrollable pane to capture.
5. User clicks `Capture`.
6. Extension hides its own overlay/status UI before each capture.
7. Extension automatically scrolls the selected container through a two-axis
   tile grid.
8. Extension captures each viewport with `chrome.tabs.captureVisibleTab`.
9. Extension crops the selected container region from each viewport screenshot.
10. Extension stitches tiles into one image using actual scroll positions.
11. Extension downloads the final PNG and restores the original scroll position.

## Architecture

### Popup

Keeps the UI minimal:

- `Pick area`
- `Capture`
- Status text for ready, picking, capturing, stitching, saved, and error states

The popup sends messages to the content script. It does not own capture state or
stitching logic.

### Background Service Worker

Responsibilities:

- Call `chrome.tabs.captureVisibleTab`
- Download the final data URL using `chrome.downloads.download`
- Keep browser-only APIs out of the content script

The MVP can stitch in the content script for simplicity. If large captures cause
memory or lifecycle issues, move stitching into an offscreen document later.

### Content Script

Responsibilities:

- Track pointer position and selected scroll target
- Resolve the selected target from a click to the nearest scrollable ancestor
- Read target geometry and scroll dimensions
- Build the two-axis capture plan
- Scroll the target to each tile position
- Request visible-tab captures from the background worker
- Crop each capture to the visible bounds of the selected target
- Stitch tiles to a final canvas
- Restore original scroll state

### Scroll Target Model

For the selected target, capture:

- `scrollWidth`
- `scrollHeight`
- `clientWidth`
- `clientHeight`
- `scrollLeft`
- `scrollTop`
- viewport-relative `getBoundingClientRect()`
- `devicePixelRatio`

The selected element is valid when at least one axis can scroll:

- `scrollWidth > clientWidth + SCROLL_TOLERANCE`
- or `scrollHeight > clientHeight + SCROLL_TOLERANCE`

Initial `SCROLL_TOLERANCE` is `2` CSS pixels.

## Two-Axis Capture Algorithm

### Grid Planning

Use the selected element's visible client size as the tile size. Add a small
overlap to reduce visual gaps.

Initial constants:

- `OVERLAP_X = 64`
- `OVERLAP_Y = 64`
- `CAPTURE_DELAY_MS = 550`
- `MAX_TILES = 400`
- `SCROLL_TOLERANCE = 2`

Compute step sizes:

- `stepX = max(80, clientWidth - OVERLAP_X)`
- `stepY = max(80, clientHeight - OVERLAP_Y)`

Generate positions:

- `xPositions`: start at `0`, advance by `stepX`, always include
  `scrollWidth - clientWidth`
- `yPositions`: start at `0`, advance by `stepY`, always include
  `scrollHeight - clientHeight`

Traverse rows in a snake pattern:

- even row: left to right
- odd row: right to left

Snake traversal reduces the amount of horizontal movement between adjacent
captures, but placement is still based on actual `scrollLeft` and `scrollTop`.

### Capture Per Tile

For each planned tile:

1. Set `target.scrollLeft` and `target.scrollTop`.
2. Wait for the browser to paint and lazy content to settle.
3. Read actual `target.scrollLeft` and `target.scrollTop`.
4. Skip the tile if that actual coordinate was already captured.
5. Read current target `getBoundingClientRect()`.
6. Request `captureVisibleTab`.
7. Crop the target's visible rectangle from the captured viewport image.
8. Draw the crop to:
   - `destX = actualScrollLeft * devicePixelRatio`
   - `destY = actualScrollTop * devicePixelRatio`

Using actual positions prevents edge tiles and clamped scroll values from being
placed incorrectly.

### Output Size

Create the output canvas at:

- `scrollWidth * devicePixelRatio`
- `scrollHeight * devicePixelRatio`

Before capture, validate against a conservative browser canvas limit. If the
image is too large, fail with a clear message instead of producing a broken PNG.

Initial safety limits:

- maximum dimension: `32767` pixels
- maximum area: `250_000_000` pixels

## Error Handling

Show a concise error when:

- No selected target exists
- Selected target is not scrollable
- Computed tile count exceeds `MAX_TILES`
- Canvas output is too large
- `captureVisibleTab` fails or is rate-limited beyond retries
- The target cannot move to new scroll positions

Always attempt to restore:

- original `scrollLeft`
- original `scrollTop`
- hidden extension UI
- temporary style changes

## Reliability Notes

- Respect `captureVisibleTab` rate limits by waiting at least 500 ms between
  captures and retrying quota failures.
- Force instant scrolling during capture by temporarily disabling smooth scroll
  behavior.
- Hide extension overlay/status elements before taking a screenshot.
- Do not hide page sticky elements in the first MVP unless they are part of the
  extension UI. Sticky page UI can be handled in a later pass.
- Read actual scroll positions after every scroll operation.

## Test Plan

Create a local fixture page with:

- A two-axis scrollable table
- Sticky row and column headers
- Distinct tile markers at regular grid intervals
- A nested scroll container inside a larger page

Manual verification:

- Load the extension unpacked in Chrome
- Open the fixture page
- Pick the two-axis container
- Capture and download PNG
- Confirm left/right and top/bottom edges are present
- Confirm row/column order is correct
- Confirm no blank rows or columns appear at tile boundaries
- Confirm the selected element's original scroll position is restored

Automated verification can be added after MVP:

- Unit-test grid planning
- Unit-test canvas placement math
- Playwright smoke test against the fixture page

## Implementation Plan Entry Point

After this spec is approved, start by importing or recreating the minimal
`scroll-shot/extension` structure, then implement two-axis capture behind the
existing `Pick area` and `Capture` flow.
