/**
 * Login and registration. One module serves both pages: it looks for the form
 * that exists on the current page and wires that one up.
 */

import { api } from './api.js';
import { renderHeader, showAlert, queryParam } from './ui.js';

const alertBox = document.getElementById('formAlert');

/** Where to go after a successful sign-in. */
function nextUrl() {
    const next = queryParam('next');
    // Only allow internal paths, so ?next=https://evil.example cannot be used
    // as an open redirect.
    if (next && next.startsWith('/') && !next.startsWith('//')) return next;
    return '/student-dashboard.html';
}

function setBusy(button, busy, label) {
    button.disabled = busy;
    button.textContent = busy ? 'Please wait...' : label;
}

function initLogin() {
    const form = document.getElementById('loginForm');
    const button = document.getElementById('submitBtn');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        alertBox.innerHTML = '';

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        if (!email || !password) {
            showAlert(alertBox, 'Please enter both your email and password.');
            return;
        }

        setBusy(button, true, 'Login');

        try {
            await api.post('/api/auth/login', { email, password });
            window.location.href = nextUrl();
        } catch (error) {
            showAlert(alertBox, error.message || 'Login failed.');
            setBusy(button, false, 'Login');
        }
    });
}

function initRegister() {
    const form = document.getElementById('registerForm');
    const button = document.getElementById('submitBtn');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        alertBox.innerHTML = '';

        const studentName = document.getElementById('studentName').value.trim();
        const email = document.getElementById('email').value.trim();
        const department = document.getElementById('department').value.trim();
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        // Client-side checks first, for instant feedback; the API validates again.
        if (studentName.length < 3) {
            showAlert(alertBox, 'Please enter your full name (at least 3 characters).');
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            showAlert(alertBox, 'Please enter a valid email address.');
            return;
        }

        if (password.length < 8) {
            showAlert(alertBox, 'Password must be at least 8 characters.');
            return;
        }

        if (password !== confirmPassword) {
            showAlert(alertBox, 'The two passwords do not match.');
            return;
        }

        setBusy(button, true, 'Create Account');

        try {
            await api.post('/api/auth/register', { studentName, email, password, department });
            window.location.href = '/student-dashboard.html';
        } catch (error) {
            showAlert(alertBox, error.message || 'Registration failed.');
            setBusy(button, false, 'Create Account');
        }
    });
}

async function init() {
    await renderHeader('login');

    if (document.getElementById('loginForm')) initLogin();
    if (document.getElementById('registerForm')) initRegister();
}

init();
