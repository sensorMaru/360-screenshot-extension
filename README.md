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
