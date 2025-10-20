import json

# Новый Завет - книги с индекса 39 (Матфей) до 65 (Откровение)
# В Библии 66 книг: 39 Ветхий Завет (0-38), 27 Новый Завет (39-65)

with open('ru_synodal.json', encoding='utf-8-sig') as f:
    bible = json.load(f)

# Извлекаем только Новый Завет
new_testament = bible[39:]

# Сохраняем в отдельный файл
with open('new_testament.json', 'w', encoding='utf-8') as f:
    json.dump(new_testament, f, ensure_ascii=False, indent=2)

# Создаем текстовый файл с плоским списком всех стихов для анализа
verses = []
for book_idx, book in enumerate(new_testament):
    book_name = book['name']
    for chapter_idx, chapter in enumerate(book['chapters']):
        for verse_idx, verse_text in enumerate(chapter):
            verse_ref = f"{book_name} {chapter_idx+1}:{verse_idx+1}"
            verses.append({
                'reference': verse_ref,
                'text': verse_text,
                'book': book_name,
                'chapter': chapter_idx + 1,
                'verse': verse_idx + 1
            })

with open('nt_verses.json', 'w', encoding='utf-8') as f:
    json.dump(verses, f, ensure_ascii=False, indent=2)

print(f"Извлечено {len(new_testament)} книг Нового Завета")
print(f"Всего {len(verses)} стихов")
print(f"Книги: {[book['name'] for book in new_testament]}")
