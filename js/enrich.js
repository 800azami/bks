/**
 * OCR で拾えなかった項目を、ISBN・書誌データベース検索で補完する。
 * 写真に写っていない背表紙・奥付の情報は ISBN / タイトル断片から推測する。
 */
const BookEnrich = (() => {
  const PUBLISHER_KEYWORDS = [
    '岩波書店', '岩波現代文庫', '岩波文庫', '岩波新書',
    '講談社', '講談社文庫', '角川書店', '角川文庫', '新潮社', '新潮文庫',
    '集英社', '集英社文庫', '文藝春秋', '筑摩書房', 'ちくま文庫',
    '中央公論新社', '中公文庫', '小学館', '小学館文庫', '幻冬舎',
    '早川書房', 'ハヤカワ文庫', '光文社', '光文社古典新訳',
    '河出書房新社', 'ポプラ社', '朝日新聞出版', '産業経済新聞社',
  ];

  function normalizeDigits(text) {
    return text.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  }

  function extractIsbn(text) {
    const normalized = normalizeDigits(text).replace(/[^\dXx]/g, ' ');
    const candidates = normalized.match(/\b(?:97[89]\d{10}|\d{9}[\dXx])\b/g) || [];
    for (const raw of candidates) {
      const isbn = raw.replace(/[^0-9Xx]/g, '').toUpperCase();
      if (isbn.length === 13 && /^(978|979)\d{10}$/.test(isbn)) return isbn;
      if (isbn.length === 10 && /^\d{9}[\dX]$/.test(isbn)) return isbn;
    }
    return '';
  }

  function extractPublisherHint(text) {
    for (const name of PUBLISHER_KEYWORDS) {
      if (text.includes(name)) return name;
    }
    const m = text.match(/(?:発売元|発行者|出版社)\s*[:：]?\s*([^\n\r]{2,30})/);
    return m ? m[1].trim() : '';
  }

  function parseByStatement(statement) {
    if (!statement) return { author: '', translator: '' };
    const parts = statement.split(/[;；／/]/).map((s) => s.trim()).filter(Boolean);
    let author = '';
    let translator = '';
    for (const part of parts) {
      if (/訳/.test(part)) {
        translator = part.replace(/^訳者?\s*[:：]?\s*/, '').replace(/訳\s*[:：]?\s*/, '').trim();
      } else if (!author) {
        author = part.replace(/^著者?\s*[:：]?\s*/, '').replace(/著\s*[:：]?\s*/, '').trim();
      }
    }
    if (!author && parts.length === 1 && !/訳/.test(parts[0])) author = parts[0];
    return { author, translator };
  }

  function splitAuthors(authors) {
    if (!authors?.length) return { author: '', translator: '' };
    if (authors.length === 1) return { author: authors[0], translator: '' };
    const last = authors[authors.length - 1];
    if (/訳|訳者|translator/i.test(last) || authors.length === 2) {
      return { author: authors[0], translator: authors[1] };
    }
    return { author: authors.join(', '), translator: '' };
  }

  function fromOpenLibraryDoc(doc) {
    const parsed = parseByStatement(doc.by_statement || '');
    const author =
      doc.author_name?.[0] ||
      doc.authors?.[0]?.name ||
      parsed.author;
    const publisher = doc.publisher?.[0] || doc.publishers?.[0]?.name || '';
    return {
      title: doc.title || '',
      author,
      translator: parsed.translator,
      publisher,
      isbn: doc.isbn?.[0] || '',
    };
  }

  function fromGoogleVolume(item) {
    const info = item.volumeInfo || {};
    const { author, translator } = splitAuthors(info.authors);
    const isbn = info.industryIdentifiers?.find((id) => id.type === 'ISBN_13' || id.type === 'ISBN_10')?.identifier || '';
    return {
      title: info.title || '',
      author,
      translator,
      publisher: info.publisher || '',
      isbn,
    };
  }

  function isEmpty(value) {
    return !value || !String(value).trim();
  }

  function mergePreferExisting(existing, candidate) {
    return {
      title: isEmpty(existing.title) ? candidate.title : existing.title,
      author: isEmpty(existing.author) ? candidate.author : existing.author,
      translator: isEmpty(existing.translator) ? candidate.translator : existing.translator,
      publisher: isEmpty(existing.publisher) ? candidate.publisher : existing.publisher,
    };
  }

  function scoreMatch(candidate, hints) {
    let score = 0;
    const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');

    if (hints.title && candidate.title) {
      const t = norm(hints.title);
      const c = norm(candidate.title);
      if (c.includes(t) || t.includes(c)) score += 4;
    }
    if (hints.author && candidate.author) {
      const a = norm(hints.author);
      const c = norm(candidate.author);
      if (c.includes(a) || a.includes(c)) score += 3;
    }
    if (hints.publisher && candidate.publisher) {
      const p = norm(hints.publisher);
      const c = norm(candidate.publisher);
      if (c.includes(p) || p.includes(c)) score += 2;
    }
    if (hints.publisherHint && candidate.publisher) {
      if (norm(candidate.publisher).includes(norm(hints.publisherHint))) score += 2;
    }
    if (candidate.title) score += 1;
    return score;
  }

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function lookupByIsbn(isbn) {
    const results = [];

    try {
      const gb = await fetchJson(
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}&langRestrict=ja&maxResults=3`
      );
      if (gb.items?.[0]) results.push(fromGoogleVolume(gb.items[0]));
    } catch (e) {
      console.warn('Google Books ISBN', e);
    }

    try {
      const ol = await fetchJson(
        `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`
      );
      const key = `ISBN:${isbn}`;
      if (ol[key]) results.push(fromOpenLibraryDoc(ol[key]));
    } catch (e) {
      console.warn('Open Library ISBN', e);
    }

    return results[0] || null;
  }

  async function searchCatalog(hints) {
    const queries = [];
    if (hints.title && hints.author) {
      queries.push(`intitle:${hints.title} inauthor:${hints.author}`);
    }
    if (hints.title && hints.publisherHint) {
      queries.push(`intitle:${hints.title} ${hints.publisherHint}`);
    }
    if (hints.title) queries.push(`intitle:${hints.title}`);
    if (hints.author && hints.publisherHint) {
      queries.push(`inauthor:${hints.author} ${hints.publisherHint}`);
    }
    if (hints.author) queries.push(`inauthor:${hints.author}`);
    if (hints.publisherHint) queries.push(`inpublisher:${hints.publisherHint}`);

    let best = null;
    let bestScore = 0;

    for (const q of [...new Set(queries)].slice(0, 4)) {
      try {
        const gb = await fetchJson(
          `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=ja&maxResults=5`
        );
        for (const item of gb.items || []) {
          const candidate = fromGoogleVolume(item);
          const s = scoreMatch(candidate, hints);
          if (s > bestScore) {
            bestScore = s;
            best = candidate;
          }
        }
      } catch (e) {
        console.warn('Google Books search', e);
      }
    }

    if (bestScore >= 3) return best;

    if (hints.title) {
      try {
        const ol = await fetchJson(
          `https://openlibrary.org/search.json?title=${encodeURIComponent(hints.title)}&limit=5`
        );
        for (const doc of ol.docs || []) {
          const candidate = fromOpenLibraryDoc(doc);
          const s = scoreMatch(candidate, hints);
          if (s > bestScore) {
            bestScore = s;
            best = candidate;
          }
        }
      } catch (e) {
        console.warn('Open Library search', e);
      }
    }

    return bestScore >= 2 ? best : null;
  }

  function describeFilled(before, after) {
    const labels = [
      ['title', 'タイトル'],
      ['author', '著者'],
      ['translator', '訳者'],
      ['publisher', '出版社'],
    ];
    const filled = labels
      .filter(([key]) => isEmpty(before[key]) && !isEmpty(after[key]))
      .map(([, label]) => label);
    return filled;
  }

  async function enrich(parsed, ocrText) {
    const hints = {
      ...parsed,
      isbn: extractIsbn(ocrText),
      publisherHint: extractPublisherHint(ocrText) || parsed.publisher,
    };

    let candidate = null;
    const sources = [];

    if (hints.isbn) {
      candidate = await lookupByIsbn(hints.isbn);
      if (candidate) sources.push('ISBN');
    }

    const needMore =
      isEmpty(parsed.title) ||
      isEmpty(parsed.author) ||
      isEmpty(parsed.translator) ||
      isEmpty(parsed.publisher);

    if (needMore) {
      const searched = await searchCatalog({ ...parsed, ...hints });
      if (searched) {
        if (!candidate) candidate = searched;
        else {
          candidate = mergePreferExisting(candidate, searched);
        }
        if (!sources.includes('書誌検索')) sources.push('書誌検索');
      }
    }

    if (!candidate) {
      return {
        data: parsed,
        message: hints.isbn
          ? 'ISBNは見つかりましたが書誌情報を取得できませんでした。手入力を確認してください。'
          : '自動補完できる書誌情報が見つかりませんでした。タイトル・著者・ISBNのいずれかが写っていると精度が上がります。',
      };
    }

    const merged = mergePreferExisting(parsed, candidate);
    const filled = describeFilled(parsed, merged);
    const sourceText = sources.length ? sources.join('・') : '書誌データ';

    let message = `${sourceText}から情報を補完しました`;
    if (filled.length) message += `（${filled.join('、')}）`;
    else message += '（既存の入力を優先しました）';
    if (hints.publisherHint && !isEmpty(merged.publisher)) {
      message += '。装丁・出版社名も手がかりにしました';
    }

    return { data: merged, message };
  }

  return { enrich, extractIsbn, extractPublisherHint };
})();
