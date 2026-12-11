(function () {
    'use strict';

    const canvas = document.getElementById('gomoku-canvas');
    if (!canvas) return;

    const I18N = window.WARPBIT_I18N || {};
    function t(key, fallback) {
        return I18N[key] || fallback;
    }

    const ctx = canvas.getContext('2d');
    const SIZE = 15;
    const EMPTY = 0;
    const BLACK = 1;
    const WHITE = 2;
    const HUMAN = BLACK;
    const AI = WHITE;
    const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];
    const STAR_POINTS = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]];

    const board = Array.from({ length: SIZE }, () => new Array(SIZE).fill(EMPTY));
    const history = [];
    let current = BLACK;
    let winner = 0;
    let winLine = null;
    let hover = null;
    let mode = 'ai';
    let thinking = false;
    let aiTimer = null;

    let cssSize = 0;
    let pad = 0;
    let step = 0;

    const statusEl = document.getElementById('gomoku-status');
    const restartBtn = document.getElementById('gomoku-restart');
    const undoBtn = document.getElementById('gomoku-undo');
    const modeButtons = Array.prototype.slice.call(
        document.querySelectorAll('.gomoku-modes button')
    );

    function inBounds(r, c) {
        return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
    }

    function pointX(col) {
        return pad + col * step;
    }

    function pointY(row) {
        return pad + row * step;
    }

    function roundRect(context, x, y, w, h, r) {
        context.beginPath();
        context.moveTo(x + r, y);
        context.arcTo(x + w, y, x + w, y + h, r);
        context.arcTo(x + w, y + h, x, y + h, r);
        context.arcTo(x, y + h, x, y, r);
        context.arcTo(x, y, x + w, y, r);
        context.closePath();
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
        pad = size * 0.055;
        step = (size - pad * 2) / (SIZE - 1);
        draw();
    }

    function drawStone(r, c, player, alpha) {
        const x = pointX(c);
        const y = pointY(r);
        const radius = step * 0.42;

        ctx.save();
        ctx.globalAlpha = alpha == null ? 1 : alpha;
        ctx.shadowColor = 'rgba(40, 30, 15, 0.35)';
        ctx.shadowBlur = step * 0.22;
        ctx.shadowOffsetY = step * 0.08;

        const g = ctx.createRadialGradient(
            x - radius * 0.35,
            y - radius * 0.4,
            radius * 0.15,
            x,
            y,
            radius
        );
        if (player === BLACK) {
            g.addColorStop(0, '#4b4f5c');
            g.addColorStop(0.5, '#24262f');
            g.addColorStop(1, '#0c0d12');
        } else {
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.65, '#f2f3f7');
            g.addColorStop(1, '#cfd3de');
        }
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = player === BLACK
            ? 'rgba(0, 0, 0, 0.5)'
            : 'rgba(150, 155, 170, 0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    function draw() {
        if (!cssSize) return;
        ctx.clearRect(0, 0, cssSize, cssSize);

        const bg = ctx.createLinearGradient(0, 0, cssSize, cssSize);
        bg.addColorStop(0, '#f0d9a8');
        bg.addColorStop(1, '#e2c088');
        roundRect(ctx, 0, 0, cssSize, cssSize, cssSize * 0.04);
        ctx.fillStyle = bg;
        ctx.fill();

        ctx.strokeStyle = 'rgba(96, 68, 30, 0.55)';
        ctx.lineWidth = Math.max(1, cssSize / 560);
        for (let i = 0; i < SIZE; i++) {
            ctx.beginPath();
            ctx.moveTo(pointX(0), pointY(i));
            ctx.lineTo(pointX(SIZE - 1), pointY(i));
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(pointX(i), pointY(0));
            ctx.lineTo(pointX(i), pointY(SIZE - 1));
            ctx.stroke();
        }

        ctx.lineWidth = Math.max(1.5, cssSize / 380);
        ctx.strokeRect(pointX(0), pointY(0), step * (SIZE - 1), step * (SIZE - 1));

        ctx.fillStyle = 'rgba(70, 48, 20, 0.85)';
        const starR = Math.max(2, step * 0.11);
        STAR_POINTS.forEach(([r, c]) => {
            ctx.beginPath();
            ctx.arc(pointX(c), pointY(r), starR, 0, Math.PI * 2);
            ctx.fill();
        });

        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (board[r][c]) drawStone(r, c, board[r][c]);
            }
        }

        if (hover && !winner && !board[hover.r][hover.c]) {
            drawStone(hover.r, hover.c, current, 0.35);
        }

        if (history.length) {
            const last = history[history.length - 1];
            ctx.beginPath();
            ctx.arc(pointX(last.c), pointY(last.r), Math.max(2.5, step * 0.12), 0, Math.PI * 2);
            ctx.fillStyle = last.player === BLACK
                ? 'rgba(255, 255, 255, 0.85)'
                : 'rgba(30, 30, 40, 0.75)';
            ctx.fill();
        }

        if (winLine) {
            const a = winLine[0];
            const b = winLine[winLine.length - 1];
            ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
            ctx.lineWidth = Math.max(3, step * 0.16);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(pointX(a.c), pointY(a.r));
            ctx.lineTo(pointX(b.c), pointY(b.r));
            ctx.stroke();
        }
    }

    function findWin(r, c, player) {
        for (let i = 0; i < DIRECTIONS.length; i++) {
            const dr = DIRECTIONS[i][0];
            const dc = DIRECTIONS[i][1];
            const cells = [{ r: r, c: c }];

            let rr = r + dr;
            let cc = c + dc;
            while (inBounds(rr, cc) && board[rr][cc] === player) {
                cells.push({ r: rr, c: cc });
                rr += dr;
                cc += dc;
            }

            rr = r - dr;
            cc = c - dc;
            const back = [];
            while (inBounds(rr, cc) && board[rr][cc] === player) {
                back.push({ r: rr, c: cc });
                rr -= dr;
                cc -= dc;
            }
            if (back.length) cells.unshift(...back.reverse());

            if (cells.length >= 5) return cells;
        }
        return null;
    }

    function countLine(r, c, dr, dc, player) {
        let count = 1;
        let openEnds = 0;

        let rr = r + dr;
        let cc = c + dc;
        while (inBounds(rr, cc) && board[rr][cc] === player) {
            count += 1;
            rr += dr;
            cc += dc;
        }
        if (inBounds(rr, cc) && board[rr][cc] === EMPTY) openEnds += 1;

        rr = r - dr;
        cc = c - dc;
        while (inBounds(rr, cc) && board[rr][cc] === player) {
            count += 1;
            rr -= dr;
            cc -= dc;
        }
        if (inBounds(rr, cc) && board[rr][cc] === EMPTY) openEnds += 1;

        return { count: count, openEnds: openEnds };
    }

    function makesFive(r, c, player) {
        for (let i = 0; i < DIRECTIONS.length; i++) {
            if (countLine(r, c, DIRECTIONS[i][0], DIRECTIONS[i][1], player).count >= 5) {
                return true;
            }
        }
        return false;
    }

    function patternScore(count, openEnds) {
        if (count >= 5) return 10000000;
        if (count === 4) return openEnds === 2 ? 1000000 : openEnds === 1 ? 100000 : 0;
        if (count === 3) return openEnds === 2 ? 50000 : openEnds === 1 ? 5000 : 0;
        if (count === 2) return openEnds === 2 ? 1000 : openEnds === 1 ? 100 : 0;
        return openEnds === 2 ? 50 : openEnds === 1 ? 10 : 0;
    }

    function scoreCell(r, c, player) {
        let total = 0;
        for (let i = 0; i < DIRECTIONS.length; i++) {
            const info = countLine(r, c, DIRECTIONS[i][0], DIRECTIONS[i][1], player);
            total += patternScore(info.count, info.openEnds);
        }
        return total;
    }

    function getCandidates() {
        const seen = new Set();
        const list = [];
        let hasStone = false;

        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (board[r][c] === EMPTY) continue;
                hasStone = true;
                for (let dr = -2; dr <= 2; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        const nr = r + dr;
                        const nc = c + dc;
                        if (!inBounds(nr, nc) || board[nr][nc] !== EMPTY) continue;
                        const key = nr * SIZE + nc;
                        if (seen.has(key)) continue;
                        seen.add(key);
                        list.push({ r: nr, c: nc });
                    }
                }
            }
        }

        return hasStone ? list : [];
    }

    function chooseAIMove() {
        const candidates = getCandidates();
        if (!candidates.length) {
            const mid = Math.floor(SIZE / 2);
            return board[mid][mid] === EMPTY ? { r: mid, c: mid } : null;
        }

        for (let i = 0; i < candidates.length; i++) {
            if (makesFive(candidates[i].r, candidates[i].c, AI)) return candidates[i];
        }

        for (let i = 0; i < candidates.length; i++) {
            if (makesFive(candidates[i].r, candidates[i].c, HUMAN)) return candidates[i];
        }

        const mid = (SIZE - 1) / 2;
        let best = null;
        let bestScore = -Infinity;
        for (let i = 0; i < candidates.length; i++) {
            const cell = candidates[i];
            const attack = scoreCell(cell.r, cell.c, AI);
            const defense = scoreCell(cell.r, cell.c, HUMAN);
            const centerBonus = -(Math.abs(cell.r - mid) + Math.abs(cell.c - mid)) * 2;
            const score = attack + defense * 1.05 + centerBonus;
            if (score > bestScore) {
                bestScore = score;
                best = cell;
            }
        }
        return best;
    }

    function updateStatus() {
        const aiMode = mode === 'ai';

        if (winner === 3) {
            statusEl.textContent = t('draw', '平局，再来一局？');
            statusEl.dataset.turn = 'draw';
        } else if (winner) {
            if (aiMode) {
                statusEl.textContent = winner === HUMAN ? t('youWin', '你获胜！') : t('aiWin', 'AI 获胜！');
            } else {
                statusEl.textContent = (winner === BLACK ? t('black', '黑棋') : t('white', '白棋')) + t('winSuffix', '获胜！');
            }
            statusEl.dataset.turn = 'win';
        } else if (aiMode) {
            if (current === HUMAN && !thinking) {
                statusEl.textContent = t('yourTurn', '你的回合');
                statusEl.dataset.turn = 'black';
            } else {
                statusEl.textContent = t('aiThinking', 'AI 思考中…');
                statusEl.dataset.turn = 'white';
            }
        } else {
            statusEl.textContent = current === BLACK ? t('blackTurn', '黑棋回合') : t('whiteTurn', '白棋回合');
            statusEl.dataset.turn = current === BLACK ? 'black' : 'white';
        }

        undoBtn.disabled = history.length === 0 || thinking;
    }

    function place(r, c) {
        if (winner || board[r][c] !== EMPTY) return;

        board[r][c] = current;
        history.push({ r: r, c: c, player: current });

        const line = findWin(r, c, current);
        if (line) {
            winner = current;
            winLine = line;
        } else if (history.length === SIZE * SIZE) {
            winner = 3;
        } else {
            current = current === BLACK ? WHITE : BLACK;
        }

        updateStatus();
        draw();

        if (!winner) maybeAI();
    }

    function maybeAI() {
        if (mode !== 'ai' || winner || current !== AI) return;

        thinking = true;
        updateStatus();
        aiTimer = window.setTimeout(function () {
            thinking = false;
            if (winner || current !== AI) {
                updateStatus();
                return;
            }
            const move = chooseAIMove();
            if (move) {
                place(move.r, move.c);
            } else {
                updateStatus();
            }
        }, 320);
    }

    function restart() {
        if (aiTimer) {
            window.clearTimeout(aiTimer);
            aiTimer = null;
        }
        thinking = false;

        for (let r = 0; r < SIZE; r++) board[r].fill(EMPTY);
        history.length = 0;
        current = BLACK;
        winner = 0;
        winLine = null;
        hover = null;

        updateStatus();
        draw();
    }

    function undo() {
        if (!history.length || thinking) return;

        const last = history.pop();
        board[last.r][last.c] = EMPTY;
        current = last.player;
        winner = 0;
        winLine = null;

        if (mode === 'ai' && current !== HUMAN && history.length) {
            const prev = history.pop();
            board[prev.r][prev.c] = EMPTY;
            current = prev.player;
        }

        updateStatus();
        draw();
    }

    function locate(event) {
        const rect = canvas.getBoundingClientRect();
        const scale = rect.width ? cssSize / rect.width : 1;
        const x = (event.clientX - rect.left) * scale;
        const y = (event.clientY - rect.top) * scale;
        const col = Math.round((x - pad) / step);
        const row = Math.round((y - pad) / step);
        if (!inBounds(row, col)) return null;

        const dx = x - pointX(col);
        const dy = y - pointY(row);
        if (Math.hypot(dx, dy) > step * 0.5) return null;
        return { r: row, c: col };
    }

    canvas.addEventListener('click', function (event) {
        if (thinking || winner) return;
        if (mode === 'ai' && current !== HUMAN) return;
        const pos = locate(event);
        if (pos) place(pos.r, pos.c);
    });

    canvas.addEventListener('mousemove', function (event) {
        if (winner || thinking || (mode === 'ai' && current !== HUMAN)) {
            if (hover) {
                hover = null;
                draw();
            }
            return;
        }
        const pos = locate(event);
        if (!pos || board[pos.r][pos.c] !== EMPTY) {
            if (hover) {
                hover = null;
                draw();
            }
            return;
        }
        if (!hover || hover.r !== pos.r || hover.c !== pos.c) {
            hover = pos;
            draw();
        }
    });

    canvas.addEventListener('mouseleave', function () {
        if (hover) {
            hover = null;
            draw();
        }
    });

    restartBtn.addEventListener('click', restart);
    undoBtn.addEventListener('click', undo);

    modeButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            const next = btn.getAttribute('data-mode');
            if (next === mode) return;
            mode = next;
            modeButtons.forEach(function (other) {
                other.classList.toggle('is-active', other === btn);
            });
            restart();
        });
    });

    if ('ResizeObserver' in window) {
        new ResizeObserver(layout).observe(canvas.parentElement);
    } else {
        window.addEventListener('resize', layout);
    }

    updateStatus();
    layout();
})();
