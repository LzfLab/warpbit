(function () {
    'use strict';

    const canvas = document.getElementById('snake-canvas');
    if (!canvas) return;

    const I18N = window.WARPBIT_I18N || {};
    function t(key, fallback) {
        return I18N[key] || fallback;
    }
    function fmt(pattern, values) {
        return String(pattern).replace(/\{(\w+)\}/g, function (_, key) {
            return values[key] !== undefined ? values[key] : '';
        });
    }

    const ctx = canvas.getContext('2d');
    const CELLS = 20;
    const SPEED_START = 150;
    const SPEED_MIN = 70;
    const SPEED_STEP = 4;
    const BEST_KEY = 'warpbit-snake-best';

    const DIRS = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 }
    };

    const KEYMAP = {
        arrowup: 'up',
        arrowdown: 'down',
        arrowleft: 'left',
        arrowright: 'right',
        w: 'up',
        s: 'down',
        a: 'left',
        d: 'right'
    };

    const statusEl = document.getElementById('snake-status');
    const scoreEl = document.getElementById('snake-score');
    const bestEl = document.getElementById('snake-best');
    const overlay = document.getElementById('snake-overlay');
    const overlayTitle = document.getElementById('snake-overlay-title');
    const overlayText = document.getElementById('snake-overlay-text');
    const overlayBtn = document.getElementById('snake-overlay-btn');
    const restartBtn = document.getElementById('snake-restart');
    const pauseBtn = document.getElementById('snake-pause');
    const dpadButtons = Array.prototype.slice.call(document.querySelectorAll('.snake-dpad button'));

    let snake = [];
    let dir = DIRS.right;
    let queue = [];
    let food = { x: 0, y: 0 };
    let score = 0;
    let eaten = 0;
    let speed = SPEED_START;
    let state = 'ready';
    let timer = null;
    let best = 0;
    let cssSize = 0;
    let cell = 0;
    let touchStart = null;

    try {
        best = parseInt(window.localStorage.getItem(BEST_KEY), 10) || 0;
    } catch (error) {
        best = 0;
    }

    function saveBest() {
        try {
            window.localStorage.setItem(BEST_KEY, String(best));
        } catch (error) {
            /* ignore storage errors */
        }
    }

    function updateHud() {
        scoreEl.textContent = String(score);
        bestEl.textContent = String(best);
    }

    function setStatus(text, value) {
        statusEl.textContent = text;
        statusEl.dataset.state = value;
    }

    function showOverlay(title, text, button) {
        overlayTitle.textContent = title;
        overlayText.textContent = text;
        overlayBtn.textContent = button;
        overlay.hidden = false;
    }

    function clearTimer() {
        if (timer) {
            window.clearTimeout(timer);
            timer = null;
        }
    }

    function schedule() {
        clearTimer();
        timer = window.setTimeout(tick, speed);
    }

    function placeFood() {
        const free = [];
        for (let y = 0; y < CELLS; y++) {
            for (let x = 0; x < CELLS; x++) {
                if (!snake.some(function (seg) { return seg.x === x && seg.y === y; })) {
                    free.push({ x: x, y: y });
                }
            }
        }
        food = free.length
            ? free[Math.floor(Math.random() * free.length)]
            : { x: 0, y: 0 };
    }

    function resetState() {
        snake = [
            { x: 8, y: 10 },
            { x: 7, y: 10 },
            { x: 6, y: 10 }
        ];
        dir = DIRS.right;
        queue = [];
        score = 0;
        eaten = 0;
        speed = SPEED_START;
        placeFood();
        updateHud();
    }

    function start() {
        clearTimer();
        resetState();
        state = 'running';
        overlay.hidden = true;
        pauseBtn.textContent = t('pause', '暂停');
        pauseBtn.disabled = false;
        setStatus(t('running', '进行中'), 'running');
        draw();
        schedule();
    }

    function gameOver() {
        clearTimer();
        state = 'over';
        if (score > best) {
            best = score;
            saveBest();
        }
        updateHud();
        pauseBtn.textContent = t('pause', '暂停');
        pauseBtn.disabled = true;
        setStatus(t('gameOver', '游戏结束'), 'over');
        showOverlay(t('gameOver', '游戏结束'), fmt(t('snakeOver', '本局得分 {score} · 最高分 {best}'), {score: score, best: best}), t('playAgain', '再来一局'));
        draw();
    }

    function togglePause() {
        if (state === 'running') {
            clearTimer();
            state = 'paused';
            pauseBtn.textContent = t('resume', '继续');
            setStatus(t('paused', '已暂停'), 'paused');
            showOverlay(t('paused', '已暂停'), t('pausedHint', '点击继续或按空格恢复游戏'), t('resume', '继续'));
        } else if (state === 'paused') {
            state = 'running';
            overlay.hidden = true;
            pauseBtn.textContent = t('pause', '暂停');
            setStatus(t('running', '进行中'), 'running');
            schedule();
        }
    }

    function queueDir(name) {
        const next = DIRS[name];
        if (!next) return;

        if (state === 'ready' || state === 'over') {
            start();
        }
        if (state !== 'running') return;

        const last = queue.length ? queue[queue.length - 1] : dir;
        if (next.x === -last.x && next.y === -last.y) return;
        if (next.x === last.x && next.y === last.y) return;
        if (queue.length < 2) queue.push(next);
    }

    function hitsSelf(x, y, willEat) {
        const limit = willEat ? snake.length : snake.length - 1;
        for (let i = 0; i < limit; i++) {
            if (snake[i].x === x && snake[i].y === y) return true;
        }
        return false;
    }

    function tick() {
        if (state !== 'running') return;

        if (queue.length) dir = queue.shift();

        const head = snake[0];
        const nx = head.x + dir.x;
        const ny = head.y + dir.y;
        const willEat = nx === food.x && ny === food.y;

        if (nx < 0 || nx >= CELLS || ny < 0 || ny >= CELLS || hitsSelf(nx, ny, willEat)) {
            gameOver();
            return;
        }

        snake.unshift({ x: nx, y: ny });
        if (willEat) {
            score += 10;
            eaten += 1;
            speed = Math.max(SPEED_MIN, SPEED_START - eaten * SPEED_STEP);
            placeFood();
            updateHud();
        } else {
            snake.pop();
        }

        draw();
        schedule();
    }

    function roundRect(x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function drawFood() {
        const cx = (food.x + 0.5) * cell;
        const cy = (food.y + 0.5) * cell;
        const radius = cell * 0.32;

        ctx.save();
        ctx.shadowColor = 'rgba(248, 113, 113, 0.85)';
        ctx.shadowBlur = cell * 0.7;
        const gradient = ctx.createRadialGradient(
            cx - radius * 0.35,
            cy - radius * 0.35,
            radius * 0.2,
            cx,
            cy,
            radius
        );
        gradient.addColorStop(0, '#fecaca');
        gradient.addColorStop(0.5, '#f87171');
        gradient.addColorStop(1, '#dc2626');
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.ellipse(cx + radius * 0.2, cy - radius * 0.95, radius * 0.34, radius * 0.16, -0.6, 0, Math.PI * 2);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
    }

    function drawSegment(segment, index) {
        const padding = cell * 0.09;
        const x = segment.x * cell + padding;
        const y = segment.y * cell + padding;
        const size = cell - padding * 2;

        if (index === 0) {
            ctx.fillStyle = '#5eead4';
            ctx.shadowColor = 'rgba(94, 234, 212, 0.6)';
            ctx.shadowBlur = cell * 0.4;
        } else {
            const t = snake.length > 1 ? index / (snake.length - 1) : 0;
            ctx.fillStyle = 'hsl(' + (150 + t * 50) + ', 68%, ' + (52 - t * 12) + '%)';
            ctx.shadowBlur = 0;
        }

        roundRect(x, y, size, size, cell * 0.26);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    function drawEyes() {
        const head = snake[0];
        const cx = (head.x + 0.5) * cell;
        const cy = (head.y + 0.5) * cell;
        const offset = cell * 0.18;
        const radius = Math.max(1.2, cell * 0.085);
        const px = -dir.y;
        const py = dir.x;
        const fx = dir.x * cell * 0.16;
        const fy = dir.y * cell * 0.16;

        ctx.fillStyle = '#0b1020';
        ctx.beginPath();
        ctx.arc(cx - px * offset + fx, cy - py * offset + fy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + px * offset + fx, cy + py * offset + fy, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    function draw() {
        if (!cssSize) return;

        ctx.clearRect(0, 0, cssSize, cssSize);

        const background = ctx.createLinearGradient(0, 0, cssSize, cssSize);
        background.addColorStop(0, '#0b1020');
        background.addColorStop(1, '#141a30');
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, cssSize, cssSize);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.lineWidth = 1;
        for (let i = 1; i < CELLS; i++) {
            const p = Math.round(i * cell) + 0.5;
            ctx.beginPath();
            ctx.moveTo(p, 0);
            ctx.lineTo(p, cssSize);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, p);
            ctx.lineTo(cssSize, p);
            ctx.stroke();
        }

        drawFood();

        for (let i = snake.length - 1; i >= 0; i--) {
            drawSegment(snake[i], i);
        }
        if (snake.length) drawEyes();
    }

    function layout() {
        const rect = canvas.getBoundingClientRect();
        const size = Math.round(rect.width);
        if (!size) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        cssSize = size;
        cell = size / CELLS;
        draw();
    }

    overlayBtn.addEventListener('click', function () {
        if (state === 'paused') {
            togglePause();
        } else {
            start();
        }
    });

    restartBtn.addEventListener('click', start);
    pauseBtn.addEventListener('click', togglePause);

    dpadButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            queueDir(button.getAttribute('data-dir'));
            button.blur();
        });
    });

    document.addEventListener('keydown', function (event) {
        const key = (event.key || '').toLowerCase();

        if (key === ' ' || event.key === 'Spacebar') {
            event.preventDefault();
            if (state === 'ready' || state === 'over') {
                start();
            } else {
                togglePause();
            }
            return;
        }

        if (key === 'r') {
            event.preventDefault();
            start();
            return;
        }

        const name = KEYMAP[key];
        if (name) {
            event.preventDefault();
            queueDir(name);
        }
    });

    canvas.addEventListener('touchstart', function (event) {
        const touch = event.changedTouches[0];
        touchStart = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });

    canvas.addEventListener('touchend', function (event) {
        if (!touchStart) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        touchStart = null;

        if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
        event.preventDefault();

        if (Math.abs(dx) > Math.abs(dy)) {
            queueDir(dx > 0 ? 'right' : 'left');
        } else {
            queueDir(dy > 0 ? 'down' : 'up');
        }
    }, { passive: false });

    document.addEventListener('visibilitychange', function () {
        if (document.hidden && state === 'running') {
            togglePause();
        }
    });

    if ('ResizeObserver' in window) {
        new ResizeObserver(layout).observe(canvas.parentElement);
    } else {
        window.addEventListener('resize', layout);
    }

    resetState();
    state = 'ready';
    setStatus(t('ready', '准备开始'), 'ready');
    pauseBtn.disabled = false;
    layout();
})();
