#!/usr/bin/env python3
"""
Parse cross-references.txt and filter for New Testament only
Create JSON index for fast lookup
"""
import json
import re

# New Testament books mapping
NT_BOOKS = {
    'Matt': 'Matthew', 'Mark': 'Mark', 'Luke': 'Luke', 'John': 'John',
    'Acts': 'Acts', 'Rom': 'Romans',
    '1Cor': '1 Corinthians', '2Cor': '2 Corinthians',
    'Gal': 'Galatians', 'Eph': 'Ephesians', 'Phil': 'Philippians', 'Col': 'Colossians',
    '1Thess': '1 Thessalonians', '2Thess': '2 Thessalonians',
    '1Tim': '1 Timothy', '2Tim': '2 Timothy', 'Titus': 'Titus', 'Phlm': 'Philemon',
    'Heb': 'Hebrews', 'Jas': 'James', '1Pet': '1 Peter', '2Pet': '2 Peter',
    '1John': '1 John', '2John': '2 John', '3John': '3 John', 'Jude': 'Jude',
    'Rev': 'Revelation'
}

def parse_verse_ref(ref):
    """Parse verse reference like 'Matt.5.14' or 'John.3.16-John.3.17'"""
    # Handle range references
    if '-' in ref:
        parts = ref.split('-')
        start = parse_verse_ref(parts[0])
        end_verse = parts[1].split('.')[-1]
        if start:
            return {
                'book': start['book'],
                'chapter': start['chapter'],
                'verse_start': start['verse'],
                'verse_end': int(end_verse)
            }

    # Parse single reference
    match = re.match(r'([A-Za-z0-9]+)\.(\d+)\.(\d+)', ref)
    if match:
        book_abbr, chapter, verse = match.groups()
        book_name = NT_BOOKS.get(book_abbr)
        if book_name:
            return {
                'book': book_name,
                'chapter': int(chapter),
                'verse': int(verse),
                'verse_start': int(verse),
                'verse_end': int(verse)
            }
    return None

print("Parsing cross-references for New Testament...")
cross_refs = {}  # Key: "Book:Chapter:Verse", Value: [list of references]

with open('cross_references.txt', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Skip header
for line in lines[1:]:
    parts = line.strip().split('\t')
    if len(parts) >= 3:
        from_ref, to_ref, votes = parts[0], parts[1], int(parts[2])

        # Parse references
        from_parsed = parse_verse_ref(from_ref)
        to_parsed = parse_verse_ref(to_ref)

        # Only keep if FROM verse is in New Testament
        if from_parsed:
            key = f"{from_parsed['book']}:{from_parsed['chapter']}:{from_parsed['verse']}"

            if key not in cross_refs:
                cross_refs[key] = []

            # Add TO reference (can be OT or NT)
            if to_parsed:
                cross_refs[key].append({
                    'book': to_parsed['book'],
                    'chapter': to_parsed['chapter'],
                    'verse_start': to_parsed['verse_start'],
                    'verse_end': to_parsed['verse_end'],
                    'votes': votes
                })

# Sort by votes (most relevant first)
for key in cross_refs:
    cross_refs[key] = sorted(cross_refs[key], key=lambda x: x['votes'], reverse=True)
    # Keep top 10 most relevant
    cross_refs[key] = cross_refs[key][:10]

# Save to JSON
with open('nt_cross_references.json', 'w', encoding='utf-8') as f:
    json.dump(cross_refs, f, ensure_ascii=False, indent=2)

print(f"✓ Processed {len(cross_refs)} New Testament verses with cross-references")
print(f"✓ Saved to nt_cross_references.json")

# Show sample
sample_key = list(cross_refs.keys())[0] if cross_refs else None
if sample_key:
    print(f"\nSample: {sample_key}")
    print(f"Cross-references: {cross_refs[sample_key][:3]}")
