#!/usr/bin/env python3
"""
Поиск и анализ Нового Завета через векторную базу данных
Использование: python3 search_nt.py "ваш запрос"
"""
import sys
import chromadb
from sentence_transformers import SentenceTransformer

def search_nt(query, n_results=10):
    """
    Поиск стихов в Новом Завете по семантическому запросу

    Args:
        query: поисковый запрос (например "любовь к ближнему", "вера и надежда")
        n_results: количество результатов для вывода
    """
    # Загружаем модель
    print(f"🔍 Поиск: '{query}'\n")
    model = SentenceTransformer('paraphrase-multilingual-MiniLM-L12-v2')

    # Подключаемся к базе данных
    client = chromadb.PersistentClient(path="./chroma_db")
    collection = client.get_collection(name="new_testament")

    # Создаем эмбеддинг запроса
    query_embedding = model.encode(query).tolist()

    # Ищем похожие стихи
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=n_results
    )

    # Выводим результаты
    print(f"📖 Найдено {len(results['documents'][0])} наиболее релевантных стихов:\n")
    print("=" * 80)

    for i, (doc, metadata, distance) in enumerate(zip(
        results['documents'][0],
        results['metadatas'][0],
        results['distances'][0]
    )):
        relevance = (1 - distance) * 100  # конвертируем расстояние в процент релевантности
        print(f"\n{i+1}. {metadata['reference']} (релевантность: {relevance:.1f}%)")
        print(f"   {doc}")

    print("\n" + "=" * 80)
    return results

def analyze_books(query, n_results=50):
    """
    Анализ: в каких книгах Нового Завета чаще встречается тема
    """
    print(f"\n📊 Анализ темы '{query}' по книгам Нового Завета:\n")

    model = SentenceTransformer('paraphrase-multilingual-MiniLM-L12-v2')
    client = chromadb.PersistentClient(path="./chroma_db")
    collection = client.get_collection(name="new_testament")

    query_embedding = model.encode(query).tolist()
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=n_results
    )

    # Подсчитываем упоминания по книгам
    book_counts = {}
    for metadata in results['metadatas'][0]:
        book = metadata['book']
        book_counts[book] = book_counts.get(book, 0) + 1

    # Сортируем по количеству
    sorted_books = sorted(book_counts.items(), key=lambda x: x[1], reverse=True)

    print("Книга                    | Количество релевантных стихов")
    print("-" * 60)
    for book, count in sorted_books:
        bar = "█" * count
        print(f"{book:24} | {count:2} {bar}")

    return book_counts

def main():
    if len(sys.argv) < 2:
        print("Использование: python3 search_nt.py 'ваш поисковый запрос'")
        print("\nПримеры:")
        print("  python3 search_nt.py 'любовь к ближнему'")
        print("  python3 search_nt.py 'вера и надежда'")
        print("  python3 search_nt.py 'второе пришествие Христа'")
        print("  python3 search_nt.py 'прощение грехов'")
        sys.exit(1)

    query = " ".join(sys.argv[1:])

    # Выполняем поиск
    search_nt(query, n_results=10)

    # Анализируем распределение по книгам
    analyze_books(query, n_results=50)

if __name__ == "__main__":
    main()
