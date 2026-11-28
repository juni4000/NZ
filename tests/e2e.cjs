#!/usr/bin/env node
// End-to-end browser tests (Playwright from ../1bitclaw/node_modules).
//   node tests/e2e.cjs [base]      default http://localhost:8000  (prod: https://1bitclaw.com)
// The local base must serve the build at /bible/ and its search URL must be reachable.
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', '..', '1bitclaw', 'node_modules', 'playwright'));

const BASE = (process.argv[2] || 'http://localhost:8000').replace(/\/$/, '');
const results = [];
let browser;

async function newPage(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...opts });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    // Pages are pre-rendered: wait until the app has taken over, not just for markup.
    if (opts.javaScriptEnabled !== false) {
        for (const fn of ['goto', 'reload', 'goBack', 'goForward']) {
            const orig = page[fn].bind(page);
            page[fn] = async (...a) => { const r = await orig(...a); if ((fn === 'goto' || fn === 'reload') && r && r.status() < 400) await page.waitForSelector('html[data-ready="1"]'); return r; };
        }
    }
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(net::ERR_INTERNET_DISCONNECTED|ERR_FAILED)/.test(m.text())) page.errors.push(m.text()); });
    return { ctx, page };
}

async function test(name, fn) {
    const t = Date.now();
    try {
        await fn();
        results.push([name, true]);
        console.log(`  ✓ ${name} (${Date.now() - t} ms)`);
    } catch (e) {
        results.push([name, false]);
        console.log(`  ✗ ${name}\n      ${String(e.message || e).split('\n')[0]}`);
    }
}

const openTree = (page) => page.evaluate(() => document.querySelectorAll('#scope-tree details').forEach((d) => { d.open = true; }));

function assert(cond, msg) { if (!cond) throw new Error(msg); }
const title = (p) => p.locator('.chapter-head h1').innerText();

(async () => {
    browser = await chromium.launch();
    console.log(`e2e against ${BASE}`);

    await test('home lists 66 canonical + 22 non-canonical books in Synodal order', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/');
        await page.waitForSelector('#search-form');
        const names = await page.locator('.book .book-name').allInnerTexts();
        assert(names.length === 88, `books: ${names.length}`);
        assert(names.indexOf('Откровение') === 65 && names[66] === '2-я Ездры', 'non-canonical books should follow Revelation');
        assert(names[names.indexOf('Деяния апостолов') + 1] === 'Послание Иакова', 'James should follow Acts');
        assert(page.errors.length === 0, page.errors.join('; '));
        await ctx.close();
    });

    await test('deep link highlights a verse range and survives reload', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/1-corinthians/13/#v4-7');
        await page.waitForSelector('.verse.hl');
        assert(await page.locator('.verse.hl').count() === 4, 'expected 4 highlighted verses');
        await page.reload();
        await page.waitForSelector('.verse.hl');
        assert((await title(page)) === '1-е Коринфянам', await title(page));
        await ctx.close();
    });

    await test('browser Back/Forward walk the in-app history', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/');
        await page.waitForSelector('.book');
        await page.locator('.book-name', { hasText: 'Бытие' }).click();
        await page.locator('.ch-grid a', { hasText: /^3$/ }).click();
        await page.waitForSelector('.verse');
        await page.locator('a[rel="next"]').first().click();
        await page.waitForFunction(() => location.pathname === '/bible/genesis/4/');
        await page.goBack();
        await page.waitForFunction(() => location.pathname === '/bible/genesis/3/');
        await page.waitForSelector('#v1');
        await page.goBack();
        await page.waitForFunction(() => location.pathname === '/bible/');
        await page.waitForSelector('#search-form');
        await page.goForward();
        await page.waitForFunction(() => location.pathname === '/bible/genesis/3/');
        assert(page.errors.length === 0, page.errors.join('; '));
        await ctx.close();
    });

    await test('reference typed in search opens the verse', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/');
        await page.fill('#q', 'Ин 3:16');
        await page.press('#q', 'Enter');
        await page.waitForFunction(() => location.pathname === '/bible/john/3/' && location.hash === '#v16');
        await page.waitForSelector('#v16.hl');
        await page.goto(BASE + '/bible/en/');
        await page.fill('#q', 'Psalm 23');
        await page.press('#q', 'Enter');
        await page.waitForFunction(() => location.pathname === '/bible/en/psalms/23/');
        await ctx.close();
    });

    await test('semantic search, exact search, scope and "show more"', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/');
        await page.fill('#q', 'Господь Пастырь мой');
        await page.press('#q', 'Enter');
        await page.waitForSelector('.result-list li');
        assert((await page.locator('.result-ref').first().innerText()).startsWith('Пс 22:1'), 'top hit should be Пс 22:1');
        assert(new URL(page.url()).searchParams.get('q') === 'Господь Пастырь мой', 'query not in URL');
        await page.locator('.seg label', { hasText: 'Точный текст' }).click();
        await page.fill('#q', 'Иисус');
        await page.press('#q', 'Enter');
        await page.waitForSelector('mark');
        const before = await page.locator('.result-list li').count();
        await page.click('.more-btn');
        await page.waitForFunction((n) => document.querySelectorAll('.result-list li').length > n, before);
        await page.click('#scope-btn');
        await page.click('#scope-none');
        await openTree(page);
        await page.check('[data-scope-book="JHN"]');
        await page.click('#scope-done');
        await page.waitForFunction(() => new URL(location.href).searchParams.get('scope') === 'JHN');
        await page.waitForSelector('.result-list li');
        const refs = await page.locator('.result-ref').allInnerTexts();
        assert(refs.every((r) => r.startsWith('Ин ')), 'scope JHN leaked: ' + refs.slice(0, 3));
        await page.reload();
        await page.waitForSelector('.result-list li');
        assert((await page.locator('#scope-sum').innerText()).includes('Ин'), 'scope not restored from URL');
        await page.click('#scope-btn');
        assert(await page.locator('[data-scope-book="JHN"]').isVisible(), 'a group with selected books should be open');
        assert(await page.locator('[data-scope-book="JHN"]').isChecked() && !(await page.locator('[data-scope-book="MAT"]').isChecked()), 'tree does not show the saved scope');
        assert(page.errors.length === 0, page.errors.join('; '));
        await ctx.close();
    });

    await test('scope tree: multiselect across testaments and non-canonical books', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/?q=' + encodeURIComponent('Господь') + '&mode=text');
        await page.waitForSelector('.result-list li');
        await page.click('#scope-btn');
        assert(await page.locator('#scope-tree [data-scope-book="TOB"]').count() === 1, 'no Tobit in the tree');
        // group box selects/deselects its books and shows the partly-selected state
        await page.click('#scope-none');
        await openTree(page);
        await page.check('[data-scope-group="GEN EXO LEV NUM DEU"]'); // Law
        assert(await page.locator('[data-scope-book="LEV"]').isChecked(), 'group did not select its books');
        await page.uncheck('[data-scope-book="LEV"]');
        assert(await page.locator('[data-scope-group="GEN EXO LEV NUM DEU"]').evaluate((e) => e.indeterminate), 'group not indeterminate');
        await page.check('[data-scope-book="PSA"]');
        await page.check('[data-scope-book="TOB"]');
        await page.click('#scope-done');
        await page.waitForFunction(() => new URL(location.href).searchParams.get('scope') === 'GEN,EXO,NUM,DEU,PSA,TOB');
        await page.waitForSelector('.result-list li');
        const codes = new Set((await page.locator('.result-ref').allInnerTexts()).map((r) => r.split(/\s\d/)[0]));
        assert([...codes].every((c) => ['Быт', 'Исх', 'Чис', 'Втор', 'Пс', 'Тов'].includes(c)), 'unexpected books in results: ' + [...codes]);
        // whole testament collapses into its short token, and "all" into no param
        await page.click('#scope-btn');
        await page.click('#scope-none');
        await page.check('[data-scope-group$="REV"][data-scope-group^="MAT"]');
        await page.check('[data-scope-group^="1ES"][data-scope-group$="BRN"]'); // the whole non-canonical node (ru: ends with Barnabas)
        await page.click('#scope-done');
        await page.waitForFunction(() => new URL(location.href).searchParams.get('scope') === 'nt,dc');
        await page.click('#scope-btn');
        await page.click('#scope-all');
        await page.click('#scope-done');
        await page.waitForFunction(() => !new URL(location.href).searchParams.has('scope'));
        assert(page.errors.length === 0, page.errors.join('; '));
        await ctx.close();
    });

    await test('non-canonical books: Russian and English, home page, reading, parallel', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/');
        assert(await page.locator('.book-name', { hasText: 'Товит' }).count() === 1, 'Tobit not on the ru home page');
        assert(await page.locator('.book-name', { hasText: '3-я Маккавейская' }).count() === 1, '3 Maccabees not on the ru home page');
        await page.fill('#q', 'Тов 1:1');
        await page.press('#q', 'Enter');
        await page.waitForFunction(() => location.pathname === '/bible/tobit/1/');
        await page.waitForSelector('#v1');
        assert((await page.locator('#v1').innerText()).includes('Книга сказаний Товита'), 'Tobit text');
        await page.goto(BASE + '/bible/en/');
        assert(await page.locator('.book-name', { hasText: 'Tobit' }).count() === 1, 'Tobit not on the en home page');
        assert(await page.locator('.book-name', { hasText: '3 Maccabees' }).count() === 1, '3 Maccabees (WEB) missing on the en home page');
        assert(await page.locator('.book-name', { hasText: '1 Enoch' }).count() === 1, 'Enoch not on the en home page');
        assert(await page.locator('.book-name', { hasText: 'Jubilees' }).count() === 0, 'en must not list Jubilees (Russian only)');
        await page.goto(BASE + '/bible/en/baruch/6/');
        await page.waitForSelector('#v2');
        await page.click('#lang-toggle');
        await page.waitForFunction(() => location.pathname.startsWith('/bible/letter-of-jeremiah/1/'));
        await page.goto(BASE + '/bible/secret-supper-diff/1/#v12');
        await page.waitForSelector('#v12');
        await page.click('#lang-toggle');  // the colour-marked Russian text has no English twin of its own: go to the plain book
        await page.waitForFunction(() => location.pathname === '/bible/en/secret-supper/1/');
        await page.waitForFunction(() => (document.querySelector('#v12') || {}).innerText?.includes('Adam'), null, { timeout: 10000 })
            .catch(() => { throw new Error('English Questions of John v12 should mention Adam'); });
        assert(page.errors.length === 0, page.errors.join('; '));
        await ctx.close();
    });

    await test('pinch zoom shrinks the text and far out it flows into two columns', async () => {
        const { page, ctx } = await newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
        await page.goto(BASE + '/bible/psalms/23/');
        await page.waitForSelector('#v1');
        const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.chapter')).fontSize));
        const cols = () => page.evaluate(() => getComputedStyle(document.querySelector('.chapter')).columnCount);
        const s0 = await size();
        assert(s0 === 18 && (await cols()) !== '2', 'start state');
        // two fingers moving together: distance 200 -> 120 (x0.6)
        const pinch = (d0, d1) => page.evaluate(([a, b]) => {
            const mk = (x, y, id) => new Touch({ identifier: id, target: document.querySelector('#v2'), clientX: x, clientY: y });
            const fire = (type, d) => {
                const touches = [mk(195 - d / 2, 300, 1), mk(195 + d / 2, 300, 2)];
                document.querySelector('#v2').dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : touches, targetTouches: touches, changedTouches: touches, bubbles: true, cancelable: true }));
            };
            fire('touchstart', a);
            for (let i = 1; i <= 5; i++) fire('touchmove', a + (b - a) * i / 5);
            fire('touchend', b);
        }, [d0, d1]);
        await pinch(200, 120);
        const s1 = await size();
        assert(s1 > 9 && s1 < 12, 'font after pinch in: ' + s1);
        assert(await cols() === '2', 'expected two columns at ' + s1 + 'px, got ' + (await cols()));
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bible.settings')).font);
        assert(Math.abs(saved - s1) < 0.6, 'zoom not saved: ' + saved);
        await page.reload();
        await page.waitForSelector('#v1');
        assert(await cols() === '2', 'two columns lost after reload');
        await pinch(120, 260); // spread: bigger again, back to one column
        const s2 = await size();
        assert(s2 > 18 && await cols() !== '2', 'spread should enlarge and drop to one column: ' + s2 + ' / ' + (await cols()));
        // limits
        await pinch(300, 10);
        assert((await size()) >= 8, 'below the minimum');
        assert(page.errors.length === 0, page.errors.join('; '));
        await ctx.close();
    });

    await test('language switch keeps the place across versifications (Пс 22 ↔ Ps 23)', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/psalms/22/#v4');
        await page.waitForSelector('#v4.hl');
        await page.click('#lang-toggle');
        await page.waitForFunction(() => location.pathname === '/bible/en/psalms/23/' && location.hash === '#v4');
        await page.waitForSelector('article.chapter[lang="en"] #v4.hl');
        assert((await page.locator('#v4 .vt').innerText()).includes('valley of the shadow of death'), 'wrong verse');
        assert(await page.locator('#lang-toggle').innerText() === 'RU', 'toggle label');
        await page.click('#lang-toggle');
        await page.waitForFunction(() => location.pathname === '/bible/psalms/22/' && location.hash === '#v4');
        await page.goto(BASE + '/bible/en/romans/16/#v25');
        await page.waitForSelector('#v25.hl');
        await page.click('#lang-toggle');
        await page.waitForFunction(() => location.pathname === '/bible/romans/14/' && location.hash === '#v24');
        await ctx.close();
    });

    await test('English UI has no Russian chrome', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/en/john/1/');
        await page.waitForSelector('.xr');
        const chrome = await page.evaluate(() => {
            const clone = document.body.cloneNode(true);
            clone.querySelectorAll('.vt, .vt2, script').forEach((el) => el.remove());
            return clone.innerText;
        });
        const cyr = chrome.match(/[А-Яа-яЁё]+/g) || [];
        assert(!cyr.length, 'Cyrillic in EN UI: ' + cyr.slice(0, 5).join(' '));
        assert((await page.locator('.xr a').first().innerText()).match(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+/), 'xref not in English');
        await page.click('#settings-btn');
        const settings = await page.locator('#settings').innerText();
        assert(!/[А-Яа-я]/.test(settings), 'Cyrillic in EN settings');
        await ctx.close();
    });

    await test('Russian chapter shows Russian xref names and "ещё" expands them', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/john/3/');
        await page.waitForSelector('#v16 .xr');
        assert((await page.locator('#v16 .xr-label').innerText()) === 'См. также:', 'label');
        const before = await page.locator('#v16 .xr a:visible').count();
        await page.locator('#v16 .xr-toggle').click();
        const after = await page.locator('#v16 .xr a:visible').count();
        assert(before === 5 && after > before, `xrefs ${before} -> ${after}`);
        await page.locator('#v16 .xr a').first().click();
        await page.waitForFunction(() => location.pathname === '/bible/romans/5/' && location.hash === '#v8');
        await page.waitForSelector('#v8.hl');
        await ctx.close();
    });

    await test('parallel mode aligns other-language verses (Рим 14:24 → Rom 16:25)', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/romans/14/');
        await page.waitForSelector('.verse');
        await page.click('#settings-btn');
        await page.check('input[data-set="parallel"]');
        await page.waitForSelector('.chapter.parallel .vt2');
        const v24 = await page.locator('#v24 .vt2').innerText();
        assert(v24.startsWith('Rom 16:25') && v24.includes('Now to him that is of power'), 'v24: ' + v24.slice(0, 60));
        const v1 = await page.locator('#v1 .vt2').innerText();
        assert(v1.startsWith('Him that is weak'), 'v1: ' + v1.slice(0, 40));
        await page.reload();
        await page.waitForSelector('.chapter.parallel');
        await ctx.close();
    });

    await test('bookmarks and "continue reading"', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/matthew/5/#v44');
        await page.waitForSelector('#v44.hl');
        await page.locator('#v44 .vt').click();
        await page.locator('#v44 [data-act="mark"]').click();
        await page.waitForSelector('#v44.marked');
        await page.goto(BASE + '/bible/');
        await page.waitForSelector('.marks li');
        assert((await page.locator('.marks li').first().innerText()).includes('Мф 5:44'), 'bookmark not listed');
        assert((await page.locator('.continue .ref').innerText()).startsWith('Евангелие от Матфея 5'), 'continue reading');
        await page.locator('.marks [data-unmark]').first().click();
        assert(await page.locator('.marks li').count() === 0, 'bookmark not removed');
        await page.click('.continue');
        await page.waitForFunction(() => location.pathname === '/bible/matthew/5/');
        await ctx.close();
    });

    await test('copy and share link', async () => {
        const { page, ctx } = await newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
        await page.goto(BASE + '/bible/john/3/');
        await page.waitForSelector('#v16');
        await page.evaluate(() => { delete Navigator.prototype.share; });
        await page.locator('#v16 .vt').click();
        await page.locator('#v16 [data-act="share"]').click();
        await page.waitForSelector('#toast:not([hidden])');
        const clip = await page.evaluate(() => navigator.clipboard.readText());
        assert(clip.endsWith('/bible/john/3/#v16'), 'clipboard: ' + clip);
        await page.locator('#v16 .vt').click();
        await page.locator('#v16 [data-act="copy"]').click();
        await page.waitForTimeout(200);
        const text = await page.evaluate(() => navigator.clipboard.readText());
        assert(text.startsWith('Ибо так возлюбил Бог мир') && text.endsWith('(Ин 3:16)'), 'copy: ' + text);
        await ctx.close();
    });

    await test('settings: font size, reading mode, dark theme persist', async () => {
        const { page, ctx } = await newPage({ colorScheme: 'light' });
        await page.goto(BASE + '/bible/genesis/1/');
        await page.waitForSelector('.verse');
        await page.click('#settings-btn');
        await page.click('[data-set="font+"]');
        await page.click('[data-set="font+"]');
        await page.check('input[data-set="reading"]');
        await page.check('input[data-set="theme"]');
        await page.reload();
        await page.waitForSelector('.verse');
        const st = await page.evaluate(() => ({
            size: getComputedStyle(document.documentElement).getPropertyValue('--verse-size').trim(),
            reading: document.body.classList.contains('reading'),
            theme: document.documentElement.dataset.theme,
            display: getComputedStyle(document.querySelector('.verse')).display,
        }));
        assert(st.size === '20px' && st.reading && st.theme === 'dark' && st.display === 'inline', JSON.stringify(st));
        await ctx.close();
    });

    await test('keyboard ←/→ move between chapters, across books', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/malachi/4/');
        await page.waitForSelector('.verse');
        const at = (p, h1) => page.waitForFunction(([p, h1]) => location.pathname === p
            && document.querySelector('.chapter-head h1')?.textContent === h1, [p, h1]);
        await page.keyboard.press('ArrowRight');
        await at('/bible/matthew/1/', 'Евангелие от Матфея');
        await page.keyboard.press('ArrowLeft');
        await at('/bible/malachi/4/', 'Малахия');
        await page.goto(BASE + '/bible/acts/28/');
        await page.waitForSelector('.verse');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => location.pathname === '/bible/james/1/'); // Synodal order
        await ctx.close();
    });

    await test('offline: downloaded text reads without network, search explains', async () => {
        const { page, ctx } = await newPage();
        await page.goto(BASE + '/bible/en/');
        await page.waitForSelector('.book');
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload(); // let the SW control the page
        await page.waitForSelector('.book');
        await page.click('#settings-btn');
        await page.click('#offline-btn');
        await page.waitForFunction(() => document.querySelector('#offline-btn')?.textContent.includes('saved'), null, { timeout: 120000 });
        await ctx.setOffline(true);
        await page.goto(BASE + '/bible/en/revelation/22/');
        await page.waitForSelector('#v21');
        assert((await page.locator('#v21 .vt').innerText()).includes('The grace of our Lord'), 'offline chapter text');
        await page.goto(BASE + '/bible/en/?q=love');
        await page.waitForSelector('#results .notice');
        assert((await page.locator('#results').innerText()).includes('needs a connection'), 'offline search message');
        await page.goto(BASE + '/bible/en/');
        await page.fill('#q', 'John 3:16');
        await page.press('#q', 'Enter');
        await page.waitForSelector('#v16.hl');
        await ctx.setOffline(false);
        await ctx.close();
    });

    await test('mobile: no horizontal scroll on home, chapter, parallel, search', async () => {
        const { page, ctx } = await newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
        const urls = ['/bible/', '/bible/psalms/118/', '/bible/en/song-of-songs/1/', '/bible/?q=' + encodeURIComponent('любовь')];
        for (const u of urls) {
            await page.goto(BASE + u);
            await page.waitForSelector('.verse, .book');
            if (u.includes('?q=')) await page.waitForSelector('.result-list li');
            const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
            assert(sw <= w, `${u}: scrollWidth ${sw} > ${w}`);
        }
        await page.evaluate(() => localStorage.setItem('bible.settings', JSON.stringify({ parallel: true })));
        await page.goto(BASE + '/bible/john/1/');
        await page.waitForSelector('.chapter.parallel');
        const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert(sw <= w, `parallel: scrollWidth ${sw} > ${w}`);
        await ctx.close();
    });

    await test('pre-rendered page works without JavaScript', async () => {
        const { page, ctx } = await newPage({ javaScriptEnabled: false });
        await page.goto(BASE + '/bible/john/3/');
        assert((await page.locator('#v16 .vt').innerText()).includes('Ибо так возлюбил Бог мир'), 'no verse text');
        assert((await page.title()).startsWith('Евангелие от Иоанна 3'), 'title: ' + (await page.title()));
        const next = await page.locator('a[rel="next"]').first().getAttribute('href');
        assert(next === '/bible/john/4/', 'next link: ' + next);
        const hreflang = await page.locator('link[hreflang="en"]').getAttribute('href');
        assert(hreflang === 'https://1bitclaw.com/bible/en/john/3/', 'hreflang: ' + hreflang);
        await page.goto(BASE + '/bible/psalms/22/');
        assert((await page.locator('link[hreflang="en"]').getAttribute('href')).endsWith('/bible/en/psalms/23/'), 'psalm hreflang');
        await ctx.close();
    });

    await test('unknown chapter shows a friendly message', async () => {
        const { page, ctx } = await newPage();
        const res = await page.goto(BASE + '/bible/john/99/');
        // Pages serves the site 404 for files that don't exist; the app handles in-app navigation.
        assert(res.status() === 404 || (await page.locator('.notice').count()) > 0, 'status ' + res.status());
        await page.goto(BASE + '/bible/john/1/');
        await page.waitForSelector('.verse');
        await page.evaluate(() => { history.pushState({ idx: 1 }, '', '/bible/john/99/'); dispatchEvent(new PopStateEvent('popstate')); });
        await page.waitForSelector('.notice');
        await ctx.close();
    });

    await browser.close();
    const failed = results.filter((r) => !r[1]).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
})();
