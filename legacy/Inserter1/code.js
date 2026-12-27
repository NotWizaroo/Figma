figma.showUI(__html__, { width: 400, height: 300 });

figma.ui.onmessage = msg => {
  if (msg.type === 'create-elements') {
    const elements = JSON.parse(msg.jsonString);
    elements.forEach(element => {
      const rect = figma.createRectangle();
      rect.x = element.x;
      rect.y = element.y;
      rect.fills = [{type: 'SOLID', color: {r: element.color.r, g: element.color.g, b: element.color.b}}];
      figma.currentPage.appendChild(rect);
    });
    figma.notify('Elements created');
  }
};
