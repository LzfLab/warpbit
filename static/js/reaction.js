(function () {
    'use strict';

    const stage = document.getElementById('reaction-stage');
    if (!stage) return;

    const I18N = window.WARPBIT_I18N || {};
    function t(key, fallback) {
        return I18N[key] || fallback;
    }
    function fmt(pattern, values) {
        return String(pattern).replace(/\{(\w+)\}/g, function (_, key) {
            return values[key] !== undefined ? values[key] : '';
        });
    }

    const titleEl = document.getElementById('reaction-stage-title');
    const hintEl = document.getElementById('reaction-stage-hint');
    const statusEl = document.getElementById('reaction-status');
    const lastEl = document.getElementById('reaction-last');
    const bestEl = document.getElementById('reaction-best');
    const nameInput = document.getElementById('reaction-name');
    const messageEl = document.getElementById('reaction-message');
    const rankingEl = document.getElementById('reaction-ranking');
    const csrfInput = document.querySelector('#reaction-csrf input[name="csrfmiddlewaretoken"]');
    const BEST_KEY = 'warpbit-reaction-best';
    const NAME_KEY = 'warpbit-reaction-name';

    let state = 'idle';
    let timer = null;
    let goTime = 0;
    let lastTime = 0;
    let roundId = 0;
    let best = readNumber(BEST_KEY);

    function readNumber(key) {
        try {
            const raw = window.localStorage.getItem(key);
            const value = parseInt(raw, 10);
            return Number.isFinite(value) && value > 0 ? value : null;
        } catch (err) {
            return null;
        }
    }

    function saveNumber(key, value) {
        try {
            window.localStorage.setItem(key, String(value));
        } catch (err) {
            // Storage is optional.
        }
    }

    function updateBest() {
        bestEl.textContent = best ? best + ' ms' : '--';
    }

    function setMessage(text) {
        messageEl.textContent = text || '';
    }

    function render() {
        stage.dataset.state = state;
        if (state === 'idle') {
            titleEl.textContent = t('reactionIdle', '点击开始');
            hintEl.textContent = t('reactionIdleHint', '开始后等待方块变绿，变绿瞬间立刻点击');
            statusEl.textContent = t('ready', '准备开始');
            statusEl.dataset.state = 'ready';
        } else if (state === 'waiting') {
            titleEl.textContent = t('reactionWaiting', '等待变绿…');
            hintEl.textContent = t('reactionWaitingHint', '别急，看到绿色再点击');
            statusEl.textContent = t('reactionStateWaiting', '等待中');
            statusEl.dataset.state = 'waiting';
        } else if (state === 'go') {
            titleEl.textContent = t('reactionGo', '点击！');
            hintEl.textContent = t('reactionGoHint', '就是现在！');
            statusEl.textContent = t('reactionStateGo', '可以点击');
            statusEl.dataset.state = 'go';
        } else if (state === 'early') {
            titleEl.textContent = t('reactionEarly', '太早了！');
            hintEl.textContent = t('reactionEarlyHint', '抢跑不计成绩，点击重新开始');
            statusEl.textContent = t('reactionStateEarly', '抢跑');
            statusEl.dataset.state = 'early';
        } else {
            titleEl.textContent = fmt(t('reactionResult', '用时 {ms} ms'), { ms: lastTime });
            hintEl.textContent = t('reactionAgainHint', '点击再来一次');
            statusEl.textContent = t('reactionStateResult', '已完成');
            statusEl.dataset.state = 'result';
        }
    }

    function clearTimer() {
        if (timer) {
            window.clearTimeout(timer);
            timer = null;
        }
    }

    function startRound() {
        clearTimer();
        roundId += 1;
        setMessage('');
        state = 'waiting';
        render();
        const currentRound = roundId;
        const delay = 1400 + Math.random() * 2600;
        timer = window.setTimeout(function () {
            if (currentRound !== roundId) return;
            timer = null;
            state = 'go';
            goTime = window.performance.now();
            render();
        }, delay);
    }

    function handleEarly() {
        clearTimer();
        roundId += 1;
        state = 'early';
        render();
    }

    function updateBestFrom(time) {
        if (!best || time < best) {
            best = time;
            saveNumber(BEST_KEY, best);
            updateBest();
        }
    }

    function submitScore(time, currentRound) {
        if (!csrfInput) return;
        const formData = new FormData();
        formData.append('milliseconds', String(time));
        formData.append('name', nameInput ? nameInput.value.trim() : '');
        formData.append('csrfmiddlewaretoken', csrfInput.value);
        fetch(window.location.pathname, {
            method: 'POST',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            body: formData,
            credentials: 'same-origin'
        })
            .then(function (response) {
                return response.json();
            })
            .then(function (data) {
                if (!data || !data.ok) throw new Error('invalid');
                renderLeaderboard(data.leaderboard);
                if (currentRound === roundId && state === 'result') {
                    hintEl.textContent = fmt(
                        t('reactionResultHint', '本次排名：第 {rank} 名 · 点击再来一次'),
                        { rank: data.rank }
                    );
                }
            })
            .catch(function () {
                setMessage(t('reactionSaveFail', '成绩保存失败，请稍后重试'));
            });
    }

    function finishRound() {
        const time = Math.max(1, Math.round(window.performance.now() - goTime));
        const currentRound = roundId;
        lastTime = time;
        lastEl.textContent = time + ' ms';
        updateBestFrom(time);
        state = 'result';
        render();
        submitScore(time, currentRound);
    }

    function handlePress() {
        if (state === 'waiting') {
            handleEarly();
        } else if (state === 'go') {
            finishRound();
        } else {
            startRound();
        }
    }

    function renderLeaderboard(items) {
        if (!rankingEl) return;
        rankingEl.innerHTML = '';
        if (!items || !items.length) {
            const empty = document.createElement('li');
            empty.className = 'reaction-rank-empty';
            empty.textContent = t('reactionEmpty', '还没有记录，快来抢占第一名。');
            rankingEl.appendChild(empty);
            return;
        }
        items.forEach(function (item) {
            const li = document.createElement('li');
            li.className = 'reaction-rank-item';

            const rank = document.createElement('span');
            rank.className = 'reaction-rank-no';
            rank.textContent = String(item.rank);

            const textWrap = document.createElement('span');
            textWrap.className = 'reaction-rank-text';

            const name = document.createElement('span');
            name.className = 'reaction-rank-name';
            name.textContent = item.name || t('reactionAnonymous', '匿名玩家');
            textWrap.appendChild(name);

            const date = document.createElement('time');
            date.className = 'reaction-rank-date';
            date.textContent = item.date || '';
            textWrap.appendChild(date);

            const time = document.createElement('strong');
            time.className = 'reaction-rank-time';
            time.textContent = item.milliseconds + ' ms';

            li.appendChild(rank);
            li.appendChild(textWrap);
            li.appendChild(time);
            rankingEl.appendChild(li);
        });
    }

    stage.addEventListener('pointerdown', function (event) {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault();
        handlePress();
    });

    stage.addEventListener('keydown', function (event) {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (event.repeat) return;
        handlePress();
    });

    if (nameInput) {
        try {
            const savedName = window.localStorage.getItem(NAME_KEY);
            if (savedName) nameInput.value = savedName;
        } catch (err) {
            // Storage is optional.
        }
        nameInput.addEventListener('input', function () {
            try {
                window.localStorage.setItem(NAME_KEY, nameInput.value);
            } catch (err) {
                // Storage is optional.
            }
        });
    }

    updateBest();
    render();
})();
