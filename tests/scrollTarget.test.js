const test = require("node:test");
const assert = require("node:assert/strict");

const {
  findScrollableAncestor,
  findScrollableAtPoint,
  isScrollable
} = require("../extension/src/shared/scrollTarget.js");

const ownerDocument = {
  documentElement: { nodeType: 1 },
  body: { nodeType: 1 }
};

function elementStub(input = {}) {
  const element = {
    nodeType: 1,
    scrollWidth: input.scrollWidth ?? 100,
    scrollHeight: input.scrollHeight ?? 100,
    clientWidth: input.clientWidth ?? 100,
    clientHeight: input.clientHeight ?? 100,
    scrollLeft: input.scrollLeft ?? 0,
    scrollTop: input.scrollTop ?? 0,
    parentElement: input.parentElement ?? null,
    ownerDocument: input.ownerDocument ?? ownerDocument,
    getBoundingClientRect: input.getBoundingClientRect ?? (() => ({
      left: 0,
      top: 0,
      width: input.clientWidth ?? 100,
      height: input.clientHeight ?? 100
    }))
  };

  return element;
}

function style(overflowX, overflowY) {
  return { overflowX, overflowY };
}

test("isScrollable accepts native overflow scroll containers", () => {
  const element = elementStub({ scrollWidth: 500, clientWidth: 200 });

  assert.equal(isScrollable(element, {
    getStyle: () => style("auto", "hidden")
  }), true);
});

test("isScrollable accepts programmatically scrollable spreadsheet containers", () => {
  const element = elementStub({ scrollWidth: 500, clientWidth: 200 });

  assert.equal(isScrollable(element, {
    getStyle: () => style("hidden", "hidden")
  }), true);
});

test("findScrollableAncestor returns programmatic parent when clicked child is not scrollable", () => {
  const parent = elementStub({ scrollHeight: 500, clientHeight: 200 });
  const child = elementStub({ parentElement: parent });

  assert.equal(findScrollableAncestor(child, {
    getStyle: () => style("hidden", "hidden")
  }), parent);
});

test("findScrollableAtPoint finds smallest scrollable area behind overlay cells", () => {
  const large = elementStub({
    scrollWidth: 1000,
    clientWidth: 500,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 500, height: 500 })
  });
  const small = elementStub({
    scrollWidth: 800,
    clientWidth: 300,
    getBoundingClientRect: () => ({ left: 20, top: 20, width: 300, height: 200 })
  });
  const overlay = elementStub({
    getBoundingClientRect: () => ({ left: 30, top: 30, width: 20, height: 20 })
  });
  const document = {
    documentElement: elementStub(),
    body: elementStub(),
    elementsFromPoint: () => [overlay],
    querySelectorAll: () => [large, small, overlay]
  };

  large.ownerDocument = document;
  small.ownerDocument = document;
  overlay.ownerDocument = document;

  assert.equal(findScrollableAtPoint(document, 40, 40, {
    getStyle: () => style("hidden", "hidden")
  }), small);
});
