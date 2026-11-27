/**
 * Student dashboard: my reports, the claims I submitted, the claims waiting for
 * my review, and charts built from my own data.
 */

import { api } from './api.js';
import {
    renderHeader,
    requireLogin,
    escapeHtml,
    formatDate,
    timeAgo,
    typeBadge,
    statusBadge,
    showAlert
} from './ui.js';
import { renderDonut, renderBars, renderLine } from './charts.js';

const pageAlert = document.getElementById('pageAlert');

/* ---------- counters ---------- */

function renderStats(items, myClaims, receivedClaims) {
    const pendingReview = receivedClaims.filter((claim) => claim.status === 'Pending').length;
    const active = items.filter((item) => item.status === 'Active').length;
    const returned = items.filter((item) => item.status === 'Returned').length;
    const waiting = myClaims.filter((claim) => claim.status === 'Pending').length;

    const cards = [
        { label: 'My reports', value: items.length },
        { label: 'Still active', value: active },
        { label: 'Returned', value: returned },
        { label: 'Claims awaiting me', value: pendingReview },
        { label: 'My claims pending', value: waiting }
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

/* ---------- my reports ---------- */

function reportRow(item) {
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
            <td>${formatDate(item.date)}</td>
            <td>${statusBadge(item.status)}</td>
            <td>${item.claimCount || 0}</td>
            <td>
                <div class="row-actions">
                    <a class="btn btn-ghost btn-sm" href="/item.html?id=${escapeHtml(item._id)}">View</a>
                    <a class="btn btn-ghost btn-sm" href="/report-item.html?id=${escapeHtml(item._id)}">Edit</a>
                </div>
            </td>
        </tr>
    `;
}

function renderReports(items) {
    const box = document.getElementById('reportsList');

    if (items.length === 0) {
        box.innerHTML = `
            <div class="empty">
                <p><strong>You have not reported any items yet.</strong></p>
                <p class="small mt-1">
                    <a href="/report-item.html">Report your first lost or found item</a>
                </p>
            </div>`;
        return;
    }

    box.innerHTML = `
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Item</th>
                        <th>Type</th>
                        <th>Location</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th>Claims</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>${items.map(reportRow).join('')}</tbody>
            </table>
        </div>
    `;
}

/* ---------- claims I submitted ---------- */

function myClaimCard(claim) {
    const item = claim.itemId || {};

    return `
        <div class="card">
            <div class="flex-between">
                <strong>
                    ${
                        item._id
                            ? `<a href="/item.html?id=${escapeHtml(item._id)}">${escapeHtml(item.itemName)}</a>`
                            : 'Item removed'
                    }
                </strong>
                ${statusBadge(claim.status)}
            </div>
            <p class="small muted mt-1">
                ${escapeHtml(item.type || '')} &middot; ${escapeHtml(item.location || '')}
                &middot; submitted ${timeAgo(claim.createdAt)}
            </p>
            <p class="small mt-1" style="white-space:pre-line">${escapeHtml(claim.message)}</p>
            ${
                claim.reviewNote
                    ? `<p class="small muted mt-1"><strong>Finder's note:</strong> ${escapeHtml(claim.reviewNote)}</p>`
                    : ''
            }
            ${
                claim.status === 'Pending'
                    ? `<div class="form-actions mt-1">
                           <button class="btn btn-ghost btn-sm" data-withdraw="${escapeHtml(claim._id)}">
                               Withdraw claim
                           </button>
                       </div>`
                    : ''
            }
        </div>
    `;
}

function renderMyClaims(claims) {
    const box = document.getElementById('myClaimsList');

    if (claims.length === 0) {
        box.innerHTML = '<p class="empty">You have not submitted any claims yet.</p>';
        return;
    }

    box.innerHTML = claims.map(myClaimCard).join('');
}

/* ---------- claims received on my items ---------- */

function receivedCard(claim) {
    const item = claim.itemId || {};
    const claimant = claim.claimantId || {};

    const actions = claim.status === 'Pending'
        ? `<div class="row-actions mt-1">
               <button class="btn btn-sm" data-approve="${escapeHtml(claim._id)}">Approve</button>
               <button class="btn btn-danger btn-sm" data-reject="${escapeHtml(claim._id)}">Reject</button>
           </div>`
        : '';

    return `
        <div class="card">
            <div class="flex-between">
                <strong>${escapeHtml(item.itemName || 'Item removed')}</strong>
                ${statusBadge(claim.status)}
            </div>
            <p class="small muted mt-1">
                Claimed by ${escapeHtml(claimant.studentName || claim.claimantName)}
                (${escapeHtml(claimant.email || claim.claimantEmail)}) &middot; ${timeAgo(claim.createdAt)}
            </p>
            <p class="small mt-1" style="white-space:pre-line">${escapeHtml(claim.message)}</p>
            ${
                claim.proofDetails
                    ? `<p class="small muted mt-1"><strong>Proof:</strong> ${escapeHtml(claim.proofDetails)}</p>`
                    : ''
            }
            ${actions}
        </div>
    `;
}

function renderReceived(claims) {
    const box = document.getElementById('receivedList');

    if (claims.length === 0) {
        box.innerHTML = '<p class="empty">No one has claimed your items yet.</p>';
        return;
    }

    box.innerHTML = claims.map(receivedCard).join('');
}

/* ---------- charts ---------- */

async function renderInsights() {
    try {
        const response = await api.get('/api/items/mine/stats');
        const stats = response.data;

        renderDonut(document.getElementById('chartCategory'), stats.byCategory, {
            caption: 'reports',
            ariaLabel: 'My reports by category'
        });

        renderBars(document.getElementById('chartStatus'), stats.byStatus, {
            ariaLabel: 'My reports by status',
            emptyMessage: 'No reports yet.'
        });

        renderLine(document.getElementById('chartMonthly'), stats.monthly, {
            ariaLabel: 'My reports over time'
        });

        renderDonut(document.getElementById('chartType'), stats.byType, {
            caption: 'reports',
            ariaLabel: 'Lost versus found reports'
        });
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not load the charts.');
    }
}

/* ---------- data loading ---------- */

async function refreshAll() {
    try {
        const [itemsResponse, myClaimsResponse, receivedResponse] = await Promise.all([
            api.get('/api/items/mine'),
            api.get('/api/claims/mine'),
            api.get('/api/claims/received')
        ]);

        const items = itemsResponse.data.items;
        const myClaims = myClaimsResponse.data.claims;
        const receivedClaims = receivedResponse.data.claims;

        renderStats(items, myClaims, receivedClaims);
        renderReports(items);
        renderMyClaims(myClaims);
        renderReceived(receivedClaims);
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not load your dashboard.');
    }
}

async function reviewClaim(claimId, status, button) {
    button.disabled = true;

    try {
        await api.patch(`/api/claims/${claimId}`, { status });
        showAlert(pageAlert, `Claim ${status.toLowerCase()}.`, 'success');
        await refreshAll();
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not update the claim.');
        button.disabled = false;
    }
}

document.getElementById('receivedList').addEventListener('click', (event) => {
    const approveId = event.target.getAttribute('data-approve');
    const rejectId = event.target.getAttribute('data-reject');

    if (approveId) reviewClaim(approveId, 'Approved', event.target);
    if (rejectId) reviewClaim(rejectId, 'Rejected', event.target);
});

document.getElementById('myClaimsList').addEventListener('click', async (event) => {
    const claimId = event.target.getAttribute('data-withdraw');
    if (!claimId) return;

    if (!window.confirm('Withdraw this claim?')) return;

    event.target.disabled = true;

    try {
        await api.delete(`/api/claims/${claimId}`);
        showAlert(pageAlert, 'Claim withdrawn.', 'success');
        await refreshAll();
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not withdraw the claim.');
        event.target.disabled = false;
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

        // Charts are drawn when the tab is first opened.
        if (name === 'insights') renderInsights();
    });
});

async function init() {
    const student = await requireLogin();
    if (!student) return;

    await renderHeader('dashboard');
    document.getElementById('welcomeTitle').textContent = `Welcome, ${student.studentName}`;

    await refreshAll();
}

init();
