// --- Figma plugin: Auto Layout Padding → Apply Closest Variable ---
// Работает без интерфейса, просто заменяет значения и уведомляет, когда закончил

figma.showUI(`<p>Running…</p>`, { visible: false });

// Твоя шкала spacing — значения и имена переменных
const spacingMap = {
  4: "gutter*0.5",
  8: "gutter",
  12: "gutter*1.5",
  16: "gutter*2",
  20: "gutter*2.5",
  24: "gutter*3",
  28: "gutter*3.5",
  32: "gutter*4",
  40: "gutter*5",
  48: "gutter*6",
  56: "gutter*7",
  64: "gutter*8",
  72: "gutter*9",
  80: "gutter*10",
};

// найти ближайшее значение из шкалы
function getClosest(value) {
  const keys = Object.keys(spacingMap).map(Number);
  let closest = keys[0];
  let minDiff = Math.abs(value - closest);
  for (const k of keys) {
    const diff = Math.abs(value - k);
    if (diff < minDiff) {
      minDiff = diff;
      closest = k;
    }
  }
  return { closest, diff: minDiff };
}

// применить переменную к конкретному паддингу
async function applyPaddingVariable(node, side, value) {
  const { closest, diff } = getClosest(value);

  // если разница ≤ 2 — ищем переменную с таким значением
  if (diff <= 2) {
    const allVars = await figma.variables.getLocalVariablesAsync();
    const match = allVars.find(
      (v) =>
        v.name === spacingMap[closest] ||
        v.name.endsWith(spacingMap[closest])
    );

    if (match) {
      node.setBoundVariable(`padding${side}`, match);
      console.log(`Applied variable ${match.name} → ${side}`);
      return true;
    } else {
      // переменная не найдена — ставим число
      node[`padding${side}`] = closest;
      console.log(`Applied number ${closest}px → ${side}`);
      return true;
    }
  }

  return false;
}

// обработка одного фрейма
async function processFrame(node) {
  let changed = false;
  const sides = ["Top", "Right", "Bottom", "Left"];

  for (const side of sides) {
    const val = node[`padding${side}`];
    const result = await applyPaddingVariable(node, side, val);
    if (result) changed = true;
  }

  if (changed) console.log(`✅ ${node.name} paddings updated`);
}

// запуск
(async () => {
  const selection = figma.currentPage.selection;
  if (selection.length === 0) {
    figma.notify("⚠️ Выдели хотя бы один фрейм с Auto Layout");
    figma.closePlugin();
    return;
  }

  for (const node of selection) {
    if (node.type === "FRAME" && node.layoutMode !== "NONE") {
      await processFrame(node);
    }
  }

  figma.notify("✅ Done — paddings linked to closest variables");
  figma.closePlugin();
})();
