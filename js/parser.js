const BookParser = (() => {
  function parse(ocrText) {
    const lines = ocrText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    let title = '';
    let author = '';
    let translator = '';
    let publisher = '';

    for (const line of lines) {
      if (/ISBN|ISB[NＮ]|図書番号|定価/.test(line) && /\d/.test(line)) {
        continue;
      }
      if (/訳者|訳\s*[:：]/.test(line)) {
        translator = line
          .replace(/^訳者\s*[:：]?\s*/, '')
          .replace(/^訳\s*[:：]?\s*/, '')
          .trim();
      } else if (/著者|著\s*[:：]/.test(line) || (line.includes('著') && !line.includes('訳') && line.length < 40)) {
        author = line
          .replace(/^著者\s*[:：]?\s*/, '')
          .replace(/著\s*[:：]?\s*/, '')
          .trim();
      } else if (/出版社|発行|出版/.test(line)) {
        publisher = line;
      } else if (!title && line.length >= 2) {
        title = line;
      }
    }

    return { title, author, translator, publisher };
  }

  return { parse };
})();
