import json
import chromadb
from sentence_transformers import SentenceTransformer
from tqdm import tqdm

print("Loading model for creating embeddings...")
# Using multilingual model that supports English
model = SentenceTransformer('paraphrase-multilingual-MiniLM-L12-v2')

print("Loading New Testament verses (English)...")
with open('nt_verses_en.json', 'r', encoding='utf-8') as f:
    verses = json.load(f)

print(f"Loaded {len(verses)} verses")

# Create ChromaDB client
print("Initializing vector database...")
client = chromadb.PersistentClient(path="./chroma_db")

# Delete collection if exists (for recreation)
try:
    client.delete_collection(name="new_testament_en")
except:
    pass

# Create collection
collection = client.create_collection(
    name="new_testament_en",
    metadata={"description": "New Testament in English (King James Version)"}
)

print("Creating embeddings and adding to database...")
batch_size = 100

for i in tqdm(range(0, len(verses), batch_size)):
    batch = verses[i:i+batch_size]

    texts = [v['text'] for v in batch]
    ids = [f"{v['book']}_{v['chapter']}_{v['verse']}" for v in batch]
    metadatas = [{
        'reference': v['reference'],
        'book': v['book'],
        'chapter': v['chapter'],
        'verse': v['verse'],
        'language': 'en'
    } for v in batch]

    # Create embeddings
    embeddings = model.encode(texts, show_progress_bar=False).tolist()

    # Add to database
    collection.add(
        embeddings=embeddings,
        documents=texts,
        metadatas=metadatas,
        ids=ids
    )

print(f"\n✓ Vector database created successfully!")
print(f"✓ Total verses in database: {collection.count()}")
print(f"✓ Database saved in directory: ./chroma_db")
