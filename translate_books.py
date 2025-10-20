#!/usr/bin/env python3
"""
Add Russian translations to book names
"""
import json

# Mapping of English to Russian book names
BOOK_NAMES_RU = {
    'Matthew': 'Евангелие от Матфея',
    'Mark': 'Евангелие от Марка',
    'Luke': 'Евангелие от Луки',
    'John': 'Евангелие от Иоанна',
    'Acts': 'Деяния Апостолов',
    'Romans': 'Послание к Римлянам',
    '1 Corinthians': '1-е Коринфянам',
    '2 Corinthians': '2-е Коринфянам',
    'Galatians': 'Послание к Галатам',
    'Ephesians': 'Послание к Ефесянам',
    'Philippians': 'Послание к Филиппийцам',
    'Colossians': 'Послание к Колоссянам',
    '1 Thessalonians': '1-е Фессалоникийцам',
    '2 Thessalonians': '2-е Фессалоникийцам',
    '1 Timothy': '1-е Тимофею',
    '2 Timothy': '2-е Тимофею',
    'Titus': 'Послание к Титу',
    'Philemon': 'Послание к Филимону',
    'Hebrews': 'Послание к Евреям',
    'James': 'Послание Иакова',
    '1 Peter': '1-е Петра',
    '2 Peter': '2-е Петра',
    '1 John': '1-е Иоанна',
    '2 John': '2-е Иоанна',
    '3 John': '3-е Иоанна',
    'Jude': 'Послание Иуды',
    'Revelation': 'Откровение Иоанна'
}

# Load New Testament
with open('new_testament.json', 'r', encoding='utf-8') as f:
    nt_data = json.load(f)

# Add Russian names
for book in nt_data:
    book['name_ru'] = BOOK_NAMES_RU.get(book['name'], book['name'])
    book['name_en'] = book['name']

# Save updated version
with open('new_testament.json', 'w', encoding='utf-8') as f:
    json.dump(nt_data, f, ensure_ascii=False, indent=2)

print("✓ Добавлены русские названия книг")

# Update verses file too
with open('nt_verses.json', 'r', encoding='utf-8') as f:
    verses = json.load(f)

for verse in verses:
    verse['book_ru'] = BOOK_NAMES_RU.get(verse['book'], verse['book'])
    verse['book_en'] = verse['book']

with open('nt_verses.json', 'w', encoding='utf-8') as f:
    json.dump(verses, f, ensure_ascii=False, indent=2)

print("✓ Обновлены стихи с русскими названиями")
print("\nПримеры:")
for i, book in enumerate(nt_data[:5]):
    print(f"  {book['name_en']} → {book['name_ru']}")
