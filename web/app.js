// 1bitclaw.com/bible — static reader + search client.
//
// URLs (all real pages, pre-rendered by build_static.py, so links and reloads work):
//   /bible/                      home (ru)          /bible/en/            home (en)
//   /bible/<slug>/<c>/#v16-18    chapter (ru)       /bible/en/<slug>/<c>/ chapter (en)
//   /bible/?q=...&mode=text&scope=nt                search results
// Navigation inside the app uses the History API; the browser Back button works.
(() => {
    'use strict';

    const CFG = window.BIBLE || {};
    const ROOT = '/bible/';
    const SEARCH_URL = CFG.searchUrl || 'https://api.1bitclaw.com/bible/search';
    const BUILD = CFG.build || 'dev';
    const PAGE = 20;
    const XREF_SHOWN = 5;

    // ── i18n ────────────────────────────────────────────────────────────────
    const I18N = {
        ru: {
            site: 'Библия', siteFull: 'Библия — Синодальный перевод',
            placeholder: 'Поиск: «любовь к ближнему», «Ин 3:16», "хлеб наш насущный"',
            search: 'Найти', modeSem: 'По смыслу', modeText: 'Точный текст',
            scopeAll: 'Вся Библия', ot: 'Ветхий Завет', nt: 'Новый Завет',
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
            scopeAll: 'Whole Bible', ot: 'Old Testament', nt: 'New Testament',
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
    const fmtVerse = (s) => esc(s).replace(/\[([^\]]+)\]/g, '<i>$1</i>'); // KJV supplied words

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

    function applySettings() {
        const st = S.settings;
        const dark = st.theme === null ? matchMedia('(prefers-color-scheme: dark)').matches : st.theme === 'dark';
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        document.documentElement.style.setProperty('--verse-size', st.font + 'px');
        document.body.classList.toggle('reading', st.reading);
        document.body.classList.toggle('no-refs', !st.refs);
        store.set('settings', st);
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
    function scopeOptions(selected) {
        const opts = [['all', t('scopeAll')], ['ot', t('ot')], ['nt', t('nt')]]
            .map(([v, l]) => `<option value="${v}"${v === selected ? ' selected' : ''}>${l}</option>`).join('');
        const books = S.order[S.lang].map((code) =>
            `<option value="${code}"${code === selected ? ' selected' : ''}>${esc(bookName(code))}</option>`).join('');
        return opts + `<optgroup label="—">${books}</optgroup>`;
    }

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
        const ntStart = order.indexOf('MAT');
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
                    <select id="scope" name="scope" aria-label="${t('scopeAll')}">${scopeOptions(r.scope)}</select>
                </div>
            </form>
            <div id="results" class="results" aria-live="polite"></div>
            ${last ? `<a class="continue" href="${chapterUrl(S.lang, last.code, last.c, last.v)}" data-nav>
                <span class="label">${t('continueReading')}</span>
                <span class="ref">${esc(bookName(last.code))} ${last.c}${last.v > 1 ? ':' + last.v : ''}</span></a>` : ''}
            <section class="panel">
                <h2>${t('bookmarks')}</h2>
                ${marks.length ? `<ul class="marks">${marks.map((m) => `<li>
                    <a href="${chapterUrl(S.lang, m.code, m.c, m.v)}" data-nav><b>${esc(refLabel(m.code, m.c, m.v))}</b> ${esc(m.text.slice(0, 120))}${m.text.length > 120 ? '…' : ''}</a>
                    <button class="icon-btn" data-unmark="${m.lang}|${m.code}|${m.c}|${m.v}" title="${t('unbookmark')}" aria-label="${t('unbookmark')}">×</button>
                </li>`).join('')}</ul>` : `<p class="muted">${t('noBookmarks')}</p>`}
            </section>
            <section class="testament"><h2>${t('ot')}</h2><div class="books">${bookGrid(order.slice(0, ntStart))}</div></section>
            <section class="testament"><h2>${t('nt')}</h2><div class="books">${bookGrid(order.slice(ntStart))}</div></section>
        `;
        const form = $('#search-form');
        form.addEventListener('submit', (e) => { e.preventDefault(); submitSearch(); });
        form.addEventListener('change', (e) => { if (e.target.name !== 'q' && $('#q').value.trim()) submitSearch(); });
        if (r.q) runSearch(r, 0);
        else if (!matchMedia('(hover: none)').matches) $('#q').focus();
    }

    function submitSearch() {
        const q = $('#q').value.trim();
        const mode = $('#search-form').mode.value;
        const scope = $('#scope').value;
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
                    : `<span class="muted">${t('missingVerse')}</span>`}</div>`;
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
        let target = [r.code, Math.min(r.c, S.byCode[r.code].ch[other]), v];
        try {
            const ch = await loadChapter(S.lang, r.code, r.c);
            target = mapVerse(ch, r.code, r.c, v) || target;
        } catch { /* fall back to the same chapter number */ }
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
                <output id="font-val">${st.font}</output>
                <button class="btn small" data-set="font+" aria-label="+">A+</button></span></div>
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
        if (key === 'font-') st.font = Math.max(14, st.font - 1);
        else if (key === 'font+') st.font = Math.min(30, st.font + 1);
        else if (key === 'theme') st.theme = el.checked ? 'dark' : 'light';
        else st[key] = el.checked;
        applySettings();
        const out = $('#font-val'); if (out) out.textContent = st.font;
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
