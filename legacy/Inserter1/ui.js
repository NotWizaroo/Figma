document.getElementById('createBtn').onclick = () => {
    const jsonInput = document.getElementById('jsonInput').value;
    try {
        // Прямое обращение к .elements после парсинга JSON
        const elements = JSON.parse(jsonInput).elements;
        parent.postMessage({ pluginMessage: { type: 'create-elements', elements } }, '*');
    } catch (e) {
        console.error('Error parsing JSON', e);
    }
};
