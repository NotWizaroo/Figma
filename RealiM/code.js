"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const applyRandomImagesToSelection = (imagesData) => __awaiter(void 0, void 0, void 0, function* () {
    if (!imagesData.length) {
        figma.notify('Добавьте изображения в окне плагина.');
        return;
    }
    const eligibleNodes = figma.currentPage.selection.filter((node) => 'fills' in node && !node.locked);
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
            const newFill = {
                type: 'IMAGE',
                scaleMode: 'FILL',
                imageHash: randomHash,
            };
            node.fills = [newFill];
        }
        figma.notify(`Готово! Обновлено слоев: ${eligibleNodes.length}`);
    }
    catch (err) {
        console.error(err);
        figma.notify('Ошибка при обработке изображений.');
    }
});
// Показываем UI
figma.showUI(__html__, { width: 320, height: 420 });
// При запуске пытаемся загрузить сохраненные картинки из локального хранилища Figma
figma.clientStorage.getAsync('realiM_cached_images').then(cached => {
    if (cached) {
        figma.ui.postMessage({ type: 'load-cache', images: cached });
    }
});
figma.ui.onmessage = (msg) => __awaiter(void 0, void 0, void 0, function* () {
    if (msg.type === 'apply-images') {
        applyRandomImagesToSelection(msg.images);
        return;
    }
    if (msg.type === 'save-images') {
        // Сохраняем картинки в локальное хранилище пользователя (внутри Figma)
        try {
            yield figma.clientStorage.setAsync('realiM_cached_images', msg.images);
            figma.notify('Пак картинок сохранен локально!');
        }
        catch (e) {
            figma.notify('Не удалось сохранить: слишком большой объем данных.');
        }
        return;
    }
    if (msg.type === 'cancel') {
        figma.closePlugin();
    }
});
