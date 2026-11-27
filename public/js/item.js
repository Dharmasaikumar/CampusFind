/**
 * Item detail page: shows one listing, the claim form, and - for the student who
 * filed it - the review queue for incoming claims.
 */

import { api } from './api.js';
import {
    renderHeader,
    escapeHtml,
    formatDate,
    timeAgo,
    typeBadge,
    statusBadge,
    categoryIcon,
    showAlert,
    queryParam
} from './ui.js';

const itemId = queryParam('id');
const detailBox = document.getElementById('itemDetail');
const pageAlert = document.getElementById('pageAlert');
const claimSection = document.getElementById('claimSection');
const reviewSection = document.getElementById('reviewSection');
const ownerControls = document.getElementById('ownerControls');

let currentItem = null;
let currentUser = null;

function detailRow(key, value) {
    return `<li><span class="key">${escapeHtml(key)}</span><span>${escapeHtml(value)}</span></li>`;
}

function renderItem(item, { isOwner, isLoggedIn }) {
    const image = item.imageUrl
        ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.itemName)}">`
        : categoryIcon(item.category);

    // The contact email is only shown to signed-in students, so a listing is not
    // a public source of email addresses.
    const contact = isLoggedIn
        ? detailRow('Contact', item.contactEmail)
        : '<li><span class="key">Contact</span><span class="muted">Log in to see the contact details</span></li>';

    detailBox.innerHTML = `
        <div class="detail-grid">
            <div class="detail-image">${image}</div>

            <div class="card">
                <div class="flex-between">
                    <div>${typeBadge(item.type)} ${statusBadge(item.status)}</div>
                    <span class="small muted">${timeAgo(item.createdAt)}</span>
                </div>

                <h1 class="page-title mt-2">${escapeHtml(item.itemName)}</h1>
                <p class="muted small">${escapeHtml(item.category)}</p>

                <p class="mt-2" style="white-space:pre-line">${escapeHtml(item.description)}</p>

                <ul class="detail-list">
                    ${detailRow('Location', item.location)}
                    ${detailRow('Date', formatDate(item.date))}
                    ${detailRow('Reported by', item.studentName)}
                    ${detailRow('Claims', String(item.claimCount || 0))}
                    ${contact}
                </ul>

                ${
                    item.status !== 'Active'
                        ? `<div class="alert alert-info">
                               This item is marked <strong>${escapeHtml(item.status)}</strong>,
                               so it is no longer open for new claims.
                           </div>`
                        : ''
                }
            </div>
        </div>
    `;
}

function claimRow(claim, { canReview }) {
    const actions = canReview && claim.status === 'Pending'
        ? `<div class="row-actions mt-1">
               <button class="btn btn-sm" data-approve="${escapeHtml(claim._id)}">Approve</button>
               <button class="btn btn-danger btn-sm" data-reject="${escapeHtml(claim._id)}">Reject</button>
           </div>`
        : '';

    const claimant = claim.claimantId && typeof claim.claimantId === 'object'
        ? `${escapeHtml(claim.claimantId.studentName || claim.claimantName)}
           <span class="muted small">(${escapeHtml(claim.claimantId.email || claim.claimantEmail)})</span>`
        : escapeHtml(claim.claimantName);

    return `
        <div class="card" style="box-shadow:none">
            <div class="flex-between">
                <strong>${claimant}</strong>
                ${statusBadge(claim.status)}
            </div>
            <p class="small mt-1" style="white-space:pre-line">${escapeHtml(claim.message)}</p>
            ${
                claim.proofDetails
                    ? `<p class="small muted mt-1"><strong>Proof:</strong> ${escapeHtml(claim.proofDetails)}</p>`
                    : ''
            }
            ${
                claim.reviewNote
                    ? `<p class="small muted mt-1"><strong>Note:</strong> ${escapeHtml(claim.reviewNote)}</p>`
                    : ''
            }
            <p class="small muted mt-1">Submitted ${timeAgo(claim.createdAt)}</p>
            ${actions}
        </div>
    `;
}

async function loadItem() {
    if (!itemId) {
        showAlert(pageAlert, 'No item was specified.');
        detailBox.innerHTML = '';
        return;
    }

    try {
        const response = await api.get(`/api/items/${itemId}`);
        currentItem = response.data.item;
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not load this item.');
        detailBox.innerHTML = '';
        return;
    }

    const isLoggedIn = Boolean(currentUser);
    const isOwner = Boolean(
        currentUser && currentItem.studentId &&
        String(currentItem.studentId) === String(currentUser.id)
    );

    renderItem(currentItem, { isOwner, isLoggedIn });

    if (isOwner) {
        ownerControls.classList.remove('hidden');
        document.getElementById('editLink').href = `/report-item.html?id=${currentItem._id}`;
        document.getElementById('ownerHint').textContent =
            'Only you (and the portal administrator) can edit, re-status or delete this report.';
        reviewSection.classList.remove('hidden');
        loadReceivedClaims();
    } else if (isLoggedIn && currentItem.status === 'Active') {
        claimSection.classList.remove('hidden');
    } else if (!isLoggedIn && currentItem.status === 'Active') {
        claimSection.classList.remove('hidden');
        claimSection.innerHTML = `
            <h3>Is this yours?</h3>
            <p class="small muted">
                <a href="/login.html?next=/item.html%3Fid%3D${escapeHtml(currentItem._id)}">Log in</a>
                to submit a claim for this item.
            </p>`;
    }
}

async function loadReceivedClaims() {
    const listBox = document.getElementById('reviewList');

    try {
        const response = await api.get('/api/claims/received');
        const claims = response.data.claims.filter(
            (claim) => claim.itemId && String(claim.itemId._id) === String(currentItem._id)
        );

        if (claims.length === 0) {
            listBox.innerHTML = '<p class="empty">No claims yet for this item.</p>';
            return;
        }

        listBox.innerHTML = claims.map((claim) => claimRow(claim, { canReview: true })).join('');
    } catch (error) {
        listBox.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
    }
}

async function reviewClaim(claimId, status, button) {
    button.disabled = true;

    try {
        await api.patch(`/api/claims/${claimId}`, { status });
        showAlert(pageAlert, `Claim ${status.toLowerCase()}.`, 'success');
        await loadItem();
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not update the claim.');
        button.disabled = false;
    }
}

// Delegated click handling for the approve/reject buttons.
document.getElementById('reviewList').addEventListener('click', (event) => {
    const approveId = event.target.getAttribute('data-approve');
    const rejectId = event.target.getAttribute('data-reject');

    if (approveId) reviewClaim(approveId, 'Approved', event.target);
    if (rejectId) reviewClaim(rejectId, 'Rejected', event.target);
});

document.getElementById('claimForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    const alertBox = document.getElementById('claimAlert');
    const button = document.getElementById('claimBtn');
    const message = document.getElementById('claimMessage').value.trim();
    const proofDetails = document.getElementById('proofDetails').value.trim();

    if (message.length < 15) {
        showAlert(alertBox, 'Please describe the item in at least 15 characters.');
        return;
    }

    button.disabled = true;
    button.textContent = 'Submitting...';

    try {
        await api.post('/api/claims', { itemId: currentItem._id, message, proofDetails });
        showAlert(alertBox, 'Claim submitted. The finder will review it shortly.', 'success');
        document.getElementById('claimForm').reset();
        button.textContent = 'Claim submitted';
        setTimeout(loadItem, 1200);
    } catch (error) {
        showAlert(alertBox, error.message || 'Could not submit the claim.');
        button.disabled = false;
        button.textContent = 'Submit Claim';
    }
});

async function updateStatus(status) {
    try {
        await api.patch(`/api/items/${currentItem._id}/status`, { status });
        showAlert(pageAlert, `Item marked as ${status}.`, 'success');
        await loadItem();
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not change the status.');
    }
}

document.getElementById('markClaimedBtn').addEventListener('click', () => updateStatus('Claimed'));
document.getElementById('markReturnedBtn').addEventListener('click', () => updateStatus('Returned'));

document.getElementById('deleteBtn').addEventListener('click', async () => {
    const sure = window.confirm(
        'Delete this report permanently? Any claims on it will be removed too.'
    );
    if (!sure) return;

    try {
        await api.delete(`/api/items/${currentItem._id}`);
        window.location.href = '/student-dashboard.html';
    } catch (error) {
        showAlert(pageAlert, error.message || 'Could not delete the report.');
    }
});

async function init() {
    const session = await renderHeader('');
    currentUser = session.student;

    await loadItem();
}

init();
