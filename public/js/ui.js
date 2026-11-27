/**
 * Shared UI helpers: HTML escaping, date formatting, badges, the header
 * navigation and small alert boxes.
 */

import { api } from './api.js';
import './fx.js'; // glass-theme effects: 3D tilt, cursor glow, orbs

/**
 * Escapes text before it is inserted with innerHTML.
 * Item titles and claim messages come from other students, so they are treated
 * as untrusted: this is what stops a stored XSS payload from running.
 */
export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** 2026-11-18 -> 18 Nov 2026 */
export function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';

    return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
}

/** Relative label such as "2 days ago". */
export function timeAgo(value) {
    if (!value) return '';
    const then = new Date(value).getTime();
    if (Number.isNaN(then)) return '';

    const minutes = Math.floor((Date.now() - then) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;

    return formatDate(value);
}

export function typeBadge(type) {
    const kind = type === 'Lost' ? 'lost' : 'found';
    return `<span class="badge badge-${kind}">${escapeHtml(type)}</span>`;
}

export function statusBadge(status) {
    const key = String(status || '').toLowerCase();
    return `<span class="badge badge-${escapeHtml(key)}">${escapeHtml(status)}</span>`;
}

/** A single emoji per category, used when an item has no photo. */
export function categoryIcon(category) {
    const icons = {
        Electronics: '🔌',
        'Mobile Phones': '📱',
        'Laptops & Tablets': '💻',
        'ID Cards & Documents': '🪪',
        'Books & Stationery': '📚',
        'Bags & Backpacks': '🎒',
        'Wallets & Purses': '👛',
        Keys: '🔑',
        'Clothing & Accessories': '🧥',
        'Sports Equipment': '🏸',
        Jewellery: '💍',
        Other: '📦'
    };
    return icons[category] || '📦';
}

/** Renders a dismissible message box into a container element. */
export function showAlert(container, message, kind = 'error') {
    if (!container) return;
    container.innerHTML = `<div class="alert alert-${kind}">${escapeHtml(message)}</div>`;
}

export function clearAlert(container) {
    if (container) container.innerHTML = '';
}

/**
 * Draws the site header and wires the login state.
 * Called by every page so the navigation stays identical everywhere.
 */
export async function renderHeader(activePage = '') {
    const host = document.getElementById('site-header');
    if (!host) return { student: null, isAdmin: false };

    let student = null;
    let isAdmin = false;

    // Both calls are allowed to fail (a signed-out visitor is the normal case).
    try {
        const me = await api.get('/api/auth/me');
        student = me.data.user;
    } catch (error) {
        student = null;
    }

    try {
        const adminSession = await api.get('/api/admin/session');
        isAdmin = Boolean(adminSession.loggedIn);
    } catch (error) {
        isAdmin = false;
    }

    const links = [`<a href="/" class="${activePage === 'home' ? 'active' : ''}">Home</a>`];

    if (student) {
        links.push(
            `<a href="/report-item.html" class="${activePage === 'report' ? 'active' : ''}">Report Item</a>`,
            `<a href="/student-dashboard.html" class="${activePage === 'dashboard' ? 'active' : ''}">Dashboard</a>`,
            `<span class="nav-user">Hi, ${escapeHtml(student.studentName.split(' ')[0])}</span>`,
            '<button type="button" id="logoutBtn">Logout</button>'
        );
    } else {
        links.push(
            `<a href="/report-item.html" class="${activePage === 'report' ? 'active' : ''}">Report Item</a>`,
            `<a href="/login.html" class="${activePage === 'login' ? 'active' : ''}">Login</a>`,
            '<a href="/register.html" class="nav-cta">Register</a>'
        );
    }

    links.push(
        isAdmin
            ? `<a href="/admin-dashboard.html" class="${activePage === 'admin' ? 'active' : ''}">Admin</a>`
            : '<a href="/admin.html">Admin</a>'
    );

    host.innerHTML = `
        <div class="bar">
            <a class="brand" href="/">Campus<span>Find</span></a>
            <nav class="nav-links">${links.join('')}</nav>
        </div>
    `;

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await api.post('/api/auth/logout');
            } finally {
                window.location.href = '/';
            }
        });
    }

    return { student, isAdmin };
}

/**
 * Guards a page that needs a signed-in student.
 * Redirects to the login page and remembers where to return to.
 */
export async function requireLogin() {
    try {
        const me = await api.get('/api/auth/me');
        return me.data.user;
    } catch (error) {
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `/login.html?next=${next}`;
        return null;
    }
}

/** Fills a <select> with options, optionally with a leading "All" choice. */
export function fillSelect(select, options, { placeholder, selected } = {}) {
    if (!select) return;

    const parts = [];
    if (placeholder) parts.push(`<option value="">${escapeHtml(placeholder)}</option>`);

    options.forEach((option) => {
        const value = typeof option === 'string' ? option : option.value;
        const label = typeof option === 'string' ? option : option.label;
        const isSelected = String(value) === String(selected || '') ? ' selected' : '';
        parts.push(
            `<option value="${escapeHtml(value)}"${isSelected}>${escapeHtml(label)}</option>`
        );
    });

    select.innerHTML = parts.join('');
}

/** Reads the value of a query-string parameter. */
export function queryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
}
