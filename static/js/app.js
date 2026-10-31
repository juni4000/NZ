// Static data (built by build_static.py) + external search API
const DATA_URL = window.BIBLE_DATA_URL || 'data';
const SEARCH_URL = window.BIBLE_SEARCH_URL || 'search';
const bookSlug = (name) => name.replace(/ /g, '_');

// State management
let currentView = 'search';
let currentBook = null;
let currentChapter = null;
let currentVerse = null;
let totalChapters = 0;
let history = [];
let currentLanguage = 'ru';  // Default language
let isDarkMode = false;  // Default theme
let showCrossRefs = true;  // Show cross-references by default
let currentRequest = null;  // Track current fetch request

// DOM Elements
const searchView = document.getElementById('search-view');
const chapterView = document.getElementById('chapter-view');
const backBtn = document.getElementById('back-btn');
const historyBreadcrumbs = document.getElementById('history-breadcrumbs');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchResults = document.getElementById('search-results');
const booksList = document.getElementById('books-list');
const chapterTitle = document.getElementById('chapter-title');
const chapterContent = document.getElementById('chapter-content');
const prevChapterBtn = document.getElementById('prev-chapter');
const nextChapterBtn = document.getElementById('next-chapter');
const refsToggle = document.getElementById('refs-toggle');
const langToggle = document.getElementById('lang-toggle');
const themeToggle = document.getElementById('theme-toggle');

// Initialize
init();

function init() {
    // Load saved preferences
    const savedLang = localStorage.getItem('language') || 'ru';
    const savedTheme = localStorage.getItem('theme') || 'light';
    const savedShowRefs = localStorage.getItem('showCrossRefs');

    currentLanguage = savedLang;
    isDarkMode = savedTheme === 'dark';
    showCrossRefs = savedShowRefs !== 'false'; // Default to true

    updateLanguageUI();
    updateThemeUI();
    updateRefsUI();

    loadBooks();

    // Event listeners
    searchBtn.addEventListener('click', performSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performSearch();
    });
    backBtn.addEventListener('click', goBack);
    prevChapterBtn.addEventListener('click', () => navigateChapter(-1));
    nextChapterBtn.addEventListener('click', () => navigateChapter(1));
    refsToggle.addEventListener('click', toggleCrossRefs);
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

// Toggle cross-references
function toggleCrossRefs() {
    showCrossRefs = !showCrossRefs;
    localStorage.setItem('showCrossRefs', showCrossRefs);
    updateRefsUI();
}

function updateRefsUI() {
    const icon = refsToggle.querySelector('.refs-icon');
    if (showCrossRefs) {
        icon.textContent = '🔗';
        refsToggle.style.opacity = '1';
        document.body.classList.remove('hide-cross-refs');
    } else {
        icon.textContent = '🔗';
        refsToggle.style.opacity = '0.5';
        document.body.classList.add('hide-cross-refs');
    }
}

// Update toolbar breadcrumbs
function updateToolbarBreadcrumbs() {
    historyBreadcrumbs.innerHTML = '';

    // Show/hide back button
    if (history.length > 0) {
        backBtn.style.display = 'block';
    } else {
        backBtn.style.display = 'none';
    }

    // Show last 3 items in history + current
    const displayHistory = history.slice(-3);

    displayHistory.forEach((item, index) => {
        if (item.view === 'chapter' && item.book && item.chapter) {
            const breadcrumbItem = document.createElement('div');
            breadcrumbItem.className = 'breadcrumb-item';

            const ref = document.createElement('span');
            ref.className = 'breadcrumb-ref';

            // Build full reference with verse if available
            let refText = item.book + ' ' + item.chapter;
            if (item.verse) {
                refText += ':' + item.verse;
            }
            ref.textContent = refText;
            ref.addEventListener('click', () => goToHistoryItem(history.length - displayHistory.length + index));

            breadcrumbItem.appendChild(ref);

            // Add separator
            const separator = document.createElement('span');
            separator.className = 'breadcrumb-separator';
            separator.textContent = '›';
            breadcrumbItem.appendChild(separator);

            historyBreadcrumbs.appendChild(breadcrumbItem);
        }
    });

    // Add current location
    if (currentView === 'chapter' && currentBook && currentChapter) {
        const breadcrumbItem = document.createElement('div');
        breadcrumbItem.className = 'breadcrumb-item';

        const ref = document.createElement('span');
        ref.className = 'breadcrumb-ref breadcrumb-current';

        // Build full reference with verse if available
        let refText = currentBook + ' ' + currentChapter;
        if (currentVerse) {
            refText += ':' + currentVerse;
        }
        ref.textContent = refText;

        breadcrumbItem.appendChild(ref);
        historyBreadcrumbs.appendChild(breadcrumbItem);
    }

    // Auto-scroll to show the latest (rightmost) breadcrumb
    setTimeout(() => {
        historyBreadcrumbs.scrollLeft = historyBreadcrumbs.scrollWidth;
    }, 50);
}

// Get shortened book name for breadcrumbs
function getShortBookName(bookName) {
    const shortNames = {
        'Matthew': 'Mt',
        'Mark': 'Mk',
        'Luke': 'Lk',
        'John': 'Jn',
        'Acts': 'Acts',
        'Romans': 'Rom',
        '1 Corinthians': '1Cor',
        '2 Corinthians': '2Cor',
        'Galatians': 'Gal',
        'Ephesians': 'Eph',
        'Philippians': 'Phil',
        'Colossians': 'Col',
        '1 Thessalonians': '1Th',
        '2 Thessalonians': '2Th',
        '1 Timothy': '1Tim',
        '2 Timothy': '2Tim',
        'Titus': 'Tit',
        'Philemon': 'Phm',
        'Hebrews': 'Heb',
        'James': 'Jas',
        '1 Peter': '1Pet',
        '2 Peter': '2Pet',
        '1 John': '1Jn',
        '2 John': '2Jn',
        '3 John': '3Jn',
        'Jude': 'Jude',
        'Revelation': 'Rev',
        'Матфея': 'Мф',
        'Марка': 'Мк',
        'Луки': 'Лк',
        'Иоанна': 'Ин',
        'Деяния': 'Деян'
    };

    return shortNames[bookName] || bookName.substring(0, 4);
}

// Go to specific history item
function goToHistoryItem(index) {
    // Navigate back to that point in history
    const targetState = history[index];

    // Remove all history items after the target
    history.splice(index + 1);

    // Navigate to the target state
    if (targetState && targetState.view === 'chapter') {
        // Remove the target from history and navigate to it
        history.pop();
        currentView = targetState.view;
        currentBook = targetState.book;
        currentChapter = targetState.chapter;
        currentVerse = targetState.verse || null;
        openChapter(currentBook, currentChapter, currentVerse, targetState.scrollPosition);
    }
}

// Load books list
async function loadBooks() {
    try {
        const response = await fetch(`${DATA_URL}/${currentLanguage}/books.json`);
        const data = await response.json();

        booksList.innerHTML = '';
        data.books.forEach(book => {
            const bookEl = document.createElement('div');
            bookEl.className = 'book-item';
            bookEl.innerHTML = `
                <div class="book-name">${book.name_ru || book.name}</div>
                <div class="book-chapters">${book.chapters} глав${getChapterWord(book.chapters)}</div>
            `;
            bookEl.addEventListener('click', () => showChapterSelector(book, bookEl));
            booksList.appendChild(bookEl);
        });
    } catch (error) {
        console.error('Error loading books:', error);
    }
}

// Show chapter selector: expand the book card into a grid of chapter numbers
function showChapterSelector(book, bookEl) {
    if (book.chapters === 1) {
        openChapter(book.name, 1);
        return;
    }

    const wasOpen = bookEl.classList.contains('expanded');
    booksList.querySelectorAll('.book-item.expanded').forEach(el => {
        el.classList.remove('expanded');
        el.querySelector('.chapter-grid')?.remove();
    });
    if (wasOpen) return;

    const grid = document.createElement('div');
    grid.className = 'chapter-grid';
    for (let c = 1; c <= book.chapters; c++) {
        const btn = document.createElement('button');
        btn.className = 'chapter-num';
        btn.textContent = c;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            openChapter(book.name, c);
        });
        grid.appendChild(btn);
    }
    bookEl.classList.add('expanded');
    bookEl.appendChild(grid);
}

// Perform search
async function performSearch() {
    const query = searchInput.value.trim();
    if (!query) return;

    const loadingText = currentLanguage === 'ru' ? 'Поиск...' : 'Searching...';
    searchResults.innerHTML = `<div class="loading">${loadingText}</div>`;

    try {
        const response = await fetch(`${SEARCH_URL}?q=${encodeURIComponent(query)}&n=20&lang=${currentLanguage}`);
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
async function openChapter(book, chapter, highlightVerse = null, restoreScrollPosition = null) {
    // Cancel any pending request to prevent race conditions
    if (currentRequest) {
        currentRequest.abort();
    }

    // Save state to history only if different
    if (currentBook !== book || currentChapter !== chapter || currentVerse !== highlightVerse) {
        history.push({
            view: currentView,
            book: currentBook,
            chapter: currentChapter,
            verse: currentVerse,
            scrollPosition: window.scrollY || window.pageYOffset
        });
    }

    currentView = 'chapter';
    currentBook = book;
    currentChapter = chapter;
    currentVerse = highlightVerse;

    try {
        currentRequest = new AbortController();
        const response = await fetch(`${DATA_URL}/${currentLanguage}/${bookSlug(book)}/${chapter}.json`, {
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
        const bookRu = data.book_ru || book;
        chapterTitle.textContent = `${bookRu} - Глава ${chapter}`;

        // Update toolbar breadcrumbs
        updateToolbarBreadcrumbs();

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

        // Highlight and scroll to verse if specified, or restore scroll position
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
        } else if (restoreScrollPosition !== null) {
            // Restore previous scroll position when going back
            setTimeout(() => {
                window.scrollTo({ top: restoreScrollPosition, behavior: 'instant' });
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
        currentVerse = prevState.verse || null;

        if (currentView === 'search') {
            searchView.style.display = 'block';
            chapterView.style.display = 'none';
            updateToolbarBreadcrumbs();
            // Restore scroll position for search view
            if (prevState.scrollPosition !== undefined) {
                setTimeout(() => {
                    window.scrollTo({ top: prevState.scrollPosition, behavior: 'instant' });
                }, 50);
            }
        } else if (currentView === 'chapter') {
            // Pass scroll position to restore when going back to a chapter
            openChapter(currentBook, currentChapter, currentVerse, prevState.scrollPosition);
        }
    } else {
        // Go to search view
        currentView = 'search';
        searchView.style.display = 'block';
        chapterView.style.display = 'none';
        currentBook = null;
        currentChapter = null;
        currentVerse = null;
        updateToolbarBreadcrumbs();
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
