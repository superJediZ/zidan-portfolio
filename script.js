// The deferred script runs after the page markup is available.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const updateNavigation = initNavigation();
initIntro();
initStarfield();
initCursor();

// Highlight the last section to cross 35% of the viewport.
function initNavigation() {
    const links = document.querySelectorAll('.menu ul a');
    const sections = Array.from(links, link => document.querySelector(link.hash));

    function update() {
        const threshold = window.innerHeight * 0.35;
        let current = sections[0];

        for (const section of sections) {
            if (section.getBoundingClientRect().top <= threshold) current = section;
        }

        // The short footer may never reach the threshold.
        const bottom = window.scrollY + window.innerHeight;
        if (bottom >= document.documentElement.scrollHeight - 2) {
            current = sections[sections.length - 1];
        }

        for (const link of links) {
            const active = link.hash === '#' + current.id;
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        }
    }

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return update;
}

// CSS reads data-intro to switch between idle, playing and done.
function initIntro() {
    const root = document.documentElement;
    const stage = document.getElementById('heroStage');
    if (!stage) {
        root.dataset.intro = 'done';
        return;
    }

    const stars = document.getElementById('starfield');
    const lidTop = stage.querySelector('.lid-top');
    const lidBottom = stage.querySelector('.lid-bottom');
    const lash = stage.querySelector('.lash');

    // Where the pupil is inside hero.webp (pixels of the original 1699 x 926 image)
    const IMG_W = 1699;
    const PUPIL = { x: 847, y: 453, r: 26 };

    const BLINK_MS = 1000;
    const ZOOM_MS = 2400;
    const STAR_ZOOM = 1.35;           // the stars drift outward a little during the zoom

    let running = [];                 // animations we can cancel if the intro is replayed

    // Always start at the top with scrolling locked
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo(0, 0);
    root.dataset.intro = 'idle';

    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);   // easeInOutCubic

    // 1. Blink: the lids slide shut, hold for a moment, then open again
    function blink() {
        const opts = { duration: BLINK_MS, easing: 'ease-in-out', fill: 'forwards' };
        const top = lidTop.animate([
            { transform: 'translateY(-190px)' },
            { transform: 'translateY(0)', offset: 0.4 },
            { transform: 'translateY(0)', offset: 0.55 },
            { transform: 'translateY(-190px)' }
        ], opts);
        const bottom = lidBottom.animate([
            { transform: 'translateY(150px)' },
            { transform: 'translateY(0)', offset: 0.4 },
            { transform: 'translateY(0)', offset: 0.55 },
            { transform: 'translateY(150px)' }
        ], opts);
        const line = lash.animate([
            { opacity: 0 },
            { opacity: 1, offset: 0.4 },
            { opacity: 1, offset: 0.55 },
            { opacity: 0 }
        ], opts);
        running.push(top, bottom, line);
        return Promise.all([top.finished, bottom.finished, line.finished]);
    }

    // 2. Zoom: scale the whole picture up around the pupil while sliding the pupil to the middle of the screen
    function zoom() {
        const rect = stage.getBoundingClientRect();
        const imageScale = rect.width / IMG_W;                           // image pixels -> screen pixels
        const pupilX = PUPIL.x * imageScale, pupilY = PUPIL.y * imageScale;               // pupil inside the stage
        const moveX = window.innerWidth / 2 - (rect.left + pupilX);    // how far the pupil must move to reach the screen center
        const moveY = window.innerHeight / 2 - (rect.top + pupilY);

        // final scale: big enough that the black pupil covers the entire screen
        const finalScale = (Math.hypot(window.innerWidth, window.innerHeight) / 2) / (PUPIL.r * imageScale) * 1.35;

        stage.style.transformOrigin = pupilX + 'px ' + pupilY + 'px';

        // Many small steps so the zoom feels constant (scale grows exponentially, not linearly)
        const frames = [];
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps, eased = ease(t);
            frames.push({
                offset: t,
                transform: `translate(${moveX * eased}px, ${moveY * eased}px) scale(${finalScale ** eased})`,
                opacity: t < 0.82 ? 1 : 1 - (t - 0.82) / 0.18     // fade out at the end, revealing the stars
            });
        }
        const zoomAnim = stage.animate(frames, { duration: ZOOM_MS, easing: 'linear', fill: 'forwards' });
        running.push(zoomAnim);

        if (stars) {
            const starAnim = stars.animate(
                [{ transform: 'scale(1)' }, { transform: 'scale(' + STAR_ZOOM + ')' }],
                { duration: ZOOM_MS, easing: 'ease-in', fill: 'forwards' }
            );
            running.push(starAnim);
        }
        return zoomAnim.finished;
    }

    // 3. Reveal: hero disappears, nav + About fade in (CSS handles the fading)
    function finish() {
        running.forEach(a => a.cancel());
        running = [];
        stage.style.transformOrigin = '';
        root.dataset.intro = 'done';
        window.scrollTo(0, 0);
        updateNavigation();   // update the nav highlight
        if (stars && !reduceMotion) {
            stars.animate(
                [{ transform: 'scale(' + STAR_ZOOM + ')' }, { transform: 'scale(1)' }],
                { duration: 1400, easing: 'ease-out' }
            );
        }
    }

    async function start() {
        if (root.dataset.intro !== 'idle') return;
        root.dataset.intro = 'playing';
        try {
            if (!reduceMotion) {
                await blink();
                await zoom();
            }
        } finally {
            finish();
        }
    }

    // Clicking anywhere on the picture (or pressing the hidden button on the eye) starts it
    stage.addEventListener('click', start);

    // "Home" and the name in the nav bring the eye back
    document.querySelectorAll('a[href="#home"]').forEach(link => {
        link.addEventListener('click', event => {
            event.preventDefault();
            if (root.dataset.intro !== 'done') return;
            running.forEach(a => a.cancel());
            running = [];
            stage.style.transformOrigin = '';
            root.dataset.intro = 'idle';
            window.scrollTo(0, 0);
            updateNavigation();
        });
    });
}

// Background stars move at different speeds as the page scrolls.
function initStarfield() {
    const canvas = document.getElementById('starfield');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // density = pixels of screen per star (smaller number = more stars)
    // speed   = how far the layer shifts per pixel scrolled (parallax)
    const LAYERS = [
        { density: 4500,  size: [0.5, 0.9], alpha: [0.25, 0.6], speed: 0.04, twinkle: 0.30 },
        { density: 14000, size: [0.9, 1.4], alpha: [0.45, 0.85], speed: 0.10, twinkle: 0.50 },
        { density: 45000, size: [1.4, 2.2], alpha: [0.80, 1.00], speed: 0.20, twinkle: 0.40, glow: true }
    ];
    const RED = '#f0425c';   // a few stars pick up the site's red accent

    let width;
    let height;
    let stars;
    const randomBetween = ([a, b]) => a + Math.random() * (b - a);

    function buildStars() {
        const dpr = window.devicePixelRatio || 1;
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        stars = [];
        LAYERS.forEach((layer, i) => {
            const count = Math.round((width * height) / layer.density);
            for (let n = 0; n < count; n++) {
                stars.push({
                    layer: i,
                    x: Math.random() * width,
                    y: Math.random() * height,
                    radius: randomBetween(layer.size),
                    alpha: randomBetween(layer.alpha),
                    phase: Math.random() * Math.PI * 2,
                    rate: 0.6 + Math.random() * 1.4,
                    red: i > 0 && Math.random() < 0.06
                });
            }
        });
    }

    function draw(timeMs) {
        ctx.clearRect(0, 0, width, height);
        const scroll = reduceMotion ? 0 : window.scrollY;

        for (const star of stars) {
            const layer = LAYERS[star.layer];

            // shift by scroll amount, wrapping around the screen edges
            let y = (star.y - scroll * layer.speed) % height;
            if (y < 0) y += height;

            // twinkle: brightness gently rises and falls
            const twinkle = reduceMotion
                ? 1
                : 1 - layer.twinkle * (0.5 + 0.5 * Math.sin((timeMs / 1000) * star.rate + star.phase));

            const color = star.red ? RED : '#ffffff';
            ctx.globalAlpha = star.alpha * twinkle;
            ctx.fillStyle = color;
            ctx.shadowBlur = layer.glow ? 6 : 0;
            ctx.shadowColor = color;

            ctx.beginPath();
            ctx.arc(star.x, y, star.radius, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (!reduceMotion) requestAnimationFrame(draw);
    }

    buildStars();
    if (reduceMotion) draw(0); else requestAnimationFrame(draw);

    // Rebuild on resize. Phones fire "resize" when the address bar hides while
    // scrolling, so ignore small height-only changes to avoid the stars jumping.
    window.addEventListener('resize', () => {
        const widthChanged = window.innerWidth !== width;
        const bigHeightChange = Math.abs(window.innerHeight - height) > 150;
        if (widthChanged || bigHeightChange) {
            buildStars();
            if (reduceMotion) draw(0);
        }
    });
}

// Each point follows the previous point to form a tapered trail.
function initCursor() {
    // Only initialize on mouse-compatible devices
    if (!window.matchMedia(
        '(hover: hover) and (pointer: fine)'
    ).matches) {
        return;
    }
    const canvas = document.getElementById('cursor-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const mouse = { x: 0, y: 0 };
    const trail = [];

    const trailLength = 20;
    const cursorRadius = 5;
    const smoothness = 0.4;

    let visible = false;

    // Resize canvas to fit the screen
    function resizeCanvas() {
        const dpr = window.devicePixelRatio || 1;

        canvas.width = window.innerWidth * dpr;
        canvas.height = window.innerHeight * dpr;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Track mouse movement
    window.addEventListener('pointermove', (e) => {

        // Ignore touchscreen and stylus input
        if (e.pointerType !== 'mouse') {
            visible = false;
            return;
        }
        mouse.x = e.clientX;
        mouse.y = e.clientY;

        if (!visible) {
            trail.length = 0;

            for (let i = 0; i < trailLength; i++) {
                trail.push({ x: mouse.x, y: mouse.y });
            }

            visible = true;
        }
    });

    // Hide cursor when leaving the window
    document.addEventListener('mouseleave', () => {
        visible = false;
    });

    // Animation loop
    function drawCursor() {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        if (visible) {
            // Update trail positions
            let x = mouse.x;
            let y = mouse.y;

            for (let i = 0; i < trail.length; i++) {
                const point = trail[i];

                point.x += (x - point.x) * smoothness;
                point.y += (y - point.y) * smoothness;

                x = point.x;
                y = point.y;
            }

            // Draw the tapered trail
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (let i = 0; i < trail.length; i++) {
                const current = trail[i];
                const previous = i === 0 ? mouse : trail[i - 1];

                const ratio = 1 - i / trail.length;

                ctx.beginPath();
                ctx.moveTo(previous.x, previous.y);
                ctx.lineTo(current.x, current.y);

                ctx.lineWidth = cursorRadius * 1.5 * ratio;
                ctx.strokeStyle = `rgba(255, 255, 255, ${ratio})`;
                ctx.stroke();
            }

            // Draw solid white cursor
            ctx.beginPath();
            ctx.arc(mouse.x, mouse.y, cursorRadius, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
        }

        requestAnimationFrame(drawCursor);
    }

    drawCursor();
}



document.addEventListener('DOMContentLoaded', () => {

    // Avoid running the previous fade script twice
    if (typeof initScrollReveals === 'function') return;

    // Respect reduced motion preferences
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const root = document.documentElement;

    // Elements that will animate while scrolling
    const items = document.querySelectorAll(
        '#about .about-left, ' +
        '#about h2, ' +
        '#about .info-row, ' +
        '#skills '+
        '#skills > h2, ' +
        '#skills > h3, ' +
        '.language, ' +
        '.tool, ' +
        '#projects ' +
        '#projects > h2, ' +
        '.project, ' +
        '#contact'
    );

    const pending = new Set();

    // Check which elements have entered the viewport
    function reveal() {

        const bottom =
            scrollY + innerHeight >= root.scrollHeight - 2;

        const rows = new Map();

        for (const item of pending) {

            const top = Math.round(
                item.getBoundingClientRect().top
            );

            // Trigger at 80% of the viewport height
            if (!bottom && top > innerHeight * 0.8) {
                continue;
            }

            // Stagger language, tool, and project tiles
            if (item.matches('.language, .tool, .project')) {

                const column = rows.get(top) || 0;

                item.style.setProperty('--fade-column', column);

                rows.set(top, column + 1);
            }

            // Start the animation
            item.classList.replace('fade-pending', 'fade-in');

            // Prevent repeated animations
            pending.delete(item);
        }
    }

    // Wait for the eye animation to finish
    function syncIntro() {

        pending.clear();

        for (const item of items) {

            item.classList.remove('fade-in', 'fade-pending');

            if (root.dataset.intro === 'done') {
                item.classList.add('fade-pending');
                pending.add(item);
            }
        }

        reveal();
    }

    // Detect when the hero finishes or restarts
    new MutationObserver(syncIntro).observe(root, {
        attributeFilter: ['data-intro']
    });

    // Check elements during scrolling and resizing
    window.addEventListener('scroll', reveal, {
        passive: true
    });

    window.addEventListener('resize', reveal);

    syncIntro();
});


(() => {
    const viewer = document.querySelector('#project-view');
    const photo = viewer.querySelector('img');
    const details = viewer.querySelector('.project-details');
    const closeButton = viewer.querySelector('button');
    const repo = viewer.querySelector('a');
    const shade = document.createElement('div');
    shade.className = 'project-shade';
    viewer.prepend(shade);

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const openMs = 650;
    const closeMs = 450;
    let opener;
    let closing = false;
    let animations = [];

    // Measure the visible image inside its object-fit: contain frame.
    function measure(img, ratio) {
        const rect = img.getBoundingClientRect();
        const css = getComputedStyle(img);
        const left = parseFloat(css.paddingLeft);
        const top = parseFloat(css.paddingTop);
        const width = img.clientWidth - left - parseFloat(css.paddingRight);
        const height = img.clientHeight - top - parseFloat(css.paddingBottom);
        const x = img.clientLeft + left + width / 2;
        const y = img.clientTop + top + height / 2;
        return {
            x: rect.left + x, y: rect.top + y,
            width: Math.min(width, height * ratio),
            origin: x + 'px ' + y + 'px'
        };
    }

    function play(back = false) {
        const thumb = opener.querySelector('img');
        const ratio = thumb.naturalWidth / thumb.naturalHeight;
        const current = animations.map(a => {
            const css = getComputedStyle(a.effect.target);
            return { opacity: css.opacity, transform: css.transform };
        });
        animations.forEach(a => a.cancel());
        animations = [];
        if (reduced.matches || !photo.animate) return Promise.resolve();

        const small = measure(thumb, ratio);
        const large = measure(photo, ratio);
        const scale = small.width / large.width;
        const slide = Number.isFinite(scale) && scale > 0 && large.y > 0;
        const dx = small.x - large.x;
        const dy = small.y - large.y;
        photo.style.transformOrigin = large.origin;
        const start = slide
            ? { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1 }
            : { transform: 'none', opacity: 0 };
        const end = { transform: 'none', opacity: 1 };

        function tween(element, from, to, duration, delay = 0) {
            const first = back ? (current[animations.length] || to) : from;
            animations.push(element.animate([first, back ? from : to], {
                duration, delay, fill: 'both',
                easing: 'cubic-bezier(.65, 0, .25, 1)'
            }));
        }

        tween(photo, start, end, back ? closeMs : openMs);
        tween(shade, { opacity: 0 }, { opacity: 1 }, back ? 350 : 410, back ? 100 : 0);
        tween(details, { opacity: 0, transform: 'translateY(14px)' },
            end, back ? 170 : 360, back ? 0 : 265);
        tween(closeButton, { opacity: 0 }, { opacity: 1 }, back ? 120 : 210, back ? 0 : 330);
        return Promise.allSettled(animations.map(a => a.finished));
    }

    for (const card of document.querySelectorAll('#projects .project')) {
        card.addEventListener('click', () => {
            if (viewer.open) return;
            opener = card;
            const thumb = card.querySelector('img');
            photo.src = thumb.currentSrc || thumb.src;
            photo.alt = thumb.alt;
            viewer.querySelector('h2').textContent = card.querySelector('strong').textContent;
            viewer.querySelector('.project-tech').textContent = card.querySelector('.project-tech').textContent;
            viewer.querySelector('#project-description').textContent = card.dataset.description;
            repo.href = card.dataset.repo || 'https://github.com/superJediZ?tab=repositories';
            repo.textContent = card.dataset.repo ? 'View repository' : 'Browse my GitHub repositories';
            viewer.showModal();
            viewer.scrollTop = 0;
            card.classList.add('is-open');
            play();
        });
    }

    async function closeProject() {
        if (closing || !viewer.open) return;
        closing = true;
        try {
            await play(true);
        } finally {
            animations.forEach(a => a.cancel());
            animations = [];
            opener.classList.remove('is-open');
            viewer.close();
            opener.focus({ preventScroll: true });
            closing = false;
        }
    }

    closeButton.addEventListener('click', closeProject);
    viewer.addEventListener('cancel', event => {
        event.preventDefault();
        closeProject();
    });
})();

(() => {

    const nav = document.querySelector('.menu');
    const links = nav.querySelector('ul');

    // Create mobile menu button
    const toggle = document.createElement('button');

    toggle.type = 'button';
    toggle.className = 'menu-toggle';

    links.id ||= 'portfolio-links';

    toggle.setAttribute('aria-controls', links.id);

    // Create the middle hamburger line
    toggle.append(document.createElement('span'));

    links.before(toggle);

    // ========================================
// Navigation stagger settings
// ========================================

    const mobile = matchMedia('(max-width: 850px)');

    const count = links.children.length;

// Store the final navigation link's index
    links.style.setProperty('--last', count - 1);

// Assign an animation order to each link
    Array.from(links.children).forEach((item, i) => {

        item.style.setProperty('--order', i);

    });

// ========================================
// Scroll progress indicator
// ========================================

// Create progress bar
    const bar = document.createElement('span');

    bar.className = 'scroll-track';

    bar.setAttribute('aria-hidden', 'true');

    nav.append(bar);

// Calculate scroll percentage
    function updateProgress() {

        const root = document.documentElement;

        const range =
            root.scrollHeight - root.clientHeight;

        const fraction = range > 0
            ? Math.max(0, Math.min(1, window.scrollY / range))
            : 0;

        // Update progress bar width
        bar.style.setProperty(
            '--progress',
            fraction * 100 + '%'
        );

        // Show star once scrolling begins
        bar.classList.toggle('started', fraction > 0);
    }

// Update when scrolling or resizing
    window.addEventListener(
        'scroll',
        updateProgress,
        { passive: true }
    );

    window.addEventListener('resize', updateProgress);

    window.addEventListener('pageshow', updateProgress);

// Recalculate if page height changes
    if ('ResizeObserver' in window) {

        new ResizeObserver(updateProgress)
            .observe(document.body);

    }

// Set initial progress
    updateProgress();

    // Open and close menu
    function setMenu(open) {

        // Disable hidden navigation links
        links.inert = mobile.matches && !open;

        toggle.setAttribute(
            'aria-expanded',
            String(open)
        );

        toggle.setAttribute(
            'aria-label',
            open ? 'Close menu' : 'Open menu'
        );
    }

    setMenu(false);

    // Toggle menu
    toggle.addEventListener('click', () => {

        setMenu(
            toggle.getAttribute('aria-expanded') !== 'true'
        );
    });

    // Close when selecting a link or clicking outside
    document.addEventListener('click', event => {

        if (
            !nav.contains(event.target) ||
            event.target.closest('a')
        ) {
            setMenu(false);
        }
    });

    // Close with Escape
    document.addEventListener('keydown', event => {

        if (
            event.key === 'Escape' &&
            toggle.getAttribute('aria-expanded') === 'true'
        ) {
            setMenu(false);
            toggle.focus();
        }
    });

    // Close when keyboard focus leaves the menu
    nav.addEventListener('focusout', event => {

        if (
            event.relatedTarget &&
            !nav.contains(event.relatedTarget)
        ) {
            setMenu(false);
        }
    });

    // Reset menu when switching screen sizes
    matchMedia('(max-width: 850px)')
        .addEventListener('change', () => setMenu(false));

})();
