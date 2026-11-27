/**
 * Thin wrapper around the Fetch API.
 * Every call returns the parsed JSON body and throws a readable Error when the
 * server answers with a non-2xx status, so pages never have to check res.ok.
 */

async function request(path, options = {}) {
    const config = {
        // Same-origin session cookie must travel with the request.
        credentials: 'same-origin',
        ...options
    };

    // FormData sets its own multipart boundary, so only set JSON for plain objects.
    if (config.body && !(config.body instanceof FormData) && typeof config.body !== 'string') {
        config.headers = { ...(config.headers || {}), 'Content-Type': 'application/json' };
        config.body = JSON.stringify(config.body);
    }

    let response;
    try {
        response = await fetch(path, config);
    } catch (networkError) {
        throw new Error('Cannot reach the server. Check your connection and try again.');
    }

    // 204 No Content, and redirects to HTML pages, have no JSON body.
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
        if (response.ok) return { success: true };
        throw new Error(`Unexpected response from the server (${response.status}).`);
    }

    const body = await response.json();

    if (!response.ok || body.success === false) {
        const error = new Error(body.message || 'Something went wrong.');
        error.status = response.status;
        error.details = body;
        throw error;
    }

    return body;
}

export const api = {
    get: (path) => request(path),

    post: (path, body) => request(path, { method: 'POST', body }),

    put: (path, body) => request(path, { method: 'PUT', body }),

    patch: (path, body) => request(path, { method: 'PATCH', body }),

    delete: (path) => request(path, { method: 'DELETE' }),

    /** Multipart upload - used when a report includes a photo. */
    postForm: (path, formData, method = 'POST') =>
        request(path, { method, body: formData })
};

/** Builds a query string, dropping empty filters. */
export function toQuery(params = {}) {
    const search = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            search.append(key, String(value).trim());
        }
    });

    const query = search.toString();
    return query ? `?${query}` : '';
}
