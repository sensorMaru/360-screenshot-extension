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

## MVP Behavior

The extension captures the selected DOM container by changing `scrollLeft` and
`scrollTop`, taking visible-tab screenshots, cropping the visible container
region, and drawing each tile into a PNG by actual scroll position.

The selected container should be visible inside the browser viewport while
capturing. Canvas-based infinite whiteboards and maps are outside the first MVP.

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
- If the local `file://` fixture does not respond to Pick area, enable the
  extension's Allow access to file URLs permission so content scripts can run on
  `fixtures/two-axis-scroll.html`.
