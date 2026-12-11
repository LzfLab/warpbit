(function () {
    'use strict';

    const canvas = document.getElementById('tank-canvas');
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

    const GRID = 15;
    const TAU = Math.PI * 2;
    const BEST_KEY = 'warpbit-tank-best';

    const PLAYER_SIZE = 0.78;
    const ENEMY_SIZE = 0.72;
    const PLAYER_SPEED = 4.4;
    const ENEMY_SPEED = 2.3;
    const BULLET_SPEED = 9.5;
    const BULLET_RADIUS = 0.1;
    const PLAYER_COOLDOWN = 0.4;
    const ENEMY_COOLDOWN = 1.5;

    const DIRS = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 }
    };

    const DIR_ANGLE = {
        up: 0,
        right: Math.PI / 2,
        down: Math.PI,
        left: -Math.PI / 2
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

    const statusEl = document.getElementById('tank-status');
    const scoreEl = document.getElementById('tank-score');
    const livesEl = document.getElementById('tank-lives');
    const waveEl = document.getElementById('tank-wave');
    const overlay = document.getElementById('tank-overlay');
    const overlayTitle = document.getElementById('tank-overlay-title');
    const overlayText = document.getElementById('tank-overlay-text');
    const overlayBtn = document.getElementById('tank-overlay-btn');
    const restartBtn = document.getElementById('tank-restart');
    const pauseBtn = document.getElementById('tank-pause');
    const dpadButtons = Array.prototype.slice.call(document.querySelectorAll('.tank-controls button'));

    const keys = { up: false, down: false, left: false, right: false, fire: false };

    let wallMap = new Map();
    let player = null;
    let enemies = [];
    let bullets = [];
    let particles = [];

    let state = 'ready';
    let score = 0;
    let lives = 3;
    let wave = 1;
    let waveEnemies = 0;
    let spawnedThisWave = 0;
    let remainingThisWave = 0;
    let spawnTimer = 0;
    let invuln = 0;
    let pointerFire = false;

    let best = 0;
    let cssSize = 0;
    let cell = 0;
    let rafId = null;
    let lastTime = 0;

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

    function keyOf(x, y) {
        return x + ',' + y;
    }

    function updateHud() {
        scoreEl.textContent = String(score);
        livesEl.textContent = String(Math.max(0, lives));
        waveEl.textContent = String(wave);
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

    function hideOverlay() {
        overlay.hidden = true;
    }

    function maxActive() {
        return Math.min(2 + wave, 5);
    }

    function generateWalls() {
        wallMap = new Map();
        const center = Math.floor(GRID / 2);

        function inSpawnZone(x, y) {
            const playerZone = y >= GRID - 3 && Math.abs(x - center) <= 2;
            const enemyZone = y <= 2 && (
                Math.abs(x - 1.5) <= 1 ||
                Math.abs(x - center) <= 1 ||
                Math.abs(x - (GRID - 2.5)) <= 1
            );
            return playerZone || enemyZone;
        }

        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                if (inSpawnZone(x, y)) continue;
                const roll = Math.random();
                if (roll < 0.16) {
                    wallMap.set(keyOf(x, y), 'brick');
                } else if (roll < 0.205) {
                    wallMap.set(keyOf(x, y), 'steel');
                }
            }
        }
    }

    function makePlayer() {
        return {
            x: GRID / 2,
            y: GRID - 1.5,
            size: PLAYER_SIZE,
            dir: 'up',
            cooldown: 0
        };
    }

    function spawnPositions() {
        return [
            { x: 1.5, y: 1.5 },
            { x: Math.floor(GRID / 2) + 0.5, y: 1.5 },
            { x: GRID - 1.5, y: 1.5 }
        ];
    }

    function rectHitsWall(cx, cy, half) {
        const left = cx - half + 1e-6;
        const right = cx + half - 1e-6;
        const top = cy - half + 1e-6;
        const bottom = cy + half - 1e-6;

        const minX = Math.floor(left);
        const maxX = Math.floor(right);
        const minY = Math.floor(top);
        const maxY = Math.floor(bottom);

        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                if (wallMap.has(keyOf(x, y))) return true;
            }
        }
        return false;
    }

    function tanksOverlap(self, cx, cy) {
        const half = self.size / 2;
        const others = [player].concat(enemies);

        for (let i = 0; i < others.length; i++) {
            const other = others[i];
            if (!other || other === self || other.dead) continue;
            const otherHalf = other.size / 2;
            if (
                Math.abs(cx - other.x) < half + otherHalf - 0.03 &&
                Math.abs(cy - other.y) < half + otherHalf - 0.03
            ) {
                return true;
            }
        }
        return false;
    }

    function tryMove(tank, dx, dy) {
        const half = tank.size / 2;
        const result = { x: false, y: false };

        if (dx) {
            const nx = tank.x + dx;
            if (
                nx - half >= 0 && nx + half <= GRID &&
                !rectHitsWall(nx, tank.y, half) &&
                !tanksOverlap(tank, nx, tank.y)
            ) {
                tank.x = nx;
                result.x = true;
            }
        }

        if (dy) {
            const ny = tank.y + dy;
            if (
                ny - half >= 0 && ny + half <= GRID &&
                !rectHitsWall(tank.x, ny, half) &&
                !tanksOverlap(tank, tank.x, ny)
            ) {
                tank.y = ny;
                result.y = true;
            }
        }

        return result;
    }

    function shoot(tank, owner) {
        if (tank.cooldown > 0) return;
        tank.cooldown = owner === 'player' ? PLAYER_COOLDOWN : ENEMY_COOLDOWN;

        const dir = DIRS[tank.dir] || DIRS.up;
        const half = tank.size / 2;

        bullets.push({
            x: tank.x + dir.x * (half + 0.06),
            y: tank.y + dir.y * (half + 0.06),
            vx: dir.x * BULLET_SPEED,
            vy: dir.y * BULLET_SPEED,
            owner: owner,
            dead: false
        });
    }

    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TAU;
            const speed = 1.4 + Math.random() * 2.6;
            const life = 0.35 + Math.random() * 0.4;
            particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: life,
                max: life,
                color: color
            });
        }
    }

    function destroyWall(x, y) {
        const key = keyOf(x, y);
        if (wallMap.get(key) === 'brick') {
            wallMap.delete(key);
            return true;
        }
        return false;
    }

    function respawnPlayer() {
        player = makePlayer();
        player.cooldown = 0.6;
        bullets = bullets.filter(function (bullet) {
            return bullet.owner !== 'enemy';
        });
        invuln = 2;
    }

    function hitPlayer() {
        if (invuln > 0 || state !== 'running') return;

        const px = player.x;
        const py = player.y;
        spawnParticles(px, py, '#38bdf8', 16);
        lives -= 1;
        updateHud();

        if (lives <= 0) {
            gameOver();
        } else {
            respawnPlayer();
            setStatus(fmt(t('livesLeft', '剩余 {n} 条生命'), {n: lives}), 'running');
        }
    }

    function destroyEnemy(enemy) {
        if (enemy.dead) return;
        enemy.dead = true;
        spawnParticles(enemy.x, enemy.y, '#fb7185', 20);
        score += 100;
        remainingThisWave = Math.max(0, remainingThisWave - 1);
        if (score > best) {
            best = score;
            saveBest();
        }
        updateHud();
    }

    function updateBullets(dt) {
        for (let i = 0; i < bullets.length; i++) {
            const bullet = bullets[i];
            bullet.x += bullet.vx * dt;
            bullet.y += bullet.vy * dt;

            if (bullet.x < 0 || bullet.x > GRID || bullet.y < 0 || bullet.y > GRID) {
                bullet.dead = true;
                continue;
            }

            const tileX = Math.floor(bullet.x);
            const tileY = Math.floor(bullet.y);
            const wall = wallMap.get(keyOf(tileX, tileY));

            if (wall) {
                if (wall === 'brick') {
                    destroyWall(tileX, tileY);
                    spawnParticles(tileX + 0.5, tileY + 0.5, '#f59e0b', 8);
                } else {
                    spawnParticles(bullet.x, bullet.y, '#cbd5e1', 5);
                }
                bullet.dead = true;
                continue;
            }

            if (bullet.owner === 'player') {
                for (let j = 0; j < enemies.length; j++) {
                    const enemy = enemies[j];
                    if (enemy.dead) continue;
                    if (Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) < enemy.size / 2 + BULLET_RADIUS) {
                        bullet.dead = true;
                        destroyEnemy(enemy);
                        break;
                    }
                }
            } else if (player && invuln <= 0) {
                if (Math.hypot(bullet.x - player.x, bullet.y - player.y) < player.size / 2 + BULLET_RADIUS) {
                    bullet.dead = true;
                    hitPlayer();
                }
            }
        }

        bullets = bullets.filter(function (bullet) { return !bullet.dead; });
        enemies = enemies.filter(function (enemy) { return !enemy.dead; });
    }

    function updateParticles(dt) {
        for (let i = 0; i < particles.length; i++) {
            const particle = particles[i];
            particle.x += particle.vx * dt;
            particle.y += particle.vy * dt;
            particle.vx *= 0.92;
            particle.vy *= 0.92;
            particle.life -= dt;
        }
        particles = particles.filter(function (particle) { return particle.life > 0; });
    }

    function updatePlayer(dt) {
        if (!player) return;

        player.cooldown = Math.max(0, player.cooldown - dt);
        invuln = Math.max(0, invuln - dt);

        let mx = 0;
        let my = 0;
        if (keys.left) mx -= 1;
        if (keys.right) mx += 1;
        if (keys.up) my -= 1;
        if (keys.down) my += 1;

        if (mx || my) {
            const diag = mx && my ? Math.SQRT1_2 : 1;
            const dist = PLAYER_SPEED * dt * diag;
            const moved = tryMove(player, mx * dist, my * dist);

            if (moved.x) {
                player.dir = mx > 0 ? 'right' : 'left';
            } else if (moved.y) {
                player.dir = my > 0 ? 'down' : 'up';
            }
        }

        if (keys.fire || pointerFire) {
            shoot(player, 'player');
        }
    }

    function chooseEnemyDir(enemy) {
        const options = ['up', 'down', 'left', 'right'];
        if (!player) return options[Math.floor(Math.random() * options.length)];

        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        let preferred;
        if (Math.abs(dx) > Math.abs(dy)) {
            preferred = dx > 0 ? 'right' : 'left';
        } else {
            preferred = dy > 0 ? 'down' : 'up';
        }

        if (Math.random() < 0.65) return preferred;
        return options[Math.floor(Math.random() * options.length)];
    }

    function updateEnemies(dt) {
        for (let i = 0; i < enemies.length; i++) {
            const enemy = enemies[i];
            if (enemy.dead) continue;

            enemy.cooldown = Math.max(0, enemy.cooldown - dt);
            enemy.think -= dt;

            if (enemy.think <= 0) {
                enemy.dir = chooseEnemyDir(enemy);
                enemy.think = 0.8 + Math.random() * 1.4;
            }

            const dir = DIRS[enemy.dir] || DIRS.down;
            const moved = tryMove(enemy, dir.x * ENEMY_SPEED * dt, dir.y * ENEMY_SPEED * dt);
            if (!moved.x && !moved.y) {
                enemy.think = Math.min(enemy.think, 0.08);
            }

            if (enemy.cooldown <= 0) {
                if (player) {
                    if (Math.abs(player.x - enemy.x) < 0.8) {
                        enemy.dir = player.y > enemy.y ? 'down' : 'up';
                    } else if (Math.abs(player.y - enemy.y) < 0.8) {
                        enemy.dir = player.x > enemy.x ? 'right' : 'left';
                    }
                }
                if (Math.random() < 0.7) {
                    shoot(enemy, 'enemy');
                }
                enemy.cooldown = ENEMY_COOLDOWN + Math.random() * 1.2;
            }
        }
    }

    function spawnEnemy() {
        const positions = spawnPositions();
        const order = positions.sort(function () { return Math.random() - 0.5; });

        for (let i = 0; i < order.length; i++) {
            const spot = order[i];
            if (rectHitsWall(spot.x, spot.y, ENEMY_SIZE / 2)) continue;

            let blocked = false;
            for (let j = 0; j < enemies.length; j++) {
                const other = enemies[j];
                if (Math.abs(spot.x - other.x) < 0.9 && Math.abs(spot.y - other.y) < 0.9) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;

            enemies.push({
                x: spot.x,
                y: spot.y,
                size: ENEMY_SIZE,
                dir: 'down',
                cooldown: 0.8 + Math.random() * 0.8,
                think: 0
            });
            return true;
        }
        return false;
    }

    function startWave() {
        waveEnemies = 4 + (wave - 1) * 2;
        waveEnemies = Math.min(waveEnemies, 12);
        spawnedThisWave = 0;
        remainingThisWave = waveEnemies;
        spawnTimer = 0.6;
        updateHud();
    }

    function updateSpawning(dt) {
        spawnTimer -= dt;

        if (remainingThisWave <= 0 && enemies.length === 0) {
            const bonus = wave * 50;
            score += bonus;
            if (score > best) {
                best = score;
                saveBest();
            }
            wave += 1;
            startWave();
            setStatus(fmt(t('waveIncoming', '第 {wave} 波来袭'), {wave: wave}), 'running');
            updateHud();
            return;
        }

        if (
            spawnedThisWave < waveEnemies &&
            enemies.length < maxActive() &&
            spawnTimer <= 0
        ) {
            if (spawnEnemy()) {
                spawnedThisWave += 1;
                spawnTimer = Math.max(0.45, 1.3 - wave * 0.08);
            } else {
                spawnTimer = 0.4;
            }
        }
    }

    function update(dt) {
        updatePlayer(dt);
        updateEnemies(dt);
        updateBullets(dt);
        updateParticles(dt);
        updateSpawning(dt);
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

    function drawBrick(x, y) {
        const px = x * cell;
        const py = y * cell;

        ctx.fillStyle = '#9a3412';
        ctx.fillRect(px, py, cell, cell);

        ctx.fillStyle = '#c2410c';
        const brickH = cell / 3;
        for (let row = 0; row < 3; row++) {
            const offset = row % 2 === 0 ? 0 : cell / 4;
            for (let col = -1; col < 3; col++) {
                const bx = px + col * (cell / 2) + offset + cell * 0.03;
                const by = py + row * brickH + cell * 0.03;
                const bw = cell / 2 - cell * 0.06;
                const bh = brickH - cell * 0.06;
                if (bx + bw > px && bx < px + cell) {
                    ctx.fillRect(Math.max(bx, px), by, Math.min(bw, px + cell - Math.max(bx, px)) - cell * 0.02, bh);
                }
            }
        }

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    }

    function drawSteel(x, y) {
        const px = x * cell;
        const py = y * cell;
        const gradient = ctx.createLinearGradient(px, py, px + cell, py + cell);
        gradient.addColorStop(0, '#e2e8f0');
        gradient.addColorStop(0.5, '#94a3b8');
        gradient.addColorStop(1, '#64748b');

        ctx.fillStyle = gradient;
        ctx.fillRect(px, py, cell, cell);

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);

        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        const r = Math.max(1, cell * 0.06);
        const inset = cell * 0.2;
        [[inset, inset], [cell - inset, inset], [inset, cell - inset], [cell - inset, cell - inset]].forEach(function (point) {
            ctx.beginPath();
            ctx.arc(px + point[0], py + point[1], r, 0, TAU);
            ctx.fill();
        });
    }

    function drawTank(tank, isPlayer) {
        if (!tank) return;

        const cx = tank.x * cell;
        const cy = tank.y * cell;
        const size = tank.size * cell;
        const half = size / 2;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(DIR_ANGLE[tank.dir] || 0);

        ctx.fillStyle = 'rgba(8, 12, 22, 0.35)';
        roundRect(-half + size * 0.04, -half + size * 0.1, size, size, size * 0.22);
        ctx.fill();

        const body = ctx.createLinearGradient(-half, -half, half, half);
        if (isPlayer) {
            body.addColorStop(0, '#7dd3fc');
            body.addColorStop(1, '#0284c7');
        } else {
            body.addColorStop(0, '#fda4af');
            body.addColorStop(1, '#e11d48');
        }

        ctx.fillStyle = body;
        roundRect(-half, -half, size, size, size * 0.2);
        ctx.fill();

        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        const treadW = size * 0.2;
        roundRect(-half, -half, treadW, size, size * 0.08);
        ctx.fill();
        roundRect(half - treadW, -half, treadW, size, size * 0.08);
        ctx.fill();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = Math.max(1, size * 0.04);
        for (let i = -2; i <= 2; i++) {
            const ty = i * size * 0.17;
            ctx.beginPath();
            ctx.moveTo(-half + treadW * 0.2, ty);
            ctx.lineTo(-half + treadW * 0.8, ty);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(half - treadW * 0.8, ty);
            ctx.lineTo(half - treadW * 0.2, ty);
            ctx.stroke();
        }

        ctx.fillStyle = isPlayer ? '#0c4a6e' : '#7f1d1d';
        roundRect(-size * 0.09, -size * 0.4, size * 0.18, size * 0.52, size * 0.05);
        ctx.fill();

        const turret = ctx.createRadialGradient(-size * 0.05, -size * 0.05, size * 0.03, 0, 0, size * 0.28);
        turret.addColorStop(0, isPlayer ? '#bae6fd' : '#fecdd3');
        turret.addColorStop(1, isPlayer ? '#0369a1' : '#be123c');
        ctx.fillStyle = turret;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.27, 0, TAU);
        ctx.fill();

        ctx.restore();
    }

    function drawBullets() {
        for (let i = 0; i < bullets.length; i++) {
            const bullet = bullets[i];
            const cx = bullet.x * cell;
            const cy = bullet.y * cell;
            const radius = Math.max(2, BULLET_RADIUS * cell);

            ctx.save();
            ctx.shadowColor = bullet.owner === 'player' ? 'rgba(56, 189, 248, 0.9)' : 'rgba(251, 113, 133, 0.9)';
            ctx.shadowBlur = radius * 3;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, TAU);
            ctx.fillStyle = bullet.owner === 'player' ? '#e0f2fe' : '#ffe4e6';
            ctx.fill();
            ctx.restore();
        }
    }

    function drawParticles() {
        for (let i = 0; i < particles.length; i++) {
            const particle = particles[i];
            const alpha = Math.max(0, particle.life / particle.max);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = particle.color;
            const radius = Math.max(1, cell * 0.06 * alpha);
            ctx.beginPath();
            ctx.arc(particle.x * cell, particle.y * cell, radius, 0, TAU);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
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
        for (let i = 1; i < GRID; i++) {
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

        wallMap.forEach(function (type, key) {
            const parts = key.split(',');
            const x = parseInt(parts[0], 10);
            const y = parseInt(parts[1], 10);
            if (type === 'brick') {
                drawBrick(x, y);
            } else {
                drawSteel(x, y);
            }
        });

        drawBullets();

        for (let i = 0; i < enemies.length; i++) {
            drawTank(enemies[i], false);
        }

        if (player) {
            const blinking = invuln > 0 && Math.floor(invuln * 10) % 2 === 0;
            if (!blinking) drawTank(player, true);
        }

        drawParticles();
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
        cell = size / GRID;
        draw();
    }

    function loop(timestamp) {
        if (state !== 'running') return;

        if (!lastTime) lastTime = timestamp;
        const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
        lastTime = timestamp;

        update(dt);
        draw();

        rafId = window.requestAnimationFrame(loop);
    }

    function clearLoop() {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
        }
        lastTime = 0;
    }

    function resetKeys() {
        keys.up = false;
        keys.down = false;
        keys.left = false;
        keys.right = false;
        keys.fire = false;
        pointerFire = false;
    }

    function start() {
        clearLoop();
        resetKeys();

        score = 0;
        lives = 3;
        wave = 1;
        invuln = 0;
        enemies = [];
        bullets = [];
        particles = [];
        player = makePlayer();

        generateWalls();
        startWave();
        updateHud();

        state = 'running';
        hideOverlay();
        pauseBtn.textContent = t('pause', '暂停');
        pauseBtn.disabled = false;
        setStatus(t('firstWave', '第 1 波来袭'), 'running');

        lastTime = 0;
        rafId = window.requestAnimationFrame(loop);
    }

    function gameOver() {
        clearLoop();
        state = 'over';
        if (score > best) {
            best = score;
            saveBest();
        }
        if (player) {
            spawnParticles(player.x, player.y, '#38bdf8', 24);
        }
        pauseBtn.textContent = t('pause', '暂停');
        pauseBtn.disabled = true;
        setStatus(t('gameOver', '游戏结束'), 'over');
        draw();
        showOverlay(t('gameOver', '游戏结束'), fmt(t('tankOver', '本局得分 {score} · 抵达第 {wave} 波'), {score: score, wave: wave}), t('playAgain', '再来一局'));
    }

    function togglePause() {
        if (state === 'running') {
            clearLoop();
            state = 'paused';
            pauseBtn.textContent = t('resume', '继续');
            setStatus(t('paused', '已暂停'), 'paused');
            showOverlay(t('paused', '已暂停'), t('pausedHint', '点击继续或按空格恢复游戏'), t('resume', '继续'));
        } else if (state === 'paused') {
            state = 'running';
            hideOverlay();
            pauseBtn.textContent = t('pause', '暂停');
            setStatus(fmt(t('waveIncoming', '第 {wave} 波来袭'), {wave: wave}), 'running');
            lastTime = 0;
            rafId = window.requestAnimationFrame(loop);
        }
    }

    function setDir(name, pressed) {
        if (!(name in keys)) return;
        keys[name] = pressed;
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
        const dir = button.getAttribute('data-dir');
        const isFire = button.getAttribute('data-fire');

        function press(event) {
            event.preventDefault();
            if (state === 'ready' || state === 'over') {
                start();
            }
            if (isFire) {
                pointerFire = true;
            } else {
                setDir(dir, true);
            }
        }

        function release(event) {
            if (event) event.preventDefault();
            if (isFire) {
                pointerFire = false;
            } else {
                setDir(dir, false);
            }
        }

        button.addEventListener('pointerdown', press);
        button.addEventListener('pointerup', release);
        button.addEventListener('pointerleave', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    });

    document.addEventListener('keydown', function (event) {
        const key = (event.key || '').toLowerCase();

        if (KEYMAP[key]) {
            event.preventDefault();
            if (state === 'ready' || state === 'over') start();
            setDir(KEYMAP[key], true);
            return;
        }

        if (key === ' ' || key === 'j' || event.key === 'Spacebar') {
            event.preventDefault();
            if (state === 'ready' || state === 'over') {
                start();
            } else if (state === 'running') {
                keys.fire = true;
            }
            return;
        }

        if (key === 'p') {
            event.preventDefault();
            togglePause();
            return;
        }

        if (key === 'r') {
            event.preventDefault();
            start();
        }
    });

    document.addEventListener('keyup', function (event) {
        const key = (event.key || '').toLowerCase();

        if (KEYMAP[key]) {
            event.preventDefault();
            setDir(KEYMAP[key], false);
        }

        if (key === ' ' || key === 'j' || event.key === 'Spacebar') {
            keys.fire = false;
        }
    });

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

    player = makePlayer();
    generateWalls();
    wave = 1;
    startWave();
    updateHud();
    state = 'ready';
    pauseBtn.disabled = false;
    setStatus(t('ready', '准备开始'), 'ready');
    layout();
})();
