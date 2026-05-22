/** 漢字タイトルの読みを調べて五十音行へ（kuromoji） */
const ReadingService = (() => {
  const DIC_PATH = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/';
  let tokenizerPromise = null;

  function katakanaToHiragana(str) {
    return String(str || '').replace(/[\u30a1-\u30f6]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0x60)
    );
  }

  function toHiraganaChar(char) {
    const code = char.charCodeAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) {
      return String.fromCharCode(code - 0x60);
    }
    return char;
  }

  function isLatinOrDigit(char) {
    return /[A-Za-z0-9Ａ-Ｚａ-ｚ０-９]/.test(char);
  }

  function isKana(char) {
    return /[\u3041-\u3096\u30a1-\u30f6]/.test(char);
  }

  function isKanji(char) {
    return /[\u3400-\u4DBF\u4E00-\u9FFF]/.test(char);
  }

  /** 英数字・記号で始まる → 他 */
  function startsAsOther(title) {
    const text = String(title || '').trim();
    if (!text) return true;

    const char = toHiraganaChar(text[0]);
    if (isLatinOrDigit(char)) return true;
    if (isKana(char) || isKanji(char)) return false;
    return true;
  }

  function initTokenizer() {
    if (tokenizerPromise) return tokenizerPromise;

    tokenizerPromise = new Promise((resolve, reject) => {
      if (typeof kuromoji === 'undefined') {
        reject(new Error('kuromoji が読み込まれていません'));
        return;
      }
      kuromoji.builder({ dicPath: DIC_PATH }).build((err, tokenizer) => {
        if (err) reject(err);
        else resolve(tokenizer);
      });
    });

    return tokenizerPromise;
  }

  async function toHiraganaReading(text) {
    const title = String(text || '').trim();
    if (!title) return '';

    if (startsAsOther(title)) return '';

    const first = toHiraganaChar(title[0]);
    if (isKana(first) && !isKanji(first)) {
      return title.replace(/[\u30a1-\u30f6]/g, (c) => toHiraganaChar(c));
    }

    const tokenizer = await initTokenizer();
    const tokens = tokenizer.tokenize(title);
    const reading = tokens
      .map((token) => {
        if (token.reading) return katakanaToHiragana(token.reading);
        if (isKana(token.surface)) {
          return token.surface.replace(/[\u30a1-\u30f6]/g, (c) => toHiraganaChar(c));
        }
        return '';
      })
      .join('');

    return reading || '';
  }

  async function resolveRowId(title, cachedReading) {
    const text = String(title || '').trim();
    if (!text) return 'other';
    if (startsAsOther(text)) return 'other';

    const first = toHiraganaChar(text[0]);
    if (isKana(first) && !isKanji(first)) {
      return Gojuon.rowIdFromHiraganaChar(first);
    }

    const reading = cachedReading || (await toHiraganaReading(text));
    const firstHira = [...reading].find((c) => /[\u3041-\u3096]/.test(c));
    if (!firstHira) return 'other';

    return Gojuon.rowIdFromHiraganaChar(firstHira);
  }

  async function resolveTitleMeta(title) {
    const reading = await toHiraganaReading(title);
    const row = await resolveRowId(title, reading);
    return { titleReading: reading, titleRow: row };
  }

  return {
    startsAsOther,
    toHiraganaReading,
    resolveRowId,
    resolveTitleMeta,
    initTokenizer,
  };
})();
