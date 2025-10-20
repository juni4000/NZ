#!/usr/bin/env python3
"""
Web interface for New Testament search and browsing
"""
from flask import Flask, render_template, request, jsonify
import chromadb
from sentence_transformers import SentenceTransformer
import json

app = Flask(__name__)

# Load model and databases at startup
print("Loading model and databases...")
model = SentenceTransformer('paraphrase-multilingual-MiniLM-L12-v2')
client = chromadb.PersistentClient(path="./chroma_db")
collection_ru = client.get_collection(name="new_testament")
collection_en = client.get_collection(name="new_testament_en")

# Load full New Testament data for browsing (both languages)
with open('new_testament.json', 'r', encoding='utf-8') as f:
    nt_data_ru = json.load(f)

with open('new_testament_en.json', 'r', encoding='utf-8') as f:
    nt_data_en = json.load(f)

# Load cross-references
with open('nt_cross_references.json', 'r', encoding='utf-8') as f:
    cross_references = json.load(f)

# No longer needed - removed verses_lookup

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/search')
def search():
    query = request.args.get('q', '')
    n_results = int(request.args.get('n', 20))
    language = request.args.get('lang', 'ru')  # Default to Russian

    if not query:
        return jsonify({'results': []})

    # Select collection based on language
    collection = collection_ru if language == 'ru' else collection_en

    # Create query embedding
    query_embedding = model.encode(query).tolist()

    # Search
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=n_results
    )

    # Format results
    formatted_results = []
    for doc, metadata, distance in zip(
        results['documents'][0],
        results['metadatas'][0],
        results['distances'][0]
    ):
        relevance = max(0, (1 - distance) * 100)
        formatted_results.append({
            'reference': metadata['reference'],
            'book': metadata['book'],
            'chapter': metadata['chapter'],
            'verse': metadata['verse'],
            'text': doc,
            'relevance': round(relevance, 1),
            'language': language
        })

    return jsonify({'results': formatted_results})

@app.route('/chapter/<book>/<int:chapter>')
def get_chapter(book, chapter):
    """Get full chapter text with cross-references"""
    language = request.args.get('lang', 'ru')
    nt_data = nt_data_ru if language == 'ru' else nt_data_en

    # Find the book
    book_data = None
    for b in nt_data:
        if b['name'] == book:
            book_data = b
            break

    if not book_data or chapter < 1 or chapter > len(book_data['chapters']):
        return jsonify({'error': 'Chapter not found'}), 404

    verses = []
    for verse_idx, verse_text in enumerate(book_data['chapters'][chapter - 1]):
        verse_num = verse_idx + 1

        # Get cross-references for this verse
        ref_key = f"{book}:{chapter}:{verse_num}"
        verse_cross_refs = cross_references.get(ref_key, [])

        verses.append({
            'verse': verse_num,
            'text': verse_text,
            'cross_refs': verse_cross_refs
        })

    # Get chapter count for navigation
    total_chapters = len(book_data['chapters'])

    return jsonify({
        'book': book,
        'book_ru': book_data.get('name_ru', book),
        'chapter': chapter,
        'verses': verses,
        'total_chapters': total_chapters,
        'language': language
    })

@app.route('/books')
def get_books():
    """Get list of all books with chapter counts"""
    language = request.args.get('lang', 'ru')
    nt_data = nt_data_ru if language == 'ru' else nt_data_en

    books = []
    for book in nt_data:
        books.append({
            'name': book['name'],
            'name_ru': book.get('name_ru', book['name']),
            'chapters': len(book['chapters'])
        })
    return jsonify({'books': books})

if __name__ == '__main__':
    print("Starting web interface...")
    print("Open http://localhost:5000 in your browser")
    app.run(debug=True, port=5000)
