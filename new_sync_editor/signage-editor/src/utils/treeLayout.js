// treeLayout.js

let _idCounter = 1;
export const newId = () => `panel-${_idCounter++}`;
export const makeLeaf = () => ({ type: "leaf", id: newId() });
export const makeSplit = (direction, children, ratios) => ({
  type: "split",
  direction,
  ratios: ratios || children.map(() => 1 / children.length),
  children,
});
export const makeInitialTree = () => makeLeaf();

export function flattenTree(node, x = 0, y = 0, w = 1, h = 1) {
  if (node.type === "leaf") return [{ id: node.id, x, y, w, h }];
  const { direction, ratios, children } = node;
  const rects = [];
  let cursor = 0;
  children.forEach((child, i) => {
    const ratio = ratios[i];
    if (direction === "horizontal") {
      const cw = w * ratio;
      rects.push(...flattenTree(child, x + cursor, y, cw, h));
      cursor += cw;
    } else {
      const ch = h * ratio;
      rects.push(...flattenTree(child, x, y + cursor, w, ch));
      cursor += ch;
    }
  });
  return rects;
}

export function countLeaves(node) {
  if (node.type === "leaf") return 1;
  return node.children.reduce((sum, c) => sum + countLeaves(c), 0);
}

export function cloneTree(node) {
  if (node.type === "leaf") return { ...node };
  return {
    ...node,
    ratios: [...node.ratios],
    children: node.children.map(cloneTree),
  };
}

export function findNode(root, id) {
  if (root.type === "leaf" && root.id === id)
    return { node: root, parent: null, index: -1 };
  if (root.type === "split") {
    for (let i = 0; i < root.children.length; i++) {
      const child = root.children[i];
      if (child.type === "leaf" && child.id === id)
        return { node: child, parent: root, index: i };
      if (child.type === "split") {
        const r = findNode(child, id);
        if (r) return r;
      }
    }
  }
  return null;
}

export function splitLeaf(root, id, direction) {
  const replace = (node) => {
    if (node.type === "leaf" && node.id === id)
      return makeSplit(direction, [makeLeaf(), makeLeaf()]);
    if (node.type === "split")
      return { ...node, children: node.children.map(replace) };
    return node;
  };
  return replace(cloneTree(root));
}

/**
 * FIXED: removeSplit now only collapses the direct parent split of the target leaf,
 * replacing just that split node with a new leaf — siblings in higher splits are preserved.
 */
export function removeSplit(root, leafId) {
  if (root.type === "leaf") return root;

  const replace = (node) => {
    if (node.type !== "split") return node;
    // If any direct child is the target leaf, collapse THIS split node to a single new leaf
    const hasTarget = node.children.some(
      (c) => c.type === "leaf" && c.id === leafId,
    );
    if (hasTarget) return makeLeaf();
    // Otherwise recurse
    return { ...node, children: node.children.map(replace) };
  };

  return replace(cloneTree(root));
}

export function updateRatios(root, splitNodeId, newRatios) {
  if (root.type === "leaf") return root;
  const update = (node) => {
    if (node.type === "split" && node.id === splitNodeId)
      return { ...node, ratios: newRatios };
    if (node.type === "split")
      return { ...node, children: node.children.map(update) };
    return node;
  };
  return update(cloneTree(root));
}

export function assignSplitIds(node) {
  if (node.type === "leaf") return node;
  return {
    ...node,
    id: node.id || newId(),
    children: node.children.map(assignSplitIds),
  };
}

export function getLeafIds(node) {
  if (node.type === "leaf") return [node.id];
  return node.children.flatMap(getLeafIds);
}

export function findParentSplit(root, leafId) {
  if (root.type === "leaf") return null;
  for (const child of root.children) {
    if (child.type === "leaf" && child.id === leafId) return root;
    if (child.type === "split") {
      const f = findParentSplit(child, leafId);
      if (f) return f;
    }
  }
  return null;
}
