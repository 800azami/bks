/**
 * 著者が外国人かどうかの推定と、訳者表示の解決。
 */
const AuthorUtils = (() => {
  function isForeignAuthor(author) {
    const name = String(author || '').trim();
    if (!name) return false;

    if (/[A-Za-z]{2,}/.test(name)) return true;

    const katakana = (name.match(/[\u30A1-\u30FA\u30FD-\u30FFー・＝＝]/g) || []).length;
    const kanji = (name.match(/[\u4E00-\u9FFF]/g) || []).length;
    const hiragana = (name.match(/[\u3041-\u3096]/g) || []).length;

    if (kanji > 0 || hiragana > 0) return false;
    if (katakana >= 2) return true;

    return false;
  }

  /** 保存済みの手動設定を優先、なければ著者名から推定 */
  function resolveShowTranslator(book) {
    if (book && typeof book.showTranslator === 'boolean') {
      return book.showTranslator;
    }
    return isForeignAuthor(book?.author);
  }

  function defaultShowTranslatorForAuthor(author) {
    return isForeignAuthor(author);
  }

  return { isForeignAuthor, resolveShowTranslator, defaultShowTranslatorForAuthor };
})();
