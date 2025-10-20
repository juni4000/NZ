import json
import chromadb
from sentence_transformers import SentenceTransformer
from tqdm import tqdm

print("Загрузка модели для создания эмбеддингов...")
# Используем многоязычную модель, которая поддерживает русский язык
model = SentenceTransformer('paraphrase-multilingual-MiniLM-L12-v2')

print("Загрузка стихов Нового Завета...")
with open('nt_verses.json', 'r', encoding='utf-8') as f:
    verses = json.load(f)

print(f"Загружено {len(verses)} стихов")

# Создаем ChromaDB клиент
print("Инициализация векторной базы данных...")
client = chromadb.PersistentClient(path="./chroma_db")

# Удаляем коллекцию если она существует (для пересоздания)
try:
    client.delete_collection(name="new_testament")
except:
    pass

# Создаем коллекцию
collection = client.create_collection(
    name="new_testament",
    metadata={"description": "Новый Завет на русском языке (Синодальный перевод)"}
)

print("Создание эмбеддингов и добавление в базу данных...")
batch_size = 100

for i in tqdm(range(0, len(verses), batch_size)):
    batch = verses[i:i+batch_size]

    texts = [v['text'] for v in batch]
    ids = [f"{v['book']}_{v['chapter']}_{v['verse']}" for v in batch]
    metadatas = [{
        'reference': v['reference'],
        'book': v['book'],
        'chapter': v['chapter'],
        'verse': v['verse']
    } for v in batch]

    # Создаем эмбеддинги
    embeddings = model.encode(texts, show_progress_bar=False).tolist()

    # Добавляем в базу
    collection.add(
        embeddings=embeddings,
        documents=texts,
        metadatas=metadatas,
        ids=ids
    )

print(f"\n✓ Векторная база данных создана успешно!")
print(f"✓ Всего стихов в базе: {collection.count()}")
print(f"✓ База сохранена в директории: ./chroma_db")
