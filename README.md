# Векторный поиск по Новому Завету

Локальная векторная база данных для семантического поиска и анализа текстов Нового Завета на русском языке (Синодальный перевод).

## Что создано

- **7883 стиха** Нового Завета в векторной базе данных
- **Семантический поиск** - найдите стихи по смыслу, а не по точному совпадению слов
- **Анализ распределения** - посмотрите, в каких книгах чаще встречается интересующая вас тема

## Структура файлов

- `ru_synodal.json` - полная Библия на русском (Синодальный перевод)
- `new_testament.json` - только Новый Завет (27 книг)
- `nt_verses.json` - все стихи Нового Завета в плоском формате
- `chroma_db/` - векторная база данных ChromaDB
- `search_nt.py` - скрипт для поиска и анализа

## Использование

### Web-интерфейс (рекомендуется)

Запустите веб-приложение:

```bash
python3 app.py
```

Откройте в браузере: http://localhost:5000

**Возможности:**
- 🔍 Семантический поиск по стихам
- 📖 Просмотр полных глав при клике на результат
- ⬅️ Навигация "Назад" для возврата к поиску
- ➡️ Переход между главами (предыдущая/следующая)
- 📚 Список всех книг Нового Завета
- 📋 Копирование стихов по клику

### Командная строка

```bash
python3 search_nt.py "любовь к ближнему"
python3 search_nt.py "вера и надежда"
python3 search_nt.py "второе пришествие Христа"
python3 search_nt.py "прощение грехов"
```

### Примеры запросов

- `"спасение через веру"` - найдёт стихи о спасении и вере
- `"молитва за врагов"` - найдёт учение о прощении
- `"дары Святого Духа"` - найдёт упоминания даров
- `"любовь Бога к людям"` - найдёт стихи о Божьей любви

## Технологии

- **ChromaDB** - векторная база данных
- **Sentence Transformers** - создание эмбеддингов
- **paraphrase-multilingual-MiniLM-L12-v2** - многоязычная модель для русского языка

## Пересоздание базы данных

Если нужно пересоздать базу:

```bash
python3 build_vector_db.py
```

## Программный доступ

```python
import chromadb
from sentence_transformers import SentenceTransformer

# Загрузка
model = SentenceTransformer('paraphrase-multilingual-MiniLM-L12-v2')
client = chromadb.PersistentClient(path="./chroma_db")
collection = client.get_collection(name="new_testament")

# Поиск
query = "любовь"
query_embedding = model.encode(query).tolist()
results = collection.query(query_embeddings=[query_embedding], n_results=10)

# Результаты
for doc, metadata in zip(results['documents'][0], results['metadatas'][0]):
    print(f"{metadata['reference']}: {doc}")
```

## Книги Нового Завета в базе

Matthew, Mark, Luke, John, Acts, Romans, 1 Corinthians, 2 Corinthians, Galatians, Ephesians, Philippians, Colossians, 1 Thessalonians, 2 Thessalonians, 1 Timothy, 2 Timothy, Titus, Philemon, Hebrews, James, 1 Peter, 2 Peter, 1 John, 2 John, 3 John, Jude, Revelation
