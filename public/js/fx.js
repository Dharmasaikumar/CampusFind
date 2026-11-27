/**
 * Visual effects for the glass theme: floating background orbs, a cursor
 * glow, real 3D mouse-tilt on cards, parallax on the hero scene and a gentle
 * scroll reveal. Pure DOM + CSS variables - no library.
 *
 * Cards are rendered dynamically (after a fetch), so tilt uses event
 * delegation on the document instead of binding to each card.
 *
 * Everything is skipped for users who prefer reduced motion, and the tilt is
 * skipped on touch screens where there is no hovering pointer.
 */

const TILT_SELECTOR = '.item-card, .stat-card, .chart-card';
const MAX_TILT = 9; // degrees

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function addBackground() {
    if (document.querySelector('.bg-orbs')) return;

    const orbs = document.createElement('div');
    orbs.className = 'bg-orbs';
    orbs.setAttribute('aria-hidden', 'true');
    orbs.innerHTML = '<i></i><i></i><i></i>';
    document.body.prepend(orbs);
}

function initCursorGlow() {
    if (!hasHover || reduceMotion) return;

    const glow = document.createElement('div');
    glow.className = 'cursor-glow';
    glow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);

    let frame = 0;
    let x = 0;
    let y = 0;

    document.addEventListener('pointermove', (event) => {
        x = event.clientX;
        y = event.clientY;
        glow.classList.add('on');

        if (!frame) {
            frame = requestAnimationFrame(() => {
                glow.style.transform = `translate3d(${x}px, ${y}px, 0)`;
                frame = 0;
            });
        }
    });

    document.addEventListener('pointerleave', () => glow.classList.remove('on'));
}

function initTilt() {
    if (!hasHover || reduceMotion) return;

    let active = null;
    let frame = 0;

    function reset(card) {
        card.classList.remove('tilting');
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
    }

    document.addEventListener('pointermove', (event) => {
        const card = event.target.closest ? event.target.closest(TILT_SELECTOR) : null;

        if (active && active !== card) {
            reset(active);
            active = null;
        }

        if (!card) return;
        active = card;

        const { clientX, clientY } = event;

        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            if (!active) return;

            const box = active.getBoundingClientRect();
            const px = (clientX - box.left) / box.width; // 0 .. 1
            const py = (clientY - box.top) / box.height;

            active.classList.add('tilting');
            active.style.setProperty('--ry', `${((px - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
            active.style.setProperty('--rx', `${((0.5 - py) * 2 * MAX_TILT).toFixed(2)}deg`);
            active.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
            active.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        });
    });

    document.addEventListener('pointerleave', () => {
        if (active) reset(active);
        active = null;
    });
}

/** The hero's floating cards follow the pointer a little. */
function initHeroScene() {
    const hero = document.querySelector('.hero');
    const stage = document.querySelector('.scene-stage');
    if (!hero || !stage || !hasHover || reduceMotion) return;

    hero.addEventListener('pointermove', (event) => {
        const box = hero.getBoundingClientRect();
        const px = (event.clientX - box.left) / box.width - 0.5;
        const py = (event.clientY - box.top) / box.height - 0.5;

        stage.style.setProperty('--scene-y', `${(-16 + px * 26).toFixed(1)}deg`);
        stage.style.setProperty('--scene-x', `${(8 - py * 20).toFixed(1)}deg`);
    });

    hero.addEventListener('pointerleave', () => {
        stage.style.removeProperty('--scene-y');
        stage.style.removeProperty('--scene-x');
    });
}

/** Fades sections in as they scroll into view. */
function initReveal() {
    if (reduceMotion || !('IntersectionObserver' in window)) return;

    const targets = document.querySelectorAll(
        '.search-panel, .section-head, .stat-grid, .chart-grid, .card, .table-wrap'
    );

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('in');
                    observer.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.08 }
    );

    targets.forEach((element) => {
        element.classList.add('reveal');
        observer.observe(element);
    });
}

function start() {
    addBackground();
    initCursorGlow();
    initTilt();
    initHeroScene();
    initReveal();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}
