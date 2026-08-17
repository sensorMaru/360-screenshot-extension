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
  assert.deepEqual(manifest.content_scripts[0].js, [
    "src/shared/capturePlan.js",
    "src/shared/geometry.js",
    "src/shared/scrollTarget.js",
    "src/shared/viewportPlan.js",
    "src/shared/imageAlign.js",
    "src/shared/viewportDiagnostics.js",
    "src/content.js"
  ]);
});

test("popup injects the same content-script dependency order as manifest", () => {
  const manifestPath = path.join(__dirname, "..", "extension", "manifest.json");
  const popupPath = path.join(__dirname, "..", "extension", "src", "popup.js");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const popupSource = fs.readFileSync(popupPath, "utf8");

  const scriptOrder = manifest.content_scripts[0].js;
  let previousIndex = -1;
  for (const script of scriptOrder) {
    const index = popupSource.indexOf(`"${script}"`);
    assert.ok(index > previousIndex, `${script} should be injected in manifest order`);
    previousIndex = index;
  }
});
