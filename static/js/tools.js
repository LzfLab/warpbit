(function () {
    'use strict';

    var I18N = window.WARPBIT_I18N || {};
    function t(key, fallback) {
        return I18N[key] || fallback;
    }

    function show(output, text, isError) {
        output.textContent = text;
        output.classList.toggle('is-error', Boolean(isError));
    }

    function pad(value) {
        return String(value).padStart(2, '0');
    }

    function formatDate(date) {
        return (
            date.getFullYear() +
            '-' + pad(date.getMonth() + 1) +
            '-' + pad(date.getDate()) +
            ' ' + pad(date.getHours()) +
            ':' + pad(date.getMinutes()) +
            ':' + pad(date.getSeconds())
        );
    }

    var tsInput = document.getElementById('ts-input');
    var tsOutput = document.getElementById('ts-output');

    document.querySelectorAll('[data-ts]').forEach(function (button) {
        button.addEventListener('click', function () {
            var action = button.dataset.ts;
            var value = tsInput.value.trim();

            if (action === 'now') {
                var now = new Date();
                tsInput.value = formatDate(now);
                show(tsOutput, t('seconds', '秒：') + Math.floor(now.getTime() / 1000) + '\n' + t('millis', '毫秒：') + now.getTime());
                return;
            }

            if (action === 'to-date') {
                if (!/^\d{10}$|^\d{13}$/.test(value)) {
                    show(tsOutput, t('enterTs', '请输入 10 位（秒）或 13 位（毫秒）时间戳。'), true);
                    return;
                }
                var stamp = Number(value);
                var date = new Date(value.length === 10 ? stamp * 1000 : stamp);
                if (Number.isNaN(date.getTime())) {
                    show(tsOutput, t('invalidTs', '时间戳无效。'), true);
                    return;
                }
                show(tsOutput, t('localTime', '本地时间：') + formatDate(date) + '\n' + t('iso', 'ISO：') + date.toISOString());
                return;
            }

            var parsed = new Date(value);
            if (!value || Number.isNaN(parsed.getTime())) {
                show(tsOutput, t('enterDate', '请输入有效的日期时间，例如 2026-11-22 22:00:00。'), true);
                return;
            }
            show(tsOutput, t('seconds', '秒：') + Math.floor(parsed.getTime() / 1000) + '\n' + t('millis', '毫秒：') + parsed.getTime());
        });
    });

    var jsonInput = document.getElementById('json-input');
    var jsonOutput = document.getElementById('json-output');

    document.querySelectorAll('[data-json]').forEach(function (button) {
        button.addEventListener('click', function () {
            var action = button.dataset.json;
            if (action === 'clear') {
                jsonInput.value = '';
                show(jsonOutput, '—');
                return;
            }
            if (!jsonInput.value.trim()) {
                show(jsonOutput, t('enterJson', '请先输入 JSON 内容。'), true);
                return;
            }
            try {
                var parsed = JSON.parse(jsonInput.value);
                show(jsonOutput, JSON.stringify(parsed, null, action === 'format' ? 2 : 0));
            } catch (error) {
                show(jsonOutput, t('jsonFail', 'JSON 解析失败：') + error.message, true);
            }
        });
    });

    var b64Input = document.getElementById('b64-input');
    var b64Output = document.getElementById('b64-output');

    document.querySelectorAll('[data-b64]').forEach(function (button) {
        button.addEventListener('click', function () {
            var action = button.dataset.b64;
            if (action === 'clear') {
                b64Input.value = '';
                show(b64Output, '—');
                return;
            }
            if (!b64Input.value) {
                show(b64Output, t('enterContent', '请先输入内容。'), true);
                return;
            }
            try {
                if (action === 'encode') {
                    var bytes = new TextEncoder().encode(b64Input.value);
                    var binary = Array.from(bytes, function (byte) {
                        return String.fromCharCode(byte);
                    }).join('');
                    show(b64Output, btoa(binary));
                } else {
                    var decoded = atob(b64Input.value.trim());
                    var raw = Uint8Array.from(decoded, function (char) {
                        return char.charCodeAt(0);
                    });
                    show(b64Output, new TextDecoder().decode(raw));
                }
            } catch (error) {
                show(b64Output, t('processFail', '处理失败，请检查输入内容。'), true);
            }
        });
    });
})();
