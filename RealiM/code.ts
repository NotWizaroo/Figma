type ApplyImagesMessage = {
  type: 'apply-images';
  images: Array<{
    name: string;
    bytes: number[];
  }>;
};

type SaveImagesMessage = {
  type: 'save-images';
  images: Array<{
    name: string;
    bytes: number[];
  }>;
};

type CancelMessage = { type: 'cancel' };

type PluginMessage = ApplyImagesMessage | SaveImagesMessage | CancelMessage;

const applyRandomImagesToSelection = async (imagesData: ApplyImagesMessage['images']) => {
  if (!imagesData.length) {
    figma.notify('Добавьте изображения в окне плагина.');
    return;
  }

  const eligibleNodes = figma.currentPage.selection.filter(
    (node) => 'fills' in node && !node.locked
  ) as Array<GeometryMixin & SceneNode>;

  if (!eligibleNodes.length) {
    figma.notify('Выберите слои (фигуры, фреймы или слои внутри компонентов).');
    return;
  }

  try {
    const imageHashes = imagesData.map(img => {
      const figmaImage = figma.createImage(new Uint8Array(img.bytes));
      return figmaImage.hash;
    });

    for (const node of eligibleNodes) {
      const randomHash = imageHashes[Math.floor(Math.random() * imageHashes.length)];
      
      const newFill: Paint = {
        type: 'IMAGE',
        scaleMode: 'FILL',
        imageHash: randomHash,
      };

      node.fills = [newFill];
    }

    figma.notify(`Готово! Обновлено слоев: ${eligibleNodes.length}`);
  } catch (err) {
    console.error(err);
    figma.notify('Ошибка при обработке изображений.');
  }
};

// Показываем UI
figma.showUI(__html__, { width: 320, height: 420 });

// При запуске пытаемся загрузить сохраненные картинки из локального хранилища Figma
figma.clientStorage.getAsync('realiM_cached_images').then(cached => {
  if (cached) {
    figma.ui.postMessage({ type: 'load-cache', images: cached });
  }
});

figma.ui.onmessage = async (msg: PluginMessage) => {
  if (msg.type === 'apply-images') {
    applyRandomImagesToSelection(msg.images);
    return;
  }

  if (msg.type === 'save-images') {
    // Сохраняем картинки в локальное хранилище пользователя (внутри Figma)
    try {
      await figma.clientStorage.setAsync('realiM_cached_images', msg.images);
      figma.notify('Пак картинок сохранен локально!');
    } catch (e) {
      figma.notify('Не удалось сохранить: слишком большой объем данных.');
    }
    return;
  }

  if (msg.type === 'cancel') {
    figma.closePlugin();
  }
};
