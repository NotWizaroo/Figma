"use strict";

figma.showUI(__html__, {
  width: 400,
  height: 560,
  title: 'IconFin',
});

// ─── Scan icons ───────────────────────────────────────────────────────────────

function scanPageIcons() {
  return figma.currentPage.children.map(node => ({
    id: node.id,
    name: node.name,
    width: Math.round(node.width),
    height: Math.round(node.height),
  }));
}

// ─── Extract text items from selection ────────────────────────────────────────

function extractItems() {
  const selection = figma.currentPage.selection;
  if (selection.length === 0) return [];

  const rowMap = new Map();

  function traverse(node) {
    if (node.type === 'TEXT') {
      const text = node.characters.trim();
      if (text.length < 2) return;

      const parent = node.parent;
      const rowId = parent && parent.type !== 'PAGE' ? parent.id : node.id;
      const existing = rowMap.get(rowId);

      if (!existing || text.length > existing.text.length) {
        rowMap.set(rowId, {
          id: rowId,
          text,
          textNodeId: node.id,
          rowNodeId: rowId,
        });
      }
    } else if ('children' in node) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }

  for (const node of selection) {
    traverse(node);
  }

  return Array.from(rowMap.values());
}

// ─── Export previews ──────────────────────────────────────────────────────────

async function exportPreviews(ids) {
  const results = [];

  for (const id of ids) {
    const node = await figma.getNodeByIdAsync(id);
    if (node && 'exportAsync' in node) {
      try {
        const bytes = await node.exportAsync({
          format: 'PNG',
          constraint: { type: 'WIDTH', value: 64 },
        });
        results.push({ id, data: Array.from(bytes) });
      } catch (_e) {
        results.push({ id, data: null });
      }
    } else {
      results.push({ id, data: null });
    }
  }

  return results;
}

// ─── Apply matches ────────────────────────────────────────────────────────────

async function applyMatches(matchList) {
  for (const match of matchList) {
    const iconSource = await figma.getNodeByIdAsync(match.iconId);
    if (!iconSource) continue;

    const rowNode  = await figma.getNodeByIdAsync(match.rowNodeId);
    const textNode = await figma.getNodeByIdAsync(match.textNodeId);

    let container = null;
    if (rowNode && 'children' in rowNode && rowNode.type !== 'PAGE') {
      container = rowNode;
    } else if (
      textNode &&
      textNode.parent &&
      'children' in textNode.parent &&
      textNode.parent.type !== 'PAGE'
    ) {
      container = textNode.parent;
    }

    if (!container) continue;

    let newIcon = null;
    try {
      if (iconSource.type === 'COMPONENT') {
        newIcon = iconSource.createInstance();
      } else if (iconSource.type === 'COMPONENT_SET') {
        const first = iconSource.children[0];
        if (first && first.type === 'COMPONENT') {
          newIcon = first.createInstance();
        } else {
          newIcon = iconSource.clone();
        }
      } else {
        newIcon = iconSource.clone();
      }
    } catch (e) {
      console.error('[IconFin] Failed to copy icon:', e);
      continue;
    }

    if (!newIcon) continue;

    const containerChildren = container.children;
    const isAutoLayout =
      'layoutMode' in container && container.layoutMode !== 'NONE';

    const slotIndex = containerChildren.findIndex(
      child =>
        child.type !== 'TEXT' &&
        child.id !== match.textNodeId &&
        child.width <= 64 &&
        child.height <= 64
    );

    if (slotIndex !== -1) {
      const slot = containerChildren[slotIndex];
      const slotX = slot.x;
      const slotY = slot.y;
      container.insertChild(slotIndex, newIcon);
      slot.remove();
      if (!isAutoLayout) {
        newIcon.x = slotX;
        newIcon.y = slotY;
      }
    } else {
      container.insertChild(0, newIcon);
      if (!isAutoLayout && textNode) {
        newIcon.x = textNode.x - newIcon.width - 8;
        newIcon.y = textNode.y + (textNode.height - newIcon.height) / 2;
      }
    }
  }
}

// ─── Message handler ──────────────────────────────────────────────────────────

figma.ui.onmessage = async (msg) => {
  try {
    switch (msg.type) {
      case 'ready': {
        const icons = scanPageIcons();
        const items = extractItems();
        figma.ui.postMessage({ type: 'init', icons, items });
        break;
      }

      case 'rescan': {
        const icons = scanPageIcons();
        figma.ui.postMessage({ type: 'icons-updated', icons });
        break;
      }

      case 'preview': {
        const results = await exportPreviews(msg.ids);
        figma.ui.postMessage({ type: 'previews', results });
        break;
      }

      case 'apply': {
        await applyMatches(msg.matches);
        figma.ui.postMessage({ type: 'applied' });
        break;
      }

      case 'close': {
        figma.closePlugin();
        break;
      }
    }
  } catch (e) {
    console.error('[IconFin]', e);
    figma.ui.postMessage({ type: 'error', message: String(e) });
  }
};

// ─── Selection change listener ────────────────────────────────────────────────

figma.on('selectionchange', () => {
  const items = extractItems();
  figma.ui.postMessage({ type: 'items-updated', items });
});
