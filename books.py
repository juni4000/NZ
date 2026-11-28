"""
Book metadata for the 66-book canon: USFM code, OpenBible (OSIS) abbreviation,
URL slug, display names in both languages, and aliases for reference parsing.

Order of BOOKS is the KJV/Protestant order (also the order of the source
texts). RU_ORDER is the Synodal order, where the catholic epistles follow Acts.

After the 66 canonical books come 26 non-canonical books, group "dc": the 11
"неканонические" books of the Synodal Bible / KJV Apocrypha, more deuterocanon
(additions to Esther/Daniel, Manasseh, Psalm 151, 4 Maccabees), pseudepigrapha
(Enoch, Jubilees) and apostolic fathers. They are listed last so that the canon
keeps its order. Some exist in one language only (EN_MISSING, RU_MISSING).
"""

import re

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
    # ── non-canonical books (Synodal numbering of names; KJV Apocrypha on the English side) ──
    ("1ES", "1Esd", "1-esdras", "1 Esdras", "1 Esd", "2-я Ездры", "2 Езд", "1esd 1esdras 2ездры 2езд 2ез"),
    ("TOB", "Tob", "tobit", "Tobit", "Tob", "Товит", "Тов", "tb tobias товита товия"),
    ("JDT", "Jdt", "judith", "Judith", "Jdt", "Иудифь", "Иудиф", "jdth judit иудифи"),
    ("WIS", "Wis", "wisdom-of-solomon", "Wisdom of Solomon", "Wis", "Премудрость Соломона", "Прем", "ws wisdom wisofsol премудрость премудростисоломона премудр"),
    ("SIR", "Sir", "sirach", "Sirach", "Sir", "Премудрость Иисуса, сына Сирахова", "Сир", "ecclus ecclesiasticus сирах сираха сирахова"),
    ("BAR", "Bar", "baruch", "Baruch", "Bar", "Книга пророка Варуха", "Вар", "варух варуха"),
    ("LJE", "EpJer", "letter-of-jeremiah", "Letter of Jeremiah", "Ep Jer", "Послание Иеремии", "Посл Иер", "epjer letterofjeremiah letjer послиер посланиеиеремии"),
    ("1MA", "1Macc", "1-maccabees", "1 Maccabees", "1 Macc", "1-я Маккавейская", "1 Макк", "1ma 1mac 1macc 1maccabees 1маккавейская 1макк 1мак"),
    ("2MA", "2Macc", "2-maccabees", "2 Maccabees", "2 Macc", "2-я Маккавейская", "2 Макк", "2ma 2mac 2macc 2maccabees 2маккавейская 2макк 2мак"),
    ("3MA", "3Macc", "3-maccabees", "3 Maccabees", "3 Macc", "3-я Маккавейская", "3 Макк", "3ma 3mac 3macc 3maccabees 3маккавейская 3макк 3мак"),
    ("4ES", "2Esd", "2-esdras", "2 Esdras", "2 Esd", "3-я Ездры", "3 Езд", "2esd 2esdras 3ездры 3езд 3ез"),
    # more deuterocanon (Greek Bible / Orthodox); no Synodal text of the additions to Esther, Daniel, Psalm 151
    ("ESG", "AddEsth", "additions-to-esther", "Additions to Esther", "Add Esth", "Дополнения к книге Есфири", "Доп Есф", "esg addesth restofesther дополнениякесфири допесф"),
    ("S3Y", "PrAzar", "prayer-of-azariah", "Prayer of Azariah and Song of the Three", "Pr Azar", "Молитва Азарии и песнь трёх отроков", "Азар", "s3y pra prazar songofthreechildren молитваазарии песньтрехотроков"),
    ("SUS", "Sus", "susanna", "Susanna", "Sus", "Сусанна", "Сус", "susanna сусанны"),
    ("BEL", "Bel", "bel-and-the-dragon", "Bel and the Dragon", "Bel", "Вил и дракон", "Вил", "belandthedragon виля вилидракон"),
    ("MAN", "PrMan", "prayer-of-manasseh", "Prayer of Manasseh", "Pr Man", "Молитва Манассии", "Мол Ман", "man prman prayerofmanasses молитваманассии молман"),
    ("PS2", "Ps151", "psalm-151", "Psalm 151", "Ps 151", "Псалом 151", "Пс 151", "ps2 ps151 psalm151 пс151 псалом151"),
    ("4MA", "4Macc", "4-maccabees", "4 Maccabees", "4 Macc", "4-я Маккавейская", "4 Макк", "4ma 4mac 4macc 4maccabees 4маккавейская 4макк 4мак"),
    # ── pseudepigrapha ──
    ("ENO", "1En", "1-enoch", "1 Enoch", "1 En", "Книга Еноха", "Ен", "eno enoch 1enoch 1en енох еноха книгаеноха"),
    ("JUB", "Jub", "jubilees", "Jubilees", "Jub", "Книга Юбилеев", "Юб", "jubilees littlegenesis юбилеев юбилеи малоебытие"),
    ("VIS", "VisIsa", "vision-of-isaiah", "Vision of Isaiah (Ascension of Isaiah 6-11)", "Vision Isa", "Видение Исайи (Вознесение Исайи 6–11), перевод проекта", "Вид Исайи", "visionofisaiah ascensionofisaiah visioisaiae вознесениеисайи видениеисаии видениеисайи"),
    ("SSJ", "SecSupper", "secret-supper", "Questions of John, Book of the Secret Supper, unofficial translation", "Questions of John", "Вопросы Иоанна, Книга Тайной вечери, неофициальный перевод", "Вопр Иоан", "interrogatioiohannis questionsofjohn secretsupper secretbookofjohn вопросыиоанна вопрошаниеиоанна тайнаякнигаиоанна тайнаявечеря"),
    ("SSR", "SecSupperDiff", "secret-supper-diff", "Questions of John, Russian text with divergences marked", "Questions of John diff", "Вопросы Иоанна, красным расхождения с латинским текстом, зелёным недостающее в русском, коричневым комментарии автора сайта", "Вопр Иоан расх.", "secretsupperdiff questionsofjohndiff вопросыиоаннарасхождения тайнаякнигаиоаннарасхождения"),
    ("RIT", "CathRit", "cathar-ritual", "Cathar Ritual, Occitan ritual of Lyon, project translation", "Cathar Ritual", "Катарский ритуал, окситанский ритуал Лиона, перевод проекта", "Кат ритуал", "catharritual cathars ritual consolamentum катарскийритуал консоламентум ритуалкатаров"),
    # ── apostolic fathers ──
    ("DID", "Did", "didache", "Didache", "Did", "Дидахе", "Дид", "didache учениедвенадцатиапостолов дидахи"),
    ("BRN", "Barn", "barnabas", "Epistle of Barnabas", "Barn", "Послание Варнавы", "Варн", "barn barnabas варнавы варнава"),
    ("1CL", "1Clem", "1-clement", "1 Clement", "1 Clem", "1-е послание Климента", "1 Клим", "1clem 1clement 1климента 1клим"),
    ("2CL", "2Clem", "2-clement", "2 Clement", "2 Clem", "2-е послание Климента", "2 Клим", "2clem 2clement 2климента 2клим"),
    ("HER", "Herm", "shepherd-of-hermas", "Shepherd of Hermas", "Herm", "Пастырь Ерма", "Ерм", "herm hermas shepherd ерма ерм пастырьермы"),
    # ── about the Barbelo-Gnostic teaching behind the Apocryphon of John (whose own text has no free translation) ──
    ("IRE", "IrenHaer", "irenaeus-against-heresies-1-29", "Irenaeus, Against Heresies I.29", "Iren Haer 1.29", "Ириней Лионский. Против ересей, I.29 (барбелиты)", "Ириней", "irenaeus ириней иринея противересей adversushaereses"),
]

N_CANON = 66

RU_ORDER_NT = [
    "MAT", "MRK", "LUK", "JHN", "ACT", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD",
    "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "REV",
]


def norm_alias(s):
    """Lowercase, ё->е, drop spaces/dots/hyphens and ordinal suffixes (1-е, 2-я)."""
    s = s.lower().replace("ё", "е")
    s = re.sub(r"^([1-4])\s*-?\s*(?:е|я|ое|ая|ое)?\s*(?=[^\d\s.-])", r"\1", s)
    s = re.sub(r"^(i{1,3}|iv)\s+", lambda m: str(len(m.group(1)) if m.group(1) != "iv" else 4), s)
    return re.sub(r"[\s.,\-]", "", s)


BOOKS = []
for i, (code, osis, slug, en, en_short, ru, ru_short, extra) in enumerate(_RAW):
    aliases = {norm_alias(a) for a in (code, osis, slug, en, en_short, ru, ru_short, *extra.split())}
    # "ps151" / "s3y" cannot be told apart from "Ps 151" (psalm 151) by the reference parser
    aliases = {a for a in aliases if not re.match(r"\D+\d", a)}
    BOOKS.append({
        "code": code, "osis": osis, "slug": slug, "idx": i, "nt": 39 <= i < N_CANON, "dc": i >= N_CANON,
        "grp": "ot" if i < 39 else "nt" if i < N_CANON else "dc",
        "en": en, "en_short": en_short, "ru": ru, "ru_short": ru_short,
        "aliases": sorted(aliases),
    })

BY_CODE = {b["code"]: b for b in BOOKS}
BY_OSIS = {b["osis"]: b for b in BOOKS}
BY_SLUG = {b["slug"]: b for b in BOOKS}
DC_CODES = [b["code"] for b in BOOKS[N_CANON:]]
# Books a translation does not have at all. The KJV prints the Letter of Jeremiah as Baruch 6;
# the Synodal Bible has no additions to Esther/Daniel or Psalm 151 and no Russian text of the
# apostolic fathers/Jubilees was available (see sources/fetch_extra.py for what is covered).
EN_MISSING = {"LJE", "JUB", "SSR"}
RU_MISSING = {"ESG", "PS2", "1CL", "2CL", "HER", "IRE"}
RU_ORDER = [c for c in [b["code"] for b in BOOKS[:39]] + RU_ORDER_NT + DC_CODES if c not in RU_MISSING]
EN_ORDER = [b["code"] for b in BOOKS if b["code"] not in EN_MISSING]

assert len(BOOKS) == 96 and sorted(RU_ORDER) == sorted(set(b["code"] for b in BOOKS) - RU_MISSING)

_alias_owner = {}
for b in BOOKS:
    for a in b["aliases"]:
        assert _alias_owner.setdefault(a, b["code"]) == b["code"], f"alias {a!r}: {_alias_owner[a]} vs {b['code']}"
