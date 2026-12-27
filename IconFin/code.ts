figma.showUI(__html__, {
  width: 400,
  height: 560,
  title: 'IconFin',
});

// ─── Types ────────────────────────────────────────────────────────────────────

interface IconInfo {
  id: string;
  name: string;
  width: number;
  height: number;
}

interface ItemInfo {
  id: string;        // == rowNodeId
  text: string;
  textNodeId: string;
  rowNodeId: string;
}

interface MatchEntry {
  rowNodeId: string;
  iconId: string;
  textNodeId: string;
}

// ─── Scan icons ───────────────────────────────────────────────────────────────

function scanPageIcons(): IconInfo[] {
  return figma.currentPage.children.map(node => ({
    id: node.id,
    name: node.name,
    width: Math.round(node.width),
    height: Math.round(node.height),
  }));
}

// ─── Extract text items from selection ────────────────────────────────────────

function extractItems(): ItemInfo[] {
  const selection = figma.currentPage.selection;
  if (selection.length === 0) return [];

  // Group text nodes by their direct parent (the "row" frame).
  // When multiple texts share a parent, keep the longest one as the item label.
  const rowMap = new Map<string, ItemInfo>();

  function traverse(node: SceneNode): void {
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

async function exportPreviews(
  ids: string[]
): Promise<Array<{ id: string; data: number[] | null }>> {
  const results: Array<{ id: string; data: number[] | null }> = [];

  for (const id of ids) {
    const node = await figma.getNodeByIdAsync(id);
    if (node && 'exportAsync' in node) {
      try {
        const bytes = await (node as ExportMixin).exportAsync({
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

async function applyMatches(matchList: MatchEntry[]): Promise<void> {
  for (const match of matchList) {
    const iconSource = await figma.getNodeByIdAsync(match.iconId);
    if (!iconSource) continue;

    const rowNode  = await figma.getNodeByIdAsync(match.rowNodeId);
    const textNode = await figma.getNodeByIdAsync(match.textNodeId) as TextNode | null;

    // Resolve the container frame/group for this item
    let container:
      | FrameNode
      | GroupNode
      | ComponentNode
      | InstanceNode
      | null = null;

    if (rowNode && 'children' in rowNode && rowNode.type !== 'PAGE') {
      container = rowNode as FrameNode | GroupNode | ComponentNode | InstanceNode;
    } else if (
      textNode?.parent &&
      'children' in textNode.parent &&
      textNode.parent.type !== 'PAGE'
    ) {
      container = textNode.parent as
        | FrameNode
        | GroupNode
        | ComponentNode
        | InstanceNode;
    }

    if (!container) continue;

    // Create icon instance or clone
    let newIcon: SceneNode | null = null;
    try {
      if (iconSource.type === 'COMPONENT') {
        newIcon = (iconSource as ComponentNode).createInstance();
      } else if (iconSource.type === 'COMPONENT_SET') {
        const set = iconSource as ComponentSetNode;
        const firstChild = set.children[0];
        if (firstChild && firstChild.type === 'COMPONENT') {
          newIcon = firstChild.createInstance();
        } else {
          newIcon = set.clone();
        }
      } else {
        newIcon = (iconSource as SceneNode).clone();
      }
    } catch (e) {
      console.error('[IconFin] Failed to copy icon:', e);
      continue;
    }

    if (!newIcon) continue;

    const containerChildren = (container as FrameNode).children;
    const isAutoLayout =
      'layoutMode' in container &&
      (container as FrameNode).layoutMode !== 'NONE';

    // Look for an existing icon placeholder: a small non-text child before the text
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
      // No placeholder — insert at the beginning
      container.insertChild(0, newIcon);
      if (!isAutoLayout && textNode) {
        newIcon.x = textNode.x - newIcon.width - 8;
        newIcon.y = textNode.y + (textNode.height - newIcon.height) / 2;
      }
    }
  }
}

// ─── Message handler ──────────────────────────────────────────────────────────

figma.ui.onmessage = async (msg: { type: string; [key: string]: unknown }) => {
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
        const ids = msg.ids as string[];
        const results = await exportPreviews(ids);
        figma.ui.postMessage({ type: 'previews', results });
        break;
      }

      case 'apply': {
        const matchList = msg.matches as MatchEntry[];
        await applyMatches(matchList);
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
