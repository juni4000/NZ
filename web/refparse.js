// Bible reference parser: "Ин 3:16", "1 Кор 13:4-7", "Psalm 23", "Быт. 1,1".
// Works in the browser (window.BibleRef) and in Node (module.exports) so the
// tests can run it without a browser.
(function (root) {
    function normAlias(s) {
        s = s.toLowerCase().replace(/ё/g, 'е');
        s = s.replace(/^([1-4])\s*-?\s*(?:ое|ая|е|я)?\s*(?=[^\d\s.-])/, '$1');
        s = s.replace(/^(iv|i{1,3})\s+/, (m, r) => (r === 'iv' ? '4' : String(r.length)));
        return s.replace(/[\s.\-]/g, '');
    }

    // books: [{code, aliases: [...]}] from data/books.json
    function makeIndex(books) {
        const idx = new Map();
        for (const b of books) for (const a of b.aliases) idx.set(a, b.code);
        return idx;
    }

    // Returns {code, c, v1, v2} (v1/v2 null for a whole chapter) or null.
    function parse(input, index) {
        const m = String(input).trim().match(
            /^((?:[1-4]|i{1,3}|iv)?\s*-?\s*(?:ое|ая|е|я)?\s*[a-zа-яё][a-zа-яё.\s]*?)\.?\s*(\d{1,3})(?:\s*[:,.]\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)?\s*$/i
        );
        if (!m) return null;
        const code = index.get(normAlias(m[1]));
        if (!code) return null;
        const c = parseInt(m[2], 10);
        const v1 = m[3] ? parseInt(m[3], 10) : null;
        let v2 = m[4] ? parseInt(m[4], 10) : v1;
        if (v1 !== null && v2 < v1) v2 = v1;
        return { code, c, v1, v2 };
    }

    const api = { normAlias, makeIndex, parse };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.BibleRef = api;
})(typeof window !== 'undefined' ? window : globalThis);
