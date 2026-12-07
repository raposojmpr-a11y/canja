(function () {
  'use strict';

  let library;
  function loadPDFLibrary() {
    if (!library) {
      // PDF.js 6.5.438 (legacy): API e WorkerMessageHandler num bundle IIFE, para funcionar com file:.
      library = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'vendor/pdfjs.min.js';
        script.onload = () => resolve(window.JRPDF);
        script.onerror = () => {
          library = null;
          script.remove();
          reject(new Error('Não foi possível carregar o leitor de PDF'));
        };
        document.head.appendChild(script);
      });
    }
    return library;
  }

  window.readPDFPages = async (data, progress, saveImage) => {
    const { getDocument } = await loadPDFLibrary();
    const task = getDocument({ data: new Uint8Array(data), useWasm: false, stopAtErrors: true });
    const bitmap = document.createElement('canvas');
    try {
      const pdf = await task.promise;
      const pages = [];
      let width = 50, height = 50;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const size = page.getViewport({ scale: 96 / 72 });
        if (!(size.width > 0 && size.height > 0)) throw new Error('O PDF tem uma página sem dimensões válidas');
        const scale = Math.min(1, 8000 / size.width, 8000 / size.height, Math.sqrt(16e6 / (size.width * size.height)));
        const viewport = page.getViewport({ scale: scale * 96 / 72 });
        bitmap.width = Math.max(1, Math.ceil(viewport.width));
        bitmap.height = Math.max(1, Math.ceil(viewport.height));
        progress(i, pdf.numPages);
        await page.render({ canvas: bitmap, viewport, background: '#ffffff' }).promise;
        pages.push({ width: bitmap.width, height: bitmap.height, src: saveImage(bitmap.toDataURL('image/png')) });
        width = Math.max(width, bitmap.width);
        height = Math.max(height, bitmap.height);
        page.cleanup();
      }
      return { width, height, pages };
    } finally {
      bitmap.width = bitmap.height = 1;
      await task.destroy();
    }
  };
})();
