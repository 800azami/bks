/** タイトル順の五十音（あかさたなはまやらわ）グループ */
const Gojuon = (() => {
  const ROWS = [
    { id: 'a', label: 'あ', chars: 'あいうえおぁぃぅぇぉ' },
    { id: 'ka', label: 'か', chars: 'かきくけこがぎぐげご' },
    { id: 'sa', label: 'さ', chars: 'さしすせそざじずぜぞ' },
    { id: 'ta', label: 'た', chars: 'たちつてとだぢづでど' },
    { id: 'na', label: 'な', chars: 'なにぬねの' },
    { id: 'ha', label: 'は', chars: 'はひふへほばびぶべぼぱぴぷぺぽ' },
    { id: 'ma', label: 'ま', chars: 'まみむめも' },
    { id: 'ya', label: 'や', chars: 'やゆよゃゅょ' },
    { id: 'ra', label: 'ら', chars: 'らりるれろ' },
    { id: 'wa', label: 'わ', chars: 'わをんゎ' },
    { id: 'other', label: '他', chars: '' },
  ];

  function rowIdFromHiraganaChar(char) {
    const hira = String(char || '')
      .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .charAt(0);

    if (!/[\u3041-\u3096]/.test(hira)) return 'other';

    for (const row of ROWS) {
      if (row.chars.includes(hira)) return row.id;
    }
    return 'other';
  }

  async function groupBooksByRow(books) {
    const buckets = new Map();
    for (const row of ROWS) buckets.set(row.id, []);

    await Promise.all(
      books.map(async (book) => {
        let rowId = book.titleRow;
        if (!rowId) {
          rowId = await ReadingService.resolveRowId(book.title, book.titleReading);
        }
        buckets.get(rowId).push(book);
      })
    );

    for (const [, list] of buckets) {
      list.sort((a, b) => a.title.localeCompare(b.title, 'ja', { sensitivity: 'base' }));
    }

    return ROWS.map((row) => ({
      ...row,
      books: buckets.get(row.id) || [],
    })).filter((row) => row.books.length > 0);
  }

  return { ROWS, rowIdFromHiraganaChar, groupBooksByRow };
})();
