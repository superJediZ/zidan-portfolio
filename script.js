
// === Navigation Links ===
// Highlights the navigation link for the section currently on screen
const navigationLinks = document.querySelectorAll('.menu ul a');

// Find the section each navigation link points to
const sections = Array.from(navigationLinks).map(link =>
    document.querySelector(link.getAttribute('href')));

function setActiveLink() {
    // setting a new section as the active link
    const line = window.scrollY + window.innerHeight * 0.35;
    let current = sections[0];

    sections.forEach(section => {
        const top = section.getBoundingClientRect().top + window.scrollY;
        if (top <= line) current = section;
    });

    // If we're at the very bottom of the page, force Contact link to be the active link
    const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (atBottom) current = sections[sections.length - 1];

    navigationLinks.forEach(link => {
        const isActive = link.getAttribute('href') === '#' + current.id;
        link.classList.toggle('active', isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'location');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}

// listens to scrolling and resizing to ensure feature is updated
window.addEventListener('scroll', setActiveLink, { passive: true });
window.addEventListener('resize', setActiveLink);
setActiveLink();


// === Star background ===
// Three layers of stars (far, middle, near). Closer layers move faster when you
// scroll, which creates a feeling of depth. Stars also twinkle softly.
(function () {
    const canvas = document.getElementById('starfield');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // density = pixels of screen per star (smaller number = more stars)
    // speed   = how far the layer shifts per pixel scrolled (parallax)
    const LAYERS = [
        { density: 4500,  size: [0.5, 0.9], alpha: [0.25, 0.6], speed: 0.04, twinkle: 0.30 },
        { density: 14000, size: [0.9, 1.4], alpha: [0.45, 0.85], speed: 0.10, twinkle: 0.50 },
        { density: 45000, size: [1.4, 2.2], alpha: [0.80, 1.00], speed: 0.20, twinkle: 0.40, glow: true }
    ];
    const RED = '#f0425c';   // a few stars pick up the site's red accent

    let w = 0, h = 0, stars = [];
    const rand = ([a, b]) => a + Math.random() * (b - a);

    function build() {
        const dpr = window.devicePixelRatio || 1;
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        stars = [];
        LAYERS.forEach((layer, i) => {
            const count = Math.round((w * h) / layer.density);
            for (let n = 0; n < count; n++) {
                stars.push({
                    layer: i,
                    x: Math.random() * w,
                    y: Math.random() * h,
                    r: rand(layer.size),
                    a: rand(layer.alpha),
                    phase: Math.random() * Math.PI * 2,
                    rate: 0.6 + Math.random() * 1.4,
                    red: i > 0 && Math.random() < 0.06
                });
            }
        });
    }

    function draw(t) {
        ctx.clearRect(0, 0, w, h);
        const scroll = reduceMotion ? 0 : window.scrollY;

        for (const s of stars) {
            const layer = LAYERS[s.layer];

            // shift by scroll amount, wrapping around the screen edges
            let y = (s.y - scroll * layer.speed) % h;
            if (y < 0) y += h;

            // twinkle: brightness gently rises and falls
            const twinkle = reduceMotion
                ? 1
                : 1 - layer.twinkle * (0.5 + 0.5 * Math.sin((t / 1000) * s.rate + s.phase));

            const color = s.red ? RED : '#ffffff';
            ctx.globalAlpha = s.a * twinkle;
            ctx.fillStyle = color;
            ctx.shadowBlur = layer.glow ? 6 : 0;
            ctx.shadowColor = color;

            ctx.beginPath();
            ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (!reduceMotion) requestAnimationFrame(draw);
    }

    build();
    if (reduceMotion) draw(0); else requestAnimationFrame(draw);

    // Rebuild on resize. Phones fire "resize" when the address bar hides while
    // scrolling, so ignore small height-only changes to avoid the stars jumping.
    window.addEventListener('resize', () => {
        const widthChanged = window.innerWidth !== w;
        const bigHeightChange = Math.abs(window.innerHeight - h) > 150;
        if (widthChanged || bigHeightChange) {
            build();
            if (reduceMotion) draw(0);
        }
    });
})();


// === Intro: click the eye -> it blinks -> zoom into the pupil -> site is revealed ===
// The <html data-intro="..."> attribute holds the current step:
//   idle    = waiting for the click (scrolling locked, nav and content hidden)
//   playing = blink + zoom animation running
//   done    = hero gone, nav and About fade in, scrolling unlocked
(function () {
    const root = document.documentElement;
    const stage = document.getElementById('heroStage');
    if (!stage) return;                                   // no hero on this page

    const stars = document.getElementById('starfield');
    const lidTop = stage.querySelector('.lid-top');
    const lidBottom = stage.querySelector('.lid-bottom');
    const lash = stage.querySelector('.lash');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Where the pupil is inside hero.webp (pixels of the original 1699 x 926 image)
    const IMG_W = 1699;
    const PUPIL = { x: 847, y: 453, r: 26 };

    const BLINK_MS = 1000;
    const ZOOM_MS = 2400;
    const STAR_ZOOM = 1.35;           // the stars drift outward a little during the zoom

    let state = 'idle';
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
        const k = rect.width / IMG_W;                           // image pixels -> screen pixels
        const px = PUPIL.x * k, py = PUPIL.y * k;               // pupil inside the stage
        const tx = window.innerWidth / 2 - (rect.left + px);    // how far the pupil must move to reach the screen center
        const ty = window.innerHeight / 2 - (rect.top + py);

        // final scale: big enough that the black pupil covers the entire screen
        const S = (Math.hypot(window.innerWidth, window.innerHeight) / 2) / (PUPIL.r * k) * 1.35;

        stage.style.transformOrigin = px + 'px ' + py + 'px';

        // Many small steps so the zoom feels constant (scale grows exponentially, not linearly)
        const frames = [];
        const N = 48;
        for (let i = 0; i <= N; i++) {
            const t = i / N, e = ease(t);
            frames.push({
                offset: t,
                transform: 'translate(' + (tx * e) + 'px, ' + (ty * e) + 'px) scale(' + Math.pow(S, e) + ')',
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
        state = 'done';
        window.scrollTo(0, 0);
        if (typeof setActiveLink === 'function') setActiveLink();   // update the nav highlight
        if (stars && !reduceMotion) {
            stars.animate(
                [{ transform: 'scale(' + STAR_ZOOM + ')' }, { transform: 'scale(1)' }],
                { duration: 1400, easing: 'ease-out' }
            );
        }
    }

    function start() {
        if (state !== 'idle') return;
        state = 'playing';
        root.dataset.intro = 'playing';
        if (reduceMotion) { finish(); return; }          // skip the animation entirely
        blink().then(zoom).then(finish);
    }

    // Clicking anywhere on the picture (or pressing the hidden button on the eye) starts it
    stage.addEventListener('click', start);

    // "Home" and the name in the nav bring the eye back
    document.querySelectorAll('a[href="#home"]').forEach(link => {
        link.addEventListener('click', event => {
            event.preventDefault();
            if (state !== 'done') return;
            running.forEach(a => a.cancel());
            running = [];
            stage.style.transformOrigin = '';
            root.dataset.intro = 'idle';
            state = 'idle';
            window.scrollTo(0, 0);
            if (typeof setActiveLink === 'function') setActiveLink();
        });
    });
})();

// === Cursor Animation ===
const canvas = document.getElementById("cursor-canvas");
const ctx = canvas.getContext("2d");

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
window.addEventListener("resize", resizeCanvas);

// Track mouse movement
window.addEventListener("mousemove", (e) => {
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
document.addEventListener("mouseleave", () => {
    visible = false;
});

// Animation loop
function animate() {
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
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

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
        ctx.fillStyle = "#ffffff";
        ctx.fill();
    }

    requestAnimationFrame(animate);
}

animate();