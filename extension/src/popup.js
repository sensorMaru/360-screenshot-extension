const startButton = document.querySelector("#freeform-start");
const contactButton = document.querySelector("#contact-me");
const state = document.querySelector("#state");
const CONTACT_EMAIL = "sensorMaru@163.com";

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: "ping" });
    if (response?.ok) return;
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        window.__screenshot360ContentLoaded = undefined;
        window.__screenshot360ActiveInstance = "";
        [
          "__screenshot_360_viewport_marker",
          "__screenshot_360_viewport_overlay",
          "__screenshot_360_viewport_overlay_legacy",
          "__screenshot_360_rect_picker",
          "__screenshot_360_status"
        ].forEach((id) => document.getElementById(id)?.remove());
      }
    });
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: [
      "src/shared/capturePlan.js",
      "src/shared/geometry.js",
      "src/shared/scrollTarget.js",
      "src/shared/viewportPlan.js",
      "src/shared/imageAlign.js",
      "src/shared/viewportDiagnostics.js",
      "src/content.js"
    ]
  });
}

async function startCustomTile() {
  const tab = await activeTab();
  if (!tab?.id) {
    state.textContent = "No active tab";
    return;
  }

  startButton.disabled = true;
  state.textContent = "Starting custom tile";

  try {
    await ensureContentScript(tab.id);
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "viewportCaptureStart",
      mode: "freeform"
    });
    if (response?.error) throw new Error(response.error);
    window.close();
  } catch (error) {
    state.textContent = error.message || "Reload page";
  } finally {
    startButton.disabled = false;
  }
}

async function contactMe() {
  contactButton.disabled = true;
  state.textContent = "Opening mail client";

  try {
    await chrome.tabs.create({ url: `mailto:${CONTACT_EMAIL}` });
    window.close();
  } catch (error) {
    state.textContent = error.message || "Unable to open mail client";
  } finally {
    contactButton.disabled = false;
  }
}

startButton.addEventListener("click", startCustomTile);
contactButton.addEventListener("click", contactMe);
