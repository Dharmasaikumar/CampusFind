/**
 * The report form. Used for both a new report and for editing an existing one
 * (when the page is opened as /report-item.html?id=<itemId>).
 */

import { api } from './api.js';
import {
    renderHeader,
    requireLogin,
    fillSelect,
    showAlert,
    escapeHtml,
    queryParam,
    formatDate
} from './ui.js';

const form = document.getElementById('itemForm');
const alertBox = document.getElementById('formAlert');
const duplicateBox = document.getElementById('duplicateBox');
const submitBtn = document.getElementById('submitBtn');
const formTitle = document.getElementById('formTitle');
const imageInput = document.getElementById('image');
const imagePreview = document.getElementById('imagePreview');

const editId = queryParam('id');
const isEdit = Boolean(editId);

/** The API expects yyyy-mm-dd for an <input type="date">. */
function toInputDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toISOString().slice(0, 10);
}

function setBusy(busy) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy
        ? 'Saving...'
        : isEdit
            ? 'Update Report'
            : 'Submit Report';
}

async function loadMeta() {
    const meta = await api.get('/api/items/meta');
    fillSelect(document.getElementById('category'), meta.data.categories, {
        placeholder: 'Select a category'
    });
    fillSelect(document.getElementById('location'), meta.data.locations, {
        placeholder: 'Select a location'
    });
}

async function loadExisting(item) {
    formTitle.textContent = 'Edit Report';
    submitBtn.textContent = 'Update Report';

    document.getElementById('type').value = item.type;
    document.getElementById('category').value = item.category;
    document.getElementById('itemName').value = item.itemName;
    document.getElementById('description').value = item.description;
    document.getElementById('location').value = item.location;
    document.getElementById('date').value = toInputDate(item.date);
    document.getElementById('studentName').value = item.studentName;
    document.getElementById('contactEmail').value = item.contactEmail;

    if (item.imageUrl) {
        imagePreview.src = item.imageUrl;
        imagePreview.classList.remove('hidden');
    }

    // Surface the existing status so the student knows what they are editing.
    if (item.status !== 'Active') {
        duplicateBox.innerHTML = `
            <div class="alert alert-info">
                This listing is currently marked <strong>${escapeHtml(item.status)}</strong>.
                Reported on ${formatDate(item.createdAt)}.
            </div>`;
    }
}

function readForm() {
    return {
        type: document.getElementById('type').value,
        category: document.getElementById('category').value,
        itemName: document.getElementById('itemName').value.trim(),
        description: document.getElementById('description').value.trim(),
        location: document.getElementById('location').value,
        date: document.getElementById('date').value,
        studentName: document.getElementById('studentName').value.trim(),
        contactEmail: document.getElementById('contactEmail').value.trim()
    };
}

function validateLocally(values) {
    if (!values.type) return 'Please choose whether the item was lost or found.';
    if (!values.category) return 'Please choose a category.';
    if (values.itemName.length < 3) return 'Item name must be at least 3 characters.';
    if (values.description.length < 10) return 'Description must be at least 10 characters.';
    if (!values.location) return 'Please choose a location.';
    if (!values.date) return 'Please choose the date.';

    // Today's date is the last allowed value.
    const chosen = new Date(values.date);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (chosen > today) return 'The date cannot be in the future.';

    if (values.studentName.length < 3) return 'Please enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.contactEmail)) {
        return 'Please enter a valid contact email.';
    }

    const file = imageInput.files[0];
    if (file && file.size > 3 * 1024 * 1024) {
        return 'The image is larger than 3 MB. Please choose a smaller file.';
    }

    return null;
}

function showDuplicates(rows) {
    if (!rows || rows.length === 0) {
        duplicateBox.innerHTML = '';
        return;
    }

    const list = rows
        .map(
            (row) =>
                `<li><strong>${escapeHtml(row.itemName)}</strong> (${escapeHtml(
                    row.type
                )}, ${escapeHtml(row.location)})</li>`
        )
        .join('');

    duplicateBox.innerHTML = `
        <div class="alert alert-warn">
            <strong>Possible duplicate:</strong> a similar item may already be listed.
            Please check before filing another report.
            <ul style="margin:8px 0 0 18px">${list}</ul>
        </div>`;
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alertBox.innerHTML = '';

    const values = readForm();
    const problem = validateLocally(values);

    if (problem) {
        showAlert(alertBox, problem);
        return;
    }

    setBusy(true);

    try {
        const file = imageInput.files[0];
        let response;

        if (file) {
            // A photo means multipart/form-data.
            const data = new FormData();
            Object.entries(values).forEach(([key, value]) => data.append(key, value));
            data.append('image', file);

            response = await api.postForm(
                isEdit ? `/api/items/${editId}` : '/api/items',
                data,
                isEdit ? 'PUT' : 'POST'
            );
        } else {
            response = isEdit
                ? await api.put(`/api/items/${editId}`, values)
                : await api.post('/api/items', values);
        }

        const item = response.data.item;

        if (!isEdit) {
            showDuplicates(response.data.possibleDuplicates);

            // Give the student a moment to read a duplicate warning, then move on.
            if (response.data.possibleDuplicates && response.data.possibleDuplicates.length > 0) {
                setBusy(false);
                showAlert(alertBox, 'Report saved.', 'success');
                setTimeout(() => {
                    window.location.href = `/item.html?id=${item._id}`;
                }, 2600);
                return;
            }
        }

        showAlert(alertBox, response.message || 'Saved successfully.', 'success');
        setTimeout(() => {
            window.location.href = `/item.html?id=${item._id}`;
        }, 700);
    } catch (error) {
        showAlert(alertBox, error.message || 'Could not save the report.');
        setBusy(false);
    }
});

// Show the chosen photo before uploading.
imageInput.addEventListener('change', () => {
    const file = imageInput.files[0];
    if (!file) {
        imagePreview.classList.add('hidden');
        return;
    }

    imagePreview.src = URL.createObjectURL(file);
    imagePreview.classList.remove('hidden');
});

async function init() {
    const student = await requireLogin();
    if (!student) return;

    await renderHeader('report');

    // Pre-fill the contact details from the signed-in account.
    document.getElementById('studentName').value = student.studentName;
    document.getElementById('contactEmail').value = student.email;

    // The date picker cannot offer a future date at all.
    const today = new Date().toISOString().slice(0, 10);
    document.getElementById('date').setAttribute('max', today);
    document.getElementById('date').value = today;

    try {
        await loadMeta();

        if (isEdit) {
            const response = await api.get(`/api/items/${editId}`);
            await loadExisting(response.data.item);
        }
    } catch (error) {
        showAlert(alertBox, error.message || 'Could not load the form.');
    }
}

init();
