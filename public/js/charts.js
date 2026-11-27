/**
 * Dashboard charts (the project's additional feature).
 *
 * Everything is drawn as inline SVG by hand - no charting library, no CDN - so
 * the dashboard works offline and the code can be explained line by line in the
 * viva. Each function takes the container element and an array of
 * { label, count } rows produced by the aggregation pipelines in the API.
 */

const PALETTE = [
    '#6285ff',
    '#46dfc1',
    '#a78bfa',
    '#fbbf24',
    '#fb7185',
    '#38bdf8',
    '#4ade80',
    '#f472b6',
    '#fb923c',
    '#94a3b8',
    '#2dd4bf',
    '#c084fc'
];

const NS = 'http://www.w3.org/2000/svg';

function svgEl(name, attributes = {}) {
    const node = document.createElementNS(NS, name);
    Object.entries(attributes).forEach(([key, value]) => {
        node.setAttribute(key, String(value));
    });
    return node;
}

function emptyState(container, message) {
    container.innerHTML = `<p class="empty">${message}</p>`;
}

function totalOf(data) {
    return data.reduce((sum, row) => sum + Number(row.count || 0), 0);
}

/**
 * Donut chart with a legend.
 * Each slice is a circle whose dash pattern draws only its own arc.
 */
export function renderDonut(container, data, options = {}) {
    if (!container) return;

    const rows = (data || []).filter((row) => Number(row.count) > 0);
    const total = totalOf(rows);

    if (total === 0) {
        emptyState(container, options.emptyMessage || 'No data yet.');
        return;
    }

    const size = 200;
    const stroke = 30;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;

    const svg = svgEl('svg', {
        viewBox: `0 0 ${size} ${size}`,
        class: 'chart-svg',
        role: 'img',
        'aria-label': options.ariaLabel || 'Distribution chart'
    });

    let offset = 0;

    rows.forEach((row, index) => {
        const fraction = Number(row.count) / total;
        const dash = fraction * circumference;

        const circle = svgEl('circle', {
            cx: size / 2,
            cy: size / 2,
            r: radius,
            fill: 'none',
            stroke: PALETTE[index % PALETTE.length],
            'stroke-width': stroke,
            'stroke-dasharray': `${dash} ${circumference - dash}`,
            'stroke-dashoffset': -offset,
            transform: `rotate(-90 ${size / 2} ${size / 2})`
        });

        const title = svgEl('title');
        title.textContent = `${row.label}: ${row.count}`;
        circle.appendChild(title);

        svg.appendChild(circle);
        offset += dash;
    });

    // Centre label with the total.
    const totalText = svgEl('text', {
        x: size / 2,
        y: size / 2 - 2,
        'text-anchor': 'middle',
        'font-size': '26',
        'font-weight': 'bold',
        fill: '#f2f6ff'
    });
    totalText.textContent = String(total);
    svg.appendChild(totalText);

    const caption = svgEl('text', {
        x: size / 2,
        y: size / 2 + 18,
        'text-anchor': 'middle',
        'font-size': '11',
        fill: '#8493ad'
    });
    caption.textContent = options.caption || 'total';
    svg.appendChild(caption);

    const legend = rows
        .map((row, index) => {
            const percent = Math.round((Number(row.count) / total) * 100);
            return `<span><span class="swatch" style="background:${
                PALETTE[index % PALETTE.length]
            }"></span>${row.label} (${row.count}, ${percent}%)</span>`;
        })
        .join('');

    container.innerHTML = '';
    container.appendChild(svg);

    const legendBox = document.createElement('div');
    legendBox.className = 'legend';
    legendBox.innerHTML = legend;
    container.appendChild(legendBox);
}

/**
 * Horizontal bar chart. Better than vertical bars for long category names.
 */
export function renderBars(container, data, options = {}) {
    if (!container) return;

    const rows = (data || []).slice(0, options.limit || 8);
    const max = Math.max(...rows.map((row) => Number(row.count) || 0), 1);

    if (rows.length === 0 || totalOf(rows) === 0) {
        emptyState(container, options.emptyMessage || 'No data yet.');
        return;
    }

    const labelWidth = options.labelWidth || 118;
    const barHeight = 26;
    const gap = 12;
    const chartWidth = 420;
    const height = rows.length * (barHeight + gap);
    const barArea = chartWidth - labelWidth - 42;

    const svg = svgEl('svg', {
        viewBox: `0 0 ${chartWidth} ${height}`,
        class: 'chart-svg',
        role: 'img',
        'aria-label': options.ariaLabel || 'Bar chart'
    });

    rows.forEach((row, index) => {
        const y = index * (barHeight + gap);
        const width = Math.max(3, (Number(row.count) / max) * barArea);
        const colour = options.color || PALETTE[index % PALETTE.length];

        const label = svgEl('text', {
            x: 0,
            y: y + barHeight / 2 + 4,
            'font-size': '11',
            fill: '#b4c1d8'
        });
        label.textContent =
            row.label.length > 18 ? `${row.label.slice(0, 17)}...` : row.label;
        svg.appendChild(label);

        const track = svgEl('rect', {
            x: labelWidth,
            y,
            width: barArea,
            height: barHeight,
            rx: 6,
            fill: 'rgba(255,255,255,0.08)'
        });
        svg.appendChild(track);

        const bar = svgEl('rect', {
            x: labelWidth,
            y,
            width,
            height: barHeight,
            rx: 6,
            fill: colour
        });
        const title = svgEl('title');
        title.textContent = `${row.label}: ${row.count}`;
        bar.appendChild(title);
        svg.appendChild(bar);

        const value = svgEl('text', {
            x: labelWidth + width + 8,
            y: y + barHeight / 2 + 4,
            'font-size': '11',
            'font-weight': 'bold',
            fill: '#f2f6ff'
        });
        value.textContent = String(row.count);
        svg.appendChild(value);
    });

    container.innerHTML = '';
    container.appendChild(svg);
}

/**
 * Line chart for the monthly trend.
 */
export function renderLine(container, data, options = {}) {
    if (!container) return;

    const rows = data || [];

    if (rows.length === 0 || totalOf(rows) === 0) {
        emptyState(container, options.emptyMessage || 'No data yet.');
        return;
    }

    const width = 460;
    const height = 190;
    const padding = { top: 18, right: 18, bottom: 34, left: 34 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const max = Math.max(...rows.map((row) => Number(row.count) || 0), 1);

    const pointAt = (index, value) => {
        const x =
            rows.length === 1
                ? padding.left + plotWidth / 2
                : padding.left + (index / (rows.length - 1)) * plotWidth;
        const y = padding.top + plotHeight - (Number(value) / max) * plotHeight;
        return [x, y];
    };

    const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`,
        class: 'chart-svg',
        role: 'img',
        'aria-label': options.ariaLabel || 'Trend chart'
    });

    // Horizontal grid lines and value labels.
    [0, 0.5, 1].forEach((ratio) => {
        const y = padding.top + plotHeight - ratio * plotHeight;

        svg.appendChild(
            svgEl('line', {
                x1: padding.left,
                y1: y,
                x2: width - padding.right,
                y2: y,
                stroke: 'rgba(255,255,255,0.10)',
                'stroke-width': 1
            })
        );

        const tick = svgEl('text', {
            x: padding.left - 8,
            y: y + 4,
            'text-anchor': 'end',
            'font-size': '10',
            fill: '#7a8aa5'
        });
        tick.textContent = String(Math.round(max * ratio));
        svg.appendChild(tick);
    });

    const points = rows.map((row, index) => pointAt(index, row.count));
    const path = points.map(([x, y]) => `${x},${y}`).join(' ');

    // Soft area under the line.
    const area = `${padding.left},${padding.top + plotHeight} ${path} ${
        width - padding.right
    },${padding.top + plotHeight}`;

    svg.appendChild(
        svgEl('polygon', {
            points: area,
            fill: 'rgba(70, 223, 193, 0.16)'
        })
    );

    svg.appendChild(
        svgEl('polyline', {
            points: path,
            fill: 'none',
            stroke: '#46dfc1',
            'stroke-width': 2.5,
            'stroke-linejoin': 'round',
            'stroke-linecap': 'round'
        })
    );

    points.forEach(([x, y], index) => {
        const dot = svgEl('circle', {
            cx: x,
            cy: y,
            r: 4,
            fill: '#0b1327',
            stroke: '#46dfc1',
            'stroke-width': 2
        });
        const title = svgEl('title');
        title.textContent = `${rows[index].label}: ${rows[index].count}`;
        dot.appendChild(title);
        svg.appendChild(dot);

        const label = svgEl('text', {
            x,
            y: padding.top + plotHeight + 16,
            'text-anchor': 'middle',
            'font-size': '10',
            fill: '#8493ad'
        });
        label.textContent = rows[index].label;
        svg.appendChild(label);
    });

    container.innerHTML = '';
    container.appendChild(svg);
}
