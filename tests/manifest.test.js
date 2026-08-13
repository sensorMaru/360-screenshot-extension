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
    "src/content.js"
  ]);
});
