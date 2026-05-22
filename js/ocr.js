const OcrService = (() => {
  async function recognize(imageFile, onProgress) {
    const result = await Tesseract.recognize(imageFile, 'jpn', {
      logger(message) {
        if (message.status === 'recognizing text' && typeof onProgress === 'function') {
          onProgress(Math.round((message.progress || 0) * 100));
        }
      },
    });
    return result.data.text || '';
  }

  return { recognize };
})();
