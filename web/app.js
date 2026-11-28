// 1bitclaw.com/bible — static reader + search client.
//
// URLs (all real pages, pre-rendered by build_static.py, so links and reloads work):
//   /bible/                      home (ru)          /bible/en/            home (en)
//   /bible/<slug>/<c>/#v16-18    chapter (ru)       /bible/en/<slug>/<c>/ chapter (en)
//   /bible/?q=...&mode=text&scope=nt,PSA,TOB        search results (scope: all | ot nt dc | book codes, comma-separated)
// Navigation inside the app uses the History API; the browser Back button works.
(() => {
    'use strict';

    const CFG = window.BIBLE || {};
    const ROOT = '/bible/';
    const SEARCH_URL = CFG.searchUrl || 'https://api.1bitclaw.com/bible/search';
    const BUILD = CFG.build || 'dev';
    const PAGE = 20;
    const XREF_SHOWN = 5;
    const FONT_MIN = 8, FONT_MAX = 30;
    const COLS_AT = 13; // text at or below this size (px) flows into two columns; keep in sync with index.html

    // Search-scope tree: testament -> group -> book. Books a translation lacks are skipped per language.
    const TREE = [
        { id: 'ot', groups: [
            ['grpLaw', ['GEN', 'EXO', 'LEV', 'NUM', 'DEU']],
            ['grpHist', ['JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST']],
            ['grpWisdom', ['JOB', 'PSA', 'PRO', 'ECC', 'SNG']],
            ['grpProph', ['ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL']],
        ] },
        { id: 'nt', groups: [
            ['grpGospels', ['MAT', 'MRK', 'LUK', 'JHN']],
            ['grpActs', ['ACT']],
            ['grpEpistles', ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD']],
            ['grpRev', ['REV']],
        ] },
        { id: 'dc', groups: [
            ['grpDeutero', ['1ES', 'TOB', 'JDT', 'WIS', 'SIR', 'BAR', 'LJE', '1MA', '2MA', '3MA', '4ES', 'ESG', 'S3Y', 'SUS', 'BEL', 'MAN', 'PS2', '4MA']],
            ['grpPseud', ['ENO', 'JUB']],
            ['grpCathar', ['VIS', 'SSJ', 'RIT']],
            ['grpFathers', ['DID', 'BRN', '1CL', '2CL', 'HER', 'IRE']],
        ] },
    ];

    // ── i18n ────────────────────────────────────────────────────────────────
    const I18N = {
        ru: {
            site: 'Библия', siteFull: 'Библия — Синодальный перевод',
            placeholder: 'Поиск: «любовь к ближнему», «Ин 3:16», "хлеб наш насущный"',
            search: 'Найти', modeSem: 'По смыслу', modeText: 'Точный текст',
            scopeAll: 'Вся Библия', ot: 'Ветхий Завет', nt: 'Новый Завет', dc: 'Неканонические книги и апокрифы',
            scopeLabel: 'Где искать', scopeDone: 'Готово', scopeClear: 'Сбросить', scopeNone: 'Ничего не выбрано',
            scopeBooks: (n) => `${n} ${plural(n, 'книга', 'книги', 'книг')}`,
            grpLaw: 'Законоположительные', grpHist: 'Исторические', grpWisdom: 'Учительные', grpProph: 'Пророческие',
            grpGospels: 'Евангелия', grpActs: 'Деяния', grpEpistles: 'Послания', grpRev: 'Откровение',
            grpDeutero: 'Второканонические', grpPseud: 'Псевдоэпиграфы', grpCathar: 'Катарские и богомильские тексты', grpFathers: 'Ранние отцы Церкви',
            numDiffers: '— нумерация стихов в переводах различается —',
            zoomHint: 'Сведите пальцы — мельче, до двух колонок',
            searching: 'Поиск…', notFound: 'Ничего не найдено',
            found: (n, total, mode) => mode === 'text' ? `Найдено стихов: ${total}` : `Найдено по смыслу`,
            more: 'Показать ещё', relevance: 'совпадение',
            searchOffline: 'Поиск по тексту работает только онлайн. Без сети можно открыть место по ссылке, например «Ин 3:16».',
            searchError: 'Ошибка поиска. Попробуйте ещё раз.',
            chapter: 'Глава', psalm: 'Псалом', chaptersN: (n) => `${n} ${plural(n, 'глава', 'главы', 'глав')}`,
            prev: '← Предыдущая', next: 'Следующая →', back: 'Назад',
            seeAlso: 'См. также:', xrefMore: (n) => `ещё ${n}`, xrefLess: 'свернуть',
            copy: 'Копировать', share: 'Ссылка', bookmark: 'В закладки', unbookmark: 'Убрать закладку',
            copied: 'Скопировано', linkCopied: 'Ссылка скопирована', bookmarked: 'Добавлено в закладки', unbookmarked: 'Закладка удалена',
            continueReading: 'Продолжить чтение', bookmarks: 'Закладки', noBookmarks: 'Закладок пока нет — нажмите на стих и выберите «В закладки».',
            settings: 'Настройки', fontSize: 'Размер шрифта', readingMode: 'Режим чтения', crossRefs: 'Перекрёстные ссылки',
            parallel: 'Параллельно с английским (KJV)', theme: 'Тёмная тема',
            offline: 'Офлайн', offlineDownload: 'Скачать русский текст для офлайн', offlineDone: 'Русский текст сохранён на устройстве',
            offlineProgress: (a, b) => `Загрузка… ${a} из ${b}`, offlineFail: 'Не удалось скачать. Проверьте сеть.',
            otherLang: 'English', otherLangShort: 'EN', missingVerse: '— нет в этом переводе —',
            notFoundPage: 'Глава не найдена', loadError: 'Не удалось загрузить главу. Проверьте сеть.',
            translation: 'Синодальный перевод',
        },
        en: {
            site: 'Bible', siteFull: 'Bible — King James Version',
            placeholder: 'Search: "love your neighbour", "John 3:16", "daily bread"',
            search: 'Search', modeSem: 'By meaning', modeText: 'Exact words',
            scopeAll: 'Whole Bible', ot: 'Old Testament', nt: 'New Testament', dc: 'Apocrypha & non-canonical',
            scopeLabel: 'Search in', scopeDone: 'Done', scopeClear: 'Reset', scopeNone: 'Nothing selected',
            scopeBooks: (n) => `${n} book${n === 1 ? '' : 's'}`,
            grpLaw: 'Law', grpHist: 'History', grpWisdom: 'Wisdom & poetry', grpProph: 'Prophets',
            grpGospels: 'Gospels', grpActs: 'Acts', grpEpistles: 'Epistles', grpRev: 'Revelation',
            grpDeutero: 'Deuterocanon', grpPseud: 'Pseudepigrapha', grpCathar: 'Cathar & Bogomil texts', grpFathers: 'Early Church Fathers',
            numDiffers: '— verse numbering differs between the translations —',
            zoomHint: 'Pinch in to shrink the text, down to two columns',
            searching: 'Searching…', notFound: 'No results',
            found: (n, total, mode) => mode === 'text' ? `Verses found: ${total}` : 'Closest by meaning',
            more: 'Show more', relevance: 'match',
            searchOffline: 'Text search needs a connection. Offline you can still open a reference such as "John 3:16".',
            searchError: 'Search failed. Please try again.',
            chapter: 'Chapter', psalm: 'Psalm', chaptersN: (n) => `${n} chapter${n === 1 ? '' : 's'}`,
            prev: '← Previous', next: 'Next →', back: 'Back',
            seeAlso: 'See also:', xrefMore: (n) => `${n} more`, xrefLess: 'less',
            copy: 'Copy', share: 'Link', bookmark: 'Bookmark', unbookmark: 'Remove bookmark',
            copied: 'Copied', linkCopied: 'Link copied', bookmarked: 'Bookmarked', unbookmarked: 'Bookmark removed',
            continueReading: 'Continue reading', bookmarks: 'Bookmarks', noBookmarks: 'No bookmarks yet — tap a verse and choose "Bookmark".',
            settings: 'Settings', fontSize: 'Text size', readingMode: 'Reading mode', crossRefs: 'Cross-references',
            parallel: 'Parallel with Russian (Synodal)', theme: 'Dark theme',
            offline: 'Offline', offlineDownload: 'Download the English text for offline use', offlineDone: 'English text saved on this device',
            offlineProgress: (a, b) => `Downloading… ${a} of ${b}`, offlineFail: 'Download failed. Check your connection.',
            otherLang: 'Русский', otherLangShort: 'RU', missingVerse: '— not in this translation —',
            notFoundPage: 'Chapter not found', loadError: 'Could not load the chapter. Check your connection.',
            translation: 'King James Version',
        },
    };

    function plural(n, one, few, many) {
        const d = n % 10, dd = n % 100;
        if (dd >= 11 && dd <= 14) return many;
        if (d === 1) return one;
        if (d >= 2 && d <= 4) return few;
        return many;
    }

    // ── storage (all optional: private mode / blocked storage must not break the page) ──
    const store = {
        get(k, dflt) { try { const v = localStorage.getItem('bible.' + k); return v === null ? dflt : JSON.parse(v); } catch { return dflt; } },
        set(k, v) { try { localStorage.setItem('bible.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
    };

    // ── state ───────────────────────────────────────────────────────────────
    const S = {
        lang: 'ru', books: [], byCode: {}, bySlug: {}, order: {}, refIndex: null,
        chapters: new Map(), route: null, search: null,
        settings: Object.assign({ font: 18, reading: false, refs: true, parallel: false, theme: null }, store.get('settings', {})),
    };
    const t = (k, ...a) => { const v = I18N[S.lang][k]; return typeof v === 'function' ? v(...a) : v; };
    const $ = (sel, el = document) => el.querySelector(sel);
    const app = () => document.getElementById('app');

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtVerse = (s) => esc(s).replace(/\[([^\]]+)\]/g, '<i>$1</i>').replace(/⟦/g, '<span class="diff">').replace(/⟧/g, '</span>').replace(/⟪/g, '<span class="add">').replace(/⟫/g, '</span>').replace(/⟮/g, '<span class="note">').replace(/⟯/g, '</span>'); // KJV supplied words; ⟦…⟧ = divergences (SSR)

    function bookName(code, lang = S.lang, short = false) {
        const b = S.byCode[code];
        if (!b) return code;
        return lang === 'ru' ? (short ? b.ru_short : b.ru) : (short ? b.en_short : b.en);
    }
    function chapterLabel(code, c, lang = S.lang) {
        return code === 'PSA' ? `${I18N[lang].psalm} ${c}` : `${I18N[lang].chapter} ${c}`;
    }
    function refLabel(code, c, v1, v2, lang = S.lang) {
        let s = `${bookName(code, lang, true)} ${c}`;
        if (v1) s += `:${v1}${v2 && v2 !== v1 ? '–' + v2 : ''}`;
        return s;
    }

    // ── URLs & routing ──────────────────────────────────────────────────────
    function langPrefix(lang) { return ROOT + (lang === 'en' ? 'en/' : ''); }
    function chapterUrl(lang, code, c, v1, v2) {
        let u = `${langPrefix(lang)}${S.byCode[code].slug}/${c}/`;
        if (v1) u += `#v${v1}${v2 && v2 !== v1 ? '-' + v2 : ''}`;
        return u;
    }
    function homeUrl(lang, q, mode, scope) {
        const p = new URLSearchParams();
        if (q) p.set('q', q);
        if (q && mode === 'text') p.set('mode', 'text');
        if (q && scope && scope !== 'all') p.set('scope', scope);
        const qs = p.toString();
        return langPrefix(lang) + (qs ? '?' + qs : '');
    }

    function parseLocation() {
        let path = location.pathname;
        if (!path.startsWith(ROOT)) path = ROOT;
        let rest = path.slice(ROOT.length).split('/').filter(Boolean);
        let lang = 'ru';
        if (rest[0] === 'en') { lang = 'en'; rest = rest.slice(1); }
        const r = { lang, view: 'home' };
        if (rest.length >= 2 && S.bySlug[rest[0]]) {
            r.view = 'chapter';
            r.code = S.bySlug[rest[0]].code;
            r.c = parseInt(rest[1], 10) || 1;
            const h = location.hash.match(/^#v(\d+)(?:-(\d+))?$/);
            if (h) { r.v1 = +h[1]; r.v2 = h[2] ? +h[2] : r.v1; }
        } else if (rest.length) {
            r.view = 'notfound';
        }
        const p = new URLSearchParams(location.search);
        r.q = p.get('q') || '';
        r.mode = p.get('mode') === 'text' ? 'text' : 'sem';
        r.scope = p.get('scope') || 'all';
        return r;
    }

    function navigate(url, { replace = false } = {}) {
        const idx = (history.state && history.state.idx) || 0;
        if (replace) history.replaceState({ idx }, '', url);
        else history.pushState({ idx: idx + 1 }, '', url);
        closeSettings();
        render();
    }

    // ── data ────────────────────────────────────────────────────────────────
    async function loadBooks() {
        const res = await fetch(`data/books.json?v=${BUILD}`);
        const data = await res.json();
        S.books = data.books;
        S.order = data.order;
        for (const b of S.books) { S.byCode[b.code] = b; S.bySlug[b.slug] = b; }
        S.refIndex = window.BibleRef.makeIndex(S.books);
    }

    async function loadChapter(lang, code, c) {
        const key = `${lang}/${code}/${c}`;
        if (!S.chapters.has(key)) {
            const p = fetch(`data/${lang}/${S.byCode[code].slug}/${c}.json`).then((r) => {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            });
            S.chapters.set(key, p);
            p.catch(() => S.chapters.delete(key));
        }
        return S.chapters.get(key);
    }

    // Where verse v of (code, c) lives in the other translation.
    function mapVerse(ch, code, c, v) {
        if (ch.m && Object.prototype.hasOwnProperty.call(ch.m, v)) return ch.m[v];
        return [code, c, v];
    }

    // ── render ──────────────────────────────────────────────────────────────
    function applyLang(lang) {
        S.lang = lang;
        store.set('lang', lang);
        document.documentElement.lang = lang;
        $('#lang-toggle').textContent = t('otherLangShort');
        $('#lang-toggle').title = t('otherLang');
        $('#brand-text').textContent = t('site');
        $('#brand').href = langPrefix(lang);
        $('#back-btn').title = t('back');
        $('#settings-btn').title = t('settings');
    }

    function applySettings(save = true) {
        const st = S.settings;
        const dark = st.theme === null ? matchMedia('(prefers-color-scheme: dark)').matches : st.theme === 'dark';
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        document.documentElement.style.setProperty('--verse-size', st.font + 'px');
        document.documentElement.classList.toggle('cols2', st.font <= COLS_AT);
        document.body.classList.toggle('reading', st.reading);
        document.body.classList.toggle('no-refs', !st.refs);
        if (save) store.set('settings', st);
    }

    async function render() {
        const r = parseLocation();
        S.route = r;
        if (r.lang !== S.lang || !S.langApplied) { applyLang(r.lang); S.langApplied = true; }
        $('#back-btn').hidden = !((history.state && history.state.idx) > 0);
        if (r.view === 'chapter') return renderChapter(r);
        if (r.view === 'notfound') {
            document.title = `${t('notFoundPage')} — ${t('site')}`;
            app().innerHTML = `<p class="notice">${t('notFoundPage')}. <a href="${langPrefix(S.lang)}" data-nav>${t('site')}</a></p>`;
            return;
        }
        return renderHome(r);
    }

    // ── home ────────────────────────────────────────────────────────────────
    // ── search scope tree ───────────────────────────────────────────────────
    // scope string <-> set of book codes. "all" or empty = everything; otherwise a
    // comma-separated list of ot|nt|dc and/or book codes (the same grammar the server reads).
    function scopeBooks(lang = S.lang) { return new Set(S.order[lang]); }

    function scopeToSet(scope) {
        const avail = scopeBooks();
        const out = new Set();
        for (const tok of String(scope || 'all').split(',')) {
            if (tok === 'all') return new Set(avail);
            const node = TREE.find((n) => n.id === tok);
            if (node) node.groups.forEach(([, codes]) => codes.forEach((c) => avail.has(c) && out.add(c)));
            else if (avail.has(tok)) out.add(tok);
        }
        return out.size ? out : new Set(avail);
    }

    function setToScope(set) {
        const avail = scopeBooks();
        if (set.size >= avail.size) return 'all';
        const toks = [];
        for (const node of TREE) {
            const codes = node.groups.flatMap(([, c]) => c).filter((c) => avail.has(c));
            if (codes.length && codes.every((c) => set.has(c))) toks.push(node.id);
            else codes.forEach((c) => set.has(c) && toks.push(c));
        }
        return toks.join(',') || 'all';
    }

    function scopeSummary(set) {
        const avail = scopeBooks();
        if (set.size >= avail.size) return t('scopeAll');
        if (!set.size) return t('scopeNone');
        const names = [];
        for (const node of TREE) {
            const codes = node.groups.flatMap(([, c]) => c).filter((c) => avail.has(c));
            const n = codes.filter((c) => set.has(c)).length;
            if (n && n === codes.length) names.push(t(node.id));
        }
        const covered = names.length ? TREE.filter((n) => names.includes(t(n.id))).flatMap((n) => n.groups.flatMap(([, c]) => c)) : [];
        const rest = [...set].filter((c) => !covered.includes(c));
        if (rest.length && rest.length <= 2) names.push(...rest.map((c) => bookName(c, S.lang, true)));
        else if (rest.length) names.push(t('scopeBooks', rest.length));
        return names.join(', ');
    }

    function treeHtml(set) {
        const avail = scopeBooks();
        return TREE.map((node) => {
            const groups = node.groups.map(([key, codes]) => [key, codes.filter((c) => avail.has(c))]).filter(([, c]) => c.length);
            if (!groups.length) return '';
            const all = groups.flatMap(([, c]) => c);
            const body = groups.map(([key, codes]) => {
                const books = codes.map((c) => `<label class="tr-book"><input type="checkbox" data-scope-book="${c}"${set.has(c) ? ' checked' : ''}><span>${esc(bookName(c))}</span></label>`).join('');
                if (!key) return `<div class="tr-books">${books}</div>`;
                const n = codes.filter((c) => set.has(c)).length;
                return `<details class="tr-group"${n && n < codes.length ? ' open' : ''}><summary><label class="tr-cb"><input type="checkbox" data-scope-group="${codes.join(' ')}"><span>${t(key)}</span></label><span class="tr-count"></span></summary><div class="tr-books">${books}</div></details>`;
            }).join('');
            return `<details class="tr-node" open><summary><label class="tr-cb"><input type="checkbox" data-scope-group="${all.join(' ')}"><span>${t(node.id)}</span></label><span class="tr-count"></span></summary>${body}</details>`;
        }).join('');
    }

    // Reflect the set in all checkboxes (group boxes become indeterminate when partly selected).
    function syncTree(root, set) {
        root.querySelectorAll('[data-scope-book]').forEach((el) => { el.checked = set.has(el.dataset.scopeBook); });
        root.querySelectorAll('[data-scope-group]').forEach((el) => {
            const codes = el.dataset.scopeGroup.split(' ');
            const n = codes.filter((c) => set.has(c)).length;
            el.checked = n === codes.length;
            el.indeterminate = n > 0 && n < codes.length;
            const cnt = el.closest('summary').querySelector('.tr-count');
            if (cnt) cnt.textContent = n ? `${n}/${codes.length}` : '';
        });
    }

    function scopeWidget(scope) {
        return `<div class="scope" id="scope-box" data-scope="${esc(scope)}">
            <button type="button" class="btn small scope-btn" id="scope-btn" aria-expanded="false" aria-controls="scope-panel">
                <span class="scope-label">${t('scopeLabel')}:</span> <b id="scope-sum"></b> <span aria-hidden="true">▾</span></button>
            <div class="scope-panel" id="scope-panel" hidden>
                <div class="scope-tools"><button type="button" class="link-btn" id="scope-all">${t('scopeAll')}</button>
                    <button type="button" class="link-btn" id="scope-none">${t('scopeClear')}</button>
                    <span class="spacer"></span><button type="button" class="btn small primary" id="scope-done">${t('scopeDone')}</button></div>
                <div class="tree" id="scope-tree"></div>
            </div></div>`;
    }

    function initScope(scope) {
        const box = $('#scope-box');
        let set = scopeToSet(scope);
        let applied = setToScope(set);
        const tree = $('#scope-tree');
        tree.innerHTML = treeHtml(set);
        const refresh = () => { syncTree(tree, set); $('#scope-sum').textContent = scopeSummary(set); };
        refresh();
        const open = (on) => {
            $('#scope-panel').hidden = !on;
            $('#scope-btn').setAttribute('aria-expanded', String(on));
            if (on) return;
            if (!set.size) { set = new Set(scopeBooks()); refresh(); } // nothing selected = everything
            if (setToScope(set) !== applied && $('#q').value.trim()) { applied = setToScope(set); submitSearch(); }
        };
        closeScope = () => open(false);
        $('#scope-btn').addEventListener('click', () => open($('#scope-panel').hidden));
        $('#scope-done').addEventListener('click', () => open(false));
        $('#scope-all').addEventListener('click', () => { set = new Set(scopeBooks()); refresh(); });
        $('#scope-none').addEventListener('click', () => { set = new Set(); refresh(); });
        tree.addEventListener('change', (e) => {
            const el = e.target;
            if (el.dataset.scopeBook) el.checked ? set.add(el.dataset.scopeBook) : set.delete(el.dataset.scopeBook);
            else if (el.dataset.scopeGroup) el.dataset.scopeGroup.split(' ').forEach((c) => (el.checked ? set.add(c) : set.delete(c)));
            refresh();
        });
        // value read by submitSearch(): nothing selected counts as everything
        box.getScope = () => (set.size ? setToScope(set) : 'all');
    }

    let closeScope = null; // closes the scope panel of the current home page
    document.addEventListener('click', (e) => {
        if (closeScope && $('#scope-panel') && !$('#scope-panel').hidden && !e.target.closest('#scope-box')) closeScope();
    });

    function bookGrid(codes) {
        return codes.map((code) => {
            const b = S.byCode[code];
            const n = b.ch[S.lang];
            return `<div class="book" data-code="${code}">
                <a class="book-name" href="${chapterUrl(S.lang, code, 1)}" data-book="${code}">${esc(bookName(code))}</a>
                <span class="book-ch">${t('chaptersN', n)}</span>
            </div>`;
        }).join('');
    }

    function renderHome(r) {
        document.title = t('siteFull');
        const last = store.get('last.' + S.lang, null);
        const marks = store.get('bookmarks', []).filter((m) => m.lang === S.lang);
        const order = S.order[S.lang];
        const group = (g) => order.filter((c) => S.byCode[c].grp === g);
        app().innerHTML = `
            <form id="search-form" class="search" role="search">
                <div class="search-row">
                    <input id="q" name="q" type="search" autocomplete="off" enterkeyhint="search"
                        placeholder="${esc(t('placeholder'))}" value="${esc(r.q)}" aria-label="${t('search')}">
                    <button class="btn primary" type="submit">${t('search')}</button>
                </div>
                <div class="search-opts">
                    <div class="seg" role="radiogroup">
                        <label><input type="radio" name="mode" value="sem"${r.mode === 'sem' ? ' checked' : ''}><span>${t('modeSem')}</span></label>
                        <label><input type="radio" name="mode" value="text"${r.mode === 'text' ? ' checked' : ''}><span>${t('modeText')}</span></label>
                    </div>
                    ${scopeWidget(r.scope)}
                </div>
            </form>
            <div id="results" class="results" aria-live="polite"></div>
            ${last ? `<a class="continue" href="${chapterUrl(S.lang, last.code, last.c, last.v)}" data-nav>
                <span class="label">${t('continueReading')}</span>
                <span class="ref">${esc(bookName(last.code))} ${last.c}${last.v > 1 ? ':' + last.v : ''}</span></a>` : ''}
            <section class="panel">
                <h2>${t('bookmarks')}</h2>
                ${marks.length ? `<ul class="marks">${marks.map((m) => `<li>
                    <a href="${chapterUrl(S.lang, m.code, m.c, m.v)}" data-nav><b>${esc(refLabel(m.code, m.c, m.v))}</b> ${esc(m.text.replace(/[⟦⟧⟪⟫⟮⟯]/g, "").slice(0, 120))}${m.text.length > 120 ? '…' : ''}</a>
                    <button class="icon-btn" data-unmark="${m.lang}|${m.code}|${m.c}|${m.v}" title="${t('unbookmark')}" aria-label="${t('unbookmark')}">×</button>
                </li>`).join('')}</ul>` : `<p class="muted">${t('noBookmarks')}</p>`}
            </section>
            ${['ot', 'nt', 'dc'].map((g) => `<section class="testament"><h2>${t(g)}</h2><div class="books">${bookGrid(group(g))}</div></section>`).join('')}
        `;
        const form = $('#search-form');
        form.addEventListener('submit', (e) => { e.preventDefault(); submitSearch(); });
        initScope(r.scope);
        form.addEventListener('change', (e) => { if (e.target.name === 'mode' && $('#q').value.trim()) submitSearch(); });
        if (r.q) runSearch(r, 0);
        else if (!matchMedia('(hover: none)').matches) $('#q').focus();
    }

    function submitSearch() {
        const q = $('#q').value.trim();
        const mode = $('#search-form').mode.value;
        const scope = $('#scope-box').getScope();
        if (!q) return;
        const ref = window.BibleRef.parse(q, S.refIndex);
        if (ref && ref.c >= 1 && ref.c <= S.byCode[ref.code].ch[S.lang]) {
            navigate(chapterUrl(S.lang, ref.code, ref.c, ref.v1, ref.v2));
            return;
        }
        navigate(homeUrl(S.lang, q, mode, scope), { replace: !!S.route.q });
    }

    function highlightTerms(html, q) {
        const words = q.toLowerCase().replace(/["«»]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
        if (!words.length) return html;
        const re = new RegExp('(' + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[её]/g, '[её]')).join('|') + ')', 'gi');
        return html.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : part.replace(re, '<mark>$1</mark>'))).join('');
    }

    async function runSearch(r, offset) {
        const box = $('#results');
        if (!box) return;
        const token = S.search = {};
        if (offset === 0) box.innerHTML = `<p class="muted">${t('searching')}</p>`;
        const p = new URLSearchParams({ q: r.q, lang: S.lang, mode: r.mode, scope: r.scope, n: PAGE, offset });
        let data;
        try {
            const res = await fetch(`${SEARCH_URL}?${p}`);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            data = await res.json();
        } catch (e) {
            if (token !== S.search) return;
            box.innerHTML = `<p class="notice">${navigator.onLine === false ? t('searchOffline') : t('searchError')}</p>`;
            return;
        }
        if (token !== S.search) return;
        if (offset === 0) {
            box.innerHTML = data.results.length
                ? `<h2 class="results-head">${esc(t('found', data.results.length, data.total, data.mode))}</h2><ol class="result-list"></ol>`
                : `<p class="muted">${t('notFound')}</p>`;
        }
        const list = $('.result-list', box);
        if (!list) return;
        $('.more-btn', box)?.remove();
        for (const it of data.results) {
            const li = document.createElement('li');
            let text = fmtVerse(it.text);
            if (data.mode === 'text') text = highlightTerms(text, r.q);
            li.innerHTML = `<a href="${chapterUrl(S.lang, it.code, it.c, it.v)}" data-nav>
                <span class="result-ref">${esc(refLabel(it.code, it.c, it.v))}${it.relevance !== undefined ? `<span class="rel">${Math.round(it.relevance)}% ${t('relevance')}</span>` : ''}</span>
                <span class="result-text">${text}</span></a>`;
            list.appendChild(li);
        }
        const shown = list.children.length;
        const canMore = data.mode === 'text' ? shown < data.total : data.results.length === PAGE && shown < 200;
        if (canMore) {
            const btn = document.createElement('button');
            btn.className = 'btn more-btn';
            btn.textContent = t('more');
            btn.addEventListener('click', () => { btn.disabled = true; runSearch(r, shown); });
            box.appendChild(btn);
        }
    }

    // ── chapter ─────────────────────────────────────────────────────────────
    function neighbours(code, c) {
        const order = S.order[S.lang];
        const i = order.indexOf(code);
        const n = S.byCode[code].ch[S.lang];
        const prev = c > 1 ? [code, c - 1] : i > 0 ? [order[i - 1], S.byCode[order[i - 1]].ch[S.lang]] : null;
        const next = c < n ? [code, c + 1] : i < order.length - 1 ? [order[i + 1], 1] : null;
        return { prev, next };
    }

    function xrefHtml(list) {
        if (!list || !list.length) return '';
        const link = ([code, c, v1, v2]) =>
            `<a href="${chapterUrl(S.lang, code, c, v1, v2)}" data-nav>${esc(refLabel(code, c, v1, v2))}</a>`;
        const head = list.slice(0, XREF_SHOWN).map(link).join(', ');
        const rest = list.slice(XREF_SHOWN);
        return `<div class="xr"><span class="xr-label">${t('seeAlso')}</span> ${head}${rest.length
            ? `<span class="xr-more" hidden>, ${rest.map(link).join(', ')}</span> <button class="link-btn xr-toggle" data-n="${rest.length}">${t('xrefMore', rest.length)}</button>`
            : ''}</div>`;
    }

    async function renderChapter(r) {
        const b = S.byCode[r.code];
        const total = b.ch[S.lang];
        if (r.c < 1 || r.c > total) {
            app().innerHTML = `<p class="notice">${t('notFoundPage')}. <a href="${langPrefix(S.lang)}" data-nav>${t('site')}</a></p>`;
            return;
        }
        document.title = `${r.code === 'PSA' ? t('psalm') : bookName(r.code)} ${r.c} — ${t('siteFull')}`;
        let ch;
        try {
            ch = await loadChapter(S.lang, r.code, r.c);
        } catch {
            app().innerHTML = `<p class="notice">${t('loadError')}</p>`;
            return;
        }
        if (S.route !== r) return; // user navigated away meanwhile

        const other = S.lang === 'ru' ? 'en' : 'ru';
        let otherText = null;
        if (S.settings.parallel) {
            const needed = new Set();
            ch.v.forEach((_, i) => { const m = mapVerse(ch, r.code, r.c, i + 1); if (m) needed.add(`${m[0]}|${m[1]}`); });
            try {
                const loaded = new Map();
                await Promise.all([...needed].map(async (k) => {
                    const [code, c] = k.split('|');
                    if (+c <= S.byCode[code].ch[other]) loaded.set(k, await loadChapter(other, code, +c));
                }));
                otherText = (v) => {
                    const m = mapVerse(ch, r.code, r.c, v);
                    const oc = m && loaded.get(`${m[0]}|${m[1]}`);
                    return oc && oc.v[m[2] - 1] !== undefined ? { ref: m, text: oc.v[m[2] - 1] } : null;
                };
            } catch { otherText = null; }
            if (S.route !== r) return;
        }

        const { prev, next } = neighbours(r.code, r.c);
        const nav = `<nav class="chapter-nav">
            ${prev ? `<a class="btn" href="${chapterUrl(S.lang, prev[0], prev[1])}" data-nav rel="prev">${t('prev')}</a>` : '<span></span>'}
            ${next ? `<a class="btn" href="${chapterUrl(S.lang, next[0], next[1])}" data-nav rel="next">${t('next')}</a>` : '<span></span>'}
        </nav>`;
        const chOptions = Array.from({ length: total }, (_, i) =>
            `<option value="${i + 1}"${i + 1 === r.c ? ' selected' : ''}>${i + 1}</option>`).join('');
        const marks = new Set(store.get('bookmarks', []).filter((m) => m.lang === S.lang && m.code === r.code && m.c === r.c).map((m) => m.v));

        const verses = ch.v.map((text, i) => {
            const v = i + 1;
            let par = '';
            if (otherText) {
                const o = otherText(v);
                par = `<div class="vt2" lang="${other}">${o
                    ? `${o.ref[1] !== r.c || o.ref[0] !== r.code || o.ref[2] !== v ? `<span class="vref">${esc(refLabel(o.ref[0], o.ref[1], o.ref[2], null, other))}</span> ` : ''}${fmtVerse(o.text)}`
                    : `<span class="muted">${t(S.byCode[r.code].grp === 'dc' ? 'numDiffers' : 'missingVerse')}</span>`}</div>`;
            }
            return `<div class="verse${marks.has(v) ? ' marked' : ''}" id="v${v}" data-v="${v}">
                <div class="vt"><a class="vn" href="#v${v}">${v}</a> ${fmtVerse(text)}</div>${par}${xrefHtml(ch.x && ch.x[v])}
            </div>`;
        }).join('');

        app().innerHTML = `
            <header class="chapter-head">
                <a class="crumb" href="${langPrefix(S.lang)}" data-nav>${t('site')}</a>
                <h1>${esc(bookName(r.code))}</h1>
                <div class="chapter-pick">
                    <label>${chapterLabel(r.code, '').trim()} <select id="chapter-select">${chOptions}</select></label>
                    <span class="muted">${t('translation')}</span>
                </div>
            </header>
            ${nav}
            <article class="chapter${otherText ? ' parallel' : ''}" lang="${S.lang}">${verses}</article>
            ${nav}`;

        $('#chapter-select').addEventListener('change', (e) => navigate(chapterUrl(S.lang, r.code, +e.target.value)));
        highlightRange(r);
        rememberPosition(r);
    }

    function highlightRange(r) {
        document.querySelectorAll('.verse.hl').forEach((el) => el.classList.remove('hl'));
        if (!r.v1) { window.scrollTo(0, 0); return; }
        for (let v = r.v1; v <= r.v2; v++) document.getElementById('v' + v)?.classList.add('hl');
        const first = document.getElementById('v' + r.v1);
        if (first) requestAnimationFrame(() => first.scrollIntoView({ block: 'center' }));
    }

    // "Continue reading": remember the top-most visible verse.
    let posTimer = null;
    function rememberPosition(r) {
        const save = () => {
            if (S.route !== r) return;
            const verses = document.querySelectorAll('.verse');
            let v = 1;
            for (const el of verses) { if (el.getBoundingClientRect().bottom > 70) { v = +el.dataset.v; break; } }
            store.set('last.' + S.lang, { code: r.code, c: r.c, v });
        };
        save();
        window.onscroll = () => { clearTimeout(posTimer); posTimer = setTimeout(save, 400); };
    }

    // ── verse actions ───────────────────────────────────────────────────────
    function toast(msg) {
        const el = $('#toast');
        el.textContent = msg;
        el.hidden = false;
        clearTimeout(toast.timer);
        toast.timer = setTimeout(() => { el.hidden = true; }, 1800);
    }

    async function copyText(text) {
        try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
    }

    function toggleActions(verseEl) {
        const open = verseEl.querySelector('.actions');
        document.querySelectorAll('.verse .actions').forEach((el) => el.remove());
        if (open) return;
        const r = S.route;
        const v = +verseEl.dataset.v;
        const isMarked = store.get('bookmarks', []).some((m) => m.lang === S.lang && m.code === r.code && m.c === r.c && m.v === v);
        const bar = document.createElement('div');
        bar.className = 'actions';
        bar.innerHTML = `<button class="btn small" data-act="copy">${t('copy')}</button>
            <button class="btn small" data-act="share">${t('share')}</button>
            <button class="btn small" data-act="mark">${isMarked ? t('unbookmark') : t('bookmark')}</button>`;
        verseEl.appendChild(bar);
    }

    async function verseAction(act, verseEl) {
        const r = S.route;
        const v = +verseEl.dataset.v;
        const ch = await loadChapter(S.lang, r.code, r.c);
        const text = ch.v[v - 1].replace(/[\[\]]/g, '');
        const ref = refLabel(r.code, r.c, v);
        const url = location.origin + chapterUrl(S.lang, r.code, r.c, v);
        if (act === 'copy') {
            if (await copyText(`${text} (${ref})`)) toast(t('copied'));
        } else if (act === 'share') {
            if (navigator.share) {
                try { await navigator.share({ title: ref, text: `${text} (${ref})`, url }); } catch { /* cancelled */ }
            } else if (await copyText(url)) toast(t('linkCopied'));
        } else if (act === 'mark') {
            const marks = store.get('bookmarks', []);
            const i = marks.findIndex((m) => m.lang === S.lang && m.code === r.code && m.c === r.c && m.v === v);
            if (i >= 0) { marks.splice(i, 1); verseEl.classList.remove('marked'); toast(t('unbookmarked')); }
            else { marks.unshift({ lang: S.lang, code: r.code, c: r.c, v, text, at: Date.now() }); verseEl.classList.add('marked'); toast(t('bookmarked')); }
            store.set('bookmarks', marks.slice(0, 500));
        }
        verseEl.querySelector('.actions')?.remove();
    }

    // ── language switch ─────────────────────────────────────────────────────
    const TWIN = { SSR: 'SSJ' };
    async function switchLanguage() {
        const other = S.lang === 'ru' ? 'en' : 'ru';
        const r = S.route;
        if (r.view !== 'chapter') { navigate(homeUrl(other, r.q, r.mode, r.scope)); return; }
        let v = r.v1;
        if (!v) {
            for (const el of document.querySelectorAll('.verse')) {
                if (el.getBoundingClientRect().bottom > 70) { v = +el.dataset.v; break; }
            }
        }
        v = v || 1;
        // SSR (Russian text with colour marks) has the same verses as SSJ, which exists in English too
        const twin = other === 'en' && TWIN[r.code];
        let target = [twin || r.code, Math.min(r.c, S.byCode[twin || r.code].ch[other]), v];
        if (!twin) {
            try {
                const ch = await loadChapter(S.lang, r.code, r.c);
                target = mapVerse(ch, r.code, r.c, v) || target;
            } catch { /* fall back to the same chapter number */ }
        }
        // the book may exist in one translation only (e.g. Jubilees: RU only)
        if (!S.byCode[target[0]].ch[other]) { navigate(homeUrl(other)); return; }
        const keepVerse = r.v1 || v > 1;
        navigate(chapterUrl(other, target[0], target[1], keepVerse ? target[2] : null));
    }

    // ── settings & offline ─────────────────────────────────────────────────
    function renderSettings() {
        const st = S.settings;
        const done = store.get('offline.' + S.lang, null) === BUILD;
        $('#settings').innerHTML = `
            <h2>${t('settings')}</h2>
            <div class="set-row"><span>${t('fontSize')}</span>
                <span class="stepper"><button class="btn small" data-set="font-" aria-label="−">A−</button>
                <output id="font-val">${Math.round(st.font)}</output>
                <button class="btn small" data-set="font+" aria-label="+">A+</button></span></div>
            <p class="muted hint">${t('zoomHint')}</p>
            <label class="set-row"><span>${t('readingMode')}</span><input type="checkbox" data-set="reading"${st.reading ? ' checked' : ''}></label>
            <label class="set-row"><span>${t('crossRefs')}</span><input type="checkbox" data-set="refs"${st.refs ? ' checked' : ''}></label>
            <label class="set-row"><span>${t('parallel')}</span><input type="checkbox" data-set="parallel"${st.parallel ? ' checked' : ''}></label>
            <label class="set-row"><span>${t('theme')}</span><input type="checkbox" data-set="theme"${document.documentElement.dataset.theme === 'dark' ? ' checked' : ''}></label>
            <h3>${t('offline')}</h3>
            ${'caches' in window ? `<button class="btn" id="offline-btn"${done ? ' disabled' : ''}>${done ? t('offlineDone') : t('offlineDownload')}</button>
            <p class="muted" id="offline-status"></p>` : ''}`;
    }

    function closeSettings() { $('#settings').hidden = true; $('#settings-btn').setAttribute('aria-expanded', 'false'); }

    async function onSetting(key, el) {
        const st = S.settings;
        if (key === 'font-') st.font = Math.max(FONT_MIN, Math.round(st.font) - 1);
        else if (key === 'font+') st.font = Math.min(FONT_MAX, Math.round(st.font) + 1);
        else if (key === 'theme') st.theme = el.checked ? 'dark' : 'light';
        else st[key] = el.checked;
        applySettings();
        const out = $('#font-val'); if (out) out.textContent = Math.round(st.font);
        if (key === 'parallel' && S.route.view === 'chapter') render();
    }

    async function downloadOffline() {
        const btn = $('#offline-btn'), status = $('#offline-status');
        const lang = S.lang;
        const urls = [`data/books.json?v=${BUILD}`, langPrefix(lang)];
        for (const code of S.order[lang]) {
            for (let c = 1; c <= S.byCode[code].ch[lang]; c++) urls.push(`data/${lang}/${S.byCode[code].slug}/${c}.json`);
        }
        btn.disabled = true;
        try {
            const cache = await caches.open('bible-data-' + BUILD);
            let done = 0;
            const queue = urls.slice();
            const worker = async () => {
                while (queue.length) {
                    const u = new URL(queue.shift(), document.baseURI).href;
                    if (!(await cache.match(u))) {
                        const res = await fetch(u);
                        if (!res.ok) throw new Error('HTTP ' + res.status);
                        await cache.put(u, res);
                    }
                    done++;
                    if (done % 25 === 0 || done === urls.length) status.textContent = t('offlineProgress', done, urls.length);
                }
            };
            await Promise.all(Array.from({ length: 6 }, worker));
            store.set('offline.' + lang, BUILD);
            status.textContent = '';
            btn.textContent = t('offlineDone');
        } catch {
            status.textContent = t('offlineFail');
            btn.disabled = false;
        }
    }

    // ── events ──────────────────────────────────────────────────────────────
    document.addEventListener('click', (e) => {
        const a = e.target.closest('a[data-nav], a.book-name, a.vn');
        if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
            e.preventDefault();
            if (a.classList.contains('vn')) { navigate(location.pathname + a.getAttribute('href'), { replace: true }); return; }
            if (a.classList.contains('book-name')) { toggleBook(a.closest('.book')); return; }
            navigate(a.getAttribute('href'));
            return;
        }
        const act = e.target.closest('[data-act]');
        if (act) { verseAction(act.dataset.act, act.closest('.verse')); return; }
        const xt = e.target.closest('.xr-toggle');
        if (xt) {
            const more = xt.previousElementSibling;
            more.hidden = !more.hidden;
            xt.textContent = more.hidden ? t('xrefMore', +xt.dataset.n) : t('xrefLess');
            return;
        }
        const un = e.target.closest('[data-unmark]');
        if (un) {
            const [lang, code, c, v] = un.dataset.unmark.split('|');
            store.set('bookmarks', store.get('bookmarks', []).filter((m) => !(m.lang === lang && m.code === code && m.c === +c && m.v === +v)));
            un.closest('li').remove();
            return;
        }
        const set = e.target.closest('button[data-set]');
        if (set) { onSetting(set.dataset.set, set); return; }
        if (e.target.closest('#offline-btn')) { downloadOffline(); return; }
        const verse = e.target.closest('.verse');
        if (verse && !e.target.closest('a, button') && !getSelection().toString() && !document.body.classList.contains('reading')) {
            toggleActions(verse);
            return;
        }
        if (!e.target.closest('#settings, #settings-btn')) closeSettings();
    });

    document.addEventListener('change', (e) => {
        const el = e.target.closest('input[data-set]');
        if (el) onSetting(el.dataset.set, el);
    });

    function toggleBook(card) {
        const wasOpen = card.classList.contains('open');
        document.querySelectorAll('.book.open').forEach((el) => { el.classList.remove('open'); el.querySelector('.ch-grid')?.remove(); });
        if (wasOpen) return;
        const code = card.dataset.code;
        const n = S.byCode[code].ch[S.lang];
        if (n === 1) { navigate(chapterUrl(S.lang, code, 1)); return; }
        const grid = document.createElement('div');
        grid.className = 'ch-grid';
        grid.innerHTML = Array.from({ length: n }, (_, i) =>
            `<a href="${chapterUrl(S.lang, code, i + 1)}" data-nav>${i + 1}</a>`).join('');
        card.classList.add('open');
        card.appendChild(grid);
    }

    window.addEventListener('popstate', () => { closeSettings(); render(); });
    window.addEventListener('hashchange', () => { if (S.route && S.route.view === 'chapter') { S.route = parseLocation(); highlightRange(S.route); } });

    $('#back-btn').addEventListener('click', () => history.back());
    $('#lang-toggle').addEventListener('click', switchLanguage);
    $('#settings-btn').addEventListener('click', () => {
        const el = $('#settings');
        if (el.hidden) renderSettings();
        el.hidden = !el.hidden;
        $('#settings-btn').setAttribute('aria-expanded', String(!el.hidden));
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeSettings();
        if (S.route?.view !== 'chapter' || e.target.closest('input, select, textarea')) return;
        if (e.key === 'ArrowLeft') $('a[rel="prev"]')?.click();
        if (e.key === 'ArrowRight') $('a[rel="next"]')?.click();
    });

    // ── pinch to zoom the text; far enough out, the text flows into two columns ──
    // Two fingers on the reader (or ctrl+wheel / trackpad pinch) scale the font size
    // continuously between FONT_MIN and FONT_MAX; at COLS_AT and below the chapter is laid
    // out in two columns (html.cols2). The verse at the top of the screen stays put.
    (() => {
        let g = null; // active gesture
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        const reader = () => S.route && S.route.view === 'chapter';
        const anchor = () => {
            for (const el of document.querySelectorAll('.verse')) {
                const r = el.getBoundingClientRect();
                if (r.bottom > 70) return { el, top: r.top };
            }
            return null;
        };
        function setFont(size, a) {
            size = Math.min(FONT_MAX, Math.max(FONT_MIN, size));
            S.settings.font = Math.round(size * 10) / 10;
            applySettings(false);
            if (a) window.scrollBy(0, a.el.getBoundingClientRect().top - a.top);
        }
        document.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2 && reader() && e.target.closest('#app')) {
                g = { d: dist(e.touches), font: S.settings.font, a: anchor() };
            } else if (e.touches.length !== 2) g = null;
        }, { passive: true });
        document.addEventListener('touchmove', (e) => {
            if (!g || e.touches.length !== 2) return;
            e.preventDefault();
            setFont(g.font * dist(e.touches) / g.d, g.a);
        }, { passive: false });
        const end = (e) => { if (g && e.touches.length < 2) { g = null; applySettings(); } };
        document.addEventListener('touchend', end);
        document.addEventListener('touchcancel', end);
        // iOS Safari would zoom the whole page on pinch
        for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => { if (reader()) e.preventDefault(); }, { passive: false });
        let wheelTimer = null;
        document.addEventListener('wheel', (e) => {
            if (!e.ctrlKey || !reader()) return;
            e.preventDefault();
            const a = anchor();
            setFont(S.settings.font * Math.exp(-e.deltaY * 0.01), a);
            clearTimeout(wheelTimer);
            wheelTimer = setTimeout(() => applySettings(), 300);
        }, { passive: false });
    })();

    // ── boot ────────────────────────────────────────────────────────────────
    (async () => {
        applySettings();
        if (!history.state) history.replaceState({ idx: 0 }, '', location.href);
        try {
            await loadBooks();
        } catch {
            return; // offline without cache: keep the pre-rendered page as is
        }
        // First visit to the bare /bible/ honours a saved English preference.
        if (location.pathname === ROOT && !location.search && store.get('lang', 'ru') === 'en') {
            history.replaceState({ idx: 0 }, '', langPrefix('en'));
        }
        await render();
        document.documentElement.dataset.ready = '1'; // tests wait for this
        if ('serviceWorker' in navigator) navigator.serviceWorker.register(ROOT + 'sw.js', { scope: ROOT }).catch(() => {});
    })();
})();
