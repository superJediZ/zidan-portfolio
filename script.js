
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