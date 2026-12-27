//throw new Error("This plugin template uses TypeScript. Follow the instructions in `README.md` to generate `code.js`.")
figma.showUI(__html__, { width: 240, height: 100 });

figma.ui.onmessage = msg => {
  if (msg.type === 'resize' && figma.currentPage.selection.length > 0) {
    const node = figma.currentPage.selection[0];
    if ("width" in node && "height" in node) {
      const aspectRatio = msg.aspectRatio.split(':');
      const width = node.width;
      const height = (width / aspectRatio[0]) * aspectRatio[1];
      node.resize(width, height);
    }
  }

  figma.closePlugin();
};
