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
