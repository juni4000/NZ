# Библия — 1bitclaw.com/bible

Читалка и поиск по всей Библии: **Синодальный перевод** и **King James Version**.

- 66 книг, 1189 глав. 31 169 стихов в RU (синодальная нумерация) и 31 102 в EN (нумерация KJV).
- Ссылки на любое место: `/bible/john/3/#v16`, `/bible/en/psalms/23/`. Работают перезагрузка и кнопка «Назад».
- Поиск:
  - по смыслу (эмбеддинги плюс совпадение основ слов);
  - по точному тексту (все слова или «фраза в кавычках»);
  - по ссылке («Ин 3:16», «1 Кор 13:4-7», «Ps 23»);
  - фильтр по Завету или книге, кнопка «показать ещё».
- 340 тысяч перекрёстных ссылок OpenBible, пересчитанных в синодальную нумерацию.
- Параллельное чтение RU/EN со сведением нумераций (Пс 22 ↔ Ps 23, Рим 14:24 ↔ Rom 16:25).
- Прочее:
  - закладки, «продолжить чтение», «поделиться стихом»;
  - размер шрифта, режим чтения, тёмная тема;
  - офлайн (PWA, текст выбранного языка целиком).
- Отдельная HTML-страница на каждую главу (title, description, canonical, hreflang) и `sitemap.xml`.

## Источники

Все источники лежат в `sources/`, обновляются через `sources/fetch_sources.sh`.

| Файл | Откуда | Лицензия |
|---|---|---|
| `russyn_vpl.txt` | [ebible.org/russyn](https://ebible.org/Scriptures/russyn_vpl.zip): Синодальный перевод | Public Domain |
| `eng-kjv_vpl.txt` | [ebible.org/eng-kjv](https://ebible.org/Scriptures/eng-kjv_vpl.zip): King James Version | Public Domain |
| `vrs_rsc.json`, `vrs_eng.json` | [Copenhagen Alliance versification mappings](https://github.com/Copenhagen-Alliance/versification-specification) | CC-BY-SA |
| `openbible_cross_references.txt` | [openbible.info](https://www.openbible.info/labs/cross-references/) | CC-BY |

Почему не прежний `ru_synodal.json` (thiagobodruk): в нём не хватало 834 стихов (70 из них в НЗ), стихи были склеены («(3:2)» внутри текста), а нумерация не соответствовала ни синодальной, ни KJV. В ebible тоже нашлись огрехи: 25 стихов содержали латинские буквы-двойники внутри русских слов. Их исправляет `bible_data.clean_text`, а тест следит, чтобы они не вернулись.

## Устройство

```
books.py            метаданные 66 книг: коды, slug, названия ru/en, сокращения для разбора ссылок
bible_data.py       загрузка текстов, перевод нумерации ru↔en через "org", перекрёстные ссылки
build_static.py     сборка сайта → ../1bitclaw/deploy/bible (≈4,8 тыс. файлов, ≈53 MB)
web/                фронтенд: index.html (шаблон), app.js, refparse.js, style.css, sw.js, icon.svg
search_api/         сервер поиска (Hetzner, bible-search.service, :8811)
  export_embeddings.py  эмбеддинги всех стихов (≈3 мин на ноутбуке) → emb_*.npy, verses_*.json
  server.py             /search?q&lang&mode=sem|text&scope=all|ot|nt|<BOOK>&n&offset, /health
  deploy.sh             rsync + venv + systemd
tests/              см. ниже
```

Каждый перевод хранится в своей нумерации. Файл главы `data/<lang>/<slug>/<c>.json` содержит:
- `v` — стихи;
- `x` — перекрёстные ссылки в нумерации этого языка;
- `m` — соответствие стиха в другом переводе; хранится только там, где оно отличается от тождественного.

## Сборка и деплой

```bash
python3 search_api/export_embeddings.py      # только если менялся текст
python3 build_static.py                      # → ../1bitclaw/deploy/bible
python3 tests/test_data.py && node tests/test_refparse.js
search_api/deploy.sh                         # сервер поиска
# сайт: деплой 1bitclaw на Cloudflare Pages (см. 1bitclaw/CLAUDE.md)
python3 tests/check_live.py && python3 tests/test_api.py https://api.1bitclaw.com/bible
```

## Тесты

| Тест | Что проверяет |
|---|---|
| `tests/test_data.py [dir]` | <ul><li>тексты против спецификаций нумерации, пустые стихи, мусорные символы, латиница в русском;</li><li>все соответствия ru↔en;</li><li>все 558 тыс. перекрёстных ссылок в собранных данных;</li><li>все ссылки, `hreflang` и адреса sitemap в 2 380 HTML-страницах</li></ul> |
| `tests/test_refparse.js [dir]` | разбор ссылок, каждое сокращение каждой книги |
| `tests/test_api.py [base]` | <ul><li>контрольные запросы поиска по смыслу (нужный стих в топ-3);</li><li>точный текст, фильтры, пагинация;</li><li>мусорные параметры, CORS</li></ul> |
| `tests/e2e.cjs [base]` | 17 сценариев в Playwright: <ul><li>навигация и «Назад», поиск, смена языка с пересчётом нумерации;</li><li>параллельный режим, закладки, «поделиться», настройки;</li><li>офлайн, мобильная ширина, страница без JS</li></ul> |
| `tests/check_live.py [origin]` | после деплоя: все 2 380 адресов из sitemap, выборка JSON, редиректы, robots |

Локально: `python3 -m http.server 8000` в папке, где лежит `bible/` (собранной с `--search-url http://localhost:8811/search`), плюс `python3 search_api/server.py`.

## Устаревшее

`app.py`, `static/`, `templates/`, `search_nt.py`, `build_vector_db*.py`, `extract_*.py`, `*_cross_references*`, `new_testament*.json`, `nt_verses*.json`, `ru_synodal.json`, `en_kjv.json`, `chroma_db/` — первый прототип (только НЗ, Flask + ChromaDB). Новая сборка их не использует.
