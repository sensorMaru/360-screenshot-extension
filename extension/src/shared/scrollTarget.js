(function attachScrollTarget(root) {
  "use strict";

  function scrollMetrics(element, axis) {
    if (axis === "x") {
      return {
        scrollSize: "scrollWidth",
        clientSize: "clientWidth",
        scrollPosition: "scrollLeft",
        overflow: "overflowX"
      };
    }

    return {
      scrollSize: "scrollHeight",
      clientSize: "clientHeight",
      scrollPosition: "scrollTop",
      overflow: "overflowY"
    };
  }

  function overflowAllowsNativeScroll(value) {
    return ["auto", "scroll", "overlay"].includes(value);
  }

  function hasScrollableRange(element, axis, tolerance) {
    const metrics = scrollMetrics(element, axis);
    return element[metrics.scrollSize] > element[metrics.clientSize] + tolerance;
  }

  function canProgrammaticallyScroll(element, axis, tolerance) {
    if (!hasScrollableRange(element, axis, tolerance)) return false;

    const metrics = scrollMetrics(element, axis);
    const original = element[metrics.scrollPosition];
    element[metrics.scrollPosition] = original + 1;
    const changed = Math.abs(element[metrics.scrollPosition] - original) > 0;
    element[metrics.scrollPosition] = original;
    return changed;
  }

  function styleFor(element, options) {
    if (options.getStyle) return options.getStyle(element);
    const view = element.ownerDocument?.defaultView || root;
    return view.getComputedStyle?.(element) || {};
  }

  function isScrollable(element, options = {}) {
    if (!element || element.nodeType !== 1) return false;
    const documentElement = element.ownerDocument?.documentElement;
    const body = element.ownerDocument?.body;
    if (element === documentElement || element === body) return false;

    const tolerance = options.tolerance ?? 2;
    const style = styleFor(element, options);
    const scrollsX = hasScrollableRange(element, "x", tolerance);
    const scrollsY = hasScrollableRange(element, "y", tolerance);
    const nativeX = scrollsX && overflowAllowsNativeScroll(style.overflowX);
    const nativeY = scrollsY && overflowAllowsNativeScroll(style.overflowY);
    const programmaticX = scrollsX && canProgrammaticallyScroll(element, "x", tolerance);
    const programmaticY = scrollsY && canProgrammaticallyScroll(element, "y", tolerance);

    return nativeX || nativeY || programmaticX || programmaticY;
  }

  function findScrollableAncestor(element, options = {}) {
    let node = element;
    const documentElement = element?.ownerDocument?.documentElement;
    while (node && node !== documentElement) {
      if (isScrollable(node, options)) return node;
      node = node.parentElement;
    }
    return null;
  }

  function containsPoint(rect, x, y) {
    return rect.left <= x &&
      rect.top <= y &&
      rect.left + rect.width >= x &&
      rect.top + rect.height >= y;
  }

  function visibleArea(rect) {
    return Math.max(0, rect.width) * Math.max(0, rect.height);
  }

  function findScrollableAtPoint(document, x, y, options = {}) {
    const stack = document.elementsFromPoint?.(x, y) || [];
    for (const element of stack) {
      const ancestor = findScrollableAncestor(element, options);
      if (ancestor) return ancestor;
    }

    const candidates = [];
    const allElements = options.allElements || Array.from(document.querySelectorAll("*"));
    for (const element of allElements) {
      if (!isScrollable(element, options)) continue;

      const rect = element.getBoundingClientRect();
      if (!containsPoint(rect, x, y)) continue;

      const area = visibleArea(rect);
      if (area <= 0) continue;
      candidates.push({ element, area });
    }

    candidates.sort((a, b) => a.area - b.area);
    return candidates[0]?.element || null;
  }

  const api = {
    canProgrammaticallyScroll,
    findScrollableAncestor,
    findScrollableAtPoint,
    isScrollable
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ScreenshotScrollTarget = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
