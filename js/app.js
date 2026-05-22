(() => {
  const $ = (id) => document.getElementById(id);

  const views = {
    list: $('view-list'),
    add: $('view-add'),
    detail: $('view-detail'),
  };

  let sortMode = 'title';
  let books = [];
  let selectedId = null;
  let searchQuery = '';
  let editingId = null;
  let showTranslatorManual = false;

  function normalizeBook(book) {
    return {
      id: book.id,
      title: book.title || '',
      author: book.author || '',
      translator: book.translator || '',
      publisher: book.publisher || '',
      showTranslator:
        typeof book.showTranslator === 'boolean'
          ? book.showTranslator
          : undefined,
      titleReading: book.titleReading || '',
      titleRow: book.titleRow || '',
      createdAt: book.createdAt || '',
    };
  }

  async function ensureTitleRows(list) {
    const needsUpdate = list.filter((b) => !b.titleRow);
    if (needsUpdate.length === 0) return list;

    await Promise.all(
      needsUpdate.map(async (book) => {
        try {
          const meta = await ReadingService.resolveTitleMeta(book.title);
          book.titleReading = meta.titleReading;
          book.titleRow = meta.titleRow;
          await BookStorage.update(book);
        } catch (err) {
          console.warn('title reading', book.title, err);
          book.titleRow = book.titleRow || 'other';
        }
      })
    );

    return list.map(normalizeBook);
  }

  function showView(name) {
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
  }

  function compareJa(a, b) {
    return a.localeCompare(b, 'ja', { sensitivity: 'base' });
  }

  const SEARCH_GROUPS = [
    { key: 'title', label: 'タイトル', getValue: (b) => b.title, sortKey: (b) => b.title },
    { key: 'author', label: '著者', getValue: (b) => b.author, sortKey: (b) => b.author },
    { key: 'translator', label: '訳者', getValue: (b) => b.translator, sortKey: (b) => b.translator },
    { key: 'publisher', label: '出版社', getValue: (b) => b.publisher, sortKey: (b) => b.publisher },
  ];

  function fieldMatches(value, query) {
    const v = String(value || '').trim().toLowerCase();
    return v.length > 0 && v.includes(query);
  }

  function groupedSearchResults(query) {
    const q = query.trim().toLowerCase();
    const all = books.map(normalizeBook);

    return SEARCH_GROUPS.map((group) => {
      const hits = all
        .filter((book) => fieldMatches(group.getValue(book), q))
        .sort((a, b) => compareJa(group.sortKey(a), group.sortKey(b)));
      return { label: group.label, books: hits };
    }).filter((group) => group.books.length > 0);
  }

  function sortedBooksForMode(mode) {
    const list = books.map(normalizeBook);
    list.sort((a, b) => {
      if (mode === 'author') {
        return compareJa(a.author, b.author);
      }
      return compareJa(a.title, b.title);
    });
    return list;
  }

  function isSearchActive() {
    return searchQuery.trim().length > 0;
  }

  function updateSortSlideUI() {
    $('sort-bar').dataset.mode = sortMode;
    $('list-slide-track').dataset.mode = sortMode;
    document.querySelectorAll('.sort-btn').forEach((btn) => {
      const active = btn.dataset.sort === sortMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function formatListSubtitle(book) {
    const parts = [];
    if (book.author) parts.push(book.author);
    if (book.translator && AuthorUtils.resolveShowTranslator(book)) {
      parts.push(`訳: ${book.translator}`);
    }
    return parts.length > 0 ? parts.join(' / ') : '著者未設定';
  }

  function syncShowTranslatorCheckboxFromAuthor() {
    if (showTranslatorManual) return;
    $('check-show-translator').checked = AuthorUtils.defaultShowTranslatorForAuthor(
      $('input-author').value.trim()
    );
  }

  function updateTranslatorFieldVisibility() {
    const show = $('check-show-translator').checked;
    $('field-translator').hidden = !show;
  }

  function resetFormMode() {
    editingId = null;
    showTranslatorManual = false;
    $('form-title').textContent = '本を登録';
    $('btn-save').textContent = '保存';
    $('form-mode-hint').hidden = false;
    $('camera-section').hidden = false;
  }

  function openAddForm() {
    resetFormMode();
    $('input-title').value = '';
    $('input-author').value = '';
    $('input-translator').value = '';
    $('input-publisher').value = '';
    $('ocr-status').hidden = true;
    $('ocr-status').textContent = '';
    $('camera-input').value = '';
    $('gallery-input').value = '';
    $('check-show-translator').checked = false;
    syncShowTranslatorCheckboxFromAuthor();
    updateTranslatorFieldVisibility();
    showView('add');
  }

  function openEditForm(id) {
    const raw = books.find((b) => b.id === id);
    if (!raw) return;
    const book = normalizeBook(raw);

    editingId = id;
    showTranslatorManual = true;
    $('form-title').textContent = '本を編集';
    $('btn-save').textContent = '変更を保存';
    $('form-mode-hint').hidden = true;
    $('camera-section').hidden = true;
    $('ocr-status').hidden = true;

    $('input-title').value = book.title;
    $('input-author').value = book.author;
    $('input-translator').value = book.translator;
    $('input-publisher').value = book.publisher;
    $('check-show-translator').checked = AuthorUtils.resolveShowTranslator(book);
    updateTranslatorFieldVisibility();
    showView('add');
  }

  function bindListItemClicks(container) {
    container.querySelectorAll('.book-item').forEach((btn) => {
      btn.addEventListener('click', () => openDetail(btn.dataset.id));
    });
  }

  function buildListHtml(list) {
    return list
      .map(
        (book) => `
      <button type="button" class="book-item" data-id="${book.id}">
        <p class="book-title">${escapeHtml(book.title)}</p>
        <p class="book-author">${escapeHtml(formatListSubtitle(book))}</p>
      </button>
    `
      )
      .join('');
  }

  function buildAuthorGroupListHtml(list) {
    return list
      .map((book) => {
        const translator =
          book.translator && AuthorUtils.resolveShowTranslator(book)
            ? `訳: ${escapeHtml(book.translator)}`
            : '';
        return `
      <button type="button" class="book-item" data-id="${book.id}">
        <p class="book-title">${escapeHtml(book.title)}</p>
        <p class="book-author">${translator}</p>
      </button>
    `;
      })
      .join('');
  }

  function groupBooksByAuthor(list) {
    const byAuthor = new Map();

    for (const book of list) {
      const label = book.author.trim() || '著者未設定';
      if (!byAuthor.has(label)) byAuthor.set(label, []);
      byAuthor.get(label).push(book);
    }

    const groups = [];
    const seen = new Set();

    for (const book of list) {
      const label = book.author.trim() || '著者未設定';
      if (seen.has(label)) continue;
      seen.add(label);
      const booksInGroup = [...byAuthor.get(label)].sort((a, b) =>
        compareJa(a.title, b.title)
      );
      groups.push({ label, books: booksInGroup });
    }

    return groups;
  }

  function buildAuthorGroupedHtml(list) {
    const groups = groupBooksByAuthor(list);
    return groups
      .map(
        (group) => `
      <section class="list-group">
        <h2 class="list-group-title">${escapeHtml(group.label)}</h2>
        ${buildAuthorGroupListHtml(group.books)}
      </section>
    `
      )
      .join('');
  }

  function buildGojuonIndexHtml(activeRows) {
    const activeSet = new Set(activeRows);
    return Gojuon.ROWS.map((row) => {
      const hasBooks = activeSet.has(row.id);
      const disabled = hasBooks ? '' : ' disabled aria-disabled="true"';
      return `
        <button type="button" class="gojuon-tab" data-row="${row.id}"${disabled} aria-label="${row.label}行">
          <span class="gojuon-tab-short" aria-hidden="true">${row.label}</span>
          <span class="gojuon-tab-full">${escapeHtml(row.label)}</span>
        </button>
      `;
    }).join('');
  }

  async function buildTitleGroupedHtml(list) {
    const groups = await Gojuon.groupBooksByRow(list);
    const sectionsHtml = groups
      .map(
        (group) => `
      <section class="gojuon-section" id="gojuon-${group.id}" data-row="${group.id}">
        ${buildListHtml(group.books)}
      </section>
    `
      )
      .join('');

    const indexHtml = buildGojuonIndexHtml(groups.map((g) => g.id));

    return `
      <div class="title-panel-layout">
        <nav class="gojuon-index" aria-label="五十音索引">${indexHtml}</nav>
        <div class="title-panel-scroll">${sectionsHtml}</div>
      </div>
    `;
  }

  let gojuonObserver = null;

  function teardownGojuonObserver() {
    if (gojuonObserver) {
      gojuonObserver.disconnect();
      gojuonObserver = null;
    }
  }

  function setActiveGojuonRow(rowId, container) {
    const index = container.querySelector('.gojuon-index');
    if (!index) return;

    index.querySelectorAll('.gojuon-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.row === rowId);
    });

    container.querySelectorAll('.gojuon-section').forEach((section) => {
      section.classList.toggle('is-current', section.dataset.row === rowId);
    });
  }

  function setupGojuonIndex(container) {
    teardownGojuonObserver();

    const index = container.querySelector('.gojuon-index');
    const sections = container.querySelectorAll('.gojuon-section');
    if (!index || sections.length === 0) return;

    index.querySelectorAll('.gojuon-tab:not([disabled])').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = container.querySelector(`#gojuon-${tab.dataset.row}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveGojuonRow(tab.dataset.row, container);
        }
      });
    });

    if (sections[0]) setActiveGojuonRow(sections[0].dataset.row, container);

    gojuonObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) {
          setActiveGojuonRow(visible[0].target.dataset.row, container);
        }
      },
      { root: null, rootMargin: '-20% 0px -65% 0px', threshold: [0, 0.1, 0.5] }
    );

    sections.forEach((section) => gojuonObserver.observe(section));
  }

  async function renderListPanel(container, mode) {
    const list = sortedBooksForMode(mode);

    if (books.length === 0) {
      container.innerHTML = '<p class="empty-msg">本がまだありません<br>＋から追加してください</p>';
      teardownGojuonObserver();
      return;
    }

    if (mode === 'author') {
      teardownGojuonObserver();
      container.innerHTML = buildAuthorGroupedHtml(list);
      bindListItemClicks(container);
      return;
    }

    container.innerHTML =
      '<p class="empty-msg">読みを確認しています…<br>初回は少し時間がかかります</p>';
    try {
      const withRows = await ensureTitleRows(list);
      container.innerHTML = await buildTitleGroupedHtml(withRows);
      setupGojuonIndex(container);
      bindListItemClicks(container);
    } catch (err) {
      console.error(err);
      container.innerHTML =
        '<p class="empty-msg">読みの取得に失敗しました<br>接続を確認して再読み込みしてください</p>';
    }
  }

  function renderSearchResults() {
    const container = $('book-list-search');
    const query = searchQuery.trim();

    if (books.length === 0) {
      container.innerHTML = '<p class="empty-msg">本がまだありません<br>＋から追加してください</p>';
      bindListItemClicks(container);
      return;
    }

    const groups = groupedSearchResults(query);
    if (groups.length === 0) {
      container.innerHTML = '<p class="empty-msg">検索に一致する本がありません</p>';
      return;
    }

    container.innerHTML = groups
      .map(
        (group) => `
      <section class="search-group">
        <h2 class="search-group-title">${escapeHtml(group.label)}</h2>
        ${buildListHtml(group.books)}
      </section>
    `
      )
      .join('');

    bindListItemClicks(container);
  }

  async function renderList() {
    const searching = isSearchActive();

    $('sort-bar').hidden = searching;
    $('list-sort-view').hidden = searching;
    $('book-list-search').hidden = !searching;

    if (searching) {
      teardownGojuonObserver();
      renderSearchResults();
    } else {
      updateSortSlideUI();
      await Promise.all([
        renderListPanel($('book-list-title'), 'title'),
        renderListPanel($('book-list-author'), 'author'),
      ]);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadBooks() {
    books = (await BookStorage.getAll()).map(normalizeBook);
    await renderList();
  }

  function openDetail(id) {
    const book = normalizeBook(books.find((b) => b.id === id) || {});
    if (!book.id) return;
    selectedId = id;
    const showTranslator = AuthorUtils.resolveShowTranslator(book);
    $('detail-title').textContent = book.title || '—';
    $('detail-author').textContent = book.author || '—';
    $('detail-translator-group').hidden = !showTranslator;
    $('detail-translator').textContent = book.translator || '—';
    $('detail-publisher').textContent = book.publisher || '—';
    showView('detail');
  }

  function buildBookFromForm() {
    const title = $('input-title').value.trim();
    const author = $('input-author').value.trim();
    const showTranslator = $('check-show-translator').checked;

    return {
      title,
      author,
      showTranslator,
      translator: showTranslator ? $('input-translator').value.trim() : '',
      publisher: $('input-publisher').value.trim(),
    };
  }

  $('input-author').addEventListener('input', () => {
    syncShowTranslatorCheckboxFromAuthor();
    updateTranslatorFieldVisibility();
  });

  $('check-show-translator').addEventListener('change', () => {
    showTranslatorManual = true;
    updateTranslatorFieldVisibility();
  });

  $('search-input').addEventListener('input', (event) => {
    searchQuery = event.target.value;
    renderList();
  });

  document.querySelectorAll('.sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.sort === sortMode) return;
      sortMode = btn.dataset.sort;
      updateSortSlideUI();
    });
  });

  $('btn-add').addEventListener('click', openAddForm);

  $('btn-back').addEventListener('click', () => {
    if (editingId) {
      openDetail(editingId);
    } else {
      showView('list');
    }
  });

  $('btn-detail-back').addEventListener('click', () => showView('list'));

  $('btn-edit').addEventListener('click', () => {
    if (selectedId) openEditForm(selectedId);
  });

  async function bookWithTitleMeta(id, data, createdAt) {
    let titleReading = '';
    let titleRow = 'other';
    try {
      const meta = await ReadingService.resolveTitleMeta(data.title);
      titleReading = meta.titleReading;
      titleRow = meta.titleRow;
    } catch (err) {
      console.warn('resolveTitleMeta', err);
    }
    return { id, ...data, titleReading, titleRow, createdAt };
  }

  $('btn-save').addEventListener('click', async () => {
    const data = buildBookFromForm();
    if (!data.title) {
      alert('タイトルを入力してください');
      return;
    }

    $('btn-save').disabled = true;

    try {
      if (editingId) {
        const existing = books.find((b) => b.id === editingId);
        const book = await bookWithTitleMeta(
          editingId,
          data,
          existing?.createdAt || new Date().toISOString()
        );
        await BookStorage.update(book);
        selectedId = editingId;
        await loadBooks();
        openDetail(editingId);
      } else {
        const book = await bookWithTitleMeta(
          crypto.randomUUID(),
          data,
          new Date().toISOString()
        );
        await BookStorage.add(book);
        await loadBooks();
        showView('list');
      }
    } finally {
      $('btn-save').disabled = false;
    }
  });

  $('btn-delete').addEventListener('click', async () => {
    if (!selectedId) return;
    if (!confirm('この本を削除しますか？')) return;
    await BookStorage.remove(selectedId);
    selectedId = null;
    editingId = null;
    await loadBooks();
    showView('list');
  });

  async function processImageFile(file, inputEl) {
    const status = $('ocr-status');
    status.hidden = false;
    status.textContent = '文字を読み取り中… 0%';

    try {
      const text = await OcrService.recognize(file, (pct) => {
        status.textContent = `文字を読み取り中… ${pct}%`;
      });
      let parsed = BookParser.parse(text);
      status.textContent = '書誌情報を補完しています…';

      try {
        const { data, message } = await BookEnrich.enrich(parsed, text);
        parsed = data;
        status.textContent = message;
      } catch (enrichErr) {
        console.warn(enrichErr);
        status.textContent =
          '読み取りました。補完はオフラインのためスキップしました（要インターネット）。内容を確認してください。';
      }

      $('input-title').value = parsed.title || '';
      $('input-author').value = parsed.author || '';
      $('input-translator').value = parsed.translator || '';
      $('input-publisher').value = parsed.publisher || '';
      showTranslatorManual = false;
      syncShowTranslatorCheckboxFromAuthor();
      updateTranslatorFieldVisibility();
    } catch (err) {
      console.error(err);
      status.textContent = '読み取りに失敗しました。別の写真を選ぶか、手入力してください。';
    } finally {
      if (inputEl) inputEl.value = '';
    }
  }

  function bindImageInput(inputId) {
    $(inputId).addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      processImageFile(file, event.target);
    });
  }

  bindImageInput('camera-input');
  bindImageInput('gallery-input');

  loadBooks();
})();
