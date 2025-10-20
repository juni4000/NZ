#!/usr/bin/env python3
"""
Add automatic cross-reference detection to Bible verses
Detects patterns like "Matthew 5:14" or "John 3:16" in text
"""
import re
import json

# Book name mappings for both languages
BOOK_NAMES = {
    'ru': {
        'Матфея': 'Matthew', 'Матфей': 'Matthew',
        'Марка': 'Mark', 'Марк': 'Mark',
        'Луки': 'Luke', 'Лука': 'Luke',
        'Иоанна': 'John', 'Иоанн': 'John',
        'Деяния': 'Acts', 'Деян': 'Acts',
        'Римлянам': 'Romans', 'Рим': 'Romans',
        'Коринфянам': '1 Corinthians', '1 Кор': '1 Corinthians', '2 Кор': '2 Corinthians',
        'Галатам': 'Galatians', 'Гал': 'Galatians',
        'Ефесянам': 'Ephesians', 'Еф': 'Ephesians',
        'Филиппийцам': 'Philippians', 'Флп': 'Philippians',
        'Колоссянам': 'Colossians', 'Кол': 'Colossians',
    },
    'en': {
        'Matthew': 'Matthew', 'Matt': 'Matthew', 'Mt': 'Matthew',
        'Mark': 'Mark', 'Mk': 'Mark',
        'Luke': 'Luke', 'Lk': 'Luke',
        'John': 'John', 'Jn': 'John',
        'Acts': 'Acts',
        'Romans': 'Romans', 'Rom': 'Romans',
        'Corinthians': '1 Corinthians', '1 Cor': '1 Corinthians', '2 Cor': '2 Corinthians',
        'Galatians': 'Galatians', 'Gal': 'Galatians',
        'Ephesians': 'Ephesians', 'Eph': 'Ephesians',
        'Philippians': 'Philippians', 'Phil': 'Philippians',
        'Colossians': 'Colossians', 'Col': 'Colossians',
    }
}

# Regex patterns to detect Bible references
# Pattern: Book Chapter:Verse (e.g., "Matthew 5:14", "John 3:16")
REFERENCE_PATTERN = re.compile(
    r'\b([A-Za-zА-Яа-я]+(?:\s+[A-Za-zА-Яа-я]+)?)\s+(\d+):(\d+)(?:-(\d+))?\b'
)

def detect_references(text, language='ru'):
    """
    Detect Bible references in text and return list of matches
    Returns: [(full_match, book, chapter, verse_start, verse_end)]
    """
    matches = []
    for match in REFERENCE_PATTERN.finditer(text):
        book_name = match.group(1)
        chapter = match.group(2)
        verse_start = match.group(3)
        verse_end = match.group(4) or verse_start

        # Try to normalize book name
        book_map = BOOK_NAMES.get(language, {})
        normalized_book = book_map.get(book_name, book_name)

        matches.append({
            'text': match.group(0),
            'book': normalized_book,
            'chapter': int(chapter),
            'verse_start': int(verse_start),
            'verse_end': int(verse_end),
            'start': match.start(),
            'end': match.end()
        })

    return matches

# Test the function
test_texts = [
    "See also Matthew 5:14 for more context",
    "As written in John 3:16, God loved the world",
    "Compare with Romans 8:28-30",
    "Смотри также Иоанна 3:16",
]

print("Testing cross-reference detection:\n")
for text in test_texts:
    refs = detect_references(text, 'en')
    if not refs:
        refs = detect_references(text, 'ru')
    print(f"Text: {text}")
    print(f"Found: {refs}")
    print()

print("\nNote: The current Bible JSON doesn't include cross-references in the text itself.")
print("We can add automatic detection when displaying verses, looking for reference patterns.")
