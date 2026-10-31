#!/usr/bin/env node
// Reference parser cases. Uses the real books.json from a build.
//   node tests/test_refparse.js [built_dir]
const fs = require('fs');
const path = require('path');
const ref = require('../web/refparse.js');

const out = process.argv[2] || path.join(__dirname, '..', '..', '1bitclaw', 'deploy', 'bible');
const books = JSON.parse(fs.readFileSync(path.join(out, 'data', 'books.json'), 'utf8')).books;
const idx = ref.makeIndex(books);

const cases = [
    ['Ин 3:16', ['JHN', 3, 16, 16]],
    ['ин 3,16', ['JHN', 3, 16, 16]],
    ['Иоанна 3:16-18', ['JHN', 3, 16, 18]],
    ['Ев. от Иоанна 3:16', null],
    ['John 3:16', ['JHN', 3, 16, 16]],
    ['Jn 3', ['JHN', 3, null, null]],
    ['1 Кор 13:4-7', ['1CO', 13, 4, 7]],
    ['1Кор 13', ['1CO', 13, null, null]],
    ['1-е Коринфянам 13:4', ['1CO', 13, 4, 4]],
    ['1 Corinthians 13:4–7', ['1CO', 13, 4, 7]],
    ['I Kings 3:5', ['1KI', 3, 5, 5]],
    ['3 Цар 3:5', ['1KI', 3, 5, 5]],
    ['Пс 22', ['PSA', 22, null, null]],
    ['Псалом 22:1', ['PSA', 22, 1, 1]],
    ['Psalm 23', ['PSA', 23, null, null]],
    ['Быт. 1:1', ['GEN', 1, 1, 1]],
    ['Бытие 1', ['GEN', 1, null, null]],
    ['Gen 1:1', ['GEN', 1, 1, 1]],
    ['Песнь песней 2:1', ['SNG', 2, 1, 1]],
    ['Откр 22:21', ['REV', 22, 21, 21]],
    ['Rev 22:21', ['REV', 22, 21, 21]],
    ['Мф 5:44', ['MAT', 5, 44, 44]],
    ['Мат 5:44', ['MAT', 5, 44, 44]],
    ['1 Ин 4:8', ['1JN', 4, 8, 8]],
    ['1 John 4:8', ['1JN', 4, 8, 8]],
    ['Иак 2:17', ['JAS', 2, 17, 17]],
    ['Деян 2', ['ACT', 2, null, null]],
    ['Флп 4:13', ['PHP', 4, 13, 13]],
    ['Ис 53:5', ['ISA', 53, 5, 5]],
    ['Исх 20', ['EXO', 20, null, null]],
    ['Ин 3:18-16', ['JHN', 3, 18, 18]],
    // not references -> null (go to full-text search)
    ['любовь к ближнему', null],
    ['love', null],
    ['вера 3', null],
    ['3:16', null],
    ['', null],
];

let failed = 0;
for (const [input, want] of cases) {
    const r = ref.parse(input, idx);
    const got = r ? [r.code, r.c, r.v1, r.v2] : null;
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) { failed++; console.log(`FAIL ${JSON.stringify(input)}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}

// every alias of every book must parse back to that book
let aliasFail = 0;
for (const b of books) for (const a of b.aliases) {
    const r = ref.parse(`${a} 1`, idx);
    if (!r || r.code !== b.code) { aliasFail++; if (aliasFail < 10) console.log(`FAIL alias ${a} -> ${r && r.code}, want ${b.code}`); }
}

console.log(`${cases.length - failed}/${cases.length} cases, alias failures: ${aliasFail}`);
process.exit(failed || aliasFail ? 1 : 0);
