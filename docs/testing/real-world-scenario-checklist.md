# Real-World Scenario Checklist

This checklist is for validating the 360 Screenshot MVP against real usage:
two-axis DOM scroll areas, large tables, dashboards, and edge cases that the
extension should handle gracefully.

## Test Setup

- Chrome with the unpacked `extension` folder loaded.
- Extension permission enabled for the target site. Enable Allow access to file
  URLs when testing local fixtures.
- Browser zoom tested at 100% first. Repeat key cases at 125% if the first pass
  is clean.
- Record OS, Chrome version, display scale / DPR, and page URL or page category.
- Keep the selected scroll container fully visible in the browser viewport unless
  the scenario explicitly tests rejection behavior.

## Status Values

- `Pass`: image exports and content is complete enough for practical use.
- `Fail`: capture stops, exports a broken image, misses major content, or does
  not restore scroll position.
- `Expected limitation`: behavior matches a known MVP limitation.
- `Blocked`: cannot test because of login, permissions, page availability, or
  environment setup.

## P0 Must Pass

| ID | Scenario | Steps | Expected Result |
| --- | --- | --- | --- |
| P0-01 | Local two-axis fixture baseline | Open `fixtures/two-axis-scroll.html`, pick the scroll box, capture. | PNG downloads, includes horizontal and vertical content, no major gaps. |
| P0-02 | Horizontal-only scroll table | Use a page with a wide native HTML table or grid, pick its scroll pane, capture. | Full width is stitched; left and right edges are both present. |
| P0-03 | Vertical-only scroll pane | Pick a native scroll pane that only scrolls vertically. | Full height is stitched without horizontal duplication. |
| P0-04 | Two-axis business table | Pick a real table/grid that scrolls both horizontally and vertically. | Rows and columns are captured across both axes. |
| P0-05 | Scroll restoration | Before capture, set the pane to a non-zero scroll position; capture. | After export, pane returns to the original scroll position. |
| P0-06 | Duplicate capture click | Start a capture and click Capture again while it is still running. | The second click is rejected or ignored; the first capture continues. |
| P0-07 | Browser viewport rejection | Move/resize so the selected pane is partially outside the visible tab, then capture. | Extension shows a clear error instead of exporting a cropped/broken image. |
| P0-08 | Large but reasonable capture | Test a pane that requires many tiles but is still practical, for example around 4-8 viewport widths by 4-8 viewport heights. | Capture completes and exports a usable PNG. |
| P0-09 | High-DPI display | Repeat P0-01 or P0-04 on a Retina/high-DPI display. | Image is not offset, blurry from wrong scaling, or cropped incorrectly. |
| P0-10 | Canvas cloud sheet manual mode | Open a canvas-rendered cloud spreadsheet, choose Manual canvas, set a small 2x2 grid, and follow the overlay by panning one viewport per step. | PNG downloads with four stitched viewport tiles in the expected order. |

## P1 Should Validate

| ID | Scenario | Steps | Expected Result |
| --- | --- | --- | --- |
| P1-01 | Nested scroll containers | Pick the intended inner scroll pane inside a larger page. | Only the selected pane is captured; page-level scrolling does not interfere. |
| P1-02 | Modal or drawer scroll area | Open a modal/drawer with an internal scrollable table and capture it. | Internal scroll content is stitched; overlay position does not break cropping. |
| P1-03 | Sticky header or sticky column | Capture a table with frozen headers or columns. | Result is understandable; sticky regions may repeat but should not destroy content. |
| P1-04 | Dashboard panel | Capture a dashboard widget containing a scrollable table or timeline. | The chosen panel exports without capturing unrelated page regions. |
| P1-05 | Browser zoom 125% | Repeat P0-01 and one real two-axis page at 125% zoom. | Tile positions and crop alignment remain correct. |
| P1-06 | Local file permission | Disable then enable file URL access and try the local fixture. | Failure mode is clear when disabled; fixture works when enabled. |
| P1-07 | Authenticated app page | Test an internal/admin/SaaS page after login. | Capture works without requiring page reload or special manual scrolling. |

## P2 Expected Limits

| ID | Scenario | Steps | Expected Result |
| --- | --- | --- | --- |
| P2-01 | Virtualized grid | Test a grid that recycles DOM rows/columns while scrolling. | Mark as expected limitation if rows/columns repeat or disappear. |
| P2-02 | Canvas whiteboard or map | Try selecting a canvas-based infinite canvas/map. | DOM capture is an expected limitation; try Manual canvas only if manual panning is acceptable. |
| P2-03 | Cross-origin iframe content | Try selecting content inside an embedded third-party iframe. | Mark as expected limitation if the extension cannot select or inspect it. |
| P2-04 | Extremely large output | Test a pane likely to exceed browser canvas limits. | Extension should stop with a clear error before producing a corrupt image. |
| P2-05 | CSS transformed container | Test a scroll pane scaled/rotated with CSS transforms. | Mark as limitation if crop alignment is wrong. |

## Evidence To Save

For every failure or expected limitation, save:

- Target page URL or a short description if private.
- Scenario ID.
- Chrome version and OS.
- Browser zoom and display scale / DPR.
- Exported PNG, if one was produced.
- Matching `*-diagnostics.json` file for Manual canvas runs, especially the
  detected deltaX/deltaY, fixedTrim, drawRegion, and drawRegions values.
- Screenshot of any extension error message.
- Notes on missing rows, duplicated columns, gaps, offsets, or scroll position
  not being restored.

## Result Log Template

| Date | Tester | OS / Chrome | DPR / Zoom | Scenario ID | Page Category | Status | Output File | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |  |  |

## Triage Rules

- `Critical`: capture cannot complete, exported image is corrupt, or page scroll
  position is not restored.
- `High`: major missing or duplicated content in normal DOM scroll containers.
- `Medium`: unclear error, poor progress feedback, slow capture beyond expected
  Chrome throttling.
- `Low`: docs, copy, minor UI polish, or rare edge cases already listed as MVP
  limitations.

## Recommended Test Order

1. Run all P0 cases.
2. Fix any Critical or High issue found in P0 before broadening the test set.
3. Run P1 cases on 2-3 real product pages.
4. Record P2 cases as known limitations unless they block the main use case.
5. Convert any repeatable failure into a local fixture or automated test.
