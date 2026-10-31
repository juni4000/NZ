"""
Book metadata for the 66-book canon: USFM code, OpenBible (OSIS) abbreviation,
URL slug, display names in both languages, and aliases for reference parsing.

Order of BOOKS is the KJV/Protestant order (also the order of the source
texts). RU_ORDER is the Synodal order, where the catholic epistles follow Acts.
"""

# code, osis, slug, en name, en short, ru name, ru short, extra aliases
_RAW = [
    ("GEN", "Gen", "genesis", "Genesis", "Gen", "Бытие", "Быт", "gn ge бт"),
    ("EXO", "Exod", "exodus", "Exodus", "Exod", "Исход", "Исх", "ex exo"),
    ("LEV", "Lev", "leviticus", "Leviticus", "Lev", "Левит", "Лев", "lv le лв"),
    ("NUM", "Num", "numbers", "Numbers", "Num", "Числа", "Чис", "nm nu чс числ"),
    ("DEU", "Deut", "deuteronomy", "Deuteronomy", "Deut", "Второзаконие", "Втор", "dt de вт"),
    ("JOS", "Josh", "joshua", "Joshua", "Josh", "Иисус Навин", "Нав", "jos js иисуснавин навин иис"),
    ("JDG", "Judg", "judges", "Judges", "Judg", "Судьи", "Суд", "jdg jg судей"),
    ("RUT", "Ruth", "ruth", "Ruth", "Ruth", "Руфь", "Руф", "ru rth"),
    ("1SA", "1Sam", "1-samuel", "1 Samuel", "1 Sam", "1-я Царств", "1 Цар", "1sa 1sm 1samuel 1царств 1цар"),
    ("2SA", "2Sam", "2-samuel", "2 Samuel", "2 Sam", "2-я Царств", "2 Цар", "2sa 2sm 2samuel 2царств 2цар"),
    ("1KI", "1Kgs", "1-kings", "1 Kings", "1 Kgs", "3-я Царств", "3 Цар", "1ki 1kgs 1kings 3царств 3цар"),
    ("2KI", "2Kgs", "2-kings", "2 Kings", "2 Kgs", "4-я Царств", "4 Цар", "2ki 2kgs 2kings 4царств 4цар"),
    ("1CH", "1Chr", "1-chronicles", "1 Chronicles", "1 Chr", "1-я Паралипоменон", "1 Пар", "1ch 1chr 1chron 1паралипоменон 1пар"),
    ("2CH", "2Chr", "2-chronicles", "2 Chronicles", "2 Chr", "2-я Паралипоменон", "2 Пар", "2ch 2chr 2chron 2паралипоменон 2пар"),
    ("EZR", "Ezra", "ezra", "Ezra", "Ezra", "Ездра", "Езд", "ezr ездры 1ездры 1езд"),
    ("NEH", "Neh", "nehemiah", "Nehemiah", "Neh", "Неемия", "Неем", "ne неемии"),
    ("EST", "Esth", "esther", "Esther", "Esth", "Есфирь", "Есф", "es est есфири"),
    ("JOB", "Job", "job", "Job", "Job", "Иов", "Иов", "jb иова"),
    ("PSA", "Ps", "psalms", "Psalms", "Ps", "Псалтирь", "Пс", "psa psalm pss psm пс псал псалом псалмы псалтырь"),
    ("PRO", "Prov", "proverbs", "Proverbs", "Prov", "Притчи", "Притч", "pr prv pro прит притчи"),
    ("ECC", "Eccl", "ecclesiastes", "Ecclesiastes", "Eccl", "Екклесиаст", "Еккл", "ec ecc qoh екк"),
    ("SNG", "Song", "song-of-songs", "Song of Solomon", "Song", "Песнь песней", "Песн", "sng sos songofsongs songofsolomon canticles песнь песнипесней"),
    ("ISA", "Isa", "isaiah", "Isaiah", "Isa", "Исаия", "Ис", "is исаии иса"),
    ("JER", "Jer", "jeremiah", "Jeremiah", "Jer", "Иеремия", "Иер", "je jr иеремии"),
    ("LAM", "Lam", "lamentations", "Lamentations", "Lam", "Плач Иеремии", "Плач", "la плачиеремии"),
    ("EZK", "Ezek", "ezekiel", "Ezekiel", "Ezek", "Иезекииль", "Иез", "eze ezk иезекииля"),
    ("DAN", "Dan", "daniel", "Daniel", "Dan", "Даниил", "Дан", "dn da даниила"),
    ("HOS", "Hos", "hosea", "Hosea", "Hos", "Осия", "Ос", "ho осии"),
    ("JOL", "Joel", "joel", "Joel", "Joel", "Иоиль", "Иоил", "jl joe иоиля"),
    ("AMO", "Amos", "amos", "Amos", "Amos", "Амос", "Ам", "am амоса"),
    ("OBA", "Obad", "obadiah", "Obadiah", "Obad", "Авдий", "Авд", "ob oba авдия"),
    ("JON", "Jonah", "jonah", "Jonah", "Jonah", "Иона", "Ион", "jnh jon ионы"),
    ("MIC", "Mic", "micah", "Micah", "Mic", "Михей", "Мих", "mi михея"),
    ("NAM", "Nah", "nahum", "Nahum", "Nah", "Наум", "Наум", "na наума"),
    ("HAB", "Hab", "habakkuk", "Habakkuk", "Hab", "Аввакум", "Авв", "hb аввакума"),
    ("ZEP", "Zeph", "zephaniah", "Zephaniah", "Zeph", "Софония", "Соф", "zep zp софонии"),
    ("HAG", "Hag", "haggai", "Haggai", "Hag", "Аггей", "Агг", "hg аггея"),
    ("ZEC", "Zech", "zechariah", "Zechariah", "Zech", "Захария", "Зах", "zec zc захарии"),
    ("MAL", "Mal", "malachi", "Malachi", "Mal", "Малахия", "Мал", "ml малахии"),
    ("MAT", "Matt", "matthew", "Matthew", "Matt", "Евангелие от Матфея", "Мф", "mt mat матфея матфей матф мат"),
    ("MRK", "Mark", "mark", "Mark", "Mark", "Евангелие от Марка", "Мк", "mk mrk mr марка марк мар"),
    ("LUK", "Luke", "luke", "Luke", "Luke", "Евангелие от Луки", "Лк", "lk luk lu луки лука лук"),
    ("JHN", "John", "john", "John", "John", "Евангелие от Иоанна", "Ин", "jn jhn joh иоанна иоанн иоан"),
    ("ACT", "Acts", "acts", "Acts", "Acts", "Деяния апостолов", "Деян", "ac act деяния деяния апостолов"),
    ("ROM", "Rom", "romans", "Romans", "Rom", "Послание к Римлянам", "Рим", "ro rm римлянам"),
    ("1CO", "1Cor", "1-corinthians", "1 Corinthians", "1 Cor", "1-е Коринфянам", "1 Кор", "1co 1cor 1corinthians 1коринфянам 1кор"),
    ("2CO", "2Cor", "2-corinthians", "2 Corinthians", "2 Cor", "2-е Коринфянам", "2 Кор", "2co 2cor 2corinthians 2коринфянам 2кор"),
    ("GAL", "Gal", "galatians", "Galatians", "Gal", "Послание к Галатам", "Гал", "ga галатам"),
    ("EPH", "Eph", "ephesians", "Ephesians", "Eph", "Послание к Ефесянам", "Еф", "ep ефесянам ефес"),
    ("PHP", "Phil", "philippians", "Philippians", "Phil", "Послание к Филиппийцам", "Флп", "php pp филиппийцам фил флп"),
    ("COL", "Col", "colossians", "Colossians", "Col", "Послание к Колоссянам", "Кол", "co колоссянам"),
    ("1TH", "1Thess", "1-thessalonians", "1 Thessalonians", "1 Thess", "1-е Фессалоникийцам", "1 Фес", "1th 1thes 1thess 1thessalonians 1фессалоникийцам 1фес"),
    ("2TH", "2Thess", "2-thessalonians", "2 Thessalonians", "2 Thess", "2-е Фессалоникийцам", "2 Фес", "2th 2thes 2thess 2thessalonians 2фессалоникийцам 2фес"),
    ("1TI", "1Tim", "1-timothy", "1 Timothy", "1 Tim", "1-е Тимофею", "1 Тим", "1ti 1tim 1timothy 1тимофею 1тим"),
    ("2TI", "2Tim", "2-timothy", "2 Timothy", "2 Tim", "2-е Тимофею", "2 Тим", "2ti 2tim 2timothy 2тимофею 2тим"),
    ("TIT", "Titus", "titus", "Titus", "Titus", "Послание к Титу", "Тит", "ti tit титу"),
    ("PHM", "Phlm", "philemon", "Philemon", "Phlm", "Послание к Филимону", "Флм", "phm pm филимону филим"),
    ("HEB", "Heb", "hebrews", "Hebrews", "Heb", "Послание к Евреям", "Евр", "he евреям"),
    ("JAS", "Jas", "james", "James", "Jas", "Послание Иакова", "Иак", "jm jas иакова иаков"),
    ("1PE", "1Pet", "1-peter", "1 Peter", "1 Pet", "1-е Петра", "1 Пет", "1pe 1pet 1pt 1peter 1петра 1пет"),
    ("2PE", "2Pet", "2-peter", "2 Peter", "2 Pet", "2-е Петра", "2 Пет", "2pe 2pet 2pt 2peter 2петра 2пет"),
    ("1JN", "1John", "1-john", "1 John", "1 John", "1-е Иоанна", "1 Ин", "1jn 1jo 1jhn 1john 1иоанна 1ин 1иоан"),
    ("2JN", "2John", "2-john", "2 John", "2 John", "2-е Иоанна", "2 Ин", "2jn 2jo 2jhn 2john 2иоанна 2ин 2иоан"),
    ("3JN", "3John", "3-john", "3 John", "3 John", "3-е Иоанна", "3 Ин", "3jn 3jo 3jhn 3john 3иоанна 3ин 3иоан"),
    ("JUD", "Jude", "jude", "Jude", "Jude", "Послание Иуды", "Иуд", "jud jd иуды иуда"),
    ("REV", "Rev", "revelation", "Revelation", "Rev", "Откровение", "Откр", "re rv apocalypse откровение апокалипсис апок"),
]

RU_ORDER_NT = [
    "MAT", "MRK", "LUK", "JHN", "ACT", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD",
    "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "REV",
]


def norm_alias(s):
    """Lowercase, ё->е, drop spaces/dots/hyphens and ordinal suffixes (1-е, 2-я)."""
    import re
    s = s.lower().replace("ё", "е")
    s = re.sub(r"^([1-4])\s*-?\s*(?:е|я|ое|ая|ое)?\s*(?=[^\d\s.-])", r"\1", s)
    s = re.sub(r"^(i{1,3}|iv)\s+", lambda m: str(len(m.group(1)) if m.group(1) != "iv" else 4), s)
    return re.sub(r"[\s.\-]", "", s)


BOOKS = []
for i, (code, osis, slug, en, en_short, ru, ru_short, extra) in enumerate(_RAW):
    aliases = {norm_alias(a) for a in (code, osis, slug, en, en_short, ru, ru_short, *extra.split())}
    BOOKS.append({
        "code": code, "osis": osis, "slug": slug, "idx": i, "nt": i >= 39,
        "en": en, "en_short": en_short, "ru": ru, "ru_short": ru_short,
        "aliases": sorted(aliases),
    })

BY_CODE = {b["code"]: b for b in BOOKS}
BY_OSIS = {b["osis"]: b for b in BOOKS}
BY_SLUG = {b["slug"]: b for b in BOOKS}
RU_ORDER = [b["code"] for b in BOOKS[:39]] + RU_ORDER_NT
EN_ORDER = [b["code"] for b in BOOKS]

assert len(BOOKS) == 66 and sorted(RU_ORDER) == sorted(EN_ORDER)

_alias_owner = {}
for b in BOOKS:
    for a in b["aliases"]:
        assert _alias_owner.setdefault(a, b["code"]) == b["code"], f"alias {a!r}: {_alias_owner[a]} vs {b['code']}"
