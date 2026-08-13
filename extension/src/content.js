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
