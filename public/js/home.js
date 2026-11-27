/**
 * Home page: keyword search, filters, and the "recently reported" grid.
 */

import { api, toQuery } from './api.js';
import {
    renderHeader,
    escapeHtml,
    formatDate,
    timeAgo,
    typeBadge,
    statusBadge,
    categoryIcon,
    fillSelect,
    showAlert
} from './ui.js';

const state = {
    page: 1,
    limit: 9,
    totalPages: 1,
    filters: {}
};

const grid = document.getElementById('itemsGrid');
const alertBox = document.getElementById('listingsAlert');
const resultCount = document.getElementById('resultCount');
const loadMoreBtn = document.getElementById('loadMoreBtn');
const heading = document.getElementById('listingHeading');
const filterNote = document.getElementById('filterNote');

/** One item card. Every user-supplied string is escaped. */
function itemCard(item) {
    const image = item.imageUrl
        ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.itemName)}" loading="lazy">`
        : categoryIcon(item.category);

    return `
        <article class="item-card">
            <div class="item-thumb">${image}</div>
            <div class="item-body">
                <div class="flex-between">
                    ${typeBadge(item.type)}
                    ${statusBadge(item.status)}
                </div>
                <h3>
                    <a href="/item.html?id=${escapeHtml(item._id)}">${escapeHtml(item.itemName)}</a>
                </h3>
                <p class="item-desc">${escapeHtml(item.description)}</p>
                <div class="item-meta">
                    <span>📍 ${escapeHtml(item.location)}</span>
                    <span>🏷️ ${escapeHtml(item.category)}</span>
                </div>
                <div class="item-footer">
                    <span class="small muted">${formatDate(item.date)}</span>
                    <span class="small muted">${timeAgo(item.createdAt)}</span>
                </div>
            </div>
        </article>
    `;
}

function renderSkeletons(count = 3) {
    grid.innerHTML = Array.from({ length: count })
        .map(
            () => `
            <article class="item-card">
                <div class="item-thumb"></div>
                <div class="item-body"><div class="spinner"></div></div>
            </article>`
        )
        .join('');
}

async function loadItems({ append = false } = {}) {
    if (!append) {
        renderSkeletons();
        state.page = 1;
    }

    try {
        const query = toQuery({
            ...state.filters,
            page: state.page,
            limit: state.limit,
            sort: 'newest'
        });

        const response = await api.get(`/api/items${query}`);
        const items = response.data.items;

        state.totalPages = response.pages;

        if (!append) grid.innerHTML = '';

        if (items.length === 0 && !append) {
            grid.innerHTML = `
                <div class="empty" style="grid-column:1/-1">
                    <p><strong>No listings matched your search.</strong></p>
                    <p class="small mt-1">Try a different keyword, or reset the filters.</p>
                </div>`;
            resultCount.textContent = '';
            loadMoreBtn.classList.add('hidden');
            return;
        }

        grid.insertAdjacentHTML('beforeend', items.map(itemCard).join(''));

        resultCount.textContent = `Showing ${grid.children.length} of ${response.total} listing${
            response.total === 1 ? '' : 's'
        }`;

        const hasMore = state.page < state.totalPages;
        loadMoreBtn.classList.toggle('hidden', !hasMore);

        const activeFilters = Object.entries(state.filters).filter(([, value]) => value);
        heading.textContent = activeFilters.length
            ? 'Search results'
            : 'Recently reported items';

        filterNote.textContent = activeFilters.length
            ? `Filtered by: ${activeFilters.map(([key, value]) => `${key} = ${value}`).join(', ')}`
            : '';
    } catch (error) {
        grid.innerHTML = '';
        showAlert(alertBox, error.message || 'Could not load listings.');
    }
}

function readFilters() {
    return {
        q: document.getElementById('searchInput').value.trim(),
        type: document.getElementById('typeFilter').value,
        category: document.getElementById('categoryFilter').value,
        location: document.getElementById('locationFilter').value
    };
}

async function init() {
    await renderHeader('home');

    // The dropdown values come from the server, so there is one source of truth.
    try {
        const meta = await api.get('/api/items/meta');
        fillSelect(document.getElementById('categoryFilter'), meta.data.categories, {
            placeholder: 'All categories'
        });
        fillSelect(document.getElementById('locationFilter'), meta.data.locations, {
            placeholder: 'All locations'
        });
    } catch (error) {
        showAlert(alertBox, 'Could not load the filter options.');
    }

    document.getElementById('searchForm').addEventListener('submit', (event) => {
        event.preventDefault();
        state.filters = readFilters();
        loadItems();
    });

    // Filters apply immediately on change, which feels faster than a submit.
    ['typeFilter', 'categoryFilter', 'locationFilter'].forEach((id) => {
        document.getElementById(id).addEventListener('change', () => {
            state.filters = readFilters();
            loadItems();
        });
    });

    document.getElementById('resetFilters').addEventListener('click', () => {
        document.getElementById('searchForm').reset();
        state.filters = {};
        loadItems();
    });

    loadMoreBtn.addEventListener('click', () => {
        state.page += 1;
        loadItems({ append: true });
    });

    loadItems();
}

init();
