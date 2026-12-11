(function () {
    'use strict';

    var header = document.getElementById('site-header');
    if (!header) return;

    var inner = header.querySelector('.header-inner');
    var toggle = header.querySelector('.nav-toggle');
    var collapse = document.getElementById('nav-collapse');
    if (!inner || !toggle || !collapse) return;

    var frame = 0;
    var lastWidth = -1;

    function isOpen() {
        return header.classList.contains('is-menu-open');
    }

    function setMenu(open) {
        header.classList.toggle('is-menu-open', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function measure() {
        header.classList.remove('is-collapsed');
        var needed = inner.scrollWidth;
        var available = inner.clientWidth;
        var shouldCollapse = needed > available + 1;

        header.classList.toggle('is-collapsed', shouldCollapse);
        if (!shouldCollapse) {
            setMenu(false);
        }
    }

    function scheduleMeasure() {
        if (frame) cancelAnimationFrame(frame);
        frame = requestAnimationFrame(function () {
            frame = 0;
            measure();
        });
    }

    toggle.addEventListener('click', function () {
        if (!header.classList.contains('is-collapsed')) return;
        setMenu(!isOpen());
    });

    collapse.addEventListener('click', function (event) {
        if (event.target.closest('a')) setMenu(false);
    });

    document.addEventListener('click', function (event) {
        if (!isOpen()) return;
        if (header.contains(event.target)) return;
        setMenu(false);
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && isOpen()) {
            setMenu(false);
            toggle.focus();
        }
    });

    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(function () {
            if (inner.clientWidth === lastWidth) return;
            lastWidth = inner.clientWidth;
            scheduleMeasure();
        }).observe(inner);
    } else {
        window.addEventListener('resize', scheduleMeasure);
    }

    window.addEventListener('load', scheduleMeasure);
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(scheduleMeasure);
    }

    scheduleMeasure();
})();
