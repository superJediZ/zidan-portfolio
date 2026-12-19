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