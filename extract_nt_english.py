import json

# New Testament - books from index 39 (Matthew) to 65 (Revelation)
# Bible has 66 books: 39 Old Testament (0-38), 27 New Testament (39-65)

with open('en_kjv.json', encoding='utf-8-sig') as f:
    bible = json.load(f)

# Extract only New Testament
new_testament_en = bible[39:]

# Add English book names
for book in new_testament_en:
    book['name_en'] = book['name']
    book['name_ru'] = book['name']  # Will be the same for now

# Save to separate file
with open('new_testament_en.json', 'w', encoding='utf-8') as f:
    json.dump(new_testament_en, f, ensure_ascii=False, indent=2)

# Create flat list of all verses for analysis
verses = []
for book_idx, book in enumerate(new_testament_en):
    book_name = book['name']
    for chapter_idx, chapter in enumerate(book['chapters']):
        for verse_idx, verse_text in enumerate(chapter):
            verse_ref = f"{book_name} {chapter_idx+1}:{verse_idx+1}"
            verses.append({
                'reference': verse_ref,
                'text': verse_text,
                'book': book_name,
                'chapter': chapter_idx + 1,
                'verse': verse_idx + 1,
                'language': 'en'
            })

with open('nt_verses_en.json', 'w', encoding='utf-8') as f:
    json.dump(verses, f, ensure_ascii=False, indent=2)

print(f"Extracted {len(new_testament_en)} New Testament books")
print(f"Total {len(verses)} verses")
print(f"Books: {[book['name'] for book in new_testament_en]}")
