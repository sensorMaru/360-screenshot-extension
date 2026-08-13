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
    state.textContent = error.message || "Reload page";
  } finally {
    captureButton.disabled = false;
    pickButton.disabled = false;
  }
}

captureButton.addEventListener("click", () => sendToContent("capture"));
pickButton.addEventListener("click", () => sendToContent("pick"));
