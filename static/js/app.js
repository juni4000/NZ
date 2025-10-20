// State management
let currentView = 'search';
let currentBook = null;
let currentChapter = null;
let totalChapters = 0;
let history = [];
let currentLanguage = 'ru';  // Default language
let isDarkMode = false;  // Default theme
let currentRequest = null;  // Track current fetch request

// DOM Elements
const searchView = document.getElementById('search-view');
const chapterView = document.getElementById('chapter-view');
const navBreadcrumb = document.getElementById('nav-breadcrumb');
const breadcrumb = document.getElementById('breadcrumb');
const backBtn = document.getElementById('back-btn');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchResults = document.getElementById('search-results');
const booksList = document.getElementById('books-list');
const chapterTitle = document.getElementById('chapter-title');
const chapterContent = document.getElementById('chapter-content');
const prevChapterBtn = document.getElementById('prev-chapter');
const nextChapterBtn = document.getElementById('next-chapter');
const langToggle = document.getElementById('lang-toggle');
const themeToggle = document.getElementById('theme-toggle');

// Initialize
init();

function init() {
    // Load saved preferences
    const savedLang = localStorage.getItem('language') || 'ru';
    const savedTheme = localStorage.getItem('theme') || 'light';

    currentLanguage = savedLang;
    isDarkMode = savedTheme === 'dark';

    updateLanguageUI();
    updateThemeUI();

    loadBooks();

    // Event listeners
    searchBtn.addEventListener('click', performSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performSearch();
    });
    backBtn.addEventListener('click', goBack);
    prevChapterBtn.addEventListener('click', () => navigateChapter(-1));
    nextChapterBtn.addEventListener('click', () => navigateChapter(1));
    langToggle.addEventListener('click', toggleLanguage);
    themeToggle.addEventListener('click', toggleTheme);
}

// Toggle language
function toggleLanguage() {
    currentLanguage = currentLanguage === 'ru' ? 'en' : 'ru';
    localStorage.setItem('language', currentLanguage);
    updateLanguageUI();

    // Reload current view with new language
    if (currentView === 'chapter' && currentBook && currentChapter) {
        // Reload the current chapter in new language
        openChapter(currentBook, currentChapter);
    } else {
        // Clear search results and reload books list
        searchResults.innerHTML = '';
        loadBooks();
    }
}

function updateLanguageUI() {
    const label = langToggle.querySelector('.lang-label');
    label.textContent = currentLanguage === 'ru' ? '🌐 RU' : '🌐 EN';

    // Update placeholder
    searchInput.placeholder = currentLanguage === 'ru'
        ? "Введите запрос (например: 'любовь к ближнему', 'вера и надежда'...)"
        : "Enter query (e.g., 'love your neighbor', 'faith and hope'...)";

    // Update back button
    const backText = currentLanguage === 'ru' ? '← Назад' : '← Back';
    backBtn.textContent = backText;
}

// Toggle dark mode
function toggleTheme() {
    isDarkMode = !isDarkMode;
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
    updateThemeUI();
}

function updateThemeUI() {
    const icon = themeToggle.querySelector('.theme-icon');
    if (isDarkMode) {
        document.body.classList.add('dark-mode');
        icon.textContent = '☀️';
    } else {
        document.body.classList.remove('dark-mode');
        icon.textContent = '🌙';
    }
}

// Load books list
async function loadBooks() {
    try {
        const response = await fetch(`/books?lang=${currentLanguage}`);
        const data = await response.json();

        booksList.innerHTML = '';
        data.books.forEach(book => {
            const bookEl = document.createElement('div');
            bookEl.className = 'book-item';
            bookEl.innerHTML = `
                <div class="book-name">${book.name_ru || book.name}</div>
                <div class="book-chapters">${book.chapters} глав${getChapterWord(book.chapters)}</div>
            `;
            bookEl.addEventListener('click', () => showChapterSelector(book));
            booksList.appendChild(bookEl);
        });
    } catch (error) {
        console.error('Error loading books:', error);
    }
}

// Show chapter selector (for now, just open chapter 1)
async function showChapterSelector(book) {
    // For simplicity, open chapter 1
    // In future, could show a chapter grid
    await openChapter(book.name, 1);
}

// Perform search
async function performSearch() {
    const query = searchInput.value.trim();
    if (!query) return;

    const loadingText = currentLanguage === 'ru' ? 'Поиск...' : 'Searching...';
    searchResults.innerHTML = `<div class="loading">${loadingText}</div>`;

    try {
        const response = await fetch(`/search?q=${encodeURIComponent(query)}&n=20&lang=${currentLanguage}`);
        const data = await response.json();

        if (data.results.length === 0) {
            const notFoundText = currentLanguage === 'ru' ? 'Ничего не найдено' : 'No results found';
            searchResults.innerHTML = `<div class="loading">${notFoundText}</div>`;
            return;
        }

        const resultsText = currentLanguage === 'ru'
            ? `Найдено ${data.results.length} результатов:`
            : `Found ${data.results.length} results:`;
        searchResults.innerHTML = `<h3>${resultsText}</h3>`;

        data.results.forEach(result => {
            const resultEl = document.createElement('div');
            resultEl.className = 'result-item';
            const relevanceLabel = currentLanguage === 'ru' ? 'Релевантность' : 'Relevance';
            resultEl.innerHTML = `
                <div class="result-reference">
                    <span>${result.reference}</span>
                    <span class="result-relevance">${relevanceLabel}: ${result.relevance}%</span>
                </div>
                <div class="result-text">${result.text}</div>
            `;
            resultEl.addEventListener('click', () => {
                openChapter(result.book, result.chapter, result.verse);
            });
            searchResults.appendChild(resultEl);
        });
    } catch (error) {
        console.error('Search error:', error);
        searchResults.innerHTML = '<div class="loading">Ошибка поиска</div>';
    }
}

// Open chapter
async function openChapter(book, chapter, highlightVerse = null) {
    // Cancel any pending request to prevent race conditions
    if (currentRequest) {
        currentRequest.abort();
    }

    // Save state to history only if different
    if (currentBook !== book || currentChapter !== chapter) {
        history.push({ view: currentView, book: currentBook, chapter: currentChapter });
    }

    currentView = 'chapter';
    currentBook = book;
    currentChapter = chapter;

    try {
        currentRequest = new AbortController();
        const response = await fetch(`/chapter/${book}/${chapter}?lang=${currentLanguage}`, {
            signal: currentRequest.signal
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        currentRequest = null;

        if (data.error) {
            const errorMsg = currentLanguage === 'ru' ? 'Глава не найдена' : 'Chapter not found';
            alert(errorMsg);
            return;
        }

        totalChapters = data.total_chapters;

        // Update UI
        searchView.style.display = 'none';
        chapterView.style.display = 'block';
        navBreadcrumb.style.display = 'flex';
        const bookRu = data.book_ru || book;
        breadcrumb.textContent = `${bookRu} / Глава ${chapter}`;
        chapterTitle.textContent = `${bookRu} - Глава ${chapter}`;

        // Update navigation buttons
        prevChapterBtn.disabled = chapter === 1;
        nextChapterBtn.disabled = chapter === totalChapters;

        const prevText = currentLanguage === 'ru' ? '← Предыдущая глава' : '← Previous Chapter';
        const nextText = currentLanguage === 'ru' ? 'Следующая глава →' : 'Next Chapter →';
        prevChapterBtn.textContent = prevText;
        nextChapterBtn.textContent = nextText;

        // Render verses
        chapterContent.innerHTML = '';
        data.verses.forEach(verse => {
            const verseEl = document.createElement('div');
            verseEl.className = 'verse';
            verseEl.id = `verse-${verse.verse}`;

            // Process text for cross-references
            const processedText = linkifyReferences(verse.text);

            // Build cross-references HTML
            let crossRefsHTML = '';
            if (verse.cross_refs && verse.cross_refs.length > 0) {
                const crossRefLinks = verse.cross_refs.slice(0, 5).map(ref => {
                    const refText = ref.verse_start === ref.verse_end
                        ? `${ref.book} ${ref.chapter}:${ref.verse_start}`
                        : `${ref.book} ${ref.chapter}:${ref.verse_start}-${ref.verse_end}`;
                    return `<a href="#" class="cross-ref-link" data-book="${ref.book}" data-chapter="${ref.chapter}" data-verse="${ref.verse_start}">${refText}</a>`;
                }).join(', ');

                crossRefsHTML = `<div class="cross-refs"><span class="cross-refs-label">See also:</span> ${crossRefLinks}</div>`;
            }

            verseEl.innerHTML = `
                <span class="verse-number">${verse.verse}</span>
                <span class="verse-text">${processedText}</span>
                ${crossRefsHTML}
            `;

            // Add click to copy reference
            verseEl.style.cursor = 'pointer';
            const copyTitle = currentLanguage === 'ru'
                ? 'Нажмите, чтобы скопировать ссылку'
                : 'Click to copy reference';
            verseEl.title = copyTitle;
            verseEl.addEventListener('click', (e) => {
                // Don't trigger copy if clicking on a link
                if (e.target.tagName === 'A') return;

                const ref = `${bookRu} ${chapter}:${verse.verse}`;
                navigator.clipboard.writeText(`${ref} - ${verse.text}`);

                // Softer highlight colors
                const highlightColor = isDarkMode ? 'rgba(255, 217, 142, 0.15)' : '#d4edda';
                verseEl.style.background = highlightColor;
                setTimeout(() => verseEl.style.background = '', 1000);
            });

            chapterContent.appendChild(verseEl);
        });

        // Highlight and scroll to verse if specified
        if (highlightVerse) {
            setTimeout(() => {
                const verseEl = document.getElementById(`verse-${highlightVerse}`);
                if (verseEl) {
                    // Softer highlight for both modes
                    const highlightColor = isDarkMode ? 'rgba(255, 217, 142, 0.2)' : '#fff3cd';
                    verseEl.style.background = highlightColor;
                    verseEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => verseEl.style.background = '', 3000);
                }
            }, 100);
        }
    } catch (error) {
        // Ignore abort errors (they're intentional)
        if (error.name === 'AbortError') {
            console.log('Request cancelled');
            return;
        }

        console.error('Error loading chapter:', error);
        const errorMsg = currentLanguage === 'ru' ? 'Ошибка загрузки главы' : 'Error loading chapter';
        alert(errorMsg);
        currentRequest = null;
    }
}

// Navigate between chapters
function navigateChapter(direction) {
    const newChapter = currentChapter + direction;
    if (newChapter >= 1 && newChapter <= totalChapters) {
        openChapter(currentBook, newChapter);
    }
}

// Go back
function goBack() {
    if (history.length > 0) {
        const prevState = history.pop();
        currentView = prevState.view;
        currentBook = prevState.book;
        currentChapter = prevState.chapter;

        if (currentView === 'search') {
            searchView.style.display = 'block';
            chapterView.style.display = 'none';
            navBreadcrumb.style.display = 'none';
        } else if (currentView === 'chapter') {
            openChapter(currentBook, currentChapter);
        }
    } else {
        // Go to search view
        currentView = 'search';
        searchView.style.display = 'block';
        chapterView.style.display = 'none';
        navBreadcrumb.style.display = 'none';
    }
}

// Helper function for Russian plurals
function getChapterWord(count) {
    const lastDigit = count % 10;
    const lastTwoDigits = count % 100;

    if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
        return '';
    }

    if (lastDigit === 1) {
        return 'а';
    }

    if (lastDigit >= 2 && lastDigit <= 4) {
        return 'ы';
    }

    return '';
}

// Linkify Bible references in text
function linkifyReferences(text) {
    // Pattern to match Bible references like "Matthew 5:14" or "John 3:16-17"
    const pattern = /\b(Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation|Матфея|Матфей|Марка|Марк|Луки|Лука|Иоанна|Иоанн)\s+(\d+):(\d+)(?:-(\d+))?\b/gi;

    return text.replace(pattern, (match, book, chapter, verseStart, verseEnd) => {
        // Create clickable link
        return `<a href="#" class="bible-ref" data-book="${book}" data-chapter="${chapter}" data-verse="${verseStart}">${match}</a>`;
    });
}

// Add event delegation for Bible reference clicks
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('bible-ref') || e.target.classList.contains('cross-ref-link')) {
        e.preventDefault();
        e.stopPropagation();

        const book = e.target.dataset.book;
        const chapter = parseInt(e.target.dataset.chapter);
        const verse = parseInt(e.target.dataset.verse);

        // Open the referenced chapter
        openChapter(book, chapter, verse);
    }
});
