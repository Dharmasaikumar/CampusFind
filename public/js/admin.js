/**
 * Administrator dashboard: statistics, charts, listing moderation, the claims
 * queue and the list of registered students.
 */

import { api } from './api.js';
import {
    escapeHtml,
    formatDate,
    timeAgo,
    typeBadge,
    statusBadge,
    showAlert
} from './ui.js';
import { renderDonut, renderBars, renderLine } from './charts.js';

const pageAlert = document.getElementById('pageAlert');

/* ---------- statistics + charts ---------- */

function renderStats(totals) {
    const cards = [
        { label: 'Total listings', value: totals.items },
        { label: 'Active', value: totals.active },
        { label: 'Claimed', value: totals.claimed },
        { label: 'Returned', value: totals.returned },
        { label: 'Lost reports', value: totals.lost },
        { label: 'Found reports', value: totals.found },
        { label: 'Total claims', value: totals.claims },
        { label: 'Pending claims', value: totals.pendingClaims },
        { label: 'Students', value: totals.students }
    ];

    document.getElementById('statGrid').innerHTML = cards
        .map(
            (card) => `
            <div class="stat-card">
                <div class="value">${card.value}</div>
                <div class="label">${escapeHtml(card.label)}</div>
            </div>`
        )
        .join('');
}

async function loadStats() {
    try {
        const response = await api.get('/api/admin/stats');
        const stats = response.data;

        renderStats(stats.totals);

        renderDonut(document.getElementById('chartCategory'), stats.byCategory, {
            caption: 'items',
            ariaLabel: 'Items by category'
        });

        renderBars(document.getElementById('chartLocation'), stats.byLocation, {
            ariaLabel: 'Items by location'
        });

        renderLine(document.getElementById('chartMonthly'), stats.monthly, {
            ariaLabel: 'Reports over time'
        });

        renderDonut(document.getElementById('chartStatus'), stats.byStatus, {
            caption: 'items',
            ariaLabel: 'Items by status'
        });
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not load statistics.');
    }
}

/* ---------- listings ---------- */

function itemRow(item) {
    return `
        <tr>
            <td>
                <a href="/item.html?id=${escapeHtml(item._id)}">
                    <strong>${escapeHtml(item.itemName)}</strong>
                </a>
                <div class="small muted">${escapeHtml(item.category)}</div>
            </td>
            <td>${typeBadge(item.type)}</td>
            <td>${escapeHtml(item.location)}</td>
            <td>${escapeHtml(item.studentName)}</td>
            <td>${formatDate(item.date)}</td>
            <td>${statusBadge(item.status)}</td>
            <td>${item.claimCount || 0}</td>
            <td>
                <div class="row-actions">
                    <button class="btn btn-ghost btn-sm" data-status="Claimed" data-id="${escapeHtml(item._id)}">Claimed</button>
                    <button class="btn btn-ghost btn-sm" data-status="Returned" data-id="${escapeHtml(item._id)}">Returned</button>
                    <button class="btn btn-danger btn-sm" data-delete="${escapeHtml(item._id)}">Delete</button>
                </div>
            </td>
        </tr>
    `;
}

async function loadItems() {
    const box = document.getElementById('itemsBox');

    try {
        const response = await api.get('/api/admin/items?limit=100');
        const items = response.data.items;

        if (items.length === 0) {
            box.innerHTML = '<p class="empty">No listings on the portal yet.</p>';
            return;
        }

        box.innerHTML = `
            <p class="small muted mb-2">${response.total} listing(s) on the portal.</p>
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Item</th>
                            <th>Type</th>
                            <th>Location</th>
                            <th>Reported by</th>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Claims</th>
                            <th>Moderate</th>
                        </tr>
                    </thead>
                    <tbody>${items.map(itemRow).join('')}</tbody>
                </table>
            </div>
        `;
    } catch (error) {
        box.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
    }
}

/* ---------- claims queue ---------- */

function claimRow(claim) {
    const item = claim.itemId || {};
    const claimant = claim.claimantId || {};

    return `
        <tr>
            <td><strong>${escapeHtml(item.itemName || 'Removed')}</strong>
                <div class="small muted">${escapeHtml(item.location || '')}</div>
            </td>
            <td>${escapeHtml(claimant.studentName || claim.claimantName)}
                <div class="small muted">${escapeHtml(claimant.email || claim.claimantEmail)}</div>
            </td>
            <td class="small">${escapeHtml(claim.message)}</td>
            <td>${statusBadge(claim.status)}</td>
            <td>${timeAgo(claim.createdAt)}</td>
            <td>
                ${
                    claim.status === 'Pending'
                        ? `<div class="row-actions">
                               <button class="btn btn-sm" data-approve="${escapeHtml(claim._id)}">Approve</button>
                               <button class="btn btn-danger btn-sm" data-reject="${escapeHtml(claim._id)}">Reject</button>
                           </div>`
                        : '<span class="small muted">-</span>'
                }
            </td>
        </tr>
    `;
}

async function loadClaims() {
    const box = document.getElementById('claimsBox');

    try {
        const response = await api.get('/api/admin/claims');
        const claims = response.data.claims;

        if (claims.length === 0) {
            box.innerHTML = '<p class="empty">No claims have been submitted yet.</p>';
            return;
        }

        box.innerHTML = `
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Item</th>
                            <th>Claimant</th>
                            <th>Message</th>
                            <th>Status</th>
                            <th>Submitted</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>${claims.map(claimRow).join('')}</tbody>
                </table>
            </div>
        `;
    } catch (error) {
        box.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
    }
}

/* ---------- students ---------- */

async function loadStudents() {
    const box = document.getElementById('studentsBox');

    try {
        const response = await api.get('/api/admin/students');
        const students = response.data.students;

        if (students.length === 0) {
            box.innerHTML = '<p class="empty">No students have registered yet.</p>';
            return;
        }

        box.innerHTML = `
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Department</th>
                            <th>Registered</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${students
                            .map(
                                (student) => `
                                <tr>
                                    <td><strong>${escapeHtml(student.studentName)}</strong></td>
                                    <td>${escapeHtml(student.email)}</td>
                                    <td>${escapeHtml(student.department || '-')}</td>
                                    <td>${formatDate(student.createdAt)}</td>
                                </tr>`
                            )
                            .join('')}
                    </tbody>
                </table>
            </div>
        `;
    } catch (error) {
        box.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
    }
}

/* ---------- moderation actions ---------- */

document.getElementById('itemsBox').addEventListener('click', async (event) => {
    const deleteId = event.target.getAttribute('data-delete');
    const status = event.target.getAttribute('data-status');
    const id = event.target.getAttribute('data-id');

    if (deleteId) {
        if (!window.confirm('Delete this listing and all of its claims?')) return;

        try {
            await api.delete(`/api/admin/items/${deleteId}`);
            showAlert(pageAlert, 'Listing deleted.', 'success');
            await Promise.all([loadItems(), loadStats()]);
        } catch (error) {
            showAlert(pageAlert, error.message || 'Could not delete the listing.');
        }
    }

    if (status && id) {
        try {
            await api.patch(`/api/admin/items/${id}/status`, { status });
            showAlert(pageAlert, `Listing marked as ${status}.`, 'success');
            await Promise.all([loadItems(), loadStats()]);
        } catch (error) {
            showAlert(pageAlert, error.message || 'Could not change the status.');
        }
    }
});

document.getElementById('claimsBox').addEventListener('click', async (event) => {
    const approveId = event.target.getAttribute('data-approve');
    const rejectId = event.target.getAttribute('data-reject');
    const claimId = approveId || rejectId;

    if (!claimId) return;

    event.target.disabled = true;

    try {
        await api.patch(`/api/claims/${claimId}`, {
            status: approveId ? 'Approved' : 'Rejected'
        });
        showAlert(pageAlert, 'Claim updated.', 'success');
        await Promise.all([loadClaims(), loadStats()]);
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not update the claim.');
        event.target.disabled = false;
    }
});

document.getElementById('adminLogout').addEventListener('click', async () => {
    try {
        await api.post('/api/admin/logout');
    } finally {
        window.location.href = '/admin.html';
    }
});

/* ---------- tabs ---------- */

document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
        const name = tab.getAttribute('data-tab');

        document.querySelectorAll('.tab').forEach((other) => {
            other.classList.toggle('active', other === tab);
        });

        document.querySelectorAll('.tab-panel').forEach((panel) => {
            panel.hidden = panel.id !== `panel-${name}`;
        });
    });
});

async function init() {
    // If the session has expired the API returns 401 and the page sends the
    // administrator back to the login screen.
    try {
        const session = await api.get('/api/admin/session');
        if (!session.loggedIn) {
            window.location.href = '/admin.html';
            return;
        }
    } catch (error) {
        window.location.href = '/admin.html';
        return;
    }

    await Promise.all([loadStats(), loadItems(), loadClaims(), loadStudents()]);
}

init();
