// ==UserScript==
// @name         VERDICT Логи
// @namespace    verdict.br.logs
// @version      1.2.149
// @description  Аналитика по игроку (IP, устройства, платформа, сессии, деньги, трейды), подсчёт админ-действий для кураторов, подсветка повторов, просмотр трейдов на logs.blackrussia.online. Работает вместе с VERDICT.
// @author       Максим Паль!?
// @match        https://logs.blackrussia.online/*
// @match        https://forum.blackrussia.online/*
// @updateURL    https://raw.githubusercontent.com/Jeredpoi/BRr-Logs/main/verdict-logs.meta.js
// @downloadURL  https://raw.githubusercontent.com/Jeredpoi/BRr-Logs/main/verdict-logs.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      ipwho.is
// @connect      201-10-74-8.sslip.io
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @run-at       document-end
// @noframes
// ==/UserScript==

(function () {
'use strict';
// ==UserScript==
// @name         VERDICT Логи
// @namespace    verdict.br.logs
// @version      1.2.149
// @description  Аналитика по игроку (IP, устройства, платформа, сессии, деньги, трейды), подсчёт админ-действий для кураторов, подсветка повторов, просмотр трейдов на logs.blackrussia.online. Работает вместе с VERDICT.
// @author       Максим Паль!?
// @match        https://logs.blackrussia.online/*
// @match        https://forum.blackrussia.online/*
// @updateURL    https://raw.githubusercontent.com/Jeredpoi/BRr-Logs/main/verdict-logs.meta.js
// @downloadURL  https://raw.githubusercontent.com/Jeredpoi/BRr-Logs/main/verdict-logs.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      ipwho.is
// @connect      201-10-74-8.sslip.io
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @run-at       document-end
// @noframes
// ==/UserScript==

const VERSION = '1.2.149';
const MAIL = 'https://script.google.com/macros/s/AKfycbytX0c4kEDYpUj_6-gMYPcuMeTQr79idfeeR0RTe3jd0StcKkJ-DGAaPppysbUx7aLmUA/exec';
const SRV = 'https://201-10-74-8.sslip.io';
// сервер, отдавая личную копию скрипта, подставляет сюда личный токен; строка осталась как есть — токена нет
const VDL_TOKEN = '__VDL_TOKEN__';
const BRAND = { version: VERSION, dev: { mail: MAIL, srv: SRV + '/api/mail' } };

// Safari «Userscripts» и др.: запросы есть только как GM.xmlHttpRequest — даём им привычное имя
const GMX = typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : typeof GM !== 'undefined' && GM && typeof GM.xmlHttpRequest === 'function' ? o => GM.xmlHttpRequest(o) : undefined;

// хранилище: GM_*, а где их нет (Safari «Userscripts», часть менеджеров на телефоне) — localStorage сайта
const Store = {
    get(k, d) {
        try {
            const v = typeof GM_getValue === 'function' ? GM_getValue('vl.' + k) : localStorage.getItem('vl.' + k) ?? undefined;
            return v === undefined || v === null ? d : JSON.parse(v);
        } catch {
            return d;
        }
    },
    set(k, v) {
        const raw = JSON.stringify(v);
        try {
            if (typeof GM_setValue === 'function') return GM_setValue('vl.' + k, raw);
        } catch {
            /* менеджер объявил функцию, но не даёт писать — ниже localStorage */
        }
        try {
            localStorage.setItem('vl.' + k, raw);
        } catch {
            /* переполнено или запрещено — настройка просто не сохранится */
        }
    }
};

const U = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    h(html) {
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    },
    debounce(fn, ms) {
        let t;
        return (...a) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...a), ms);
        };
    },
    ready(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
        else fn();
    },
    hexA(hex, a) {
        const m = String(hex).replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
        return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex;
    }
};

const ICONS = {
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6z"/>',
    android: '<path d="M6 10.5a6 6 0 0 1 12 0V17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M8.5 5.5L7 3.5M15.5 5.5L17 3.5"/><path d="M9.5 9h.01M14.5 9h.01"/>',
    apple: '<path d="M15.5 4.5c-.9.1-2 .7-2.6 1.5-.6.7-1 1.7-.9 2.7 1 0 2-.6 2.6-1.4.6-.8.9-1.8.9-2.8z"/><path d="M12 9.5c-.9 0-2-.8-3.2-.8C6.7 8.7 5 10.4 5 13.4 5 16.6 7.2 20 8.9 20c.9 0 1.6-.6 3.1-.6s2 .6 3 .6c1.4 0 3.1-2.6 3.6-4.2-1.6-.7-2.3-2-2.3-3.5 0-1.3.7-2.4 1.8-3.1-.8-1-2-1.5-3.1-1.5-1.2 0-2.1.8-3 .8z"/>',
    pc: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    chat: '<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 00-1.5-1.5H6A1.5 1.5 0 004.5 6v8A1.5 1.5 0 006 15.5h2.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    users: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><path d="M15.5 6.2a3 3 0 010 5.6M17.5 14.8c1.6.6 2.7 2 3 4.2"/>',
    bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/><circle cx="12" cy="3.5" r="1"/>',
    // «Проверить заблокированных» в «Поиске ботов» звал refresh, а иконки не было — пустое место в кнопке
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    login: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M4 12h11M11 8l4 4-4 4"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>'
};
const icon = (n, s = 16) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

const BASE_CSS = `
:host { all: initial; }
.v-root { --acc: #e5484d; --acc2: #3aa0ff; --tx: #eceef2; --tx-2: #b9bcc6; --tx-3: #8b8f9a; --line: rgba(255,255,255,.08); font: 13px/1.45 Inter, "Segoe UI", system-ui, sans-serif; color: var(--tx); }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
input, textarea, select { font: inherit; color: inherit; }
select, select.inp { color-scheme: dark; color: var(--tx); cursor: pointer; }
select option, select optgroup, option { background: #16181f; color: #eceef2; }
.scrim { position: fixed; inset: 0; z-index: 2147483001; display: grid; place-items: center; padding: 16px; background: rgba(4,5,9,.55); backdrop-filter: blur(5px); animation: vdScrimIn .18s ease-out backwards; }
@media (pointer: coarse), (max-width: 700px) { .scrim { backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(4,5,9,.72); } }
.modal { width: min(560px, 100%); max-height: calc(100vh - 32px); display: flex; flex-direction: column; border-radius: 18px; overflow: hidden;
  background: rgba(16,17,23,.96); border: 1px solid var(--line); box-shadow: 0 30px 80px -24px #000; }
.m-head { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--line); }
.m-title { font-weight: 750; font-size: 15px; }
.m-sub { font-size: 11.5px; color: var(--tx-3); }
.pane { overflow: auto; padding: 16px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.18) transparent; }
.card { border-radius: 14px; border: 1px solid var(--line); background: rgba(255,255,255,.03); padding: 4px 12px; }
.sec h4 { margin: 14px 0 8px; font-size: 10.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--tx-3); }
.muted { color: var(--tx-3); }
.vic { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; flex: none; color: var(--c); background: color-mix(in srgb, var(--c) 16%, transparent); }
.btn { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 13px; border-radius: 10px; font-weight: 650; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.06); white-space: nowrap; }
.btn { transition: background-color .15s, border-color .15s, opacity .15s, transform .1s; }
.btn:hover { background: rgba(255,255,255,.12); }
.btn:active:not(:disabled) { transform: scale(.97); }
.btn:disabled { opacity: .5; cursor: default; }
.btn:disabled:not(.pri):hover { background: rgba(255,255,255,.07); }
.btn.pri { background: var(--acc); color: var(--acc-ink, #fff); border-color: transparent; text-shadow: 0 1px 1px rgba(0,0,0,.22); }
.btn.pri:hover:not(:disabled) { background: color-mix(in srgb, var(--acc) 88%, #fff); }
.btn.pri.danger { background: #e5484d; }
.btns { display: flex; align-items: center; gap: 8px; }
.icon-btn { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; color: var(--tx-2); }
.icon-btn { transition: background-color .15s, color .15s, transform .1s; }
.icon-btn:hover { background: rgba(255,255,255,.08); color: #fff; }
.icon-btn:active { transform: scale(.92); }
.inp { height: 36px; padding: 0 12px; border-radius: 10px; background: rgba(0,0,0,.32); border: 1px solid rgba(255,255,255,.1); outline: none; }
textarea.inp { height: auto; padding: 9px 12px; }
.inp { color-scheme: dark; transition: border-color .15s, box-shadow .15s, background-color .15s; }
.inp:hover:not(:focus) { border-color: rgba(255,255,255,.18); }
.inp:focus { border-color: var(--acc); box-shadow: 0 0 0 3px color-mix(in srgb, var(--acc) 22%, transparent); }
.inp::placeholder { color: var(--tx-3); opacity: .8; }
.seg { display: inline-flex; gap: 3px; padding: 3px; border-radius: 10px; background: rgba(0,0,0,.28); border: 1px solid var(--line); }
.seg button { height: 28px; padding: 0 11px; border-radius: 7px; font-size: 12px; font-weight: 650; color: var(--tx-2); white-space: nowrap; }
.seg button { transition: background-color .15s, color .15s, transform .1s; }
.seg button:active { transform: scale(.96); }
.seg button.on { background: rgba(255,255,255,.1); color: #fff; }
.toasts { position: fixed; left: 50%; bottom: calc(22px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 2147483002; display: flex; flex-direction: column; gap: 8px; align-items: center; pointer-events: none; max-width: calc(100vw - 32px); }
.toast { position: relative; overflow: hidden; display: flex; align-items: center; gap: 12px; min-width: 250px; max-width: 420px; padding: 13px 18px 14px 15px; border-radius: 16px; font-weight: 600; letter-spacing: .01em; line-height: 1.35; color: #f1f2f5; pointer-events: auto;
  background: linear-gradient(120deg, color-mix(in srgb, var(--c) 16%, rgba(22,23,31,.9)) 0%, rgba(15,16,21,.92) 55%);
  backdrop-filter: blur(24px) saturate(1.4); -webkit-backdrop-filter: blur(24px) saturate(1.4);
  border: 1px solid color-mix(in srgb, var(--c) 20%, rgba(255,255,255,.07));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 26px 50px -22px rgba(0,0,0,.9);
  animation: vdlToastIn .55s cubic-bezier(.16,1,.3,1) backwards;
  transition: opacity .4s ease, transform .4s cubic-bezier(.4,0,.2,1), filter .4s ease, margin .4s cubic-bezier(.4,0,.2,1); }
.toast .ti { display: grid; place-items: center; flex: none; color: var(--c); filter: drop-shadow(0 0 6px color-mix(in srgb, var(--c) 60%, transparent)); }
.toast .ti svg { stroke-width: 2.2; }
.toast::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: linear-gradient(90deg, var(--c), color-mix(in srgb, var(--c) 0%, transparent)); transform-origin: left; opacity: .85; animation: vdlToastLife var(--dur, 2.6s) linear both; }
.toast.stay::after { display: none; }
.toast.out { opacity: 0; transform: translateY(10px) scale(.96); filter: blur(4px); margin-top: var(--gone, -8px); pointer-events: none; }
@keyframes vdlToastIn { from { opacity: 0; transform: translateY(18px) scale(.94); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes vdlToastLife { from { transform: scaleX(1); } to { transform: scaleX(0); } }
.toast > * { position: relative; }
.toast.ok::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--c) 42%, transparent) 50%, transparent 80%); transform: translateX(-100%); animation: vdlToastSweep 1s .2s cubic-bezier(.4,0,.2,1) forwards; }
.toast.ok .ti { animation: vdlToastGlow 1.1s .2s ease-out both; }
.toast.ok .ti svg path { stroke-dasharray: 26; stroke-dashoffset: 26; animation: vdlToastDraw .5s .22s cubic-bezier(.65,0,.35,1) forwards; }
@keyframes vdlToastSweep { to { transform: translateX(100%); } }
@keyframes vdlToastDraw { to { stroke-dashoffset: 0; } }
@keyframes vdlToastGlow { 0% { transform: scale(.6); } 45% { transform: scale(1.25); filter: drop-shadow(0 0 12px var(--c)); } 100% { transform: none; } }
.modal { animation: vdModalIn .22s cubic-bezier(.2,.8,.2,1) backwards; }
@keyframes vdScrimIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes vdModalIn { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: none; } }
@keyframes vdToastIn { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
@media (pointer: coarse) { .modal { animation-duration: .16s; } }
@media (prefers-reduced-motion: reduce) {
  .scrim, .modal, .toast { animation: none !important; }
  .btn, .icon-btn, .seg button, .inp { transition: none !important; }
  .btn:active, .icon-btn:active, .seg button:active { transform: none; }
}
`;
const uiStyles = () => `<style>${BASE_CSS}</style>`;

const ON_LOGS = location.hostname === 'logs.blackrussia.online';
// сборка: full — всё; aa — Аналитика + Админ-действия, бот и сравнение вырезаны (задаётся в build.sh)
const EDITION = 'full';
// что открыто: пересечение сборки и набора, который разработчик выдал этой установке (колонка «набор»)
const HAS = {};
// нет прав на админ-категории логов (они с ЗК администрации) и человек согласился скрыть то, что без них не работает
let ADM_HIDE = false;
const setHas = (ed = 'full') => {
    const all = EDITION === 'full' && ed === 'full';
    Object.assign(HAS, { an: true, adm: !ADM_HIDE, bot: all, cmp: all });
};
setHas();
const ED_FILE = { full: 'verdict-logs', aa: 'verdict-logs-aa' };
const ED_NAME = { full: 'полная', aa: 'Аналитика + Админ-действия' };
const CTX = { info: null, logsNick: '' };
const API_PAGE = 50;

// id доступа VERDICT присылает зашифрованным: мы отдаём открытый ключ (ECDH P-256), он шифрует id общим ключом
async function vdKeys() {
    try {
        const S = crypto.subtle;
        const pair = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
        const pub = btoa(String.fromCharCode(...new Uint8Array(await S.exportKey('raw', pair.publicKey))));
        const open = async box => {
            const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
            const peer = await S.importKey('raw', raw(box.k), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
            const key = await S.deriveKey({ name: 'ECDH', public: peer }, pair.privateKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
            return new TextDecoder().decode(await S.decrypt({ name: 'AES-GCM', iv: raw(box.iv) }, key, raw(box.ct)));
        };
        return { pub, open };
    } catch {
        return null;
    }
}

function findVerdict(wait = 5000) {
    return new Promise(async resolve => {
        let done = false;
        const fin = v => {
            if (done) return;
            done = true;
            document.removeEventListener('verdict:pong', pong);
            document.removeEventListener('verdict:ready', ping);
            resolve(v);
        };
        const keys = await vdKeys();
        const pong = async e => {
            let d;
            try {
                d = JSON.parse(e.detail);
            } catch {
                return; /* чужое событие */
            }
            if (!d || typeof d !== 'object') return;
            const box = d.box;
            delete d.box;
            if (box && keys) {
                try {
                    const lid = await keys.open(box);
                    if (/^[0-9a-f]{64}$/.test(lid)) d.lid = lid;
                } catch {
                    /* не расшифровалось — ответ не от VERDICT */
                    return;
                }
            }
            // старый VERDICT присылает id открытым текстом
            if (typeof d.lid !== 'string') d.lid = '';
            fin(d);
        };
        const ping = () => document.dispatchEvent(new CustomEvent('verdict:ping', { detail: JSON.stringify(keys ? { k: keys.pub } : {}) }));
        document.addEventListener('verdict:pong', pong);
        document.addEventListener('verdict:ready', ping);
        ping();
        setTimeout(ping, 1200);
        setTimeout(ping, 3000);
        setTimeout(() => fin(null), wait);
    });
}

function gmReq(o) {
    return new Promise(res =>
        GMX(
            Object.assign({ anonymous: true, timeout: 30000 }, o, {
                onload: r => res({ ok: true, r }),
                onerror: e => res({ ok: false, why: (e && e.error) || 'нет связи' }),
                ontimeout: () => res({ ok: false, why: 'сервер долго не отвечает', slow: true })
            })
        )
    );
}

const asJson = t => {
    try {
        return JSON.parse(t);
    } catch {
        return null;
    }
};

// сервер владельца: ответ-объект или null (нет связи / не JSON / 5xx) — тогда идём запасным путём через Google
let srvDownAt = 0;
// sent: сюда кладём { maybe: true }, если сервер мог принять запрос, но не ответил (таймаут, ошибка на обработке)
async function srvPost(path, body, sent) {
    if (typeof GMX !== 'function' || Date.now() - srvDownAt < 60e3) return null;
    const a = await gmReq({ method: 'POST', url: SRV + path, timeout: 12000, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: JSON.stringify(body) });
    const j = a.ok && a.r.status < 500 ? asJson(a.r.responseText) : null;
    if (!j || typeof j !== 'object') {
        srvDownAt = Date.now();
        // 502/503 и обрыв связи — до сервера не дошло
        if (sent) sent.maybe = a.slow || (a.ok && a.r.status >= 500 && a.r.status !== 502 && a.r.status !== 503);
    }
    return j && typeof j === 'object' ? j : null;
}

function reqId() {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

// обращение не должно уйти дважды: у запроса свой id (сервер повтор с тем же id не записывает),
// а если запрос мог уже дойти — запасным путём не шлём
const MAYBE_TAKEN = 'сервер не ответил вовремя — обращение могло дойти. Проверь «Мои обращения», прежде чем отправлять снова';
async function mailCall(body, withCookies) {
    if (body.action === 'send' && !body.rid) body = Object.assign({}, body, { rid: reqId() });
    if (!withCookies) {
        const sent = {};
        const s = await srvPost('/api/mail', body, sent);
        if (s) {
            if (s.error) throw new Error(s.error);
            return s;
        }
        if (sent.maybe && body.action === 'send') throw new Error(MAYBE_TAKEN);
    }
    if (!BRAND.dev.mail || typeof GMX !== 'function') throw new Error('нет связи с разработчиком');
    const a = await gmReq({
        method: 'POST',
        url: BRAND.dev.mail,
        anonymous: !withCookies,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        data: JSON.stringify(body)
    });
    if (!a.ok) throw new Error(a.why);
    let j = asJson(a.r.responseText);
    if (!j) {
        const t = String(a.r.responseText || '');
        const hop = (t.match(/https:\/\/script\.googleusercontent\.com\/[^"'\s<>]+/) || [])[0];
        if (hop) {
            const b = await gmReq({ method: 'GET', url: hop.replace(/&amp;/g, '&'), anonymous: !withCookies });
            if (b.ok) j = asJson(b.r.responseText);
        }
        // ссылка на script.googleusercontent.com или ошибка не со страницы входа — запрос мог выполниться, повторять нельзя
        if (!j && body.action === 'send' && (hop || !/accounts\.google\.com|ServiceLogin/i.test(t + (a.r.finalUrl || '')))) throw new Error(MAYBE_TAKEN);
        // доступ к почте может быть «все с аккаунтом Google» — тогда без cookies не пустит
        if (!j && !withCookies) return mailCall(body, true);
        if (!j) {
            const what = /accounts\.google\.com|ServiceLogin/i.test(t + a.r.finalUrl)
                ? 'Google просит войти'
                : /<html|<!doctype/i.test(t)
                  ? 'пришла страница вместо ответа'
                  : 'пустой ответ';
            const id = (BRAND.dev.mail.match(/\/s\/(.{6})/) || [])[1] || '?';
            throw new Error(`сервер не ответил (${a.r.status}, ${what}; v${VERSION}, адрес ${id}…)`);
        }
    }
    if (j.error) throw new Error(j.error);
    return j;
}

const Access = {
    async check(info, logsNick, fresh) {
        const c = Store.get('access', null);
        if (!fresh && c && c.lid === info.lid && Date.now() - c.at < 5 * 60e3 && (!logsNick || c.logsNick === logsNick)) return c;
        try {
            const tok = VDL_TOKEN === '__VDL_' + 'TOKEN__' ? '' : VDL_TOKEN;
            let r = await srvPost('/api/logs/check', { lid: info.lid, nick: info.nick || '', logsNick: logsNick || '', v: BRAND.version, tok });
            if (!r || r.error) r = await mailCall({ action: 'logs', fresh: !!fresh, lid: info.lid, nick: info.nick || '', logsNick: logsNick || '', v: BRAND.version });
            const url = u => (/^https:\/\//.test(u || '') ? String(u) : '');
            const out = { install: r.own === false ? url(r.install) : '', link: url(r.install), update: url(r.update), lid: info.lid, allowed: !!r.allowed, state: r.state, code: r.code, why: r.why === 'nick' ? 'nick' : '', was: String(r.was || '').slice(0, 40), ed: ['aa', 'an', 'adm'].includes(r.ed) ? 'aa' : r.ed === 'full' ? 'full' : EDITION, at: Date.now(), logsNick: logsNick || (c && c.logsNick) || '' };
            Store.set('access', out);
            return out;
        } catch (e) {
            // нет связи с сервером — кому доступ уже выдан, продолжают работать сколько угодно: закрыть может только явный ответ «нет»
            if (c && c.lid === info.lid && c.allowed && (!logsNick || c.logsNick === logsNick)) return Object.assign({}, c, { offline: true });
            return { allowed: false, state: 'error', why: e.message, code: info.lid.slice(0, 8).toUpperCase() };
        }
    }
};

// цвет ника: оттенки раздаются по порядку появления ника на странице (золотой угол) — любые два ника
// заметно различаются; один и тот же ник в таблице и в отчётах одного цвета, пока страница открыта
const NICK_IDX = new Map();
const nickHue = n => {
    const k = String(n).toLowerCase();
    if (!NICK_IDX.has(k)) NICK_IDX.set(k, NICK_IDX.size);
    return Math.round((NICK_IDX.get(k) * 137.508 + 200) % 360);
};
const NICK_TXT = /\b[A-Z][A-Za-z0-9]{1,20}_[A-Z][A-Za-z0-9]{1,20}\b/g;
// ники в текстах отчётов — цветом (только текстовые узлы: разметку и поля ввода не трогаем)
function paintNicks(root) {
    const skip = '.vdl-nk, input, textarea, select, button, script, style, .vdl-talk, .m-head, .vdl-dd-pop';
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: n => (!n.parentElement || n.parentElement.closest(skip) ? NodeFilter.FILTER_REJECT : /[A-Z][A-Za-z0-9]{1,20}_[A-Z]/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)
    });
    const nodes = [];
    while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(node => {
        const t = node.nodeValue;
        const f = document.createDocumentFragment();
        let i = 0;
        for (const m of t.matchAll(NICK_TXT)) {
            f.append(t.slice(i, m.index));
            const sp = document.createElement('span');
            sp.className = 'vdl-nk';
            sp.style.setProperty('--h', nickHue(m[0]));
            sp.textContent = m[0];
            f.append(sp);
            i = m.index + m[0].length;
        }
        if (!i) return;
        f.append(t.slice(i));
        node.replaceWith(f);
    });
}

// поиск закончился, а окно закрыто или вкладка в фоне: уведомление и мягкий звук
const Notify = {
    // разрешение на уведомления и звук спрашиваем при первом клике в окнах скрипта (браузер требует действие человека)
    prime() {
        if (this._primed) return;
        this._primed = true;
        try {
            if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
        } catch {
            /* уведомления недоступны */
        }
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC && !this.ac) this.ac = new AC();
            if (this.ac && this.ac.state === 'suspended') this.ac.resume();
        } catch {
            /* без звука */
        }
    },
    // три мягкие ноты вверх, около секунды, тихо
    chime() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            const ac = this.ac || (this.ac = new AC());
            if (ac.state === 'suspended') ac.resume();
            const t0 = ac.currentTime + 0.05;
            const master = ac.createGain();
            master.gain.value = 0.16;
            master.connect(ac.destination);
            [523.25, 659.25, 783.99].forEach((f, i) => {
                const t = t0 + i * 0.22;
                [1, 2].forEach((mult, k) => {
                    const o = ac.createOscillator(),
                        g = ac.createGain();
                    o.type = 'sine';
                    o.frequency.value = f * mult;
                    g.gain.setValueAtTime(0, t);
                    g.gain.linearRampToValueAtTime(k ? 0.12 : 0.5, t + 0.03);
                    g.gain.exponentialRampToValueAtTime(0.001, t + (i === 2 ? 1.3 : 0.8));
                    o.connect(g).connect(master);
                    o.start(t);
                    o.stop(t + 1.4);
                });
            });
        } catch {
            /* звук недоступен */
        }
    },
    // scrim — окно этого поиска: если оно открыто и вкладка на экране — человек и так видит результат
    done(scrim, title, body) {
        const watching = !document.hidden && scrim && scrim.isConnected && !scrim.hidden;
        if (watching) return;
        if (Store.get('ntfSound', true)) this.chime();
        if (Store.get('ntfPush', true) && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            try {
                const n = new Notification(title, { body, tag: 'vdl-done', silent: true });
                n.onclick = () => {
                    window.focus();
                    if (scrim) Layer.show(scrim);
                    n.close();
                };
                return;
            } catch {
                /* ниже — сообщение на странице */
            }
        }
        toast(`${title}: ${body}`, 'ok');
    }
};

const Layer = {
    _root: null,
    root() {
        if (this._root && this._root.host.isConnected) return this._root;
        const host = document.createElement('div');
        host.id = 'vdl-layer';
        document.documentElement.appendChild(host);
        this._root = host.attachShadow({ mode: 'open' });
        this._root.innerHTML = `${uiStyles(this._root)}<style>${LOGS_UI_CSS}</style><div class="v-root"><div class="toasts"></div></div>`;
        // отчёты дорисовываются частями (вкладки, «Загрузить ещё») — красим ники после каждой перерисовки
        const el = this._root.querySelector('.v-root');
        this.fs();
        // красим только добавленное, а не всё окно при каждой правке — иначе на больших журналах подтормаживает
        const pend = new Set();
        const flush = U.debounce(() => {
            const list = [...pend].filter(n => n.isConnected);
            pend.clear();
            list.filter(n => !list.some(m => m !== n && m.contains(n))).forEach(n => paintNicks(n));
        }, 120);
        new MutationObserver(ms => {
            ms.forEach(m =>
                m.addedNodes.forEach(n => {
                    const e = n.nodeType === 1 ? n : n.parentElement;
                    if (e && n.nodeType !== 1 && /^(STYLE|SCRIPT)$/.test(e.tagName)) return;
                    if (e && !e.closest('.vdl-tip, .vdl-nk')) pend.add(e);
                })
            );
            if (pend.size) flush();
        }).observe(el, { childList: true, subtree: true });
        Tip.init(el);
        Fold.init(el);
        return this._root;
    },
    el() {
        return this.root().querySelector('.v-root');
    },
    // размер текста в окнах (настройка): 0 — как есть, каждый шаг +8%
    fs() {
        const el = this._root && this._root.querySelector('.v-root');
        if (el) el.style.setProperty('--vdl-z', String(1 + (Number(Store.get('fs', 0)) || 0) * 0.08));
    },
    add(node) {
        this.el().appendChild(node);
        if (!this._prime) {
            this._prime = true;
            this.root().addEventListener('pointerdown', () => Notify.prime(), { capture: true, once: true });
        }
        return node;
    },
    // главные окна (Аналитика, Админ-действия, Боты) при закрытии прячутся: открыл снова — всё на месте
    mains() {
        return [typeof Panel !== 'undefined' && Panel.scrim, typeof AdminView !== 'undefined' && AdminView.scrim, typeof BotView !== 'undefined' && BotView.scrim].filter(Boolean);
    },
    hide(scrim) {
        if (scrim) scrim.hidden = true;
    },
    // показать спрятанное окно поверх остальных
    show(scrim) {
        this.closeModals();
        scrim.hidden = false;
        this.el().appendChild(scrim);
    },
    // ни одного «висящего» затемнения: перед открытием окна убираем прежние (главные — прячем).
    // hard — убрать совсем (доступ закрыли)
    closeModals(hard) {
        const keep = hard ? [] : this.mains();
        this.el()
            .querySelectorAll('.scrim')
            .forEach(x => (keep.includes(x) ? (x.hidden = true) : x.remove()));
        if (!hard) {
            if (typeof TradeView !== 'undefined') TradeView.scrim = null;
            if (typeof AdminView !== 'undefined') AdminView.cfgScrim = null;
            if (typeof BotView !== 'undefined') BotView.cfgScrim = null;
            return;
        }
        if (typeof Panel !== 'undefined') {
            Panel.scrim = null;
            Panel._gen = (Panel._gen || 0) + 1;
        }
        if (typeof TradeView !== 'undefined') TradeView.scrim = null;
        if (typeof AdminView !== 'undefined') {
            AdminView.scrim = AdminView.cfgScrim = null;
            AdminView._gen = (AdminView._gen || 0) + 1;
        }
        if (typeof BotView !== 'undefined') {
            BotView.scrim = BotView.cfgScrim = null;
            BotView._gen = (BotView._gen || 0) + 1;
        }
    },
    accent(info) {
        const el = this.el();
        el.style.setProperty('--acc', info.accent || '#e5484d');
        el.style.setProperty('--acc-a', U.hexA(info.accent || '#e5484d', 0.16));
        // цвет текста на акценте: тёмный на светлых (зелёный, жёлтый), белый на остальных
        const m = String(info.accent || '#e5484d').replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
        const lin = v => {
            v = parseInt(v, 16) / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        const lum = m ? 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]) : 0;
        el.style.setProperty('--acc-ink', lum > 0.3 ? '#0b0d12' : '#fff');
        el.style.setProperty('--acc2', info.accent2 || '#3aa0ff');
        el.style.setProperty('--ui-alpha', info.menuGlass ?? 0.4);
    }
};

// копируемый отчёт: заголовок, короткая сводка «Ключ: значение», разделы с отступом и пунктами в две строки
// (суть — первой строкой, подробности — второй). Читается в чате, на форуме и в заметках одинаково — без таблиц и выравнивания пробелами
function copyDoc() {
    const L = [];
    const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    const D = {
        title(t, ...sub) {
            L.push(clean(t));
            sub = sub.map(clean).filter(Boolean);
            if (sub.length) L.push(sub.join(' · '));
            return D;
        },
        sec(name, n) {
            L.push('', `▸ ${clean(name)}${n != null && n !== '' ? ` (${n})` : ''}`);
            return D;
        },
        kv(k, v) {
            v = clean(v);
            if (v) L.push(`${clean(k)}: ${v}`);
            return D;
        },
        item(main, ...detail) {
            L.push(`• ${clean(main)}`);
            const d = detail.map(clean).filter(Boolean);
            if (d.length) L.push(`   ${d.join(' · ')}`);
            return D;
        },
        line(t) {
            L.push(clean(t));
            return D;
        },
        more(n) {
            if (n > 0) L.push(`   … и ещё ${n}`);
            return D;
        },
        text() {
            return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
        },
        copy(what = 'Отчёт') {
            const t = D.text();
            const n = t.split('\n').length;
            return navigator.clipboard.writeText(t).then(
                () => toast(`${what} скопирован · ${n} ${plural(n, 'строка', 'строки', 'строк')}`),
                () => toast('Не удалось скопировать', 'err')
            );
        }
    };
    return D;
}
const nowMsk = () => fmtDate(Date.now()) + ' МСК';

// клик по нику копирует его
// клик по элементу копирует текст (берётся свежий на момент клика — сайт переиспользует ячейки)
function copyText(el, get, what) {
    el.style.cursor = 'copy';
    el.title = `Нажми — скопировать ${what}`;
    el._vdlGet = get;
    if (el._vdlCopyT) return;
    el._vdlCopyT = true;
    el.addEventListener('click', e => {
        if (typeof LogsPage !== 'undefined' && LogsPage.off) return;
        const v = String(el._vdlGet() || '').trim();
        if (!v || v === '–' || v === '-') return;
        e.preventDefault();
        e.stopPropagation();
        navigator.clipboard.writeText(v).then(
            () => toast(`Скопировано: ${v}`),
            () => toast('Не удалось скопировать', 'err')
        );
    });
}
// суммы в тексте записи: «добавил 110000 рублей» → «110 000 рублей» (номера трейдов, ID и прочее не трогаем)
function moneyText(s) {
    const sp = n => n.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return String(s ?? '')
        .replace(/(^|[^\d.#№\w])(-?\d{4,})(?=\s*(?:руб|р\.|р(?![а-яё])|\$|долл|вирт))/gi, (m, a, n) => a + sp(n))
        .replace(/(\$\s?)(\d{4,})(?!\d)/g, (m, a, n) => a + sp(n));
}
// что админ сделал игроку: вид наказания, срок и причина — из текста записи
// \b в JS не видит русские буквы — границы слова для кириллицы задаём сами
const RW = w => new RegExp(`(^|[^а-яёa-z0-9])(${w})($|[^а-яёa-z0-9])`, 'i');
const ACTIONS = [
    [/снял (наказание|бан|мут|деморган|варн|блокировк|предупрежд|джайл|jail)|снятие наказ/i, 'снятие наказания'],
    [/\bunwarn/i, 'снятие предупреждения'],
    [/unfreeze|разморозил/i, 'разморозка'],
    [/разбан|\bunban/i, 'разбан'],
    [/размут|\bunmute/i, 'размут'],
    [/unjail|выпустил|освободил/i, 'выпуск из деморгана'],
    [/разблокир|\bunblock/i, 'разблокировка'],
    [/заблокир|блокировк/i, 'блокировка'],
    [/\bs?ban\b|забан|banned/i, 'бан'],
    [RW('бан|бана|баном'), 'бан'],
    [/\bmute\b|замут|заглуш/i, 'мут'],
    [RW('мут|мута|мутом'), 'мут'],
    [/jail|деморган|тюрьм/i, 'деморган'],
    [RW('кпз'), 'деморган'],
    [/\bwarn\b|варн|предупрежд/i, 'предупреждение'],
    [/\bkick\b|кикнул/i, 'кик'],
    [RW('кик'), 'кик'],
    [/freeze|заморозил/i, 'заморозка'],
    [/телепорт|\/tp\b|\bgoto\b|gethere/i, 'телепорт'],
    [/\bspec\b|слежк|наблюд/i, 'слежка'],
    [/\bslap\b/i, 'slap'],
    [/выдал|\/give\b|\/set(hp|arm)/i, 'выдача']
];
function actionOf(desc, admin) {
    const t = String(desc || '');
    const hit = ACTIONS.find(([re]) => re.test(t));
    const dur = t.match(/(\d+)\s*(минут[аы]?|мин\.?|min|час(?:ов|а)?|ч\.?|д(?:ень|ня|ней)|дн\.?|д\.?|days?|сут(?:ок|ки)?)(?![а-яёa-z])/i);
    const why = t.match(/(?:причин[аеуы]?|reason)\s*[:-]?\s*([^,;)\]]{2,40}?)\s*\.?\s*(?:$|[,;)\]])|\s[—–-]\s*([^,;)\]]{2,40}?)\s*\.?\s*$/i);
    if (!hit) return moneyText(t.replace(new RegExp(String(admin || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '').replace(/\s+/g, ' ').trim()).slice(0, 90);
    // причина без повтора вида наказания и срока
    let reason = why ? (why[1] || why[2]).trim() : '';
    if (reason && dur && reason.replace(/\s+/g, '') === dur[0].replace(/\s+/g, '')) reason = '';
    return [hit[1], dur ? `${dur[1]} ${dur[2].replace(/\.$/, '')}` : '', reason].filter(Boolean).join(' · ');
}
// название категории, которой нет в списке: по самым частым словам её записей («Продал машину»)
function guessCat(id, rows) {
    const cnt = new Map();
    rows.forEach(r => {
        if (String(r.category_id) !== String(id)) return;
        const w = String(r.transaction_desc || '')
            .replace(/\[[^\]]*\]/g, ' ')
            .replace(NICK_RE, ' ')
            .replace(/[\d.,:;()"«»#№+$%/\\-]+/g, ' ')
            .split(/\s+/)
            .filter(x => x.length > 2 && !/^(руб\S*|рубл\S*|долл\S*|вирт\S*|игрок[ауе]?|для|при|без)$/i.test(x))
            .slice(0, 3)
            .join(' ');
        if (w) cnt.set(w, (cnt.get(w) || 0) + 1);
    });
    let best = '',
        n = 0;
    cnt.forEach((v, k) => v > n && ((n = v), (best = k)));
    return best ? best[0].toUpperCase() + best.slice(1) : '';
}
// подозрительное в сообщениях игрока (вкладка «Активность»); упоминания админов — по списку из Store('admList')
const SUS = [
    { k: 'adm', name: 'с админом', c: '#e5484d' },
    { k: 'insult', name: 'оскорбления / мат', c: '#e5484d', strict: true, re: /(^|[^а-яё])(ху[йяеёи][а-яё]*|на\s?ху[йя][а-яё]*|по\s?ху[йя][а-яё]*|п[ие]зд[а-яё]*|[её]б[ауеилн][а-яё]*|(за|по|на|от|вы|до|у|про|подъ|отъ|разъ|съ)[её]б(ал|ан|ыв|у|ут|ись|ать|ашь|ёт|ет|нул|нут|ош|ла|ли|ен)[а-яё]*|бл[яэ](дь?|ть|д[а-яё]*)?|бля[а-яё]*|сук[аиуе]|сучк[аиуе]|сучар[а-яё]*|мраз[а-яё]*|урод[а-яё]*|дебил[а-яё]*|долб[ао][её]б[а-яё]*|даун[а-яё]*|чмо[а-яё]*|гандон[а-яё]*|г[оа]ндон[а-яё]*|шлюх[а-яё]*|пид[оа]?р[а-яё]*|педик[а-яё]*|лох[аиуом]?|туп(ой|ая|ые|орыл[а-яё]*)|идиот[а-яё]*|кретин[а-яё]*|ублюд[а-яё]*|выбляд[а-яё]*|дерьм[а-яё]*|говн[а-яё]*|соси|сосать|отсоси[а-яё]*|скотин[а-яё]*|тварь|твари|овощ|ничтожеств[а-яё]*|к[оа]з[её]л[а-яё]*|козлин[а-яё]*|баран(ы|у|а|ом|ина|ов)?|свинь[яиюей]|свинота|мудак[а-яё]*|мудил[а-яё]*|мудозвон[а-яё]*|придур[а-яё]*|(?<!(^|[^а-яё])(в|во|по|на)\s+)дурак[а-яё]*|дура|дуры|дурой|шавк[а-яё]*|петух[а-яё]*|петушар[а-яё]*|чушпан[а-яё]*|чушк[а-яё]*|гнид[а-яё]*|падл[аыуо]|падаль|конч[еи]нн?[а-яё]*|конча|ебанат[а-яё]*|ебанько|хер(ня|ни|ов[а-яё]*|а)?|жоп[а-яё]*|сра(ть|л|ла|ли|ка|ку)|обосра[а-яё]*|засра[а-яё]*|ссыкл?[а-яё]*|ссать|шмар[а-яё]*|курв[а-яё]*|ч[её]рт|черти|чертила|чертяк[а-яё]*|(?<!(шкур[а-яё]*|рог[а-яё]*|мяс[а-яё]*|приманк[а-яё]*(\s+для)?|охот[а-яё]*(\s+на)?)\s+)(олень|оленя|оленем)|бомж[а-яё]*|нищеброд[а-яё]*|нищеб[её]р[а-яё]*|нищий|нищая|(?<!(маск[а-яё]*|злобн[а-яё]*|костюм[а-яё]*|скин[а-яё]*|грим[а-яё]*)\s+)клоун[а-яё]*|днище|отброс[а-яё]*|выродк?[а-яё]*|сволоч[а-яё]*|лошар[а-яё]*|лошок|очкун[а-яё]*|очкошник[а-яё]*|сосунок|соплежуй|гомик[а-яё]*|хач|хачи|хачей|хачик[а-яё]*|чурк[аиуе]|чурками|хохол|хохл[ыауов]|хохлам|жид|жиды|жидов|жидяр[а-яё]*|урюк|чмошник[а-яё]*|быдл[а-яё]*|свин|тупица|тупорыл[а-яё]*|безмозгл[а-яё]*|недоумок|дегенерат[а-яё]*|аутист[а-яё]*|ущербн[а-яё]*|у[её]б(ок|к[аиуе]|ищ[а-яё]*|ан[а-яё]*|ки|ля)|залуп[а-яё]*|манд(а|ы|у|ой|авошк[а-яё]*)|чмыр[а-яё]*|лошпед[а-яё]*|крыс(а|ы|у|ой|ятин[а-яё]*)|псин[аыуе]|обезьян[аыуе]|н[иі]гг?ер[а-яё]*|нах(ер|рен|уй)?|пох(ер|рен|уй)?|д[иеэ]бил[а-яё]*|аутяр[а-яё]*|даун[её]н[а-яё]*|сосни|соск[аиуе]|ебл[ао][а-яё]*|пидрил[а-яё]*|мразот[а-яё]*|тупорог[а-яё]*|шл[ую]шк[а-яё]*|гей|геи|гейск[а-яё]*)(?![а-яё])|(^|[^а-яёa-z0-9_])(шалав[а-яё]*|[хx][\*\.@#%]+[йяуеёи]?[а-яё]*|п[\*\.@#%]+[зд][а-яё]*|бл[\*\.@#%]+[а-яё]*|[её][\*\.@#%]+[а-яё]{1,}|с[\*\.@#%]+к[аиуе]|ни\s?ху[йяеёи][а-яё]*|[ао]ху[еиё][а-яё]*|охер[еи][а-яё]*|хул[иь]|хуле|в[ьъ][её]б[а-яё]*|сосал[а-яё]*|сос[её]шь|[а-яё]{2,}[ао][её]б(ы|а|у|ом|ина|ище)?)(?![а-яё])/gi },
    { k: 'family', name: 'про родных', c: '#e5484d', strict: true, re: /(тво[юяей]|ваш[ауеи])\s+(мат[ьи]|мамк[а-яё]*|мам[ауые]|бат[яюеи]|отц[ауе]|пап[ауые]|сестр[а-яё]*|семь[юяеи]|родн[а-яё]*|родител[а-яё]*)|(мать|мамку|мамаш[а-яё]*)\s+(тво[юяей]|ваш[ау])|(^|[^а-яё])(мамк[а-яё]*|мамаш[а-яё]*)(?![а-яё])|(^|[^а-яё])(сын|дочь|сынок)\s+(шалав|шлюх|суки|собаки|бляд)[а-яё]*|(^|[^а-яё])(мать|мамк[а-яё]*|мама)\s+(шалав|шлюх|бляд)[а-яё]*|(ебал|ебу|трахал|имел)[а-яё]*\s+(тво[юяей]\s+|ваш[ау]\s+)?(мат[ьи]|мамк[а-яё]*|мам[ауые]|сестр[а-яё]*)/gi },
    { k: 'threat', name: 'угрозы / деанон', c: '#e5484d', strict: true, re: /(^|[^а-яё])(убью|убьём|урою|зарежу|найду\s+тебя|приеду\s+к\s+тебе|вычислю|вычислим|по\s+айпи|по\s+ip|деанон[а-яё]*|сватн[а-яё]*|свата?|ддос[а-яё]*|ddos|взломаю|снесу\s+акк[а-яё]*|солью\s+(акк|данн|номер|адрес)[а-яё]*)(?![а-яё])/gi },
    { k: 'real', name: 'реал / продажа', c: '#e5484d', re: /за\s+реал|реал[а-яёa-z0-9_]*\s+(деньг|руб)|(прода[а-яёa-z0-9_]*|куплю|покупаю|скупаю|скупка|обмен[а-яёa-z0-9_]*)\s+(вирт[а-яё]*|акк?аунт[а-яё]*|акк[аиуе]?(?![а-яё]))|(вирт|акк|аккаунт|донат)\S*\s[^.!?\n]{0,25}(₽|руб|qiwi|киви|сбер|тиньк|юмани|yoomoney|на\s+карт)|(₽|руб\S*|на\s+карт\S*|qiwi|киви|сбер\S*|тиньк\S*|юмани)\s[^.!?\n]{0,30}(вирт\S*|\d+\s*кк(?![а-яё])|акк\S*|аккаунт\S*)|перевод[а-яёa-z0-9_]*\s+на\s+карт|(прода[а-яё]*|куплю|покупаю|выда[а-яё]*)\s+админк[а-яё]*|админк[а-яё]*\s+за\s+\S+|(^|[^а-яё])(очсп|(прода[а-яё]*|куплю|покупаю|скупаю|скупка|обмен[а-яё]*)\s+(ив|игров[а-яё]*\s+валют[а-яё]*)|донат[а-яё]*\s+(дешев|недорог|по\s+скидк|ниже)[а-яё]*|за\s+реальн(ые|ых)|за\s+реальн[а-яё]*\s+(деньг|руб|бабк|лаве)[а-яё]*|прода[а-яё]*\s+(свой\s+|мой\s+)?(акк?аунт[а-яё]*|акк[аиуе]?))(?![а-яё])/gi },
    { k: 'scam', name: 'скам / фишинг', c: '#d6409f', re: /(^|[^а-яё])(скам[а-яё]*|заскам[а-яё]*|наскам[а-яё]*|кидал[аыоу]|кидан[уе][а-яё]*|раздач[а-яё]*|(кинул[аи]?|разв[её]л[аи]?|обманул[аи]?)\s+(меня|нас)|кинул[аи]?\s+на\s+(<n>|\d+)\s*(кк|к|ккк|лям)|(зайди|заходи|перейди|переходи)(те)?\s+(на\s+)?(сайт|ссылк[а-яё]*|бот[а-яё]*)|(введи|скинь|дай|напиши|скажи)(те)?\s+(свой\s+|мне\s+)?(логин|пароль|почт[ауы]|код\s+(с|из)\s+(почты|смс))|бесплатн[а-яё]*\s+(вирт|донат|bc|бц|деньг|кк)[а-яё]*)(?![а-яё])/gi },
    { k: 'cheat', name: 'читы / баги', c: '#f5a524', re: /(^|[^а-яё])(?<!(^|[^а-яё])(не|нет)\s+)(чит|читы|читер[а-яёa-z0-9_]*|читом|читами|софт[а-яёa-z0-9_]*|клео|взлом[а-яёa-z0-9_]*|дюп[а-яёa-z0-9_]*|собейт|аим|вх)(?![а-яё])|\b(cleo|moonloader|sobeit|dupe|aim|wallhack|wh)\b|баг[а-яёa-z0-9_]*\s+на\s+(деньг|вирт)|(^|[^а-яё])(читак[а-яё]*|багоюз(ил|ит|ят|аю|ишь|ер[а-яё]*)|сборк[а-яё]*\s+(с\s+)?чит[а-яё]*|спидхак|аирбрейк|баг[а-яё]*\s+(на|с)\s+(дюп|предмет|машин|акк)[а-яё]*)(?![а-яё])|\b(aimbot|speedhack|airbrake|esp)\b/gi },
    { k: 'anticheat', name: 'срабатывание античита', c: '#f5a524', any: true, re: /^срабатывание:\s*(?!\s|заблокирован\s+ip)[^|]+/gi },
    { k: 'admw', name: 'про администрацию', c: '#f5a524', re: /(знаю|знаком[а-яё]*|друж[а-яё]*|дружит|брат|сестр[а-яё]*|кент|мой|моя|мои|есть)\s+(с\s+)?(админ|модер|куратор|гс|згс)[а-яё]*|(админ|модер|куратор)[а-яё]*\s+(мой|моя|мне\s+(поможет|снимет|разбанит|даст)|знакомый|друг|брат)|разбан[а-яё]*|(?<!(^|[^а-яё])(не|как|можно|чтобы)\s+)(сним|снять|сними|снимет|уберут|убрать)[а-яё]*(\s+(?!ган(?![а-яё]))[а-яё]{1,6})?\s+(бан|варн|мут|джайл|деморган)|(?<!(н\/з|нз|номер|знак)[^.!?\n]{0,40})блат(?!н?[а-яё]*\s+(номер|н\/з|нз|знак))[а-яё]*|взятк[а-яё]*|подкуп[а-яё]*|откуп[а-яё]*|занес[а-яё]*\s+(админ|модер)[а-яё]*|сли(л|ть|в)[а-яё]*\s+(админ|модер)[а-яё]*|(^|[^а-яё])я\s+(админ|модер|адм|администратор)(?![а-яё])/gi },
    { k: 'bypass', name: 'обход фильтра чата', c: '#f5a524', re: null },
    { k: 'devchg', name: 'смена ID устройства', c: '#3e9bff', any: true, re: /(appmetricadeviceid|adjust)\s+изменение(?=:\s*[^\s|]+\s*\|\s*\S)/gi },
    { k: 'link', name: 'контакты вне игры', c: '#3e9bff', re: /@[a-z0-9_]{4,}|t\.me\/\S+|vk\.(com|me)\/\S+|discord\S*|дискорд[а-яёa-z0-9_]*|телеграм[а-яёa-z0-9_]*|телег[а-яёa-z0-9_]*|ватсап[а-яёa-z0-9_]*|whatsapp|(^|[^а-яё])(тг|вк)(?![а-яё])|(\+7|8)[\s(-]*9\d{2}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}|(^|[^а-яё])(тгк|тгш[а-яё]*|тг-?канал[а-яё]*|телеграмм?-?канал[а-яё]*)(?![а-яё])|(тгк|тг|телег[а-яё]*|телеграм[а-яё]*|канал[а-яё]*|подпи[а-яё]+\s+на|в\s+поиске|ищи(те)?\s+в)\s+@?[a-z][a-z0-9_]{3,}|(^|[^a-z0-9_@])[a-z][a-z0-9]{2,}_(br|brp|rp|black|blackrussia|russia|shop|store|sell|market|news|bot|official|free|money|vip|chat|channel|tg)(?![a-z0-9_])/gi }
];
// личные сообщения и объявления по тексту записи: «???. A[acc:1] > B[acc:2]: …», «Для B[acc:2]: …», «PM для B [acc_id: 2]: …»
const MSG_TXT = /^\S*\.?\s*[A-Za-z0-9_]+\[acc:\d+\]\s*>\s*[A-Za-z0-9_]+\[acc:\d+\]:|^Для\s+[A-Za-z0-9_]+\[acc:\d+\]:|^PM\s+для\s+[A-Za-z0-9_]+|^-?\s*Отправил\s+объявление:|Использовал\s+подмену\s+символов/i;
const STRICT = new Set(SUS.filter(x => x.strict).map(x => x.k));
// ищутся в любых записях, не только в сообщениях
const ANY = new Set(SUS.filter(x => x.any).map(x => x.k));
// сообщения: чаты, СМС, репорты, объявления; категория неизвестна — тоже проверяем
// «подмена символов»: латинские двойники → русские буквы, чтобы проверить спрятанный текст (длина не меняется)
const LAT = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', k: 'к', m: 'м', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У' };
const deLat = t => t.replace(/[acepoxykmABCEHKMOPTXY]/g, ch => LAT[ch]);
// только переписка: «Семьи», «Радиостанция», «Фракции» — системные записи, не сообщения
const MSG_CAT = /чат|chat|смс|sms|сообщ|репорт|report|вопрос|объявл|реклам|рация|личн|шёпот|шепот|крик|whisper|(^|[^а-яё])(лс|рп|нрп)(?![а-яё])|\b(pm|rp|nrp)\b|^Категория #/i;
const escRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// состав администрации по умолчанию (сервер Хабаровск); свой список — кнопкой «Админы» в «Активности»
const ADM_DEF = 'Shayne_Rarehood Ackerman_Revenge Tema_Loomis Absolut_Gusev Zafar_Xanov Igor_Akentev Jerry_Stalin Rusya_Rarehood Nslam_Kanatkalu Dima_Melkin Ivan_Salamov Marsel_Winston Muha_Saakadze Serega_Peper Magomed_Buldozer Artem_Zaka Dariya_Saakadze Danil_Matrusevin Timofey_Lee Azam_Richman Don_Moretti Yarik_Sergienko Mina_Monarhia Maxim_Nabokov Vanya_Chernicov Grimm_Abdulla Aleksandr_Kisa Graf_Crimson Amir_Rossl Vasea_Schvashco Kabyl_Sigmetov'.split(' ');
const admList = () => Store.get('admList', ADM_DEF);
function admRe(self) {
    const list = admList().filter(n => n && !sameNick(n, self));
    if (!list.length) return null;
    // Ник_Фамилия, «Ник Фамилия» и «Ник.Фамилия»
    return new RegExp(`(?<![A-Za-z0-9])(${list.map(n => escRe(n).replace(/_/g, '[_ .]')).join('|')})(?![A-Za-z0-9])`, 'gi');
}
// что нашлось в тексте: [{k, a, b}] — тип и границы совпадения
function susHits(text, adm) {
    const out = [];
    const take = (k, re) => {
        if (!re) return;
        re.lastIndex = 0;
        for (const m of text.matchAll(re)) {
            // ведущий не-буквенный символ из (^|[^а-яё]) в подсветку не берём
            const lead = /[^а-яёa-z0-9@+]/i.test(m[0][0]) ? 1 : 0;
            out.push({ k, a: m.index + lead, b: m.index + m[0].length });
        }
    };
    take('adm', adm);
    SUS.forEach(x => x.re && take(x.k, x.re));
    return out;
}
function susMark(text, hits) {
    const hs = hits.slice().sort((x, y) => x.a - y.a);
    let html = '',
        i = 0;
    hs.forEach(h => {
        if (h.a < i) return;
        const c = (SUS.find(x => x.k === h.k) || {}).c;
        html += U.esc(text.slice(i, h.a)) + `<mark style="--c:${c}">${U.esc(text.slice(h.a, h.b))}</mark>`;
        i = h.b;
    });
    return html + U.esc(text.slice(i));
}
// подпись категории в списках: название или «≈ угаданное (#id)»
function catLabel(id, rows) {
    if (id === 'none' || id === '' || id == null) return { name: 'Без категории', known: true };
    const n = catName({ category_id: id });
    if (!/^Категория #/.test(n)) return { name: n, known: true };
    const g = guessCat(id, rows);
    return { name: g ? `≈ ${g} (#${id})` : n, known: false };
}

// категория античита на сайте логов
const AC_RE = /анти\s*-?\s*чит|anti\s*-?\s*cheat/i;
// насколько опасно срабатывание античита: 3 — аим, 2 — быстрое перемещение, 1 — остальное
// типы срабатываний: берётся первый подошедший; lvl 3 — красный, 2 — оранжевый, 1 — жёлтый, без типа — 0
const AC_KINDS = [
    { name: 'аим', lvl: 3, re: /\baim|аим|silent|сайлент|авто\s*-?\s*(прицел|наводк)|trigger\s*bot|триггер/i },
    { name: 'вх', lvl: 3, re: /wall\s*hack|\bwh\b|(^|[^а-яё])вх([^а-яё]|$)|\besp\b|сквозь\s+стен/i },
    { name: 'рванка', lvl: 3, re: /рванк|rvanka|fling|флинг|раскид|толка\w*\s+(машин|транспорт)|vehicle\s*push/i },
    { name: 'телепорт', lvl: 2, re: /телепорт|teleport|\btp\b|(^|[^а-яё])тп([^а-яё]|$)|click\s*-?\s*(warp|tp)|warp|координат/i },
    { name: 'полёт', lvl: 2, re: /\bfly|пол[её]т|air\s*-?\s*br(ea)?k|аирбрейк|эйрбрейк|левитац|в\s+воздух/i },
    { name: 'скорость', lvl: 2, re: /speed|скорост|спидхак|быстр\w*\s+(перемещ|движ|бег)|перемещ|surf/i },
    { name: 'бессмертие', lvl: 2, re: /god\s*mode|годмод|бессмерт|невидим|invis|урон|damage|\bhp\b|(^|[^а-яё])хп([^а-яё]|$)|здоровь|armou?r|брон/i },
    { name: 'оружие', lvl: 2, re: /weapon|оружи|ammo|патрон|rapid|быстр\w*\s+стрел|no\s*reload|перезаряд/i },
    { name: 'транспорт', lvl: 1, re: /vehicle|транспорт|машин|\bcar\b|nitro|нитро|repair|починк/i },
    { name: 'пакеты', lvl: 1, re: /flood|флуд|пакет|packet|\brpc\b|desync|десинх|\bcrash|краш/i }
];
const AC_COL = ['#8b8f9a', '#d9b54a', '#f5a524', '#e5484d'];
const acKind = t => AC_KINDS.find(x => x.re.test(t)) || null;
const acLevel = t => (acKind(t) || { lvl: 0 }).lvl;
const acCls = l => (l === 3 ? ' ac-aim' : l === 2 ? ' ac-move' : l === 1 ? ' ac-low' : '');
// передача другому игроку: в тексте «передал/перевёл/отдал/добавил в трейд …»
const GIVE_RE = /передал|передача|перев[её]л|отдал|отправил|добавил|положил|выставил|подарил|выдал/i;
// безымянная категория админ-действий: по тому, что в ней делают («Бан, мут · #36»), иначе по частым словам
function catTitle(id, rows) {
    const n = catName({ category_id: id });
    if (!/^Категория #/.test(n)) return n;
    const own = (rows || []).filter(r => String(r.category_id) === String(id));
    const kinds = new Map();
    own.forEach(r => {
        const h = ACTIONS.find(([re]) => re.test(String(r.transaction_desc || '')));
        if (h) kinds.set(h[1], (kinds.get(h[1]) || 0) + 1);
    });
    const top = [...kinds]
        .sort((x, y) => y[1] - x[1])
        .filter(([, c]) => c >= own.length * 0.2)
        .slice(0, 2)
        .map(([k]) => k);
    if (top.length) {
        const t = top.join(', ');
        return `${t[0].toUpperCase()}${t.slice(1)} · #${id}`;
    }
    const g = guessCat(id, own);
    return g ? `${g} · #${id}` : n;
}

function copyNick(el, nick) {
    el.style.cursor = 'copy';
    el.title = 'Нажми — скопировать ник';
    // сайт может переиспользовать ячейку под другую строку — ник берём свежий, обработчик один
    el._vdlNick = nick;
    if (el._vdlCopy) return;
    el._vdlCopy = true;
    el.addEventListener('click', e => {
        // ячейку отдали под другой текст (не ник) или доступ закрыли — ссылка работает как обычно
        const nick = el._vdlNick;
        if (!nick || (typeof LogsPage !== 'undefined' && LogsPage.off)) return;
        e.preventDefault();
        e.stopPropagation();
        navigator.clipboard.writeText(nick).then(
            () => toast('Ник скопирован: ' + nick),
            () => toast('Не удалось скопировать', 'err')
        );
    });
}

// плашка не сплющивается: уходит целиком, а место под ней плавно схлопывается
function toastShow(t) {
    Layer.root().querySelector('.toasts').appendChild(t);
    t.style.marginTop = -(t.offsetHeight + 8) + 'px';
    t.offsetHeight;
    t.style.marginTop = '';
}
function toastOut(t) {
    if (t.classList.contains('out')) return;
    t.style.setProperty('--gone', -(t.offsetHeight + 8) + 'px');
    t.classList.add('out');
    setTimeout(() => t.remove(), 420);
}

function toast(text, kind = 'ok') {
    const map = { ok: ['check', '#2fbf71'], err: ['x', '#e5484d'], info: ['info', 'var(--acc)'] };
    const [ic, c] = map[kind] || map.ok;
    const dur = kind === 'err' ? 5000 : 2600;
    const t = U.h(`<div class="toast${kind === 'ok' || !map[kind] ? ' ok' : ''}" style="--c:${c};--dur:${dur}ms"><span class="ti">${icon(ic, 18)}</span><span>${U.esc(text)}</span></div>`);
    toastShow(t);
    setTimeout(() => {
        toastOut(t);
    }, dur);
}

// новый вид окон «Аналитика» и «Админ-действия» — по желанию (предлагается один раз, выключается в настройках)
const NewLook = {
    on: () => !!Store.get('newLook', false),
    set(v) {
        Store.set('newLook', !!v);
        Layer.root().querySelectorAll('.vdl-out[data-nl]').forEach(o => o.classList.toggle('vdl-an', !!v));
    },
    offer() {
        if (Store.get('newLookAsked', false) || NewLook.on()) return;
        Store.set('newLookAsked', true);
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('spark', 16)}</span>
              <div><div class="m-title">Новый дизайн</div><div class="m-sub">VERDICT Логи</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="later">${icon('x')}</button></div>
            <div class="pane" data-l="ask">
              <div style="font-size:13px;line-height:1.55;color:var(--tx-2)">Мы переработали окна «Аналитика» и «Админ-действия»: всё спокойнее и по полочкам, доходы в две колонки, компактные трейды, график «Когда играет» с картой по дням недели.</div>
              <div class="btns" style="margin-top:14px"><span style="flex:1"></span><button class="btn" data-a="later">Может быть позже</button><button class="btn pri" data-a="go">${icon('check', 14)}Переключиться</button></div>
            </div>
            <div class="pane" data-l="where" hidden>
              <div style="font-size:13px;line-height:1.55;color:var(--tx-2)">Хорошо. Включить новый дизайн можно в любой момент: <b style="color:var(--tx)">Настройки → Вид → «Новый вид аналитики и админ-действий»</b>.</div>
              <div class="btns" style="margin-top:14px"><span style="flex:1"></span><button class="btn pri" data-a="ok">Понятно</button></div>
            </div></div></div>`)
        );
        const close = () => scrim.remove();
        scrim.querySelectorAll('[data-a="later"]').forEach(
            b =>
                (b.onclick = () => {
                    scrim.querySelector('[data-l="ask"]').hidden = true;
                    scrim.querySelector('[data-l="where"]').hidden = false;
                    scrim.querySelector('.m-head [data-a="later"]').onclick = close;
                })
        );
        scrim.querySelector('[data-a="ok"]').onclick = close;
        scrim.querySelector('[data-a="go"]').onclick = () => {
            NewLook.set(true);
            close();
            toast('Новый дизайн включён — выключить можно в настройках, раздел «Вид»');
        };
    }
};

const LOGS_UI_CSS = `
.vdl-tv-row { display: grid; grid-template-columns: 160px auto 1fr; gap: 14px; align-items: center; padding: 10px 2px; border-bottom: 1px solid var(--line); }
.vdl-tv-row:last-child { border-bottom: 0; }
.vdl-tv-row .who { font-weight: 700; color: color-mix(in srgb, var(--acc) 70%, #fff); overflow: hidden; text-overflow: ellipsis; }
.vdl-tv-row .tm { font-family: ui-monospace, Consolas, monospace; font-size: 11.5px; color: #ffb454; background: color-mix(in srgb, #ffb454 12%, transparent); border: 1px solid color-mix(in srgb, #ffb454 30%, transparent); border-radius: 6px; padding: 3px 8px; white-space: nowrap; justify-self: start; }
.vdl-tv-row .ds { font-size: 12.5px; color: var(--tx); }
.vdl-mrow { display: flex; align-items: center; gap: 12px; padding: 10px 8px; margin: 0 -6px; border-radius: 8px; border-bottom: 1px solid var(--line); }
.vdl-mrow:hover { background: rgba(255,255,255,.025); }
.vdl-mrow:last-child { border-bottom: 0; }
.vdl-mrow input[type=color] { width: 34px; height: 28px; padding: 0; border: 1px solid var(--line); border-radius: 7px; background: none; cursor: pointer; }
.vdl-mrow .nm { flex: 1; font-weight: 650; }
@media (max-width: 700px) { .vdl-tv-row { grid-template-columns: 1fr; gap: 4px; } }
.vdl-card { position: fixed; right: 18px; bottom: 18px; z-index: 2147483000; width: 340px; max-width: calc(100vw - 36px); }
.vdl-card .card { padding: 14px 16px; box-shadow: 0 18px 40px -16px rgba(0,0,0,.8); }
.vdl-card b { color: var(--tx); }
.vdl-code { font: 700 15px/1 ui-monospace, Consolas, monospace; letter-spacing: .08em; padding: 6px 10px; border-radius: 8px; background: rgba(255,255,255,.07); border: 1px solid var(--line); color: var(--tx); user-select: all; }
.vdl-fab { position: fixed; left: 18px; bottom: 18px; z-index: 2147483000; display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 999px;
  background: linear-gradient(135deg, var(--acc), color-mix(in srgb, var(--acc) 55%, var(--acc2))); color: var(--acc-ink, #fff); text-shadow: 0 1px 1px rgba(0,0,0,.22); font-weight: 750; font-size: 13px; box-shadow: 0 10px 26px -10px color-mix(in srgb, var(--acc) 80%, transparent); }
.vdl-fab:hover { filter: brightness(1.08); transform: translateY(-1px); }
.modal.vdl { width: min(1040px, 100%); }
.vdl-form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.vdl-period { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--tx-2); }
.vdl-period[hidden] { display: none; }
.vdl-period input[type=date] { width: 140px; height: 32px; color-scheme: dark; }
.vdl-form .inp { flex: 1 1 220px; height: 36px; }
/* ===== vdl-prog: строка «что сейчас ищется» =====
   Состояния (классы на .vdl-prog):
     on            — активна (ставит скрипт)
     ind           — счётчика нет → пятно бежит по всей строке
     (без ind)     — есть счётчик → пятно идёт до доли --p
     read          — НЕОБЯЗАТЕЛЬНО: «читаю» → без бега, дыхание света под всей строкой
     done          — НЕОБЯЗАТЕЛЬНО: завершено → один финальный проход света, затем спокойная точка
   Анимируются только transform / translate / opacity (+ перелив текста, как было). */

.vdl-prog { --orb: 150px; --ok: #3ddc97; /* цвет «успешно завершено» */ font-size: 12px; color: var(--tx-3); margin: 6px 0 10px; min-height: 16px; }
.vdl-prog:empty { min-height: 0; margin: 0 0 4px; }
/* overflow: clip — пятно может «уходить» за край строки, не создавая скролла и не вылезая наружу */
.vdl-prog.on { position: relative; width: fit-content; max-width: 100%; padding: 4px 0; overflow: clip; overflow-clip-margin: 10px; }

/* Дымка: пятно на правом конце широкой дорожки; по X идёт по синусоиде,
   по «глубине» (размер + прозрачность) — сзади → спереди → сзади */
.vdl-prog.on::before,
.vdl-prog.on::after {
  content: ''; position: absolute; left: 0; top: -4px; bottom: -4px;
  width: calc(100% + var(--orb) / 2 - 12px);          /* центр пятна доходит до конца строки */
  pointer-events: none; opacity: 0;
  background: radial-gradient(closest-side,
      color-mix(in srgb, var(--acc) 58%, transparent) 0%,
      color-mix(in srgb, var(--acc) 38%, transparent) 28%,
      color-mix(in srgb, var(--acc) 16%, transparent) 55%,
      color-mix(in srgb, var(--acc) 5%, transparent) 80%,
      transparent 100%) no-repeat right center / var(--orb) 100%;
  transform-origin: calc(100% - var(--orb) / 2) 50%;
  will-change: transform, translate, opacity;
  animation: vdlOrbX 4s cubic-bezier(.37, 0, .63, 1) infinite,
             vdlOrbZ 4s ease-in-out infinite;
  transition: width .9s ease;
}
.vdl-prog.on::after { animation-delay: 2s; --peak: .6; }

/* Со счётчиком: до центра на доле --p */
.vdl-prog.on:not(.ind)::before,
.vdl-prog.on:not(.ind)::after {
  width: min(calc(100% + var(--orb) / 2 - 12px), max(var(--orb), calc(var(--p, 1) * 100% + var(--orb) / 2)));
}

@keyframes vdlOrbX { from { translate: calc(-100% + var(--orb) / 2 + 12px) 0; } to { translate: 0 0; } }
@keyframes vdlOrbZ {
  0%, 100% { transform: scale(.3, .5); opacity: 0; }
  50%      { transform: scale(1, 1);   opacity: var(--peak, .95); }
}

/* «Читаю»: пятно не бежит, а мягко дышит под всей строкой */
.vdl-prog.on.read::before {
  width: 100%; translate: none; background-size: 70% 100%; background-position: center;
  transform-origin: 50% 50%; animation: vdlBreath 3.2s ease-in-out infinite;
}
.vdl-prog.on.read::after { display: none; }
@keyframes vdlBreath {
  0%, 100% { transform: scale(.85, .7); opacity: 0; }
  50%      { transform: scale(1.1, 1); opacity: 1; }
}

/* «Готово»: зелёный свет проходит через всю строку один раз (шире и ярче обычного) */
.vdl-prog.on.done::before {
  width: calc(100% + var(--orb) / 2 - 12px); translate: none; --orb: 150px;
  background-image: radial-gradient(closest-side,
      color-mix(in srgb, var(--ok) 55%, transparent) 0%,
      color-mix(in srgb, var(--ok) 32%, transparent) 30%,
      color-mix(in srgb, var(--ok) 12%, transparent) 58%,
      color-mix(in srgb, var(--ok) 3%, transparent) 82%, transparent 100%);
  transform-origin: calc(100% - var(--orb) / 2) 50%;
  will-change: auto;
  animation: vdlDoneX 1.5s cubic-bezier(.45, 0, .35, 1) 1 forwards,
             vdlDoneZ 1.5s ease-in-out 1 forwards;
}
.vdl-prog.on.done::after { display: none; }
@keyframes vdlDoneX { from { translate: calc(-100% + var(--orb) / 2 + 12px) 0; } to { translate: 0 0; } }
@keyframes vdlDoneZ {
  0%   { transform: scale(.4, .6);    opacity: 0; }
  45%  { transform: scale(1.1, 1.15); opacity: 1; }
  100% { transform: scale(.7, .8);    opacity: 0; }
}

.vdl-prog .pc { position: relative; z-index: 1; }

/* Появление: текст проступает слева направо, как туман (мягкая маска шириной в строку).
   Играет один раз, когда строка создаётся; при смене текста и --p не перезапускается. */
.vdl-prog.on .pc {
  -webkit-mask-image: linear-gradient(90deg, #000 0, #000 33.3%, transparent 66.6%, transparent 100%);
          mask-image: linear-gradient(90deg, #000 0, #000 33.3%, transparent 66.6%, transparent 100%);
  -webkit-mask-size: 300% 100%; mask-size: 300% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  -webkit-mask-position: 0 0; mask-position: 0 0;
  animation: vdlFogIn 1.2s cubic-bezier(.3, .1, .3, 1) 1 backwards;
}
@keyframes vdlFogIn {
  from { -webkit-mask-position: 100% 0; mask-position: 100% 0; opacity: 0; transform: translateY(2px); }
  35%  { opacity: 1; }
  to   { -webkit-mask-position: 0 0;    mask-position: 0 0;    opacity: 1; transform: none; }
}

/* «Готово»: постоял ~2,8 с и испарился — тает слева направо, чуть поднимаясь вверх */
.vdl-prog.on.done .pc {
  -webkit-mask-image: linear-gradient(90deg, transparent 0, transparent 33.3%, #000 66.6%, #000 100%);
          mask-image: linear-gradient(90deg, transparent 0, transparent 33.3%, #000 66.6%, #000 100%);
  -webkit-mask-position: 100% 0; mask-position: 100% 0;
  animation: vdlFogOut 1.6s cubic-bezier(.5, 0, .7, .4) 2.8s 1 forwards;
}
@keyframes vdlFogOut {
  from { -webkit-mask-position: 100% 0; mask-position: 100% 0; opacity: 1; transform: none; }
  70%  { opacity: .8; }
  to   { -webkit-mask-position: 0 0;    mask-position: 0 0;    opacity: 0; transform: translateY(-3px); }
}

/* Весь текст в оттенках акцента: название — чистый акцент, «хвост» и цифры — приглушённый акцент,
   поэтому серого, не затронутого цветом, в строке нет. По всем кускам идёт один и тот же блик. */
.vdl-prog .pl, .vdl-prog .rs {
  background-repeat: no-repeat; background-size: 260% 100%;
  -webkit-background-clip: text; background-clip: text;
  animation: vdlShim 3.4s ease-in-out infinite;
}
/* в старых браузерах без color-mix текст остаётся обычным цветом, а не невидимым */
@supports (color: color-mix(in srgb, red, blue)) {
  .vdl-prog .pl, .vdl-prog .rs { -webkit-text-fill-color: transparent; }
}
.vdl-prog .pl {
  font-weight: 600; color: var(--acc);
  background-image: linear-gradient(90deg, var(--acc) 0%, var(--acc) 38%,
      color-mix(in srgb, var(--acc) 35%, #fff) 50%, var(--acc) 62%, var(--acc) 100%);
}
.vdl-prog .rs {
  margin-left: 4px; animation-delay: .35s;
  background-image: linear-gradient(90deg, var(--rs-c) 0%, var(--rs-c) 38%,
      color-mix(in srgb, var(--acc) 40%, #fff) 50%, var(--rs-c) 62%, var(--rs-c) 100%);
}
.vdl-prog { --rs-c: color-mix(in srgb, var(--acc) 42%, var(--tx-2)); --b-c: color-mix(in srgb, var(--acc) 28%, #fff); }
.vdl-prog .fr { margin-left: 6px; padding: 1px 6px; border-radius: 6px; font-size: 11px; font-weight: 600;
  color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); font-variant-numeric: tabular-nums; }
.vdl-prog .fr[hidden] { display: none; }
.vdl-prog b { font-weight: 600; color: var(--b-c); -webkit-text-fill-color: var(--b-c); font-variant-numeric: tabular-nums; }

/* Точка: только opacity + transform */
.vdl-prog .vdl-pdot { position: relative; display: inline-block; width: 6px; height: 6px; margin: 0 7px 1px 1px; border-radius: 50%;
  background: var(--acc); animation: vdlPdot 2.4s cubic-bezier(.45, 0, .55, 1) infinite; will-change: opacity; }
/* масштаб у точки в 6 px шагает по пикселям — дышит не она, а мягкий ореол на своём слое */
.vdl-prog .vdl-pdot::before { content: ''; position: absolute; inset: -3px; border-radius: 50%;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--acc) 65%, transparent), transparent);
  transform: translateZ(0) scale(.6); opacity: 0; will-change: transform, opacity;
  animation: vdlPhalo 2.4s cubic-bezier(.33, 0, .2, 1) infinite; }

/* Готово: акцент «перетекает» в зелёный волной слева направо, точка хлопает кольцом */
.vdl-prog.done { --rs-c: color-mix(in srgb, var(--ok) 42%, var(--tx-2)); --b-c: color-mix(in srgb, var(--ok) 28%, #fff); }
.vdl-prog.done .vdl-pdot { background: var(--ok); opacity: 1; animation: none; transition: background .4s ease; }
.vdl-prog.done .vdl-pdot::before { display: none; }
.vdl-prog.done .vdl-pdot::after { display: none; } /* кольцо обрезалось маской строки квадратом */
.vdl-prog.done .pl, .vdl-prog.done .rs {
  background-size: 300% 100%; background-position: 100% 0;
  animation: vdlWave 1.5s cubic-bezier(.45, 0, .35, 1) 1 forwards;
}
.vdl-prog.done .pl { background-image: linear-gradient(90deg, var(--ok), var(--ok) 42%, color-mix(in srgb, var(--ok) 40%, #fff) 50%, var(--acc) 58%, var(--acc)); }
.vdl-prog.done .rs { background-image: linear-gradient(90deg, var(--rs-c), var(--rs-c) 42%, color-mix(in srgb, var(--ok) 45%, #fff) 50%, color-mix(in srgb, var(--acc) 42%, var(--tx-2)) 58%, color-mix(in srgb, var(--acc) 42%, var(--tx-2))); animation-delay: 0s; }
.vdl-prog.done .fr { color: var(--ok); background: color-mix(in srgb, var(--ok) 16%, transparent); }

@keyframes vdlShim { 0% { background-position: 100% 0; } 100% { background-position: 0 0; } }
@keyframes vdlPdot { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes vdlPhalo { 0% { transform: translateZ(0) scale(.6); opacity: .9; } 100% { transform: translateZ(0) scale(2.4); opacity: 0; } }
@keyframes vdlWave { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes vdlRing { 0% { opacity: .9; transform: scale(1); } 100% { opacity: 0; transform: scale(4); } }
@keyframes vdlPop  { 0% { opacity: .6; transform: scale(.7); } 60% { opacity: 1; transform: scale(1.6); } 100% { opacity: 1; transform: scale(1); } }

@media (prefers-reduced-motion: reduce) {
  .vdl-prog.on .pc, .vdl-prog.on.done .pc { animation: none !important; -webkit-mask-image: none; mask-image: none; }
  .vdl-prog .pl, .vdl-prog .rs, .vdl-prog.done .pl, .vdl-prog.done .rs { animation: none !important; background: none !important; }
  .vdl-prog .pl { -webkit-text-fill-color: var(--acc); }
  .vdl-prog .rs { -webkit-text-fill-color: var(--rs-c); }
  .vdl-prog.done .pl { -webkit-text-fill-color: var(--ok); }
  .vdl-prog .vdl-pdot, .vdl-prog .vdl-pdot::before { animation: none !important; opacity: 1; transform: none; }
  .vdl-prog .vdl-pdot::before { display: none; }
  .vdl-prog .vdl-pdot::after { display: none; }
  .vdl-prog.on::before, .vdl-prog.on::after { animation: none !important; transition: none; will-change: auto; translate: none; }
  .vdl-prog.on::after, .vdl-prog.on.ind::before, .vdl-prog.on.done::before { display: none; }
  .vdl-prog.on::before { transform: none; opacity: .5; }
}
.vdl-sum { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
.vdl-sum .k { padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,.03); }
.vdl-sum .k small { display: block; font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--tx-3); }
.vdl-sum .k b { font-size: 20px; color: var(--acc); }
.vdl-xfs { margin: 0 0 10px; padding: 4px 10px; border-radius: 12px; background: color-mix(in srgb, #f5a524 6%, transparent); border: 1px solid color-mix(in srgb, #f5a524 22%, transparent); }
.vdl-xf > summary { list-style: none; cursor: pointer; }
.vdl-xf > summary::-webkit-details-marker { display: none; }
.vdl-xf:last-child > summary { border-bottom: 0; }
.vdl-xf[open] > summary { border-bottom: 1px solid var(--line); }
.vdl-xf .ttl b { margin: 0 2px; }
.vdl-xf-b .o, .vdl-xf[open] .vdl-xf-b .c { display: none; }
.vdl-xf[open] .vdl-xf-b .o { display: inline; }
.vdl-xf-r { padding-left: 14px; }
.vdl-row { display: grid; grid-template-columns: 1fr auto; gap: 10px; align-items: center; padding: 9px 4px; border-bottom: 1px solid var(--line); }
.vdl-row:last-child { border-bottom: 0; }
.vdl-row.ac-aim { background: color-mix(in srgb, #e5484d 13%, transparent); box-shadow: inset 3px 0 0 #e5484d; border-radius: 8px; }
.vdl-row.ac-move { background: color-mix(in srgb, #f5a524 8%, transparent); box-shadow: inset 3px 0 0 #f5a524; border-radius: 8px; }
.vdl-bar.ac-aim .nm { color: #ff6b70; font-weight: 700; }
.vdl-bar.ac-move .nm { color: #f5b647; }
.vdl-row.ac-low { background: color-mix(in srgb, #d9b54a 6%, transparent); box-shadow: inset 3px 0 0 #d9b54a; border-radius: 8px; }
.vdl-bar.ac-low .nm { color: #e3c56a; }
.vdl-ser { margin: 6px 0 2px; padding-left: 10px; border-left: 2px solid color-mix(in srgb, var(--acc) 35%, transparent); }
.vdl-ser > div { padding: 3px 0; font-size: 12px; }
.vdl-row.tr-give, .vdl-row.m-give { box-shadow: inset 2px 0 0 color-mix(in srgb, #f5a524 70%, transparent); background: color-mix(in srgb, #f5a524 5%, transparent); border-radius: 8px; }
.vdl-tline { font-size: 12px; color: var(--tx-2, #c9ccd4); margin-top: 3px; line-height: 1.35; }
.vdl-tline b { color: var(--tx); font-weight: 650; }
.vdl-tline.give { color: #f5b647; }
.vdl-row .main { min-width: 0; }
.vdl-row .ttl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-weight: 700; color: var(--tx); }
.vdl-row .sub { font-size: 11.5px; color: var(--tx-3); margin-top: 3px; }
.vdl-mono { font-family: ui-monospace, Consolas, monospace; }
.vdl-sus { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.vdl-sus-h { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-bottom: 6px; }
.vdl-sus-h > * { flex: none; max-width: 100%; }
.vdl-sus-h h4 { margin: 0; font-size: 13px; }
.vdl-sus-r { padding: 8px 10px; margin: 6px 0; border-radius: 8px; background: rgba(255,255,255,.025); box-shadow: inset 2px 0 0 var(--c); }
.vdl-sus-r .m { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: 11px; color: var(--tx-3); margin-bottom: 3px; }
.vdl-sus-r .m > span { white-space: nowrap; }
.vdl-sus-r { position: relative; }
.vdl-sus-r .m { padding-right: 92px; }
.vdl-sus-r .m .vdl-ctx-btn { position: absolute; top: 7px; right: 8px; margin: 0; white-space: nowrap; }
.vdl-sus .vdl-desc mark { background: none; color: color-mix(in srgb, var(--c) 80%, #fff); font-weight: 650; border-bottom: 1px solid color-mix(in srgb, var(--c) 60%, transparent); padding: 0; }
.vdl-sus .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.vdl-sus .chips .vdl-tag { cursor: pointer; flex: none; max-width: none; }
.vdl-sus .chips .vdl-tag:hover { filter: brightness(1.25); }
.vdl-sus .chips .vdl-talk:hover { filter: brightness(1.25); }
.vdl-sus .chips .vdl-tag.off { opacity: .35; }
.vdl-sus textarea { width: 100%; min-height: 110px; resize: vertical; font: 12px/1.5 ui-monospace, monospace; }
.vdl-nk { color: hsl(var(--h), 78%, 70%); font-weight: 650; }
.vdl-plat { display: inline-grid; place-items: center; width: 20px; height: 20px; margin-right: 6px; border-radius: 6px; vertical-align: middle; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
.vdl-tag { display: inline-block; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; font-size: 10.5px; font-weight: 750; padding: 2px 7px; border-radius: 999px; background: color-mix(in srgb, var(--c, var(--acc)) 18%, transparent); color: color-mix(in srgb, var(--c, var(--acc)) 75%, #fff); border: 1px solid color-mix(in srgb, var(--c, var(--acc)) 35%, transparent); }
.vdl-more { margin: 6px 0 4px 14px; padding-left: 12px; border-left: 2px solid color-mix(in srgb, var(--acc) 45%, transparent); }
.vdl-more .vdl-row { padding: 6px 2px; }
.vdl-btns { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.vdl-hours { display: grid; grid-template-columns: repeat(24, 1fr); gap: 3px; align-items: end; height: 70px; padding: 10px 2px 4px; }
.vdl-hours i { display: block; border-radius: 3px 3px 1px 1px; background: color-mix(in srgb, var(--acc) 70%, transparent); min-height: 3px; }
.vdl-hours i.z { background: rgba(255,255,255,.07); }
.vdl-hstat, .vdl-hm:not(.vdl-cal-w), .vdl-hours i em { display: none; }
/* подсказка у клетки/столбика */
[data-tipbox] { position: relative; }
.vdl-tip { position: absolute; z-index: 5; pointer-events: none; transform: translate(-50%, calc(-100% - 8px)) scale(.94); transform-origin: 50% 100%; opacity: 0; transition: opacity .12s ease, transform .16s cubic-bezier(.2,.8,.2,1); padding: 6px 10px; border-radius: 9px; background: #1d2029; border: 1px solid rgba(255,255,255,.1); box-shadow: 0 10px 24px -8px rgba(0,0,0,.7); white-space: nowrap; text-align: center; }
.vdl-tip.on { opacity: 1; transform: translate(-50%, calc(-100% - 8px)); }
.vdl-tip::after { content: ''; position: absolute; left: calc(50% + var(--ax, 0px)); top: 100%; margin-left: -5px; border: 5px solid transparent; border-top-color: #1d2029; }
.vdl-tip small { display: block; font-size: 10.5px; color: var(--tx-3); }
.vdl-tip b { display: block; font-size: 13px; color: var(--tx); font-weight: 700; margin-top: 1px; }
[data-tip] { cursor: pointer; -webkit-tap-highlight-color: transparent; }
/* шкала: 4 ступени */
.vdl-hm .l1 { --a: .28; } .vdl-hm .l2 { --a: .5; } .vdl-hm .l3 { --a: .74; } .vdl-hm .l4 { --a: 1; }
.vdl-hm-h { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 2px 8px; font-size: 11px; color: var(--tx-3); }
.vdl-hm-h > span:first-child { font-weight: 650; color: var(--tx-2); }
.vdl-hm-h .lg { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; }
.vdl-hm-h .lg i { width: 10px; height: 10px; border-radius: 3px; background: color-mix(in srgb, var(--acc) calc(var(--a) * 100%), rgba(255,255,255,.05)); }
.vdl-hm-h .lg i:first-child { margin-left: 3px; } .vdl-hm-h .lg i:last-child { margin-right: 3px; }
/* календарь по дням */
.vdl-cal-card { padding-bottom: 10px; }
.vdl-cal-card + .vdl-days { margin-top: 8px; }
.vdl-cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; padding: 0 2px; max-width: 620px; }
.vdl-cal .wd { font-size: 10.5px; color: var(--tx-3); text-align: center; padding-bottom: 2px; }
.vdl-cal .pad { display: block; }
.vdl-cal i { position: relative; display: flex; align-items: center; justify-content: center; height: 24px; border-radius: 8px; font-style: normal; font-size: 12px; font-weight: 600; color: var(--tx-3); background: color-mix(in srgb, var(--acc) calc(var(--a, 0) * 78%), rgba(255,255,255,.04)); transition: transform .14s cubic-bezier(.2,.8,.2,1), box-shadow .14s; }
.vdl-cal i.l3, .vdl-cal i.l4 { color: var(--acc-ink, #fff); text-shadow: 0 1px 2px rgba(0,0,0,.45); }
.vdl-cal i.l1, .vdl-cal i.l2 { color: var(--tx); }
.vdl-cal i { flex-direction: row; line-height: 1; gap: 3px; }
.vdl-cal i small { font-size: 8.5px; font-weight: 600; opacity: .75; text-transform: uppercase; letter-spacing: .02em; }
.vdl-cal i:hover, .vdl-cal i.tip-on { transform: scale(1.08); box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--acc) 80%, #fff); z-index: 1; }
@media (max-width: 430px) { .vdl-cal { gap: 3px; } .vdl-cal i { height: 24px; font-size: 11.5px; } .vdl-cal i small { font-size: 7.5px; } }
.vdl-days > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 10px; font-size: 12.5px; font-weight: 600; color: var(--tx-2); background: rgba(255,255,255,.03); border: 1px solid var(--line); }
.vdl-days > summary::-webkit-details-marker { display: none; }
.vdl-days > summary:hover { background: rgba(255,255,255,.055); }
.vdl-days > summary::after { content: ''; margin-left: auto; width: 7px; height: 7px; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(45deg) translate(-2px, -2px); transition: transform .2s; }
.vdl-days[open] > summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
.vdl-days[open] > .card { margin-top: 6px; animation: vdlTab .22s cubic-bezier(.2,.8,.2,1) both; }
.vdl-hours-l { display: grid; grid-template-columns: repeat(4, 1fr) auto; font-size: 10.5px; color: var(--tx-3); padding: 0 2px 8px; }
.vdl-bar { display: grid; grid-template-columns: minmax(120px, 220px) 1fr minmax(54px, auto); gap: 10px; align-items: center; padding: 6px 2px; font-size: 12.5px; }
.vdl-bar .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tx-2); }
.vdl-bar.vdl-tog { cursor: pointer; border-radius: 8px; }
.vdl-catlist { max-height: 340px; overflow: auto; }
.vdl-af { display: flex; flex-direction: column; gap: 10px; padding: 12px; margin-bottom: 14px; border: 1px solid var(--line); border-radius: 14px; background: rgba(255,255,255,.025); }
.vdl-af-row { display: flex; gap: 8px; }
.vdl-af-nick { flex: 1; height: 38px; }
.vdl-af-per { display: flex; flex-wrap: wrap; }
.vdl-af-per button { flex: 1 0 auto; }
.vdl-af-custom { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.vdl-af-custom[hidden] { display: none; }
.vdl-af-custom .inp { height: 34px; }
.vdl-af-t { width: 124px; }
.vdl-af-l { font-size: 12px; color: var(--tx-3); margin: 0 2px 0 6px; }
.vdl-af-l:first-child { margin-left: 0; }
.vdl-af-hint { font-size: 11.5px; color: var(--tx-3); margin-left: 6px; }
.vdl-jr-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
.vdl-jr-search { position: relative; flex: 1; min-width: 220px; display: flex; align-items: center; }
.vdl-jr-search > svg { position: absolute; left: 11px; opacity: .55; pointer-events: none; }
.vdl-jr-search .inp { width: 100%; height: 36px; padding-left: 32px; padding-right: 30px; }
.vdl-jr-x { position: absolute; right: 6px; width: 24px; height: 24px; border: 0; border-radius: 6px; background: rgba(255,255,255,.08); color: var(--tx-2); cursor: pointer; display: grid; place-items: center; }
.vdl-jr-x[hidden] { display: none; }
.vdl-jr-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.vdl-chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--line); background: rgba(255,255,255,.03); color: var(--tx-2); font-weight: 600; font-size: 12px; line-height: 1; font-family: inherit; cursor: pointer; }
.vdl-chip b { font-weight: 800; color: var(--tx-3); }
.vdl-chip:hover { background: rgba(255,255,255,.07); }
.vdl-chip.on { background: color-mix(in srgb, var(--acc) 22%, transparent); border-color: color-mix(in srgb, var(--acc) 55%, transparent); color: #fff; }
.vdl-chip.on b { color: #fff; }
.vdl-jr-info { padding: 0 2px 6px; }
.vdl-jr-row[data-k="msg"] .vdl-tag { --c: #3aa0ff; }
.vdl-jr-row[data-k="pun"] .vdl-tag { --c: #e5484d; }
.vdl-jr-row[data-k="rep"] .vdl-tag { --c: #f5a524; }
.vdl-jr-row[data-k="event"] .vdl-tag { --c: #c56bff; }
.vdl-jr-row.viol { box-shadow: inset 3px 0 0 #e5484d; background: color-mix(in srgb, #e5484d 9%, transparent); }
.vdl-jr-ord { flex: none; white-space: nowrap; }
.vdl-jr-ord .vi { transition: transform .2s; }
.vdl-jr-ord.asc .vi { transform: rotate(180deg); }
.vdl-jr-wrap.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); gap: 12px; align-items: start; }
@media (max-width: 860px) { .vdl-jr-wrap.two { grid-template-columns: 1fr; } .vdl-jr-wrap.two .vdl-dlg { order: -1; } }
.vdl-dlg { position: sticky; top: 0; max-height: 70vh; overflow: auto; border-radius: 14px; border: 1px solid var(--line); background: color-mix(in srgb, var(--bg-2, #12141a) 92%, transparent); padding: 0 0 10px; scrollbar-width: thin; }
.vdl-dlg-h { position: sticky; top: 0; z-index: 2; display: flex; flex-direction: column; gap: 3px; padding: 10px 14px; background: #14161c; border-bottom: 1px solid var(--line); box-shadow: 0 6px 14px -8px rgba(0,0,0,.8); }
.vdl-dlg-t { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vdl-dlg-t b { font-weight: 750; }
.vdl-dlg-s { font-size: 11px; color: var(--tx-3); }
.vdl-dlg-sec { margin: 12px 14px 6px; font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--tx-3); }
.vdl-dlg-cmp { position: static; max-height: 60vh; margin-top: 14px; }
.vdl-msg { display: flex; flex-direction: column; margin: 4px 14px; max-width: 86%; }
.vdl-msg.me { margin-left: auto; align-items: flex-end; }
.vdl-msg-b { padding: 7px 11px; border-radius: 14px; font-size: 12.5px; line-height: 1.4; white-space: pre-wrap; word-break: break-word; }
.vdl-msg.he .vdl-msg-b { background: rgba(255,255,255,.07); border-bottom-left-radius: 4px; }
.vdl-msg.me .vdl-msg-b { background: color-mix(in srgb, var(--acc) 28%, transparent); border-bottom-right-radius: 4px; }
.vdl-msg-m { margin-top: 3px; font-size: 10.5px; color: var(--tx-3); }
.vdl-idchip { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; padding: 1px 8px; border-radius: 999px; font: 700 10.5px/1.6 ui-monospace, monospace; color: #cfe3ff; background: rgba(58,160,255,.14); border: 1px solid rgba(58,160,255,.4); cursor: copy; }
.vdl-botcmd { margin-left: 4px; padding: 1px 7px; color: #ffd9a8; background: rgba(245,165,36,.14); border-color: rgba(245,165,36,.45); }
.vdl-botcmd:hover { background: rgba(245,165,36,.28) !important; }
.vdl-idchip:hover { background: rgba(58,160,255,.28); }
.vdl-spec-tag.tp { background: #8b5cf6; }
.vdl-jr-row.pl-hit { box-shadow: inset 3px 0 0 #2fbf71; background: color-mix(in srgb, #2fbf71 8%, transparent); }
.vdl-jr-sep { padding: 10px 14px 6px; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--tx-3); border-top: 1px solid var(--line); }
.vdl-spec-tag { display: inline-flex; align-items: center; margin-left: 6px; padding: 1px 7px; border-radius: 6px; font-size: 11px; font-weight: 600; color: #fff; background: #3aa0ff; }
.vdl-spec-tag *, .vdl-tag-ev * { color: inherit !important; }
.vdl-chip-viol { border-color: color-mix(in srgb, #e5484d 55%, transparent) !important; color: #ff8a8d !important; }
.vdl-chip-viol.on { background: #e5484d !important; color: #fff !important; }
.vdl-viol-tag { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; padding: 1px 7px; border-radius: 6px; font-size: 11px; font-weight: 600; color: #fff; background: #e5484d; }
.vdl-jr-row mark { background: color-mix(in srgb, var(--acc) 45%, transparent); color: #fff; border-radius: 3px; padding: 0 1px; }
@media (max-width: 700px) { .vdl-af-row { flex-direction: column; } .vdl-af-per button { flex: 1 0 30%; } }
.vdl-row.tr-big { box-shadow: inset 3px 0 0 #e5484d; }
.vdl-catlist .vdl-mrow { gap: 10px; }
.vdl-per-add { flex-wrap: wrap; gap: 8px; }
.vdl-per-add .nm { flex: none; }
.vdl-per-add .inp { height: 32px; }
.vdl-cmp-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.vdl-cmp-side .seg { flex-wrap: wrap; }
@media (max-width: 700px) { .vdl-cmp-form { grid-template-columns: 1fr; } }
.vdl-bar.vdl-tog:hover { background: rgba(255,255,255,.04); }
.vdl-bar.off { opacity: .45; }
.vdl-bar.off .nm, .vdl-bar.off .n { text-decoration: line-through; }
.vdl-row.is-banned { opacity: .55; }
.vdl-row.is-banned:hover { opacity: 1; }
.vdl-bar .tr { height: 8px; border-radius: 99px; background: rgba(255,255,255,.06); overflow: hidden; }
.vdl-bar .tr b { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--acc), color-mix(in srgb, var(--acc) 50%, var(--acc2))); }
.vdl-bar .n { text-align: right; font-weight: 700; color: var(--tx); }
.vdl-money { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }
.vdl-money .k { padding: 9px 11px; border-radius: 11px; border: 1px solid var(--line); background: rgba(255,255,255,.03); }
.vdl-money .k small { display: block; font-size: 10.5px; color: var(--tx-3); }
.vdl-money .k b { display: block; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vdl-money .k b + small { margin-top: 2px; }
.vdl-pos { color: #3ecf8e; } .vdl-neg { color: #ff6b6b; }
.vdl-tabs { display: flex; width: 100%; margin: 4px 0 2px; }
.vdl-presets .btn.on { background: color-mix(in srgb, var(--acc) 30%, transparent); border-color: color-mix(in srgb, var(--acc) 50%, transparent); color: #fff; }
.vdl-filter { width: 100%; margin-bottom: 8px; }
.btn[hidden], .vdl-ftools [hidden], .sec[hidden] { display: none !important; }
/* фильтры античита: чипы-переключатели */
.vdl-fbar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 4px 0 8px; }
.vdl-fbar .lbl { font-size: 11px; color: var(--tx-3, #8b8f9a); margin-right: 2px; }
.vdl-fchip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); color: inherit; font: inherit; font-size: 12px; cursor: pointer; transition: background .15s, border-color .15s; }
.vdl-fchip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vdl-fchip b { font-size: 11px; opacity: .7; }
.vdl-fchip:hover { border-color: color-mix(in srgb, var(--acc) 60%, transparent); }
.vdl-fchip.on { background: color-mix(in srgb, var(--acc) 22%, transparent); border-color: var(--acc); }
.vdl-ftools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
.vdl-ftools .inp { flex: 1; min-width: 160px; height: 32px; }
.vdl-ftools select.inp { flex: none; min-width: 0; width: auto; color: #e8eaee; color-scheme: dark; padding: 0 10px; cursor: pointer; }
.vdl-ftools select.inp option { background: #14161c; color: #e8eaee; }
.vdl-bar.pick { cursor: pointer; }
.vdl-pager { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0 0 10px; }
.vdl-pager .btn { height: 28px; min-width: 32px; padding: 0 9px; font-size: 12.5px; justify-content: center; }
.vdl-pager .btn[disabled] { opacity: .35; pointer-events: none; }
.vdl-pager .muted { font-size: 12px; }
/* выпадающий список с галочками */
.vdl-dd { position: relative; }
.vdl-dd > .btn { height: 32px; max-width: 280px; justify-content: space-between; gap: 8px; }
.vdl-dd > .btn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vdl-dd-pop { position: absolute; z-index: 5; top: calc(100% + 6px); left: 0; width: min(420px, 86vw); max-height: 340px; display: flex; flex-direction: column; background: #16181f; border: 1px solid rgba(255,255,255,.12); border-radius: 12px; box-shadow: 0 18px 40px -12px rgba(0,0,0,.7); padding: 8px; transform-origin: 0 0; animation: vdlPopIn .16s cubic-bezier(.2,.8,.2,1) backwards; }
@keyframes vdlPopIn { from { opacity: 0; transform: translateY(-4px) scale(.98); } to { opacity: 1; transform: none; } }
.vdl-dd-pop[hidden] { display: none; }
.vdl-dd-pop .inp { flex: none; height: 32px; margin-bottom: 6px; }
.vdl-dd-it[hidden] { display: none; }
.vdl-dd-list { overflow: auto; }
.vdl-dd-it { display: flex; align-items: center; gap: 8px; padding: 6px 6px; border-radius: 8px; cursor: pointer; font-size: 12.5px; }
.vdl-dd-it:hover { background: rgba(255,255,255,.06); }
.vdl-dd-it span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vdl-dd-it b { font-size: 11px; opacity: .65; }
.vdl-dd-foot { display: flex; justify-content: space-between; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,.08); margin-top: 6px; }
.vdl-dd-foot .btn { height: 26px; font-size: 12px; }
.vdl-bar.pick.on .nm { color: var(--acc); font-weight: 700; }
.vdl-desc { white-space: normal; overflow-wrap: anywhere; line-height: 1.45; }
.vdl-desc mark { background: color-mix(in srgb, #f5a524 40%, transparent); color: #fff; border-radius: 3px; padding: 0 2px; }
.vdl-nick { cursor: copy; }
.vdl-botrow.is-bot { box-shadow: inset 3px 0 0 #e5484d; padding-left: 10px; }
.vdl-more-btn { margin-top: 3px; padding: 0; font-size: 11.5px; color: var(--acc2); background: none; cursor: pointer; }
.vdl-more-btn:hover { text-decoration: underline; }
.modal .pane { zoom: var(--vdl-z, 1); }
.vdl-cp { margin-left: 8px; width: 24px; height: 22px; display: inline-grid; place-items: center; vertical-align: middle; border-radius: 6px; color: var(--tx-2, #9aa0ab); background: rgba(255,255,255,.04); border: 1px solid var(--line, rgba(255,255,255,.1)); cursor: pointer; }
.vdl-cp:hover { color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); }
.vdl-ctx { margin: 2px 0; }
.vdl-ctx .c, .vdl-chat .c { font-size: 12px; line-height: 1.45; color: var(--tx-2, #9aa0ab); opacity: .8; }
.vdl-ctx .c span, .vdl-chat .c span { margin-right: 6px; font-variant-numeric: tabular-nums; opacity: .7; }
.vdl-chat { margin: 6px 0 2px; padding: 6px 8px; border-radius: 8px; background: rgba(255,255,255,.03); border: 1px solid var(--line, rgba(255,255,255,.08)); }
.vdl-chat .c b { color: #6cb6ff; font-weight: 600; }
.vdl-chat .c.me { opacity: 1; color: #fff; background: color-mix(in srgb, var(--c, #e5484d) 14%, transparent); border-radius: 5px; padding: 0 4px; }
.vdl-ctx-btn { margin-left: auto; padding: 0 8px; height: 20px; font-size: 11px; border-radius: 6px; color: var(--acc2); background: rgba(255,255,255,.04); border: 1px solid var(--line, rgba(255,255,255,.1)); cursor: pointer; }
.vdl-ctx-btn:hover { background: color-mix(in srgb, var(--acc) 15%, transparent); }
.vdl-bar .nm.guess { display: flex; align-items: center; gap: 4px; font-style: italic; color: var(--tx-3); }
.vdl-bar .nm .t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vdl-ren { flex: none; }
.vdl-ren { margin-left: 4px; padding: 0 5px; border-radius: 6px; font-size: 11px; color: var(--tx-2); background: rgba(255,255,255,.07); cursor: pointer; }
.vdl-ren:hover { background: var(--acc); color: #fff; }
.vdl-catex { display: flex; align-items: center; gap: 8px; margin: -2px 2px 8px; padding-left: 2px; font-size: 11.5px; color: var(--tx-3); }
.vdl-bar .nm.unk { cursor: pointer; color: var(--tx-2); border-bottom: 1px dashed rgba(255,255,255,.18); }
.vdl-bar .nm.unk:hover { color: var(--tx); }
.vdl-catex .ex { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vdl-catex .btn { height: 26px; padding: 0 9px; font-size: 11.5px; }
.vdl-date { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--tx-3); }
.vdl-date .inp { flex: none; width: 150px; color-scheme: dark; }
.vdl-presets { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: -4px 0 6px; }
.vdl-presets .btn { height: 28px; padding: 0 10px; font-size: 12px; }
.vdl-chk { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--tx-2); cursor: pointer; }
.vdl-chk input { width: 15px; height: 15px; }
.scrim[hidden] { display: none !important; }
/* галочки — в цвет темы, а не белые квадраты браузера */
input[type="checkbox"] { appearance: none; -webkit-appearance: none; flex: none; margin: 0; width: 18px; height: 18px; border-radius: 6px; border: 1.5px solid rgba(255,255,255,.22); background: rgba(0,0,0,.28); display: inline-grid; place-content: center; cursor: pointer; transition: background .15s, border-color .15s, box-shadow .15s, transform .1s; }
input[type="checkbox"]:hover { border-color: color-mix(in srgb, var(--acc) 70%, transparent); }
input[type="checkbox"]:focus-visible { outline: none; box-shadow: 0 0 0 3px color-mix(in srgb, var(--acc) 30%, transparent); }
input[type="checkbox"]:checked { background: var(--acc); border-color: var(--acc); }
input[type="checkbox"]:active { transform: scale(.9); }
input[type="checkbox"]:disabled { opacity: .4; cursor: default; }
.vdl-chk:hover input[type="checkbox"]:not(:checked):not(:disabled) { border-color: color-mix(in srgb, var(--acc) 70%, transparent); }
input[type="checkbox"]::after { content: ""; width: 5px; height: 9px; border: solid var(--acc-ink, #fff); border-width: 0 2px 2px 0; transform: rotate(45deg) scale(0); margin-top: -2px; transition: transform .12s; }
input[type="checkbox"]:checked::after { transform: rotate(45deg) scale(1); }
.vdl-presets .vdl-chk { margin-left: auto; }
.vdl-tabs button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; font-size: 12.5px; }
.vdl-bar .tr b.vdl-pos { background: linear-gradient(90deg, #2fbf71, #3ecf8e); }
.vdl-bar .tr b.vdl-neg { background: linear-gradient(90deg, #e5484d, #ff6b6b); }
.vdl-bar .n.vdl-pos, .vdl-bar .n.vdl-neg { white-space: nowrap; }
@media (max-width: 700px) { .vdl-sum, .vdl-money { grid-template-columns: repeat(2, 1fr); } .vdl-bar { grid-template-columns: 1fr 1fr 44px; } }
.vdl-btns .btn { height: 28px; font-size: 12px; padding: 0 10px; }
@media (max-width: 760px) { .vdl-sum { grid-template-columns: repeat(2, 1fr); } .vdl-row { grid-template-columns: 1fr; } .vdl-btns { justify-content: flex-start; } }
/* правки визуала: пустая строка хода поиска не держит дыру над итогами */
/* итоги: пятая карточка (ID игрока) не уходит одна на новую строку */
.vdl-sum { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
/* суммы денег — главные числа вкладки «Доходы» */
.vdl-money .k b { font-size: 17px; font-weight: 750; }
/* подсвеченные строки передач не слипаются в один блок */
.vdl-row.tr-give, .vdl-row.m-give { margin: 3px 0; }
/* заголовок «Подозрительное в сообщениях» — как остальные заголовки разделов */
.vdl-sus-h h4 { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--tx-3); }
/* журнал админа: текст записи главнее времени — светлее и крупнее */
.vdl-jr-row .vdl-desc { font-size: 12.5px; color: var(--tx-2); }
/* предупреждение «не найден номер категории» */
.vdl-warn { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; border-color: color-mix(in srgb, #f5a524 45%, transparent); background: color-mix(in srgb, #f5a524 7%, transparent); }
.vdl-warn > svg { flex: none; color: #f5a524; }
.vdl-warn > span { flex: 1 1 260px; }
.vdl-warn .btn { height: 28px; font-size: 12px; padding: 0 11px; }
/* узкий экран: переключатели и вкладки переносятся, а не уезжают за край */
@media (max-width: 700px) {
  .pane .seg { flex-wrap: wrap; max-width: 100%; }
  .vdl-tabs { flex-wrap: wrap; }
  .vdl-tabs button { flex: 1 0 auto; padding: 0 10px; }
  .vdl-af-nick { flex: none; }
  .vdl-sum .k:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .pane .btns { flex-wrap: wrap; row-gap: 8px; }
}
/* второй проход визуала */
/* крупная сумма в трейде/передаче — заметный сплошной красный тег */
.vdl-tag.big { background: #e5484d; color: #fff; border-color: #e5484d; font-weight: 800; }
.vdl-row.tr-big { background: color-mix(in srgb, #e5484d 7%, transparent); border-radius: 8px; padding-left: 10px; margin: 3px 0; }
/* причина античита в «За что» — до двух строк, полный текст в подсказке */
.vdl-bar.pick .nm { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.3; }
/* пояснения и подписи разделов вне строк — приглушённые, как подписи в строках */
:where(.pane) .sub { font-size: 12px; color: var(--tx-3); }
/* заголовок карточки вне строк (IP в окне IP) — жирный, как в строках */
:where(.pane) .card > .ttl { font-weight: 700; font-size: 14px; color: var(--tx); }
/* строка IP/устройства со скрытым «Кто ещё» — без лишней линии внизу карточки */
.card > div:last-child > .vdl-row:has(+ .vdl-more[hidden]) { border-bottom: 0; }
/* подсвеченные передачи — текст не прижат к цветной полосе */
.vdl-row.tr-give, .vdl-row.m-give, .vdl-row.ac-aim, .vdl-row.ac-move, .vdl-row.ac-low { padding-left: 10px; }
/* боты: ники всех строк на одной линии, а не только у подсвеченных */
.vdl-botrow { padding-left: 10px; }
/* фокус с клавиатуры виден на кнопках, вкладках и чипах */
.btn:focus-visible, .seg button:focus-visible, .vdl-chip:focus-visible, .vdl-fchip:focus-visible, .icon-btn:focus-visible, .vdl-dd-it:focus-within { outline: 2px solid color-mix(in srgb, var(--acc) 70%, transparent); outline-offset: 1px; }
/* ховер у невыбранных переключателей */
.seg button:not(.on):hover { background: rgba(255,255,255,.05); color: var(--tx); }
/* выпадающий список сортировки в фокусе — как поле ввода */
select.inp:focus { border-color: var(--acc); }
/* телефон: «Разработчику» в шапке — одной иконкой (подпись в подсказке), подзаголовок не рвётся на 4 строки */
@media (max-width: 520px) { .m-head .btn[data-a="mail"], .m-head .btn[data-a="cfg"] { font-size: 0; gap: 0; width: 34px; padding: 0; justify-content: center; } }
/* палец: кнопки периода, вкладки и мелкие кнопки — не меньше 36 px */
@media (pointer: coarse) { .seg > button { min-height: 36px; } .vdl-an .icon-btn, .m-head .icon-btn { min-width: 36px; min-height: 36px; } }
/* телефон: в полосах названию больше места, чем полоске (не режется «Смотрел список а…») */
@media (max-width: 700px) { .vdl-bar { grid-template-columns: minmax(0, 3fr) 2fr minmax(36px, auto); } }
/* ---- аналитика: спокойный единый вид ---- */
.vdl-an { font-variant-numeric: tabular-nums; }
.vdl-an .vdl-sum { display: flex; flex-wrap: wrap; gap: 4px 0; padding: 2px 0; border: 0; background: none; }
.vdl-an .vdl-sum .k { flex: 1 1 110px; border: 0; background: none; border-radius: 10px; padding: 4px 14px 4px 2px; }
.vdl-an .vdl-sum .k small { letter-spacing: .06em; font-size: 10px; }
.vdl-an .vdl-sum .k b { display: block; margin-top: 2px; font-size: 19px; font-weight: 750; color: var(--tx); }
.vdl-an .vdl-sum .k b.vdl-copyid { font-size: 15px !important; color: var(--acc); cursor: copy; }
.vdl-an .vdl-tabs { position: sticky; top: -16px; z-index: 3; margin: 12px -16px 4px; width: calc(100% + 32px); padding: 6px 16px; border: 0; border-radius: 0; background: rgb(16,17,23); border-bottom: 1px solid var(--line); gap: 2px; }
.vdl-an .vdl-tabs button { position: relative; border-radius: 9px; color: var(--tx-3); background: none !important; transition: color .15s, background-color .15s; }
.vdl-an .vdl-tabs button:hover { color: var(--tx); background: rgba(255,255,255,.04) !important; }
.vdl-an .vdl-tabs button.on { color: var(--tx); background: rgba(255,255,255,.06) !important; box-shadow: none; }
.vdl-an .vdl-tabs button::after { content: ''; position: absolute; left: 22%; right: 22%; bottom: -3px; height: 2px; border-radius: 2px; background: var(--acc); transform: scaleX(0); opacity: 0; transition: transform .22s cubic-bezier(.2,.8,.2,1), opacity .15s; }
.vdl-an .vdl-tabs button.on::after { transform: scaleX(1); opacity: 1; }
.vdl-an .sec h4 { display: flex; align-items: center; gap: 8px; margin: 18px 2px 8px; font-size: 11px; letter-spacing: .08em; color: var(--tx-2); }
.vdl-an .sec h4::before { content: ''; width: 6px; height: 6px; border-radius: 2px; background: var(--acc); opacity: .85; flex: none; }
.vdl-an .sec h4::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--line), transparent); }
.vdl-an .card { border-radius: 14px; background: rgba(255,255,255,.022); padding: 6px 14px; }
.vdl-an .vdl-row { border-bottom-color: rgba(255,255,255,.05); border-radius: 8px; transition: background-color .12s; }
.vdl-an .vdl-row:hover { background-color: rgba(255,255,255,.025); }
.vdl-an .vdl-tag { font-weight: 650; border-color: transparent; }
.vdl-an .vdl-bar { padding: 5px 2px; }
.vdl-an .vdl-bar { grid-template-columns: minmax(130px, 230px) 1fr 52px; }
.vdl-an .vdl-bar .tr { height: 6px; }
.vdl-an .vdl-bar .nm.unk { justify-self: start; max-width: 100%; border-bottom: 0; text-decoration: underline dashed rgba(255,255,255,.25); text-underline-offset: 3px; }
.vdl-an .vdl-talk { cursor: pointer; font-size: 12px; padding: 4px 10px; }
.vdl-an .vdl-talk::after { content: ' · разобрать'; font-weight: 500; opacity: .7; }
.vdl-an .vdl-talk:hover { filter: brightness(1.2); }
.vdl-an .vdl-sh { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 14px 2px 6px; font-size: 11.5px; font-weight: 650; color: var(--tx-2); }
.vdl-an .vdl-sh .n { font-weight: 600; color: var(--tx-3); }
.vdl-an .vdl-sh .sp { flex: 1; }
.vdl-an .vdl-skel { display: grid; gap: 8px; padding: 10px 0; }
.vdl-an .vdl-skel i { height: 12px; border-radius: 6px; background: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 200% 100%; animation: vdlSk 1.2s linear infinite; }
.vdl-an .vdl-skel i:nth-child(2) { width: 82%; } .vdl-an .vdl-skel i:nth-child(3) { width: 64%; }
@keyframes vdlSk { from { background-position: 200% 0; } to { background-position: -200% 0; } }
/* доходы */
.vdl-an .vdl-money { gap: 0; padding: 4px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,.02); }
.vdl-an .vdl-money .k { border: 0; background: none; position: relative; }
.vdl-an .vdl-m2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 22px; }
.vdl-an .vdl-m2 .vdl-bar { grid-template-columns: minmax(90px, 1fr) minmax(50px, 1.2fr) auto; }
.vdl-an .vdl-fold { margin: 6px 0; border-radius: 10px; border: 1px solid var(--line); background: rgba(255,255,255,.015); }
.vdl-an .vdl-fold > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 9px 12px; font-size: 12px; font-weight: 650; color: var(--tx-2); }
.vdl-an .vdl-fold > summary::-webkit-details-marker { display: none; }
.vdl-an .vdl-fold > summary::before { content: '›'; font-size: 15px; line-height: 1; color: var(--tx-3); transition: transform .15s; }
.vdl-an .vdl-fold[open] > summary::before { transform: rotate(90deg); }
.vdl-an .vdl-fold > summary .sp { flex: 1; }
.vdl-an .vdl-fold > div { padding: 0 12px 6px; }
.vdl-an .vdl-op { display: grid; grid-template-columns: minmax(84px, max-content) 1fr auto; gap: 14px; align-items: center; padding: 7px 4px; border-bottom: 1px solid rgba(255,255,255,.05); border-radius: 6px; }
.vdl-an .vdl-op:hover { background: rgba(255,255,255,.025); }
.vdl-an .vdl-op:last-of-type { border-bottom: 0; }
.vdl-an .vdl-op .amt { text-align: left; font-weight: 750; font-size: 14px; white-space: nowrap; }
.vdl-an .vdl-op .d { min-width: 0; font-size: 13px; color: var(--tx-2); overflow-wrap: anywhere; }
.vdl-an .vdl-op .d small { display: block; font-size: 11.5px; color: var(--tx-3); }
.vdl-an .vdl-op .tg { display: flex; gap: 4px; justify-content: flex-end; }
.vdl-an .vdl-op.xf { box-shadow: inset 2px 0 0 #f5a524; }
.vdl-an .seg button { height: 26px; }
/* трейды */
.vdl-an .vdl-trd { grid-template-columns: 1fr auto; align-items: start; padding: 10px 6px; }
.vdl-an .vdl-trd .ttl { gap: 6px; font-weight: 650; }
.vdl-an .vdl-trd .ttl .trn { font-weight: 750; }
.vdl-an .vdl-trd .ttl .with { font-weight: 500; color: var(--tx-3); }
.vdl-an .vdl-trd .ttl .with b { color: var(--acc2, #3aa0ff); font-weight: 650; }
.vdl-an .vdl-st { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; color: var(--tx-3); }
.vdl-an .vdl-st::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.vdl-an .vdl-st.ok { color: #3ecf8e; }
.vdl-an .vdl-dur { font-size: 11px; color: var(--tx-3); font-weight: 500; }
.vdl-an .vdl-trd [data-l="tb"] { margin-top: 5px; padding-left: 10px; border-left: 1px solid rgba(255,255,255,.07); }
.vdl-an .vdl-trd .vdl-tline { font-size: 11.5px; color: var(--tx-3); margin-top: 2px; }
.vdl-an .vdl-trd .vdl-tline b { color: var(--tx-2); }
.vdl-an .vdl-trd .vdl-tline.give { color: #f5b647; }
.vdl-an .vdl-trr { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; text-align: right; }
.vdl-an .vdl-trr .sum { font-weight: 750; font-size: 13px; white-space: nowrap; }
.vdl-an .vdl-trr .sum.big { color: #ff6b70; }
.vdl-an .vdl-trr small { font-size: 11px; color: var(--tx-3); white-space: nowrap; }
.vdl-an .vdl-trr .ln { display: flex; align-items: center; gap: 8px; }
.vdl-an .vdl-trr .btn { height: 28px; padding: 0 12px; font-size: 12.5px; }
.vdl-an .vdl-row.tr-big, .vdl-an .vdl-row.tr-give { margin: 0; background: none; border-radius: 8px; }
.vdl-an .vdl-row.tr-big { box-shadow: inset 2px 0 0 #e5484d; }
.vdl-an .vdl-row.tr-give:not(.tr-big) { box-shadow: inset 2px 0 0 color-mix(in srgb, #f5a524 70%, transparent); }
.vdl-an .vdl-xnote { display: flex; align-items: center; gap: 8px; margin: 8px 0 4px; padding: 8px 12px; border-radius: 10px; font-size: 12px; color: #f5c26b; background: color-mix(in srgb, #f5a524 9%, transparent); border: 1px solid color-mix(in srgb, #f5a524 25%, transparent); }
@media (max-width: 700px) {
  .vdl-an .vdl-m2 { grid-template-columns: 1fr; }
  .vdl-an .vdl-op { grid-template-columns: 88px 1fr; }
  .vdl-an .vdl-op .tg { grid-column: 2; justify-content: flex-start; }
  .vdl-an .vdl-sum .k { flex-basis: 30%; padding: 6px 10px; }
}

/* когда играет */
.vdl-an .vdl-hours { height: 96px; gap: 4px; padding: 22px 2px 4px; position: relative; }
.vdl-an .vdl-hours i { position: relative; border-radius: 4px 4px 2px 2px; background: linear-gradient(180deg, color-mix(in srgb, var(--acc) 85%, #fff 0%), color-mix(in srgb, var(--acc) 35%, transparent)); transition: filter .15s; }
.vdl-an .vdl-jr-row { padding-left: 10px; padding-right: 8px; }
.vdl-an .vdl-hours i.z { background: rgba(255,255,255,.06); box-shadow: none; }
.vdl-an .vdl-hours i { cursor: pointer; outline: none; }
.vdl-an .vdl-hours i:hover, .vdl-an .vdl-hours i:focus { filter: brightness(1.35); }
.vdl-an .vdl-hours i em { opacity: 0; transition: opacity .12s; }
.vdl-an .vdl-hours i.pk em, .vdl-an .vdl-hours i:hover em, .vdl-an .vdl-hours i:focus em { opacity: 1; }
.vdl-an .vdl-hours:has(i:hover, i:focus) i.pk:not(:hover):not(:focus) em { opacity: 0; }
.vdl-an .vdl-hours i.pk { box-shadow: 0 0 14px -2px color-mix(in srgb, var(--acc) 70%, transparent); }
.vdl-an .vdl-hours i em { display: block; position: absolute; left: 50%; bottom: 100%; transform: translate(-50%, -3px); font: 700 10.5px/1 Inter, system-ui, sans-serif; font-style: normal; color: var(--tx); }
.vdl-an .vdl-hstat { display: flex; flex-wrap: wrap; gap: 6px 26px; padding: 8px 2px 10px; }
.vdl-an .vdl-hstat small { display: block; font-size: 10.5px; color: var(--tx-3); }
.vdl-an .vdl-hstat b { font-size: 14px; }
.vdl-an .vdl-hm:not(.vdl-cal-w) { display: block; margin-top: 2px; padding-top: 4px; border-top: 1px solid rgba(255,255,255,.05); }
.vdl-an .vdl-hmap { display: grid; grid-template-columns: 22px repeat(24, minmax(0, 1fr)) 26px; gap: 3px 2px; padding: 0 2px 10px; align-items: center; }
.vdl-an .vdl-hmap .wd, .vdl-an .vdl-hmap .sm { font-size: 10.5px; color: var(--tx-3); transition: color .12s; }
.vdl-an .vdl-hmap .sm { text-align: right; font-weight: 600; color: var(--tx-2); }
.vdl-an .vdl-hmap .sm.z { color: var(--tx-3); opacity: .5; }
.vdl-an .vdl-hmap i { height: 15px; border-radius: 4px; background: color-mix(in srgb, var(--acc) calc(var(--a, 0) * 100%), rgba(255,255,255,.045)); transition: transform .12s cubic-bezier(.2,.8,.2,1), opacity .15s, box-shadow .12s; }
.vdl-an .vdl-hmap i.l0 { background: rgba(255,255,255,.045); }
.vdl-an .vdl-hmap .hl { font-size: 10px; color: var(--tx-3); transition: color .12s; }
/* наведение: подсвечены строка и столбец, остальное приглушено */
.vdl-an .vdl-hmap.tipping i { opacity: .45; }
.vdl-an .vdl-hmap.tipping[data-r="0"] [data-r="0"], .vdl-an .vdl-hmap.tipping[data-r="1"] [data-r="1"], .vdl-an .vdl-hmap.tipping[data-r="2"] [data-r="2"], .vdl-an .vdl-hmap.tipping[data-r="3"] [data-r="3"], .vdl-an .vdl-hmap.tipping[data-r="4"] [data-r="4"], .vdl-an .vdl-hmap.tipping[data-r="5"] [data-r="5"], .vdl-an .vdl-hmap.tipping[data-r="6"] [data-r="6"] { opacity: 1; color: var(--tx); }
.vdl-an .vdl-hmap i.tip-on { opacity: 1; transform: scale(1.25); box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--acc) 80%, #fff); position: relative; z-index: 1; }
@media (max-width: 430px) { .vdl-an .vdl-hmap { grid-template-columns: 18px repeat(24, minmax(0, 1fr)) 22px; gap: 3px 1.5px; } .vdl-an .vdl-hmap i { height: 13px; border-radius: 3px; } }
.vdl-an [data-l="hrs"] > .sub { display: none; }

/* трейд: статус и пометки одной группой */
.vdl-stg { display: inline-flex; align-items: center; gap: 6px; flex-wrap: nowrap; white-space: nowrap; }
/* мелкие анимации нового вида */
@keyframes vdlRise { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes vdlGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.vdl-an .vdl-sum .k { animation: vdlRise .35s ease-out both; }
.vdl-an .vdl-sum .k:nth-child(2) { animation-delay: .04s; } .vdl-an .vdl-sum .k:nth-child(3) { animation-delay: .08s; } .vdl-an .vdl-sum .k:nth-child(4) { animation-delay: .12s; } .vdl-an .vdl-sum .k:nth-child(5) { animation-delay: .16s; }
.vdl-an .card > .vdl-row, .vdl-an .card > .vdl-bar, .vdl-an .card > .vdl-op, .vdl-an .vdl-sus-r { animation: vdlRise .28s ease-out both; }
.vdl-an .card > :nth-child(2) { animation-delay: .03s; } .vdl-an .card > :nth-child(3) { animation-delay: .06s; } .vdl-an .card > :nth-child(4) { animation-delay: .09s; } .vdl-an .card > :nth-child(5) { animation-delay: .12s; } .vdl-an .card > :nth-child(6) { animation-delay: .15s; } .vdl-an .card > :nth-child(n+7) { animation-delay: .18s; }
.vdl-an .vdl-bar .tr b { transform-origin: left; animation: vdlGrow .6s cubic-bezier(.2,.7,.2,1) both; }
.vdl-an .card > :nth-child(n+13), .vdl-an .card > :nth-child(n+13) .tr b { animation: none; }
.vdl-an .vdl-hours i { transform-origin: bottom; animation: vdlGrowY .5s cubic-bezier(.2,.7,.2,1) both; }
@keyframes vdlGrowY { from { transform: scaleY(0); } to { transform: scaleY(1); } }
.vdl-an .vdl-hours i:nth-child(3n+2) { animation-delay: .02s; }
.vdl-an .vdl-hours i:nth-child(3n+3) { animation-delay: .04s; }
.vdl-an .btn, .vdl-an .seg button, .vdl-an .vdl-chip { transition: transform .1s, background-color .15s, color .15s; }
.vdl-an .btn:active, .vdl-an .seg button:active, .vdl-an .vdl-chip:active { transform: scale(.96); }
.vdl-an .vdl-hours i.tip-on { filter: brightness(1.35); }
.vdl-an .vdl-hours:has(i.tip-on) i.pk:not(.tip-on) em { opacity: 0; }
.vdl-an .vdl-hours i.tip-on em { opacity: 1; }
/* плавность: вкладка появляется мягко, прокрутка не «утягивает» страницу под окном */
@keyframes vdlTab { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.vdl-an :is([data-tab], [data-at]):not([hidden]) { animation: vdlTab .22s cubic-bezier(.2,.8,.2,1) both; }
.modal .pane { overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
@media (pointer: coarse) {
  /* размытие под закреплёнными вкладками на телефоне дёргает прокрутку */
  .vdl-an .vdl-tabs { backdrop-filter: none; -webkit-backdrop-filter: none; background: rgb(17,18,24); }
  .vdl-an .card > .vdl-row, .vdl-an .card > .vdl-bar, .vdl-an .card > .vdl-op { animation-duration: .2s; }
}
@media (prefers-reduced-motion: reduce) { .vdl-an * { animation: none !important; transition: none !important; } }
/* периоды на телефоне: ряды заполняются ровно, без одинокой кнопки сбоку */
@media (max-width: 700px) {
  .seg[data-g="rng"], .seg[data-g="days"] { flex-wrap: wrap; }
  .seg[data-g="rng"] button, .seg[data-g="days"] button { flex: 1 1 auto; }
}
/* iOS: не увеличивать текст после скриншота / поворота */
.v-root, .v-root * { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
/* сводка — ровная сетка ячеек */
.vdl-an .vdl-sum { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 6px; }
.vdl-an .vdl-sum .k { padding: 8px 12px; border-radius: 10px; background: rgba(255,255,255,.028); }
/* вкладки в одну строку */
.vdl-an .vdl-tabs { display: flex; max-width: none; flex-wrap: wrap; justify-content: center; overflow: visible; width: auto; row-gap: 4px; }
.vdl-an .vdl-tabs button { flex: 0 1 auto; padding: 0 10px; }
@media (max-width: 700px) {
  /* телефон: 4 вкладки сверху, 3 снизу — без одинокой вкладки в третьей строке */
  .vdl-an .vdl-tabs:has(> button:nth-child(7):last-child) { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); column-gap: 2px; }
  .vdl-an .vdl-tabs:has(> button:nth-child(7):last-child) > button { grid-column: span 2; min-width: 0; }
  .vdl-an .vdl-tabs:has(> button:nth-child(7):last-child) > button:nth-child(5) { grid-column: 2 / span 2; }
  .vdl-an .vdl-tabs button { padding: 0 3px; gap: 4px; font-size: 11.5px; min-height: 36px; white-space: nowrap; }
  .vdl-an .vdl-tabs button svg { flex: none; }
}
@media (max-width: 430px) {
  .vdl-an .vdl-tabs:has(> button:nth-child(7):last-child) > button > svg { display: none; }
  .vdl-an .vdl-sum { grid-template-columns: repeat(2, 1fr); }
  .vdl-an .vdl-sum .k { padding: 7px 10px; }
  .vdl-an .vdl-sum .k small { font-size: 9.5px; }
  .vdl-an .vdl-sum .k b { font-size: 17px; }
  /* полосы: название и число сверху, полоса во всю ширину под ними */
  .vdl-an .vdl-bar, .vdl-an .vdl-m2 .vdl-bar { grid-template-columns: 1fr auto; row-gap: 4px; padding: 6px 2px; }
  .vdl-an .vdl-bar .nm { grid-column: 1; grid-row: 1; }
  .vdl-an .vdl-bar .n { grid-column: 2; grid-row: 1; }
  .vdl-an .vdl-bar .tr { grid-column: 1 / -1; grid-row: 2; }
  .vdl-an .vdl-tabs button { font-size: 12px; }
  /* трейд: строки обмена во всю ширину под шапкой */
  .vdl-an .vdl-trd > .main { display: contents; }
  .vdl-an .vdl-trd .ttl { grid-column: 1 / -1; grid-row: 1; min-width: 0; flex-wrap: wrap; }
  .vdl-an .vdl-trd .vdl-trr { grid-column: 1 / -1; grid-row: 2; display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 10px; margin-top: 4px; }
  .vdl-an .vdl-trd .vdl-trr .ln { margin-left: auto; }
  .vdl-an .vdl-trd [data-l="tb"] { grid-column: 1 / -1; grid-row: 3; }
}
/* плавность общих мелочей */
.vdl-chip, .vdl-fchip, .vdl-days > summary, .vdl-dd-it, .vdl-cp, .vdl-ctx-btn, .vdl-ren, .vdl-jr-x, .vdl-idchip, .vdl-mrow { transition: background-color .15s, border-color .15s, color .15s, transform .1s; }
.vdl-chip:active, .vdl-fchip:active, .vdl-days > summary:active { transform: scale(.98); }
.vdl-days > summary:focus-visible { outline: 2px solid color-mix(in srgb, var(--acc) 70%, transparent); outline-offset: 1px; }
.vdl-msg { animation: vdRise .2s ease-out backwards; }
.vdl-msg:nth-child(n+16) { animation: none; }
.vdl-card { animation: vdRise .22s cubic-bezier(.2,.8,.2,1) backwards; }
.vdl-fab { transition: transform .15s ease, filter .15s ease; }
.vdl-fab:active { transform: scale(.96); }
@keyframes vdRise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .vdl-msg, .vdl-card, .vdl-dd-pop, .vdl-tip, .vdl-cal i { animation: none !important; transition: none !important; } }

`;

// время записи → строка с часовым поясом. Время без пояса — в поясе сервера: какой он, видно по ответу
// (записи должны лечь внутрь запрошенного периода), пока не узнали — московское. Число — секунды или миллисекунды
const NAIVE_RE = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d(\.\d+)?)?$/;
function normTime(v) {
    if (typeof v === 'number') return new Date(v < 1e12 ? v * 1000 : v).toISOString();
    const t = String(v == null ? '' : v).trim();
    if (!t) return t;
    if (NAIVE_RE.test(t)) {
        const off = Api.naiveOff(), h = Math.floor(Math.abs(off) / 60), m = Math.abs(off) % 60;
        return t.replace(' ', 'T') + (off < 0 ? '-' : '+') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    }
    return t;
}
const Api = {
    // сдвиг времени без пояса в минутах от UTC (180 — Москва)
    _off: null,
    naiveOff() {
        if (this._off == null) {
            const v = parseInt(Store.get('naiveOff', ''), 10);
            this._off = Number.isFinite(v) ? v : 180;
        }
        return this._off;
    },
    // свой запрос с периодом (время с поясом) и ответ без пояса: какой сдвиг кладёт записи внутрь периода
    learnOff(q, rows) {
        const gs = q.get('time__gte') || '', ls = q.get('time__lte') || '';
        const tz = /(Z|[+-]\d\d:?\d\d)$/i;
        if (!(tz.test(gs) || tz.test(ls))) return;
        const g = tz.test(gs) ? Date.parse(gs) : NaN, l = tz.test(ls) ? Date.parse(ls) : NaN;
        const naive = rows.map(r => r && r.time).filter(t => typeof t === 'string' && NAIVE_RE.test(t.trim()));
        if (!naive.length) return;
        const cands = [180, 0, -new Date().getTimezoneOffset()];
        const fit = c => naive.filter(t => {
            const ms = Date.parse(t.trim().replace(' ', 'T') + 'Z') - c * 60e3;
            return (!Number.isFinite(g) || ms >= g - 1000) && (!Number.isFinite(l) || ms <= l + 1000);
        }).length;
        const sc = cands.map(fit), best = Math.max(...sc);
        // все варианты подходят одинаково — по этому ответу не понять
        if (sc.every(x => x === best)) return;
        const c = sc[0] === best ? 180 : cands[sc.indexOf(best)];
        if (c !== this._off) {
            this._off = c;
            Store.set('naiveOff', String(c));
        }
    },
    last: 0,
    mine: new Set(),
    // сайт принимает только order_by=time (по возрастанию): «-time» отвечает 400
    order: 'time',
    // записей за запрос: сайт понимает limit (проверено до 2000); не принял — дальше без него
    LIMIT: 2000,
    server() {
        const m = location.pathname.match(/\/gslogs\/(\d+)/);
        return m ? m[1] : Store.get('server', '');
    },
    // bg() → true: фоновый запрос (вкладка, которую сейчас не смотрят) — уступает очередь всем остальным
    page(params, offset, bg) {
        return this.run(() => this._page(params, offset), bg);
    },
    // очередь запросов к сайту по одному: сначала то, что нужно на открытой странице и по кнопкам, фоновые — потом
    _jobs: [],
    _fgAt: 0,
    run(fn, bg) {
        return new Promise((res, rej) => {
            this._jobs.push({ fn, bg, res, rej });
            this._pump();
        });
    },
    async _pump() {
        if (this._busy) return;
        this._busy = true;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        try {
            while (this._jobs.length) {
                // пауза между запросами — до выбора: обычная загрузка успевает поставить следующую страницу
                const wait = this.gap - (Date.now() - this.last);
                if (wait > 0) await sleep(wait);
                let i = this._jobs.findIndex(j => !(j.bg && j.bg()));
                if (i < 0) {
                    // остались только фоновые, а обычная загрузка только что шла — ждём, не попросит ли она ещё
                    if (Date.now() - this._fgAt < 700) {
                        await sleep(150);
                        continue;
                    }
                    i = 0;
                }
                const j = this._jobs.splice(i, 1)[0];
                const fg = !(j.bg && j.bg());
                try {
                    j.res(await j.fn());
                } catch (e) {
                    j.rej(e);
                }
                if (fg) this._fgAt = Date.now();
            }
        } finally {
            this._busy = false;
        }
    },
    // пауза между запросами — 1,3 с (при 1 с сайт часто отвечает 429); сайт отвечает 429 («слишком часто») — увеличиваем её, потом постепенно возвращаем
    BASE_GAP: 1300,
    gap: 1300,
    async _page(params, offset, retried, tries = 0, reordered) {
        const wait = this.gap - (Date.now() - this.last);
        if (wait > 0) await new Promise(r => setTimeout(r, wait));
        this.last = Date.now();
        // список значений (category_id__exact: ['39', '41']) — сайт понимает только повтор параметра, «39,41» он не применяет
        const q = new URLSearchParams();
        for (const [k, v] of Object.entries(params)) (Array.isArray(v) ? v : [v]).forEach(x => q.append(k, x));
        q.set('order_by', this.order);
        q.set('offset', String(offset));
        q.set('auto', 'false');
        if (this.LIMIT) q.set('limit', String(this.LIMIT));
        const url = new URL(`/gslogs/${this.server()}/api/list-game-logs/?${q}`, location.href).href;
        this.mine.add(url);
        // свои адреса нужны только чтобы не принять их за запросы сайта — старые выбрасываем
        if (this.mine.size > 2000) this.mine = new Set([...this.mine].slice(-500));
        // запрос не висит вечно: иначе встанет вся очередь
        const ctl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ctl && setTimeout(() => ctl.abort(), 30000);
        let r;
        try {
            r = await fetch(url, { credentials: 'include', signal: ctl ? ctl.signal : undefined });
        } catch (e) {
            clearTimeout(timer);
            throw new Error(e && e.name === 'AbortError' ? 'сайт логов долго не отвечает' : 'нет связи с сайтом логов');
        }
        // пауза считается от ответа: долгий ответ не съедает её
        this.last = Date.now();
        if (!r.ok) clearTimeout(timer);
        if (r.status === 403) {
            // у учётной записи нет доступа к этой категории — это не выход из логов: вызывающий пропускает категорию
            const body = await r.text().catch(() => '');
            if (/прав|категори|permission/i.test(body)) {
                const e = new Error('нет доступа к этой категории логов');
                e.noAccess = true;
                throw e;
            }
        }
        if (r.status === 401 || r.status === 403) throw new Error('сайт логов не пускает — войди заново');
        if (!r.ok) {
            // «слишком часто» — ждём дольше и повторяем, дальше запрашиваем реже
            if (r.status === 429 && tries < 5) {
                this.gap = Math.min(6000, Math.round(this.gap * 1.6));
                const ra = parseInt(r.headers.get('Retry-After') || '', 10);
                await new Promise(res => setTimeout(res, Number.isFinite(ra) && ra > 0 ? Math.min(ra, 30) * 1000 : 2500 * (tries + 1)));
                return this._page(params, offset, retried, tries + 1);
            }
            // сбой сайта — одна повторная попытка с той же сортировкой
            if ((r.status >= 500 || r.status === 400) && !retried) {
                await new Promise(res => setTimeout(res, 1500));
                return this._page(params, offset, true, tries);
            }
            // сайт не понял сортировку «сначала новые» — меняем только на первой странице, чтобы не смешать порядок посреди листания
            if (r.status === 400 && this.order === '-time' && !offset && !reordered) {
                this.order = 'time';
                try {
                    return await this._page(params, offset, retried, tries, true);
                } catch (e) {
                    this.order = '-time';
                    throw e;
                }
            }
            throw new Error(r.status === 429 ? 'сайт логов просит запрашивать реже — подожди минуту и повтори' : 'сайт логов ответил ' + r.status);
        }
        let d;
        try {
            d = await r.json();
        } catch (e) {
            if (e && e.name === 'AbortError') throw new Error('сайт логов долго не отвечает');
            // вместо данных пришла страница (вход истёк)
            throw new Error('сайт логов не пускает — войди заново');
        } finally {
            clearTimeout(timer);
        }
        if (!Array.isArray(d)) throw new Error('сайт логов ответил не списком');
        this.learnOff(q, d);
        d.forEach(r => r && ((r._t0 = r.time), (r.time = normTime(r.time))));
        if (this.gap > this.BASE_GAP) this.gap = Math.max(this.BASE_GAP, Math.round(this.gap * 0.95));
        return d;
    },
    // размер страницы сайта узнаём по ходу (страница, за которой есть ещё, — полная) и запоминаем
    size: 0,
    pageSize() {
        if (!this.size) this.size = Store.get('pageSize2', 0);
        return this.size;
    },
    // first — уже полученная первая страница (чтобы не качать её второй раз);
    // alive() — окно ещё открыто: иначе листание прекращается и не занимает очередь
    // from — с какой записи продолжить (out.next прошлого вызова): «Загрузить ещё» не качает уже загруженное заново
    // opt.bg — фоновая загрузка (см. page)
    // opt.strict — листать до пустой страницы: короткая страница посреди списка (сайт не всегда отдаёт limit целиком)
    // не обрывает подсчёт; для админ-действий, где важна каждая запись
    async all(params, maxPages, onPage, first, alive, from = 0, opt = {}) {
        if (opt.strict && !first && (from === 0 || (from && typeof from === 'object'))) return this.allStrict(params, maxPages, onPage, alive, from || null, opt);
        if (from && typeof from === 'object') from = from.n || 0;
        const out = [];
        out.capped = false;
        let off = from,
            prev = 0;
        for (let i = 0; i < maxPages; i++) {
            // остановили (окно закрыто или «Стоп») — дальше могут быть ещё записи
            if (alive && !alive()) {
                if (i > 0 || from) out.capped = true;
                break;
            }
            let d;
            try {
                d = i === 0 && first ? first : await this.page(params, off, opt.bg);
            } catch (e) {
                // нет доступа к категории — для вызывающего это «записей нет» с пометкой noAccess
                if (!e.noAccess) throw e;
                out.noAccess = true;
                break;
            }
            // за неполной (по запомненному размеру) страницей нашлось ещё — значит, страницы у сайта такого размера
            if (i > 0 && d.length && prev !== this.pageSize()) {
                this.size = prev;
                Store.set('pageSize2', prev);
            }
            out.push(...d);
            if (onPage) onPage(i + 1, out.length, d);
            if (!d.length) break;
            off += d.length;
            prev = d.length;
            const size = this.pageSize();
            if (size && d.length === size) this._sizeOk = true;
            // страница меньше запомненной: конец списка — или сайт уменьшил страницы (пока полной не видели, проверяем следующую)
            if (!opt.strict && size && d.length < size && (this._sizeOk || d.length < 20)) break;
            if (i === maxPages - 1 && (opt.strict || !size || d.length >= size)) out.capped = true;
        }
        out.next = off;
        return out;
    },
    // строгий подсчёт (админ-действия): листание по offset с нахлёстом. Следующая страница запрашивается на OV записей раньше
    // и стыкуется с концом предыдущей по самим записям. Сайт дописывает логи в базу с задержкой, пачками: вставка посреди периода
    // сдвигает страницы — без стыковки записи считаются дважды. Не зависит ни от порядка выдачи сайта, ни от часового пояса
    OV: 20,
    rowKey: r => r ? `${r._t0 != null ? r._t0 : r.time}|${r.category_id}|${r.player_name}|${r.player_id}|${r.transaction_desc}` : '',
    async allStrict(params, maxPages, onPage, alive, from, opt = {}) {
        const out = [];
        out.capped = false;
        let off = from ? from.n || 0 : 0;
        // ключи последних записей уже взятого (для «Загрузить ещё» — из прошлого вызова)
        let tail = from && Array.isArray(from.tail) ? from.tail.slice() : [];
        for (let i = 0; i < maxPages; i++) {
            if (alive && !alive()) {
                if (i > 0 || off) out.capped = true;
                break;
            }
            const ov = Math.min(this.OV, tail.length, off);
            const want = tail.slice(-ov);
            const last = want[want.length - 1];
            // где в странице кончается уже взятое: последняя взятая запись, перед которой по порядку стоят остальные записи хвоста
            // (между ними могут вклиниться дописанные позже — они раньше уже пройденного места и в счёт не идут, как и при одном проходе)
            const find = keys => {
                const fits = q => {
                    let p = q - 1;
                    for (let x = want.length - 2; x >= 0; x--) {
                        while (p >= 0 && keys[p] !== want[x]) p--;
                        if (p < 0) return false;
                        p--;
                    }
                    return true;
                };
                for (let q = ov - 1; q < keys.length; q++) if (keys[q] === last && fits(q)) return q;
                return -1;
            };
            const get = async at => {
                try {
                    return await this.page(params, at, opt.bg);
                } catch (e) {
                    if (!e.noAccess) throw e;
                    out.noAccess = true;
                    return null;
                }
            };
            let at = off - ov;
            let d = await get(at);
            if (!d) break;
            let start = ov;
            if (ov) {
                let j = find(d.map(this.rowKey));
                // дописали больше страницы — стык уехал дальше: ищем ещё до 5 страниц вперёд (с тем же нахлёстом)
                let d2 = d,
                    at2 = at;
                for (let t = 0; j < 0 && t < 5 && d2.length > ov; t++) {
                    at2 += d2.length - ov;
                    d2 = await get(at2);
                    if (!d2) break;
                    j = find(d2.map(this.rowKey));
                    if (j >= 0) (d = d2), (at = at2);
                }
                if (out.noAccess) break;
                // не нашли (записи удалили или сайт перемешал) — как обычный offset с первой страницы
                start = j < 0 ? ov : j + 1;
            }
            const rows = d.slice(start);
            out.push(...rows);
            if (onPage) onPage(i + 1, out.length, rows);
            off = at + d.length;
            tail = tail.concat(rows.map(this.rowKey)).slice(-this.OV);
            if (!rows.length) {
                // пустая страница (или в ней только уже взятое) — конец
                break;
            }
            if (i === maxPages - 1) out.capped = true;
        }
        out.next = { n: off, tail };
        return out;
    },
    range(days) {
        const end = new Date();
        return { time__gte: new Date(end - days * 864e5).toISOString(), time__lte: end.toISOString() };
    }
};

// период аналитики: число дней до «сейчас» или свои даты { a, b } (YYYY-MM-DD, сутки по МСК)
const Period = {
    range(p) {
        if (typeof p === 'number') return Api.range(p);
        const a = Date.parse(p.a + 'T00:00:00+03:00'),
            b = Math.min(Date.parse(p.b + 'T00:00:00+03:00') + 864e5 - 1, Date.now());
        return { time__gte: new Date(a).toISOString(), time__lte: new Date(b).toISOString() };
    },
    label(p) {
        if (typeof p === 'number') return p + ' дн.';
        const r = s => s.split('-').reverse().join('.');
        return p.a === p.b ? r(p.a) : `${r(p.a)} — ${r(p.b)}`;
    },
    same: (x, y) => JSON.stringify(x) === JSON.stringify(y)
};
const mskDate = t => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);

const Geo = {
    MOBILE: /mts|mobile ?telesystems|megafon|beeline|vimpelcom|tele2|t2 mobile|yota|mobile|lte|motiv|win mobile|volna/i,
    HOST: /hosting|host|cloud|vpn|proxy|data ?cent|server|ovh|hetzner|digitalocean|amazon|aws|google|microsoft|azure|selectel|timeweb|aeza|vdsina|m247|datacamp|choopa|vultr|linode|akamai|contabo|leaseweb|g-core|gcore|cloudflare|oracle|alibaba|ihor|firstbyte|beget|reg\.ru|netcup|scaleway/i,
    _wait: new Map(),
    get(ip) {
        const all = Store.get('geo', {});
        const hit = all[ip];
        // старые записи без координат — переспрашиваем (нужны для расстояния между IP)
        if (hit && Date.now() - hit.at < 7 * 864e5 && hit.lat != null) return Promise.resolve(hit);
        if (this._wait.has(ip)) return this._wait.get(ip);
        const p = new Promise(res => {
            if (typeof GMX !== 'function') return res(null);
            GMX({
                method: 'GET',
                url: `https://ipwho.is/${encodeURIComponent(ip)}?lang=ru`,
                timeout: 12000,
                onload: r => {
                    let j = null;
                    try {
                        j = JSON.parse(r.responseText);
                    } catch {
                        /* пусто */
                    }
                    if (!j || j.success === false) return res(null);
                    const c = j.connection || {};
                    const isp = c.isp || c.org || '';
                    const g = {
                        at: Date.now(),
                        flag: (j.flag && j.flag.emoji) || '',
                        country: j.country || '',
                        city: j.city || j.region || '',
                        isp,
                        asn: c.asn ? 'AS' + c.asn : '',
                        mobile: this.MOBILE.test(isp + ' ' + (c.org || '')),
                        host: this.HOST.test(isp + ' ' + (c.org || '') + ' ' + (c.domain || '')),
                        lat: Number.isFinite(+j.latitude) ? +j.latitude : null,
                        lon: Number.isFinite(+j.longitude) ? +j.longitude : null
                    };
                    const all2 = Store.get('geo', {});
                    all2[ip] = g;
                    const keys = Object.keys(all2).sort((a, b) => all2[b].at - all2[a].at);
                    keys.slice(400).forEach(k => delete all2[k]);
                    Store.set('geo', all2);
                    res(g);
                },
                onerror: () => res(null),
                ontimeout: () => res(null)
            });
        }).finally(() => this._wait.delete(ip));
        this._wait.set(ip, p);
        return p;
    },
    // расстояние между точками IP по прямой, км (null — координат нет)
    km(a, b) {
        if (!a || !b || a.lat == null || b.lat == null) return null;
        const r = x => (x * Math.PI) / 180;
        const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
        return Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))));
    },
    // «≈ 640 км» (по городу IP — точность в десятки км; VPN/хостинг — не настоящее место)
    kmText(km, a, b) {
        if (km == null) return '';
        const vpn = (a && a.host) || (b && b.host);
        return `${km < 30 ? 'тот же город (≈' + km + ' км)' : '≈ ' + String(km).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' км'}${vpn ? ' · есть VPN/хостинг' : ''}`;
    },
    html(g) {
        if (!g) return '';
        const tags = [];
        if (g.host) tags.push('<span class="vdl-tag" style="--c:#e5484d">хостинг / VPN?</span>');
        else if (g.mobile) tags.push('<span class="vdl-tag" style="--c:#3aa0ff">мобильный</span>');
        return `${U.esc(g.flag)} ${U.esc([g.country, g.city].filter(Boolean).join(', '))} · ${U.esc(g.isp || 'провайдер неизвестен')}${g.asn ? ' · ' + U.esc(g.asn) : ''} ${tags.join(' ')}`;
    }
};

const IP_RE = /^(\d{1,3}\.){3}\d{1,3}$/;
const DEV_RE = /APPMDID:\s*([A-Za-z0-9+/=_-]{6,})/i;
const fmtSpan = (a, b) => (fmtDate(a) === fmtDate(b) ? fmtDate(a) : `${fmtDate(a)} — ${fmtDate(b)}`);
function fmtDate(t) {
    if (!t) return '';
    const d = new Date(t);
    return isNaN(d) ? '' : d.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function group(rows, keyOf) {
    const m = new Map();
    rows.forEach(r => {
        const k = keyOf(r);
        if (!k) return;
        const t = new Date(r.time).getTime() || 0;
        const g = m.get(k) || { k, n: 0, first: t || Infinity, last: t, ids: new Set() };
        g.n++;
        if (t) {
            g.first = Math.min(g.first, t);
            g.last = Math.max(g.last, t);
        }
        if (r.player_id) g.ids.add(String(r.player_id));
        m.set(k, g);
    });
    m.forEach(g => g.first === Infinity && (g.first = 0));
    return [...m.values()].sort((a, b) => b.n - a.n || b.last - a.last);
}
const devOf = r => {
    const m = String(r.transaction_desc || '').match(DEV_RE);
    return m ? m[1] : '';
};
const sameNick = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
// срок в тексте: «на 30 дней», «на 12 часов», «на 7 д.»; единица — целым словом («на 2 места» — не месяцы)
const TERM_RE = /(?:на|срок[ом]*:?)\s*(\d{1,5})\s*(мин(?:ут[аы]?)?|ч(?:ас(?:а|ов)?)?|д(?:ень|ня|ней|ен|н)?|сут(?:ок|ки)?|нед(?:ел[ьяиюе]|ель)?|мес(?:яц(?:а|ев)?)?|г(?:од(?:а)?)?|лет)\.?(?![а-яё])/i;
const termUnit = u => (/^мин/.test(u) ? 'мин' : /^ч/.test(u) ? 'ч' : /^(д|сут)/.test(u) ? 'д' : /^нед/.test(u) ? 'нед' : /^мес/.test(u) ? 'мес' : /^(г|лет)/.test(u) ? 'г' : '');
// запись блокировки → когда, текст и до какого времени (если срок указан)
function banInfo(t, txt) {
    const out = { t, desc: txt, until: 0 };
    if (/навсегда|перманент|permanent|∞/i.test(txt)) return out;
    const m = txt.match(TERM_RE);
    const at = new Date(t).getTime();
    if (m && Number.isFinite(at)) {
        const k = { мин: 6e4, ч: 36e5, д: 864e5, нед: 6048e5, мес: 2592e6, г: 31536e6 }[termUnit(m[2].toLowerCase())];
        if (k) out.until = at + Number(m[1]) * k;
    }
    return out;
}

// срок наказания из текста: «навсегда», «30 мин», «7 д»; без срока — пусто
function punTerm(txt) {
    const t = String(txt || '');
    if (/навсегда|перманент|permanent/i.test(t)) return 'навсегда';
    const m = t.match(TERM_RE);
    if (!m) return '';
    const u = termUnit(m[2].toLowerCase());
    return u ? m[1] + ' ' + u : '';
}
const punTermTag = (txt, pt) => {
    const k = pt && pt.k;
    const term = k && !/^un/.test(k) && k !== 'kick' && k !== 'warn' ? punTerm(txt) : '';
    return term ? `<span class="vdl-tag" style="--c:#8b8f9a" title="Срок наказания">${term}</span>` : '';
};

// наказания по тексту админской записи; первое совпадение. Снятия — раньше выдач («разбанил» содержит «бан»)
const PUN_TYPES = [
    { k: 'unban', name: 'Разбан', c: '#2fbf71', re: /разбан|разблок|unban|unblock|снял[аи]?\s+(бан|блок)/i },
    { k: 'unmute', name: 'Снят мут', c: '#2fbf71', re: /размут|снял[аи]?\s+мут|unmute/i },
    { k: 'unjail', name: 'Выпущен', c: '#2fbf71', re: /выпустил|unjail|освободил\s+из/i },
    { k: 'unwarn', name: 'Снят варн', c: '#2fbf71', re: /снял[аи]?\s+(предупрежд|варн)|unwarn/i },
    { k: 'ban', name: 'Блокировка', c: '#e5484d', re: /заблокир|забанил|блокировк|(^|[^а-яё])бан(а|у|е|ом)?(?![а-яё])|\bban(ned)?\b/i },
    { k: 'jail', name: 'Деморган', c: '#e5484d', re: /деморган|\bjail\b|посадил\s+в\s+тюрьм/i },
    { k: 'mute', name: 'Мут', c: '#f5a524', re: /(выдал|выдала)\s+мут|замутил|\bmute\b|заглушил/i },
    { k: 'warn', name: 'Предупреждение', c: '#f5a524', re: /предупрежд|варн|\bwarn\b/i },
    { k: 'kick', name: 'Кик', c: '#f5a524', re: /кикнул|\bkick\b/i }
];
const punType = t => PUN_TYPES.find(x => x.re.test(t)) || null;
// кого наказали: первый ник в тексте (дальше бывают причина «твинк X» и «by Админ»)
const punTarget = t => (String(t || '').match(/[A-Za-z0-9]+_[A-Za-z0-9_]+/) || [])[0] || '';
// ник стоит в тексте отдельным словом (не часть другого ника)
const nickIn = (txt, nick) => new RegExp(`(^|[^A-Za-z0-9_])${String(nick).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`, 'i').test(String(txt || ''));
// по записям наказаний одного ника: заблокирован ли сейчас ({ t, desc, until } или null)
function banState(rows, nick) {
    let st = null;
    rows
        .slice()
        .sort((a, b) => new Date(a.time) - new Date(b.time))
        .forEach(r => {
            const txt = String(r.transaction_desc || '');
            const tg = punTarget(txt);
            // своя запись «Заблокирован администратором X» — про него; чужая — про того, кто назван первым
            const self = sameNick(r.player_name, nick) && /заблокирован\s+администратор|разблокирован|получил\s+(бан|мут|варн|предупрежд)/i.test(txt);
            if (!self && (tg ? !sameNick(tg, nick) : !nickIn(txt, nick) && !sameNick(r.player_name, nick))) return;
            const t = punType(txt);
            if (!t) return;
            if (t.k === 'unban') st = null;
            else if (t.k === 'ban') st = banInfo(r.time, txt);
        });
    if (st && st.until && st.until < Date.now()) st = null;
    return st;
}

// деньги и категории из записи API (названия полей — как в фильтрах сайта)
const numOf = v => {
    if (v == null) return NaN;
    let t = String(v).replace(/[\s ]/g, '').replace(/−/g, '-');
    if (!t) return NaN;
    // «1,000,000» и «12,345» — разделители тысяч, «1,5» — дробь
    t = /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
};
const amtOf = r => numOf(r.transaction_amount ?? r.amount);
// текст строки трейда без «[TradeID: N]» и без ника в начале (ник и так стоит перед текстом)
const tradeText = r => {
    let t = String(r.transaction_desc || '').replace(/^\[TradeID:\s*\d+\]\s*/, '');
    const n = String(r.player_name || '');
    if (n && t.toLowerCase().startsWith(n.toLowerCase() + ' ')) t = t.slice(n.length + 1);
    return moneyText(t);
};
// сколько денег в записи (по модулю): поле суммы, иначе «5 000 рублей» / «$5000» / «5000₽» в тексте
const rowMoney = r => {
    const a = amtOf(r);
    if (Number.isFinite(a) && a) return Math.abs(a);
    const t = String(r.transaction_desc || '');
    const m = t.match(/(\d[\d\s.,]{0,15}\d|\d)\s*(?:руб|₽|р\.|\$|вирт|долл)/i) || t.match(/\$\s*(\d[\d\s.,]{0,15}\d|\d)/);
    const n = m ? numOf(m[1]) : NaN;
    return Number.isFinite(n) ? Math.abs(n) : 0;
};
const balOf = r => numOf(r.balance_after ?? r.player_balance_after);
const fmtMoney = n => (n < 0 ? '−' : n > 0 ? '+' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const fmtNum = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
let CATS = null;
// номера, название которых точно с сайта (таблица, фильтр), а не догадка из кода страницы
let CATS_SURE = new Set();
const catSure = id => {
    catName({ category_id: 0 });
    return CATS_SURE.has(String(id));
};
// что лежит в категориях (по выгрузке с сервера 49): подписи, пока сайт не подсказал настоящие названия.
// это только подписи — для подсчётов номера берутся из проверенных источников (CATS_SURE) или ADMIN_DEF
const CATS_BUILTIN = {
    0: 'Инвентарь и предметы', 1: 'Штрафы', 2: 'Бизнесы', 3: 'Казино', 4: 'Работы', 5: 'Семья', 6: 'Кейсы и награды', 7: 'Награды и календарь',
    8: 'Аренда и штрафы ДТП', 9: 'Лицензии', 10: 'Банк', 11: 'Услуги магазинов (SIM, номер)', 12: 'Благотворительность', 14: 'Магазины 24/7', 15: 'Охота, рыбалка, клуб', 18: 'Донат-магазин', 16: 'Дома и промокоды', 17: 'Транспорт и парковка',
    19: 'Склад фракций', 20: 'Объявления', 22: 'Рефералы', 23: 'Попрошайничество', 24: 'Фракции', 25: 'Промокоды', 26: 'Метрики устройства', 27: 'Передача денег',
    29: 'Свадьбы', 30: 'Контейнеры', 32: 'Ферма', 33: 'Подвал', 34: 'Номерные знаки', 35: 'Ивенты и квесты', 36: 'EPoints', 37: 'Аукцион',
    38: 'Подключения / Отключения', 39: 'Админ-чат', 40: 'Жалобы/Вопросы', 41: 'Админ-действия', 42: 'СМС', 43: 'Админ-объявления', 45: 'Админ-блокировки',
    46: 'Ограничения возможностей', 47: 'Чат: подмена символов, муты', 48: 'Смена имени', 49: 'Купоны', 52: 'Семейный чат', 53: 'Чат объявлений', 54: 'Чат',
    55: 'Чат', 56: 'Личные сообщения', 57: 'Трейды', 58: 'Чат ask', 60: 'Blackpass', 65: 'Настройки игры', 71: 'Радио'
};
function catName(r) {
    // названия: выученные по таблице сайта + обычный <select>, если он есть
    if (!CATS || CatLearn.dirty) {
        CatLearn.dirty = false;
        // догадки из кода сайта — только подписи; номера для подсчёта берутся из проверенных источников
        const sure = Store.get('cats', {});
        CATS = Object.assign({}, CATS_BUILTIN, Store.get('catsSoft2', {}), { 38: 'Подключения / Отключения' }, sure);
        CATS_SURE = new Set(['38', ...Object.keys(sure)]);
        document.querySelectorAll('select').forEach(sel => {
            const box = sel.closest('.mb-3, .form-group, .col, div');
            const isCat = /categ/i.test(`${sel.name} ${sel.id} ${sel.className}`) || (box && /категори/i.test((box.querySelector('label, .form-label') || {}).textContent || ''));
            if (!isCat) return;
            sel.querySelectorAll('option').forEach(o => {
                if (/^\d+$/.test(o.value) && o.textContent.trim()) {
                    CATS[o.value] = o.textContent.trim();
                    CATS_SURE.add(o.value);
                }
            });
        });
    }
    const c = r.category;
    return r.category_name || (c && typeof c === 'object' && (c.name || c.title)) || (typeof c === 'string' && c) || CATS[r.category_id] || (r.category_id != null ? 'Категория #' + r.category_id : 'Без категории');
}
// номер категории → название: повторяем запрос, которым сайт построил свою таблицу,
// и сопоставляем строки по порядку (с проверкой ника). Выученное хранится
const CatLearn = {
    dirty: false,
    // подпись номера категории вручную (название с сайта потом её заменит, если найдётся)
    name(id, v) {
        const map = Store.get('cats', {});
        map[String(id)] = v;
        Store.set('cats', map);
        this.dirty = true;
    },
    tried: new Set(),
    // дописываем только изменённое: поиск по странице и обучение по таблице идут одновременно и не затирают друг друга
    // чужую правку того же ключа, сделанную после нашего снимка, не трогаем — кроме ключей, подтверждённых сайтом (force)
    save(map, orig, force) {
        const cur = Store.get('cats', {});
        const mine = k => (force && force.has(k)) || !(k in cur) || cur[k] === orig[k];
        Object.keys(map).forEach(k => map[k] !== orig[k] && mine(k) && (cur[k] = map[k]));
        Object.keys(orig).forEach(k => !(k in map) && ((force && force.has(k)) || cur[k] === orig[k]) && delete cur[k]);
        Store.set('cats', cur);
    },
    // номера → названия со страницы: список «Категория» в фильтрах, данные в скриптах, ответы API про категории
    async discover() {
        if (this._disc) return this._disc;
        this._disc = (async () => {
            const map = Store.get('cats', {});
            const orig = Object.assign({}, map);
            let n = 0;
            const add = (id, name) => {
                id = String(id);
                name = String(name || '').replace(/\s+/g, ' ').trim();
                if (!/^\d{1,4}$/.test(id) || !name || name.length > 60 || /^\d+$/.test(name) || /^[–—-]*\s*любая/i.test(name)) return;
                if (map[id] !== name) {
                    map[id] = name;
                    n++;
                }
            };
            // 1) элементы списка категорий (у кастомных списков — data-value / value)
            const label = [...document.querySelectorAll('label, .form-label, h5, h6')].find(l => /^категори/i.test(l.textContent.trim()));
            const box = label && (label.closest('.mb-3, .form-group') || label.parentElement);
            if (box) box.querySelectorAll('select option, [data-value], option').forEach(el => add(el.dataset.value ?? el.getAttribute('value'), el.textContent));
            // 1б) ссылки категорий в таблице: …?category_id=70 → «Админ действия»
            document.querySelectorAll('td.td-category a[href]').forEach(a => {
                const m = a.getAttribute('href').match(/categor[a-z_]*(?:__exact)?[=/](\d{1,4})/i);
                if (m) add(m[1], a.textContent);
            });
            // 1в) список категорий в коде сайта (подключённые скрипты): {id:70,name:"Админ действия"} или 70:"Админ действия"
            const softMap = Store.get('catsSoft2', {});
            let ns = 0;
            const soft = (id, name) => {
                id = String(id);
                name = String(name || '').replace(/\s+/g, ' ').trim();
                if (!/^\d{1,4}$/.test(id) || !name || name.length > 60 || /^\d+$/.test(name) || map[id] || softMap[id]) return;
                softMap[id] = name;
                ns++;
            };
            const scripts = [...document.querySelectorAll('script[src]')].map(x => x.src).filter(u => u.startsWith(location.origin)).slice(0, 8);
            // разобранные файлы сайта: адрес → когда; через 7 дней разбираем снова (сайт мог обновиться)
            const done = Object.assign({}, Store.get('jsScanned2', {}));
            const fresh = u => done[u] && Date.now() - done[u] < 7 * 864e5;
            for (const u of scripts) {
                if ((this._seen && this._seen.has(u)) || fresh(u)) continue;
                try {
                    const r = await fetch(u, { credentials: 'include' });
                    if (!r.ok || !/javascript|ecmascript/i.test(r.headers.get('content-type') || 'javascript')) continue;
                    let t = await r.text();
                    (this._seen = this._seen || new Set()).add(u);
                    done[u] = Date.now();
                    if (t.length > 8e6 || !/категори|админ|\\u04/i.test(t)) continue;
                    t = t.replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
                    const Q = `["'\`]`;
                    for (const m of t.matchAll(new RegExp(`(?<![\\w$])(?:id|value|pk|category_id)${Q}?\\s*:\\s*(\\d{1,4})\\s*,\\s*${Q}?(?:name|title|label|text)${Q}?\\s*:\\s*${Q}([^"'\`]{2,60})${Q}`, 'g'))) soft(m[1], m[2]);
                    for (const m of t.matchAll(new RegExp(`(?:name|title|label|text)${Q}?\\s*:\\s*${Q}([^"'\`]{2,60})${Q}\\s*,\\s*${Q}?(?<![\\w$])(?:id|value|pk|category_id)${Q}?\\s*:\\s*(\\d{1,4})`, 'g'))) soft(m[2], m[1]);
                    // словарь «номер: название» — только если таких пар много (иначе это не список категорий)
                    const pairs = [...t.matchAll(new RegExp(`[{,]\\s*${Q}?(\\d{1,4})${Q}?\\s*:\\s*${Q}([А-ЯЁ][^"'\`]{1,59})${Q}`, 'g'))];
                    if (pairs.length >= 12 && pairs.some(m => /categor/i.test(t.slice(Math.max(0, m.index - 300), m.index)))) pairs.forEach(m => soft(m[1], m[2]));
                } catch {
                    /* скрипт не прочитать */
                }
            }
            // 2) данные в скриптах страницы рядом со словом «categor»
            const pick = arr => Array.isArray(arr) && arr.forEach(o => o && typeof o === 'object' && add(o.id ?? o.pk ?? o.value ?? o.category_id, o.name ?? o.title ?? o.label ?? o.text ?? o.category_name));
            document.querySelectorAll('script:not([src])').forEach(sc => {
                const t = sc.textContent || '';
                if (t.length > 3e6) return;
                for (const m of t.matchAll(/categor[a-z_]*["']?\s*[:=]\s*(\[[\s\S]*?\])\s*[,;}\n]/gi)) {
                    try {
                        pick(JSON.parse(m[1]));
                    } catch {
                        /* не JSON */
                    }
                }
            });
            // 3) ответы сайта, в адресе которых есть «categor»
            const urls = performance
                .getEntriesByType('resource')
                .map(e => e.name)
                .filter(u => u.startsWith(location.origin) && /categor/i.test(u) && !u.includes('/list-game-logs/') && !Api.mine.has(u));
            for (const u of [...new Set(urls)].slice(0, 3)) {
                try {
                    const r = await fetch(u, { credentials: 'include' });
                    const j = await r.json();
                    pick(Array.isArray(j) ? j : j && (j.results || j.categories || j.items || j.data));
                } catch {
                    /* не JSON */
                }
            }
            if (ns) {
                Store.set('catsSoft2', softMap);
                this.dirty = true;
            }
            // отметки о разобранных файлах — вместе с найденными названиями
            const keep = Object.keys(done)
                .sort((a, b) => done[b] - done[a])
                .slice(0, 30);
            Store.set('jsScanned2', Object.fromEntries(keep.map(k => [k, done[k]])));
            if (n) {
                CatLearn.save(map, orig);
                this.dirty = true;
            }
            // ничего не нашли (страница ещё не дорисовалась) — следующий вызов поищет снова
            if (!n) setTimeout(() => (this._disc = null), 0);
            return n;
        })();
        return this._disc;
    },
    // одно обучение за раз; сбой (обрыв, страница входа вместо данных) — запрос можно повторить
    async learn() {
        if (this._busy) return;
        this._busy = true;
        this._cur = '';
        try {
            await this._learn();
        } catch {
            if (this._cur) Api.mine.delete(this._cur);
            this._nres = -1;
        } finally {
            this._busy = false;
        }
    },
    async _learn() {
        const nres = performance.getEntriesByType('resource').length;
        if (nres === this._nres) return;
        const tds = [...document.querySelectorAll('td.td-category')];
        if (!tds.length) return;
        const map = Store.get('cats', {});
        const orig = Object.assign({}, map);
        const url = performance
            .getEntriesByType('resource')
            .map(e => e.name)
            .filter(u => u.includes('/api/list-game-logs/') && !Api.mine.has(u) && !this.tried.has(u))
            .pop();
        if (!url) return void (this._nres = nres);
        // поиск по тексту на сервере долгий — повторять его ради названий категорий нельзя
        {
            const sp = new URL(url).searchParams;
            const desc = (sp.get('transaction_desc__ilike') || '').replace(/%/g, '').trim();
            const t0 = Date.parse(sp.get('time__gte') || ''),
                t1 = Date.parse(sp.get('time__lte') || '') || Date.now();
            if (desc && (!t0 || t1 - t0 > 2 * 864e5)) {
                this.tried.add(url);
                return;
            }
        }
        // все названия уже известны и сайт не фильтровал по неизвестной категории — учить нечего
        const names = new Set(Object.values(map));
        const urlCat = ([...new URL(url).searchParams].find(([k, v]) => /categor/i.test(k) && /^\d{1,4}$/.test(v)) || [])[1];
        const tset = new Set(tds.map(td => LogsPage.rawOf(td)).filter(Boolean));
        const tnm = tset.size === 1 ? [...tset][0] : '';
        const wrong = urlCat && tnm && (map[urlCat] !== tnm || Object.keys(map).some(k => k !== urlCat && map[k] === tnm));
        this._nres = nres;
        if (tds.every(td => names.has(LogsPage.rawOf(td))) && !(urlCat && !map[urlCat]) && !wrong) return;
        this._cur = url;
        // не вышло — одна повторная попытка при следующем запросе сайта
        this.fails = this.fails || {};
        if ((this.fails[url] = (this.fails[url] || 0) + 1) >= 2) this.tried.add(url);
        const rows = await new Promise((res, rej) => {
            const p = Api.run(async () => {
                Api.mine.add(url);
                const wait = Api.gap - (Date.now() - Api.last);
                if (wait > 0) await new Promise(res2 => setTimeout(res2, wait));
                Api.last = Date.now();
                const ctl = typeof AbortController === 'function' ? new AbortController() : null;
                const timer = ctl && setTimeout(() => ctl.abort(), 20000);
                try {
                    const r = await fetch(url, { credentials: 'include', signal: ctl ? ctl.signal : undefined });
                    Api.last = Date.now();
                    if (r.status === 429) Api.gap = Math.min(6000, Math.round(Api.gap * 1.6));
                    return r.ok ? await r.json() : null;
                } finally {
                    clearTimeout(timer);
                }
            });
            p.then(res, rej);
        });
        if (!Array.isArray(rows)) {
            Api.mine.delete(url);
            this._nres = -1;
            return;
        }
        this.tried.add(url);
        // ключ строки — ник и текст описания (без пробелов: суммы в таблице с разделителями)
        const key = (nick, desc) => `${String(nick || '').toLowerCase()}|${String(desc || '').replace(/\s+/g, '')}`;
        const tab = new Map();
        tds.forEach(td => {
            const tr = td.closest('tr');
            const next = tr && tr.nextElementSibling;
            const dtd = next && next.classList.contains('second-row') ? next.querySelector('td') : null;
            if (!dtd) return;
            const k = key(LogsPage.rawOf(tr.querySelector('.td-player-name') || td), LogsPage.rawOf(dtd));
            // одинаковые ключи с разными категориями — не учим
            tab.set(k, tab.has(k) && tab.get(k) !== LogsPage.rawOf(td) ? null : LogsPage.rawOf(td));
        });
        let n = 0;
        const force = new Set();
        // сайт фильтровал по одной категории, а в ответе номера нет — берём его из адреса запроса,
        // если строки ответа — это та же таблица и в ней одна категория
        const cid = ([...new URL(url).searchParams].find(([k, v]) => /categor/i.test(k) && /^\d{1,4}$/.test(v)) || [])[1];
        const hits = rows.map(r => tab.get(key(r.player_name, moneyText(r.transaction_desc)))).filter(Boolean);
        const one = new Set(hits);
        if (cid && rows.length && rows.every(r => r.category_id == null || String(r.category_id) === cid) && one.size === 1 && hits.length >= Math.min(rows.length, tds.length) * 0.6) {
            const nm = [...one][0];
            if (map[cid] !== nm) {
                map[cid] = nm;
                n++;
            }
            force.add(cid);
            // номер подтверждён ответом сайта — то же название под другим номером было ошибкой,
            // если тот номер сайт не подтверждал (у разных категорий бывает одно название, например «Чат»)
            Object.keys(map).forEach(k => k !== cid && map[k] === nm && !CATS_SURE.has(String(k)) && (delete map[k], force.add(k), n++));
        }
        rows.forEach(r => {
            const name = tab.get(key(r.player_name, moneyText(r.transaction_desc)));
            if (!name || r.category_id == null) return;
            if (map[r.category_id] !== name) {
                map[r.category_id] = name;
                n++;
            }
        });
        if (n) {
            CatLearn.save(map, orig, force);
            this.dirty = true;
        }
    }
};

// платформа входа: из описания подключения («Платформа: …» или Android / iOS / ПК)
function normPlat(v) {
    const t = String(v || '').trim();
    if (/android/i.test(t)) return 'Android';
    if (/ios|iphone|ipad|apple/i.test(t)) return 'iOS';
    if (/лаунчер|launcher/i.test(t)) return 'ПК (лаунчер)';
    if (/windows|\bwin(32|64)?\b|\bpc\b|пк|компьютер/i.test(t)) return 'ПК';
    if (/mac/i.test(t)) return 'macOS';
    if (/harmony|huawei/i.test(t)) return 'HarmonyOS';
    return t.length > 24 ? t.slice(0, 24) + '…' : t;
}
function platOf(r) {
    const d = String(r.transaction_desc || '');
    // «Платформа: Android (Play Market). APPMDID: …» — магазин приложения тоже показываем
    const kv = d.match(/(?:платформа|platform|клиент|client|система|\bos\b)\s*[:=]\s*([^,;\]\n.]+(?:\([^)]*\))?)/i);
    if (kv && kv[1].trim()) {
        const store = kv[1].match(/\(([^)]+)\)/);
        const base = normPlat(kv[1].replace(/\([^)]*\)/, ''));
        return store ? `${base} (${store[1].trim()})` : base;
    }
    const m = d.match(/android|\bios\b|iphone|ipad|windows|\bpc\b|лаунчер|launcher|harmony\s?os|mac\s?os/i);
    return m ? normPlat(m[0]) : '';
}

// значок платформы устройства (Android / iOS / ПК); неизвестная — без значка
function platTag(p) {
    const t = String(p || '');
    const k = /android|harmony/i.test(t) ? ['android', '#3ddc84'] : /ios|mac/i.test(t) ? ['apple', '#d6d8de'] : /пк|pc|лаунчер/i.test(t) ? ['pc', '#6cb6ff'] : null;
    return k ? `<span class="vdl-plat" style="--c:${k[1]}" title="${U.esc(t)}">${icon(k[0], 13)}</span>` : '';
}
// сколько шёл трейд: от первой до последней записи (только если он закончился)
function tradeDur(rows) {
    const ts = (rows || []).map(r => new Date(r.time).getTime()).filter(Boolean);
    if (ts.length < 2) return '';
    const s = Math.round((Math.max(...ts) - Math.min(...ts)) / 1000);
    if (s < 1) return '';
    const t = s < 60 ? s + ' с' : s < 3600 ? Math.round(s / 60) + ' мин' : Math.floor(s / 3600) + ' ч ' + Math.round((s % 3600) / 60) + ' мин';
    return `<span class="vdl-tag" style="--c:#8b8f9a" title="От первой до последней записи трейда">за ${t}</span>`;
}

// час по Москве
const mskHour = t => new Date(t + 3 * 3600e3).getUTCHours();
// local — по часам компьютера (админ-действия), иначе по Москве
// загрузка админ-действий: змейка сама ездит по сетке и ест яблочки
function snakeLoader(host) {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const CELL = 14, GAP = 1, FIELD_H = 150, RADIUS = 10;
  const SQ = CELL - GAP, SQ_R = 3;                // квадрат тела и его скругление
  const STEP = 1000 / 8.5;                        // ~8.5 клеток в секунду
  const GREEN = '#3ddc84', HEAD = '#6af0a2', RED = '#ff5d6c', INK = '#14161f';
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const rnd = (a, b) => a + Math.random() * (b - a);

  const dpr = win.devicePixelRatio || 1;
  const canvas = doc.createElement('canvas');
  canvas.style.cssText = `display:block;width:100%;max-width:100%;height:${FIELD_H}px`;
  host.appendChild(canvas);
  const W = Math.floor(canvas.getBoundingClientRect().width || host.clientWidth || 330);
  const cols = Math.floor(W / CELL), rows = Math.floor(FIELD_H / CELL);
  const fw = cols * CELL, fh = rows * CELL;
  const ox = (W - fw) / 2, oy = (FIELD_H - fh) / 2;
  const total = cols * rows;

  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(FIELD_H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const key = (x, y) => y * cols + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
  const copy = cells => cells.map(c => ({ x: c.x, y: c.y }));

  let snake = [], prev = [], apple = null, flashes = [];
  let heading = { x: 1, y: 0 };                   // куда смотрит голова (последний ход)
  let phase = 'in', fade = 0, k = 0, lastStep = 0, spawnedAt = 0, last = null;
  let eyeAng = 0, blinkAt = 0, blinkT = -1, tongueAt = 0, tongueT = -1;
  let raf = 0, stopped = false;

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function placeApple() {
    const occ = new Uint8Array(total);
    snake.forEach(c => { occ[key(c.x, c.y)] = 1; });
    const free = [];
    for (let i = 0; i < total; i++) if (!occ[i]) free.push(i);
    const i = free.length ? free[Math.floor(Math.random() * free.length)] : -1;
    apple = i < 0 ? null : { x: i % cols, y: Math.floor(i / cols) };
  }

  function spawn(now) {
    const d = DIRS[Math.floor(Math.random() * 4)];
    const cx = Math.min(cols - 4, Math.max(3, Math.floor(cols * (0.2 + 0.6 * Math.random()))));
    const cy = Math.min(rows - 3, Math.max(2, Math.floor(rows * (0.2 + 0.6 * Math.random()))));
    snake = [0, 1, 2].map(i => ({ x: cx - d[0] * i, y: cy - d[1] * i }));
    prev = copy(snake);
    heading = { x: d[0], y: d[1] };
    eyeAng = Math.atan2(d[1], d[0]);
    flashes = [];
    spawnedAt = now;
    k = 0;
    blinkT = -1;
    tongueT = -1;
    blinkAt = now + rnd(1500, 3000);
    tongueAt = now + rnd(1800, 2800);
    placeApple();
  }

  // BFS от головы к цели; возвращает первую клетку пути или null
  function bfsStep(from, goal, blocked) {
    const start = key(from.x, from.y);
    const parent = new Int32Array(total).fill(-1);
    parent[start] = start;
    const q = [start];
    for (let qi = 0; qi < q.length && parent[goal] === -1; qi++) {
      const x = q[qi] % cols, y = Math.floor(q[qi] / cols);
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!inside(nx, ny)) continue;
        const n = key(nx, ny);
        if (blocked[n] || parent[n] !== -1) continue;
        parent[n] = q[qi];
        q.push(n);
      }
    }
    if (parent[goal] === -1) return null;
    let c = goal;
    while (parent[c] !== start) c = parent[c];
    return { x: c % cols, y: Math.floor(c / cols) };
  }

  function chooseDir() {
    const head = snake[0];
    const blocked = new Uint8Array(total);
    for (let i = 0; i < snake.length - 1; i++) blocked[key(snake[i].x, snake[i].y)] = 1;
    if (apple) {
      const next = bfsStep(head, key(apple.x, apple.y), blocked);
      if (next) return { x: next.x - head.x, y: next.y - head.y };
    }
    const safe = DIRS.map(([x, y]) => ({ x, y })).filter(d => {
      const nx = head.x + d.x, ny = head.y + d.y;
      return inside(nx, ny) && !blocked[key(nx, ny)];
    });
    return safe.length ? safe[Math.floor(Math.random() * safe.length)] : null;
  }

  // Сегмент i переходит из своей прошлой клетки prev[i] в клетку snake[i] (соседние или та же).
  function step(now) {
    const old = copy(snake);
    const nd = chooseDir();
    if (!nd || snake.length > total * 0.4 || now - spawnedAt > 45000) {
      phase = 'out';                              // плавно гаснем и начинаем заново
      prev = copy(snake);
      k = 0;
      return;
    }
    const head = { x: old[0].x + nd.x, y: old[0].y + nd.y };
    const ate = apple && head.x === apple.x && head.y === apple.y;
    snake = [head, ...(ate ? old : old.slice(0, -1))];
    prev = old;
    heading = nd;
    if (ate) {
      flashes.push({ x: apple.x, y: apple.y, t: now });
      placeApple();
    }
  }

  function update(dt, now) {
    if (phase === 'in') {
      fade = Math.min(1, fade + dt / 500);
      if (fade >= 1) { phase = 'run'; lastStep = now; }
    } else if (phase === 'out') {
      fade = Math.max(0, fade - dt / 700);
      if (fade <= 0) { spawn(now); phase = 'in'; }
    } else {
      // шаги по сетке от опорной точки lastStep: без накопления ошибки
      if (now - lastStep > 3 * STEP) lastStep = now;   // вкладка была в фоне — не догоняем
      while (phase === 'run' && now - lastStep >= STEP) { lastStep += STEP; step(now); }
      k = phase === 'run' ? Math.min(1, (now - lastStep) / STEP) : 0;
      // моргание и язычок по таймеру
      if (blinkT < 0 && now >= blinkAt) blinkT = now;
      if (blinkT >= 0 && now - blinkT > 150) { blinkT = -1; blinkAt = now + rnd(2600, 4800); }
      if (tongueT < 0 && now >= tongueAt) tongueT = now;
      if (tongueT >= 0 && now - tongueT > 460) { tongueT = -1; tongueAt = now + rnd(2200, 3200); }
    }
    // глаза плавно поворачиваются за головой (по кратчайшей дуге)
    const tgt = Math.atan2(heading.y, heading.x);
    const diff = Math.atan2(Math.sin(tgt - eyeAng), Math.cos(tgt - eyeAng));
    eyeAng += diff * (1 - Math.exp(-dt / 60));
  }

  // визуальная позиция сегмента i в пикселях (центр клетки)
  function segPos(i) {
    const a = prev[Math.min(i, prev.length - 1)], b = snake[i];
    const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k;
    return { x: ox + (x + .5) * CELL, y: oy + (y + .5) * CELL };
  }

  function drawApple(now) {
    const s = 12 * (0.9 + 0.07 * Math.sin(now / 380));   // мягкий пульс
    const cx = ox + (apple.x + .5) * CELL, cy = oy + (apple.y + .5) * CELL;
    ctx.fillStyle = RED;
    rr(cx - s / 2, cy - s / 2, s, s, s * 0.36);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';            // блик
    ctx.beginPath();
    ctx.arc(cx - s * 0.22, cy - s * 0.12, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GREEN;                              // листик
    ctx.beginPath();
    ctx.ellipse(cx + s * 0.1, cy - s / 2 - 0.4, 2.4, 1.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHead(now, p) {
    const f = [Math.cos(eyeAng), Math.sin(eyeAng)], s = [-f[1], f[0]];   // вперёд и вбок
    if (tongueT >= 0) {                                 // язычок: выстреливает и прячется
      const q = Math.min(1, (now - tongueT) / 460), e = Math.sin(Math.PI * q);
      const bx = p.x + f[0] * SQ / 2, by = p.y + f[1] * SQ / 2;   // язычок выходит из края головы
      const tx = bx + f[0] * 2.4 * e, ty = by + f[1] * 2.4 * e;
      ctx.strokeStyle = RED;
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.moveTo(tx + f[0] * 1.4 + s[0] * 1.1, ty + f[1] * 1.4 + s[1] * 1.1);
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx + f[0] * 1.4 - s[0] * 1.1, ty + f[1] * 1.4 - s[1] * 1.1);
      ctx.stroke();
    }
    const bq = blinkT >= 0 ? Math.min(1, (now - blinkT) / 150) : 0;
    const open = blinkT >= 0 ? 1 - 0.9 * Math.sin(Math.PI * bq) : 1;
    for (const sg of [-1, 1]) {
      const ex = p.x + f[0] * 1.5 + s[0] * 2.4 * sg, ey = p.y + f[1] * 1.5 + s[1] * 2.4 * sg;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 2.4, 2.4 * open, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;                              // зрачок смотрит по направлению движения
      ctx.beginPath();
      ctx.ellipse(ex + f[0] * 0.9, ey + f[1] * 0.9, 1.25, 1.25 * open, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw(now) {
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, FIELD_H);

    ctx.save();                                   // сетка со скруглённым краем
    rr(ox, oy, fw, fh, RADIUS);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= cols; x++) { ctx.moveTo(ox + x * CELL + .5, oy); ctx.lineTo(ox + x * CELL + .5, oy + fh); }
    for (let y = 0; y <= rows; y++) { ctx.moveTo(ox, oy + y * CELL + .5); ctx.lineTo(ox + fw, oy + y * CELL + .5); }
    ctx.stroke();
    ctx.restore();

    if (apple) {
      ctx.globalAlpha = fade;
      drawApple(now);
    }

    // тело: отдельные квадраты по клеткам, к хвосту бледнеют (до 35%)
    const n = snake.length;
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(segPos(i));
    for (let i = n - 1; i >= 0; i--) {            // голова рисуется последней, сверху
      const p = pts[i];
      ctx.globalAlpha = fade * (i ? 1 - 0.65 * i / (n - 1) : 1);
      ctx.fillStyle = i ? GREEN : HEAD;
      rr(p.x - SQ / 2, p.y - SQ / 2, SQ, SQ, SQ_R);
      ctx.fill();
    }

    if (n) {                                      // мордочка поверх головы-квадрата
      ctx.globalAlpha = fade;
      drawHead(now, pts[0]);
    }

    flashes = flashes.filter(f => now - f.t < 350);
    for (const f of flashes) {                    // короткая вспышка при съедании
      const p = (now - f.t) / 350;
      const s = (CELL - GAP) * (1 + 0.9 * p);
      const cx = ox + (f.x + .5) * CELL, cy = oy + (f.y + .5) * CELL;
      ctx.globalAlpha = fade * (1 - p) * 0.8;
      ctx.strokeStyle = RED;
      ctx.lineWidth = 1.5;
      rr(cx - s / 2, cy - s / 2, s, s, 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    win.cancelAnimationFrame(raf);
    canvas.remove();
  }

  function frame(now) {
    if (stopped) return;
    if (!canvas.isConnected) return stop();       // host перезаписали — выходим
    const dt = last === null ? 0 : Math.min(100, now - last);
    last = now;
    update(dt, now);
    draw(now);
    raf = win.requestAnimationFrame(frame);
  }

  spawn(win.performance.now());
  if (reduce) {                                   // статичный кадр без движения
    phase = 'run';
    fade = 1;
    for (let i = 0; i < 25 && phase === 'run'; i++) step(0);
    flashes = [];
    prev = copy(snake);
    k = 0;
    eyeAng = Math.atan2(heading.y, heading.x);
    blinkT = -1;
    tongueT = -1;
    draw(0);
    return stop;
  }
  phase = 'in';
  raf = win.requestAnimationFrame(frame);
  return stop;
}
// у каждой вкладки своя прокрутка: переход не переносит в середину другой вкладки
function tabScroll(root, tabsEl, from, to, sw, sel) {
    const pane = root.closest('.pane');
    if (!pane) return sw();
    if (from == null) root.__ts = {};
    const mem = root.__ts;
    if (from != null && from !== to) mem[from] = pane.scrollTop;
    sw();
    if (from === to) return;
    const box = root.querySelector(sel(to));
    if (mem[to] != null) pane.scrollTop = mem[to];
    else if (box) {
        const lim = box.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - tabsEl.offsetHeight - 8;
        if (pane.scrollTop > lim) pane.scrollTop = Math.max(0, lim);
    }
}
function hoursHtml(times, local, unit) {
    const hr = local ? t => new Date(t).getHours() : mskHour, tz = local ? '' : ' МСК';
    const un = unit || ['запись', 'записи', 'записей'];
    const cnt = n => `${n} ${plural(n, un[0], un[1], un[2])}`;
    const hh = h => String(h).padStart(2, '0');
    const hrs = Array(24).fill(0);
    times.forEach(t => t && hrs[hr(t)]++);
    const max = Math.max(...hrs);
    const peak = max ? hrs.indexOf(max) : -1;
    // новый вид: день недели × час и короткая сводка
    const wd = local ? t => (new Date(t).getDay() + 6) % 7 : t => (new Date(t + 3 * 3600e3).getUTCDay() + 6) % 7;
    const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
    let total = 0;
    times.forEach(t => t && (heat[wd(t)][hr(t)]++, total++));
    const hmax = Math.max(1, ...heat.flat());
    const days = heat.map(r => r.reduce((a, b) => a + b, 0));
    const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const WDL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    const tt = times.filter(Boolean);
    const week = tt.length && Math.max(...tt) - Math.min(...tt) >= 6 * 864e5;
    const dTop = week && days.some(Boolean) ? days.indexOf(Math.max(...days)) : -1;
    const night = hrs.slice(0, 6).reduce((a, b) => a + b, 0);
    // яркость клетки — 4 ступени, как в легенде
    const lvl = n => (n ? Math.min(4, Math.ceil((n / hmax) * 4)) : 0);
    const map = `<div class="vdl-hm"><div class="vdl-hm-h"><span>Дни недели × часы${tz}</span><span class="lg">реже${[1, 2, 3, 4].map(l => `<i class="l${l}"></i>`).join('')}чаще</span></div><div class="vdl-hmap" data-tipbox>${heat
        .map(
            (r, d) =>
                `<span class="wd" data-r="${d}">${WD[d]}</span>${r.map((n, h) => `<i class="l${lvl(n)}" data-r="${d}" data-c="${h}" data-tip="${WDL[d]}, ${hh(h)}:00–${hh(h)}:59${tz}|${cnt(n)}"></i>`).join('')}<span class="sm${days[d] ? '' : ' z'}" data-r="${d}" data-tip="${WDL[d]}|${cnt(days[d])} за период">${days[d]}</span>`
        )
        .join('')}<span></span>${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<span class="hl" data-c="${h}" style="grid-column:${h + 2} / span 3">${hh(h)}</span>`).join('')}<span></span></div></div>`;
    const new2 = total
        ? `<div class="vdl-hstat">${peak >= 0 ? `<span><small>Пик</small><b>${hh(peak)}:00–${hh(peak)}:59</b></span>` : ''}${dTop >= 0 ? `<span><small>Чаще по дням</small><b>${WD[dTop]}</b></span>` : ''}<span><small>Ночью (00–06)</small><b>${Math.round((night / total) * 100)}%</b></span><span><small>Всего</small><b>${total}</b></span></div>${week ? map : ''}`
        : '';
    return {
        peak,
        html: `<div class="vdl-hours" data-tipbox>${hrs.map((n, h) => `<i tabindex="-1" class="${n ? '' : 'z'}${h === peak ? ' pk' : ''}" style="height:${max ? Math.max(6, Math.round((n / max) * 100)) : 6}%" data-tip="${hh(h)}:00–${hh(h)}:59${tz}|${cnt(n)}">${n ? `<em>${n}</em>` : ''}</i>`).join('')}</div>
               <div class="vdl-hours-l"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>${new2}`
    };
}

// календарь по дням: строки — недели, столбцы — Пн…Вс; days — ['ГГГГ-ММ-ДД'], per — Map(день → число)
function calHtml(days, per, unit) {
    if (days.length < 2) return '';
    const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const WDL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    const dow = k => (new Date(k + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const max = Math.max(1, ...days.map(k => per.get(k) || 0));
    const lvl = n => (n ? Math.min(4, Math.ceil((n / max) * 4)) : 0);
    const cells = Array(dow(days[0])).fill('<b class="pad"></b>');
    days.forEach((k, i) => {
        const [, m, dd] = k.split('-').map(Number);
        const n = per.get(k) || 0;
        const mon = i === 0 || dd === 1 ? `<small>${MON[m - 1]}</small>` : '';
        cells.push(`<i class="l${lvl(n)}" data-tip="${WDL[dow(k)]}, ${dd} ${MON[m - 1]}|${n} ${plural(n, unit[0], unit[1], unit[2])}"><span>${dd}</span>${mon}</i>`);
    });
    return `<div class="vdl-hm vdl-cal-w"><div class="vdl-hm-h"><span>Календарь</span><span class="lg">меньше${[1, 2, 3, 4].map(l => `<i class="l${l}"></i>`).join('')}больше</span></div><div class="vdl-cal" data-tipbox>${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(w => `<span class="wd">${w}</span>`).join('')}${cells.join('')}</div></div>`;
}

// подсказка у клетки/столбика: наведение мышью или касание; [data-tip]="заголовок|значение" внутри [data-tipbox]
// свёрнутые списки («Списком по дням», «Не считается») раскрываются и закрываются плавно по высоте, а не рывком
const Fold = {
    init(root) {
        root.addEventListener('click', e => {
            const sm = e.target.closest && e.target.closest('summary');
            const d = sm && sm.parentElement;
            if (!d || d.tagName !== 'DETAILS' || !d.matches('.vdl-days, .vdl-nocount') || !d.animate) return;
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            e.preventDefault();
            const closing = d._fa ? d._fold === 'open' : d.open;
            if (d._fa) d._fa.cancel();
            const h0 = d.offsetHeight;
            d.open = true;
            const h1 = closing ? sm.offsetHeight : d.offsetHeight;
            d._fold = closing ? 'close' : 'open';
            d.style.overflow = 'hidden';
            const ms = Math.round(Math.min(480, 200 + Math.abs(h1 - h0) * 0.3));
            const a = (d._fa = d.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: ms, easing: 'cubic-bezier(.25,.8,.25,1)' }));
            const body = d.querySelector(':scope > :not(summary)');
            const ba = body && closing ? body.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: ms * 0.8, easing: 'ease-in', fill: 'forwards' }) : null;
            const end = () => {
                if (ba) ba.cancel();
                d.style.overflow = '';
                d._fa = null;
            };
            a.onfinish = () => {
                if (closing) d.open = false;
                end();
            };
            a.oncancel = end;
        });
    }
};

const Tip = {
    init(root) {
        if (root.__tip) return;
        root.__tip = 1;
        const hide = () => this.hide();
        const show = el => {
            const box = el.closest('[data-tipbox]');
            if (!box) return;
            let tip = box.querySelector(':scope > .vdl-tip');
            if (this.box && this.box !== box) this.hide();
            if (!tip) {
                tip = document.createElement('div');
                tip.className = 'vdl-tip';
                tip.innerHTML = '<small></small><b></b>';
                box.appendChild(tip);
            }
            const [t, v] = String(el.dataset.tip).split('|');
            tip.firstChild.textContent = t;
            tip.lastChild.textContent = v || '';
            // координаты внутри box (одинаково при масштабе окна)
            let x = 0, y = 0, n = el;
            while (n && n !== box) {
                x += n.offsetLeft;
                y += n.offsetTop;
                n = n.offsetParent;
                if (n && !box.contains(n)) break;
            }
            if (n !== box) {
                const br = box.getBoundingClientRect(), er = el.getBoundingClientRect();
                x = er.left - br.left;
                y = er.top - br.top;
            }
            const w = tip.offsetWidth, bw = box.clientWidth;
            const cx = Math.max(w / 2, Math.min(bw - w / 2, x + el.offsetWidth / 2));
            tip.style.left = cx + 'px';
            tip.style.top = y + 'px';
            tip.style.setProperty('--ax', x + el.offsetWidth / 2 - cx + 'px');
            tip.classList.add('on');
            if (this.el && this.el !== el) this.el.classList.remove('tip-on');
            el.classList.add('tip-on');
            box.classList.add('tipping');
            box.dataset.r = el.dataset.r || '';
            box.dataset.c = el.dataset.c || '';
            this.box = box;
            this.el = el;
        };
        root.addEventListener('pointerover', e => {
            if (e.pointerType === 'touch') return;
            const el = e.target.closest && e.target.closest('[data-tip]');
            if (el) show(el);
            else if (this.box && !(e.target.closest && e.target.closest('[data-tipbox]'))) hide();
        });
        root.addEventListener('pointerleave', e => e.target === this.box && hide(), true);
        root.addEventListener('click', e => {
            const el = e.target.closest && e.target.closest('[data-tip]');
            if (el) show(el);
            else if (this.box) hide();
        });
        root.addEventListener('scroll', hide, { capture: true, passive: true });
    },
    hide() {
        if (!this.box) return;
        const tip = this.box.querySelector(':scope > .vdl-tip');
        if (tip) tip.classList.remove('on');
        this.box.classList.remove('tipping');
        if (this.el) this.el.classList.remove('tip-on');
        this.box = this.el = null;
    }
};

// длительность между временами
function durHM(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600),
        m = Math.floor((s % 3600) / 60);
    return h ? `${h} ч ${m} мин` : `${m} мин`;
}
// записи о входе; если их нет — все записи
const conn = rows => {
    const c = rows.filter(r => /подключ/i.test(r.transaction_desc || ''));
    return c.length ? c : rows;
};
// возможный чужой вход: устройство, которое появилось уже после устоявшейся истории входов с основного
// и с которого заходили заметно реже; основное — с которого больше всего входов. Только по записям входа.
function newDevices(con, devs) {
    if (devs.length < 2 || con.length < 4) return [];
    const main = devs[0];
    if (main.n < 3) return [];
    const total = devs.reduce((a, g) => a + g.n, 0);
    const mainTimes = con.filter(r => devOf(r) === main.k).map(r => new Date(r.time).getTime()).filter(Boolean);
    return devs
        .slice(1)
        .map(g => {
            const before = mainTimes.filter(t => t < g.first).length;
            const rows = con.filter(r => devOf(r) === g.k);
            return Object.assign(g, { before, mainFirst: main.first, ips: [...new Set(rows.map(r => r.player_ip).filter(Boolean))] });
        })
        .filter(g => g.first && g.first > main.first && g.before >= 3 && g.n <= Math.max(3, total * 0.35))
        .sort((a, b) => b.last - a.last);
}
// сессии игрока из логов подключений: пары подключился/отключился
function sessionsOf(rows) {
    const ev = rows
        .map(r => ({ t: new Date(r.time).getTime(), on: /подключ/i.test(r.transaction_desc), off: /отключ/i.test(r.transaction_desc), ip: r.player_ip, plat: platOf(r) }))
        .filter(e => (e.on || e.off) && e.t)
        .sort((a, b) => a.t - b.t);
    const out = [];
    let open = null;
    // события одной секунды: если сессия открыта — сначала выход, потом новый вход (переподключение);
    // если нет — сначала вход, потом выход (зашёл и сразу вылетел)
    const ordered = [];
    let isOpen = false;
    for (let i = 0; i < ev.length; ) {
        let j = i;
        while (j < ev.length && ev[j].t === ev[i].t) j++;
        const grp = ev.slice(i, j);
        const offs = grp.filter(e => e.off && !e.on),
            ons = grp.filter(e => !(e.off && !e.on));
        const part = isOpen ? offs.concat(ons) : ons.concat(offs);
        ordered.push(...part);
        part.forEach(e => (isOpen = e.on ? true : e.off ? false : isOpen));
        i = j;
    }
    ordered.forEach(e => {
        if (e.on) {
            if (open) out.push({ start: open.t, end: null, ip: open.ip, plat: open.plat, lost: true });
            open = e;
        } else if (e.off && open) {
            out.push({ start: open.t, end: e.t, ip: open.ip, plat: open.plat });
            open = null;
        } else if (e.off) out.push({ start: null, end: e.t, ip: e.ip });
    });
    if (open) out.push({ start: open.t, end: null, ip: open.ip, plat: open.plat });
    return out.reverse();
}

// кнопка запуска на время поиска становится красной «Прервать»
function runBtn(scrim, run, label) {
    const b = scrim && scrim.querySelector('[data-a="go"]');
    if (!b) return;
    b.dataset.label = b.dataset.label || label || b.textContent.trim();
    b.dataset.run = run ? '1' : '';
    b.classList.toggle('danger', !!run);
    b.innerHTML = run ? `${icon('x', 14)}Прервать` : `${icon('search', 14)}${U.esc(b.dataset.label)}`;
}
// ход поиска во всех окнах: этап мягко переливается цветом акцента, числа ярче, «1 из 5» — заливка подложки
// по шагам; без счётчика по строке ходит мягкий блик. Разметка одна на весь поиск — анимации не перезапускаются
function progPaint(el, t) {
    if (!el) return;
    const clear = () => {
        clearTimeout(el._doneT);
        el.textContent = '';
        el.className = 'vdl-prog';
    };
    // растаявшая строка не исчезает рывком: строка убирается сразу, а всё, что ниже, стартует с прежнего места
    // и плавно подтягивается вверх (сдвиг меряется по факту — отступы пустой строки схлопываются с соседними)
    const collapse = () => {
        const sibs = [];
        for (let n = el.nextElementSibling; n; n = n.nextElementSibling) sibs.push(n);
        const was = sibs.map(n => n.getBoundingClientRect().top);
        clear();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        sibs.forEach((n, i) => {
            const d = was[i] - n.getBoundingClientRect().top;
            if (Math.abs(d) < 0.5 || !n.animate) return;
            n.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.4,0,.2,1)' });
        });
    };
    if (!t) {
        // работа закончилась: строка зеленеет, свет проходит по ней, и она тает (≈4,4 с, см. .vdl-prog.done)
        if (el.classList.contains('on') && !el.classList.contains('done')) {
            el.classList.remove('ind', 'read');
            el.classList.add('done');
            clearTimeout(el._doneT);
            el._doneT = setTimeout(() => el.classList.contains('done') && collapse(), 4500);
        } else if (!el.classList.contains('done')) clear();
        return;
    }
    // новая работа, пока «готово» ещё не растаяло, — начинаем строку заново
    if (el.classList.contains('done')) clear();
    const f = /(\d+)\s*(?:\/|из)\s*(\d+)/.exec(t),
        a = f ? +f[1] : 0,
        n = f ? +f[2] : 0,
        ok = n > 1 && a > 0 && a <= n;
    const m = /^([^:]{2,60}):\s*(.*)$/.exec(t);
    let lab = m ? m[1] : t,
        fr = '';
    const lf = /\s*\((\d+)\s*\/\s*(\d+)\)/.exec(lab);
    if (lf) {
        lab = lab.replace(lf[0], '').trim();
        fr = lf[1] + '/' + lf[2];
    }
    if (!el.querySelector('.pc')) el.innerHTML = '<span class="pc"><i class="vdl-pdot"></i><span class="pl"></span><span class="fr"></span><span class="rs"></span></span>';
    const pl = el.querySelector('.pl'),
        frEl = el.querySelector('.fr'),
        rs = el.querySelector('.rs');
    if (pl.textContent !== lab) pl.textContent = lab;
    frEl.textContent = fr;
    frEl.hidden = !fr;
    rs.innerHTML = m ? U.esc(m[2]).replace(/\d+(?:[\s.,]\d+)*/g, d => `<b>${d}</b>`) : '';
    el.classList.add('on');
    el.classList.toggle('ind', !ok);
    // «Читаю…/Загружаю…» без счётчика — свет не бежит, а мягко дышит под строкой
    el.classList.toggle('read', !ok && /^(Читаю|Загружаю)/.test(t));
    if (ok) el.style.setProperty('--p', ((a - 0.5) / n).toFixed(3));
}

const Panel = {
    // stack — поверх текущего окна (Админ-действия, Боты): закрыл — вернулся к нему
    open(mode, value = '', opts = {}) {
        if (!HAS.an) return;
        // без новой проверки — возвращаем прежнее окно с отчётом (режим поиска — тот, что был)
        if (!value && this.scrim) {
            if (mode && this._setMode && mode !== this.mode) this._setMode(mode);
            this._stack = !!opts.stack;
            if (opts.stack) {
                this.scrim.hidden = false;
                Layer.el().appendChild(this.scrim);
            } else Layer.show(this.scrim);
            return;
        }
        // новая проверка из окна, открытого поверх Ботов / Админ-действий, — тоже поверх них
        if (value && this.scrim && !this.scrim.hidden && this._stack) opts = Object.assign({}, opts, { stack: true });
        this._stack = !!opts.stack;
        if (this.scrim) this.scrim.remove();
        this.scrim = null;
        if (!opts.stack) Layer.closeModals();
        // поколение окна: результаты проверки из закрытого окна в новое не попадают
        this._gen = (this._gen || 0) + 1;
        this.days = this.days || Store.get('days', 30);
        const scrim = (this.scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal vdl">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('shield', 16)}</span>
              <div><div class="m-title">Аналитика</div><div class="m-sub">Сервер ${U.esc(Api.server() || '?')} · данные с сайта логов под твоим входом</div></div>
              <span style="flex:1"></span><button class="btn" data-a="mail" title="Идея, ошибка или вопрос разработчику">${icon('chat', 14)}Разработчику</button><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="vdl-form">
                <div class="seg" data-g="mode"><button data-v="nick">Игрок</button><button data-v="id">ID</button><button data-v="ip">IP</button><button data-v="dev">Устройство</button></div>
                <input class="inp" data-a="q" placeholder="">
                <div class="seg" data-g="days"><button data-v="7">7 дн.</button><button data-v="30">30 дн.</button><button data-v="90">90 дн.</button><button data-v="180">180 дн.</button><button data-v="custom" title="Свои даты (по МСК)">Свой период</button></div>
                <span class="vdl-period" hidden>с <input class="inp" type="date" data-a="pa"> по <input class="inp" type="date" data-a="pb"></span>
                <button class="btn pri" data-a="go">${icon('search', 14)}Проверить</button>
              </div>
              <div class="vdl-prog"></div>
              <div data-nl class="vdl-out${NewLook.on() ? ' vdl-an' : ''}"></div>
            </div></div></div>`)
        ));
        // закрыл — окно прячется вместе с отчётом, начатая проверка доходит до конца
        const close = () => Layer.hide(scrim);
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        const q = scrim.querySelector('[data-a="q"]');
        const setMode = m => {
            this.mode = m;
            scrim.querySelectorAll('[data-g="mode"] button').forEach(b => b.classList.toggle('on', b.dataset.v === m));
            q.placeholder = { nick: 'Ник: Ivan_Ivanov', id: 'ID игрока: 1016171', ip: 'IP: 95.57.212.23', dev: 'APPMDID устройства' }[m];
        };
        const pa = scrim.querySelector('[data-a="pa"]'),
            pb = scrim.querySelector('[data-a="pb"]'),
            pbox = scrim.querySelector('.vdl-period');
        const setDays = d => {
            this.days = d;
            Store.set('days', d);
            const custom = typeof d !== 'number';
            scrim.querySelectorAll('[data-g="days"] button').forEach(b => b.classList.toggle('on', custom ? b.dataset.v === 'custom' : +b.dataset.v === d));
            pbox.hidden = !custom;
            if (custom) (pa.value = d.a), (pb.value = d.b);
        };
        // сменил период при открытом отчёте — пересчитываем, чтобы отчёт и вкладки были за один период
        const changed = was => !Period.same(was, this.days) && q.value.trim() && (this.busy || scrim.querySelector('.vdl-out').children.length) && go();
        const today = mskDate(Date.now());
        pa.max = pb.max = today;
        const onDates = () => {
            if (!pa.value || !pb.value) return;
            if (pa.value > pb.value) [pa.value, pb.value] = [pb.value, pa.value];
            const was = this.days;
            setDays({ a: pa.value, b: pb.value });
            changed(was);
        };
        pa.onchange = pb.onchange = onDates;
        scrim.querySelectorAll('[data-g="mode"] button').forEach(b => (b.onclick = () => setMode(b.dataset.v)));
        scrim.querySelectorAll('[data-g="days"] button').forEach(
            b =>
                (b.onclick = () => {
                    const was = this.days;
                    // «Свой»: по умолчанию последние полгода, дальше даты меняются в полях
                    if (b.dataset.v === 'custom') setDays(typeof was === 'number' ? { a: mskDate(Date.now() - 180 * 864e5), b: today } : was);
                    else setDays(+b.dataset.v);
                    changed(was);
                })
        );
        this._setMode = setMode;
        setMode(mode || 'nick');
        setDays(this.days);
        q.value = value;
        const go = e => {
            // «Прервать»: проверка останавливается на следующей странице
            if (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.run && this.busy) {
                this._gen = (this._gen || 0) + 1;
                runBtn(this.scrim, false, 'Проверить');
                if (this.scrim) progPaint(this.scrim.querySelector('.vdl-prog'), '');
                return toast('Проверка прервана', 'info');
            }
            const v = q.value.trim();
            if (!v) return q.focus();
            if (this.mode === 'nick') this.byNick(v);
            else if (this.mode === 'id') this.byId(v);
            else if (this.mode === 'ip') this.byIp(v);
            else this.byDev(v);
        };
        scrim.querySelector('[data-a="go"]').onclick = go;
        scrim.querySelector('[data-a="mail"]').onclick = () => Feedback.open();
        q.addEventListener('keydown', e => e.key === 'Enter' && go());
        if (value) go();
        else setTimeout(() => q.focus(), 50);
    },
    stale() {
        return this.busy && this._runGen !== this._gen;
    },
    prog(t) {
        if (this.scrim && !this.stale()) progPaint(this.scrim.querySelector('.vdl-prog'), t);
    },
    out(html) {
        if (this.stale()) throw new Error('окно закрыто');
        const o = this.scrim && this.scrim.querySelector('.vdl-out');
        if (o) o.innerHTML = html;
        return o;
    },
    // box — блок вложенной проверки («Кто ещё с этого IP»): ошибка пишется в него, а не поверх отчёта
    async run(fn, box) {
        let want = this._gen;
        while (this.busy) {
            if (!this.stale()) {
                // кнопка внутри отчёта, который ещё догружается, — просим подождать
                if (box) {
                    toast('Подожди, отчёт ещё загружается', 'info');
                    return false;
                }
                // новая проверка из формы заменяет недоделанную прежнюю: та останавливается на следующей странице
                want = this._gen = (this._gen || 0) + 1;
            }
            // проверка из закрытого или заменённого окна сама прекращает листание — ждём её и запускаем эту
            if (box) box.hidden = false, (box.innerHTML = '<div class="sub" style="margin:4px 0">Загружаю…</div>');
            await this._running;
        }
        // пока ждали, окно сменили или запустили другую проверку — эта уже не нужна
        if (this._gen !== want) return false;
        // каждый отчёт — своё поколение: догружающиеся вкладки прошлого отчёта в новый не пишут
        if (!box) this._gen = (this._gen || 0) + 1;
        this.busy = true;
        this._runGen = this._gen;
        if (!box) runBtn(this.scrim, true, 'Проверить');
        // новая проверка — прежний отчёт убираем сразу, чтобы по нему не кликали, пока грузится новый
        if (!box) this.out('');
        const p = (async () => {
            try {
                await fn();
                if (!box && !this.stale()) Notify.done(this.scrim, 'Аналитика готова', 'Отчёт по игроку загружен');
                return true;
            } catch (e) {
                if (this.stale()) return false;
                this.prog('');
                const msg = `${icon('x', 14)} Не получилось: ${U.esc(e.message)}`;
                if (box) {
                    box.hidden = false;
                    box.innerHTML = `<div class="sub" style="margin:4px 0">${msg}</div>`;
                } else this.out(`<div class="card" style="padding:14px">${msg}</div>`);
                return false;
            } finally {
                if (this._running === p) {
                    this.busy = false;
                    runBtn(this.scrim, false, 'Проверить');
                }
            }
        })();
        this._running = p;
        return p;
    },
    // проверка ещё нужна (окно не закрыто и не заменено)
    alive() {
        return () => !this.stale();
    },

    byNick(nick) {
        return this.player({ player_name__exact: nick }, nick, null);
    },

    byId(id) {
        const v = String(id).trim();
        if (!/^\d+$/.test(v)) {
            if (this.busy) return toast('ID — это число, например 1016171', 'err');
            this._gen = (this._gen || 0) + 1;
            this.out(`<div class="card" style="padding:14px">${icon('x', 14)} ID — это число, например 1016171</div>`);
            return;
        }
        return this.player({ player_id__exact: v }, null, v);
    },

    // общее ядро: собирает сводку по игроку, выбранному либо по нику, либо по ID
    // prev — уже загруженные подключения («Загрузить ещё»): продолжаем с того же места и в том же периоде
    player(sel, nick, id, prev) {
        const nick0 = nick;
        return this.run(async () => {
            const days = prev ? prev.days : this.days;
            const base = prev ? prev.base : Object.assign({}, sel, Period.range(days));
            this.prog('Читаю подключения игрока…');
            let rows;
            if (prev) {
                const r = await Api.all(Object.assign({ category_id__exact: 38 }, base), 10, (p, n) => this.prog(`Ещё подключения: страница ${p}, всего ${prev.rows.length + n}…`), null, this.alive(), prev.rows.next);
                rows = prev.rows.concat(r);
                rows.capped = r.capped;
                rows.next = r.next;
            } else rows = await Api.all(Object.assign({ category_id__exact: 38 }, base), 10, (p, n) => this.prog(`Подключения: страница ${p}, записей ${n}…`), null, this.alive());
            // «Загрузить всё»: листаем, пока не кончатся (или пока окно не закроют / не начнут другой поиск)
            while (prev && prev.all && rows.capped && !this.stale()) {
                const r = await Api.all(Object.assign({ category_id__exact: 38 }, base), 10, (p, n) => this.prog(`Все подключения: загружено ${rows.length + n}…`), null, this.alive(), rows.next);
                const nx = rows.concat(r);
                nx.capped = r.capped;
                nx.next = r.next;
                rows = nx;
            }
            const inMore = rows.capped ? { rows, base, days } : null;
            let note = rows.capped ? `Показаны ${Api.order === 'time' ? 'первые' : 'последние'} ${rows.length} записей о входах — за период есть ещё.` : '';
            if (!rows.length) {
                rows = await Api.all(base, 4, (p, n) => this.prog(`Все записи игрока: страница ${p}, записей ${n}…`), null, this.alive());
                note = 'Подключений за период нет — IP взяты из остальных записей игрока.';
            }
            this.prog('');
            // если искали по ID — подставляем ник, который встречается чаще всего
            if (!nick) {
                const nk = group(rows, r => r.player_name);
                nick = (nk[0] && nk[0].k) || '';
                if (nk.length > 1) note = (note ? note + ' ' : '') + `На этом ID встречались ники: ${nk.slice(0, 6).map(g => g.k).join(', ')}.`;
            }
            // «входов» — только записи о входе (иначе выходы удваивают счёт)
            const con = conn(rows);
            const ips = group(con, r => r.player_ip),
                devs = group(con, devOf);
            const ids = id ? [id] : [...new Set(rows.map(r => r.player_id).filter(Boolean))];
            // уровень — из последнего выхода («Пользователь отключился (Уровень: 34)»)
            const lvRow = rows
                .filter(r => /уровень:\s*\d+/i.test(r.transaction_desc || ''))
                .sort((a, b) => new Date(b.time) - new Date(a.time))[0];
            const level = lvRow ? +String(lvRow.transaction_desc).match(/уровень:\s*(\d+)/i)[1] : null;
            // пока шёл поиск, открыли другого — старые данные в новый отчёт не пишем
            if (this.stale()) return;
            this.report = { kind: 'nick', nick: nick || ('ID ' + id), id: id || null, days, ips, devs, level, related: new Map(), idSet: new Set(rows.map(r => String(r.player_id || '')).concat(ids.map(String)).filter(Boolean)) };
            const o = this.out(`
              <div class="vdl-sum">
                <div class="k"><small>Записей</small><b>${rows.length}</b></div>
                <div class="k"><small>IP-адресов</small><b>${ips.length}</b></div>
                <div class="k"><small>Устройств</small><b>${devs.length}</b></div>
                ${level != null ? `<div class="k"><small>Уровень</small><b title="${U.esc(fmtDate(lvRow.time))}">${level}</b></div>` : ''}
                <div class="k"><small>ID игрока</small><b style="font-size:15px" class="vdl-copyid" data-v="${U.esc(ids.join(', '))}">${U.esc(ids.join(', ') || '—')}</b></div>
              </div>
              ${note ? `<div class="muted" style="font-size:12px;margin-bottom:10px">${U.esc(note)}${inMore ? `<button class="btn" data-a="inmore" style="height:24px;margin-left:6px">${icon('download', 12)}Загрузить ещё</button><button class="btn" data-a="inmore" data-all="1" style="height:24px;margin-left:6px">${icon('download', 12)}Загрузить всё</button>` : ''}</div>` : ''}
              <div class="seg vdl-tabs" data-g="tab"><button data-v="in">${icon('login', 13)}Заходы</button><button data-v="money">${icon('download', 13)}Доходы</button><button data-v="act">${icon('spark', 13)}Активность</button><button data-v="tr">${icon('eye', 13)}Трейды</button><button data-v="ac">${icon('shield', 13)}Античит</button>${ADM_HIDE ? '' : `<button data-v="links">${icon('search', 13)}Связи</button><button data-v="pun">${icon('lock', 13)}Наказания</button>`}</div>
              <div data-tab="in">
                <div class="sec" data-sus hidden><h4>Возможно чужой вход</h4><div class="card" data-l="sus"></div></div>
                <div class="sec"><h4>С чего заходил (платформа)</h4><div class="card" data-l="plat"></div></div>
                <div class="sec" ${ips.length ? '' : 'hidden'}><h4>IP-адреса игрока</h4><div class="card" data-l="ips"></div></div>
                <div class="sec" ${devs.length ? '' : 'hidden'}><h4>Устройства (APPMDID)</h4><div class="card" data-l="devs"></div></div>
                <div class="sec"><h4>Сессии (вход / выход)</h4><div class="card" data-l="ses"></div></div>
                <div class="sec"><h4>Когда играет (по входам, МСК)</h4><div class="card" data-l="hrs"></div></div>
              </div>
              <div data-tab="money" hidden><div class="sec"><h4>Деньги за ${Period.label(days)}</h4><div class="card" data-l="money"></div></div></div>
              <div data-tab="act" hidden><div class="sec"><h4>Чем занимался за ${Period.label(days)} (записей по категориям)</h4><div class="card" data-l="cats"></div></div></div>
              <div data-tab="tr" hidden><div class="sec"><h4>Трейды игрока за ${Period.label(days)}</h4><div class="card" data-l="tr"></div></div></div>
              <div data-tab="ac" hidden><div class="sec"><h4>Античит за ${Period.label(days)}</h4><div class="card" data-l="ac"></div></div></div>
              <div data-tab="links" hidden><div class="sec"><h4>Другие аккаунты с тех же IP и устройств за ${Period.label(days)}</h4><div class="card" data-l="links"></div></div></div>
              <div data-tab="pun" hidden><div class="sec"><h4>Наказания игрока (за ${typeof days === 'number' ? Period.label(Math.max(days, 180)) : Period.label(days) + ', но не меньше 180 дней'})</h4><div class="card" data-l="pun"></div></div></div>
              <div class="btns" style="margin-top:12px"><span style="flex:1"></span><button class="btn" data-a="copy">${icon('download', 14)}Скопировать отчёт</button></div>`);
            // платформы входа
            const conRows = rows.filter(r => /подключ/i.test(r.transaction_desc || ''));
            const plats = group(conRows, platOf);
            this.report.plats = plats.map(g => `${g.k} — ${g.n}`);
            const pb = o.querySelector('[data-l="plat"]');
            if (plats.length) {
                pb.innerHTML = plats
                    .map(g => `<div class="vdl-row"><div class="main"><div class="ttl">${U.esc(g.k)}<span class="vdl-tag" style="--c:#2fbf71">${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}</span></div><div class="sub">${fmtDate(g.first)} — ${fmtDate(g.last)}</div></div></div>`)
                    .join('');
            } else pb.closest('.sec').hidden = true;
            o.querySelectorAll('.vdl-copyid').forEach(el => el.dataset.v && copyText(el, () => el.dataset.v, 'ID'));
            const li = o.querySelector('[data-l="ips"]');
            ips.slice(0, 30).forEach((g, i) => li.appendChild(this.ipRow(g, nick, i ? ips[0].k : '', !i && ips.length > 1)));
            const ld = o.querySelector('[data-l="devs"]');
            devs.forEach(g => (g.plat = [...new Set(rows.filter(r => devOf(r) === g.k).map(platOf).filter(Boolean))].join(', ')));
            devs.slice(0, 15).forEach(g => ld.appendChild(this.devRow(g, nick)));
            // возможно чужой вход: новое устройство и/или другая страна (страна — по IP, сравниваем с основной)
            if (con !== rows || rows.some(r => /подключ/i.test(r.transaction_desc || ''))) this.foreign(o, con, devs, ips, nick);
            // сессии
            const ses = sessionsOf(rows);
            const full = ses.filter(x => x.start && x.end);
            const total = full.reduce((a, x) => a + (x.end - x.start), 0);
            const longest = full.reduce((a, x) => Math.max(a, x.end - x.start), 0);
            this.report.ses = { n: ses.length, total, avg: full.length ? total / full.length : 0, longest };
            const sb = o.querySelector('[data-l="ses"]');
            if (!ses.length) sb.closest('.sec').hidden = true;
            sb.innerHTML = ses.length
                ? `<div class="vdl-row"><div class="main"><div class="ttl">${ses.length} ${plural(ses.length, 'сессия', 'сессии', 'сессий')} · в игре ${durHM(total)}</div>
                     <div class="sub">в среднем ${full.length ? durHM(total / full.length) : '—'} · самая долгая ${longest ? durHM(longest) : '—'}${full.length < ses.length ? ` · без пары вход/выход: ${ses.length - full.length}` : ''}</div></div></div>` +
                  ses
                      .slice(0, 12)
                      .map(
                          x =>
                              `<div class="vdl-row"><div class="main"><div class="ttl">${platTag(x.plat)}${x.start ? fmtDate(x.start) : '?'} — ${x.end ? fmtDate(x.end) : x.lost ? '?' : 'ещё в игре'}</div><div class="sub">${x.start && x.end ? durHM(x.end - x.start) : x.lost ? 'выход не записан' : x.start ? 'выхода пока нет' : 'вход раньше периода'}${x.ip ? ' · ' + U.esc(x.ip) : ''}${x.plat ? ' · ' + U.esc(x.plat) : ''}</div></div></div>`
                      )
                      .join('')
                : '<div class="vdl-row"><div class="main sub">Нет подключений за период</div></div>';
            // часы активности по входам (если входов нет — по всем записям)
            const starts = rows.filter(r => /подключ/i.test(r.transaction_desc || '')).map(r => new Date(r.time).getTime());
            const H = hoursHtml(starts.length ? starts : rows.map(r => new Date(r.time).getTime()), false, starts.length ? ['вход', 'входа', 'входов'] : null);
            this.report.peak = H.peak;
            if (!rows.length) o.querySelector('[data-l="hrs"]').closest('.sec').hidden = true;
            o.querySelector('[data-l="hrs"]').innerHTML = rows.length
                ? `${H.html}<div class="sub" style="padding:0 2px 8px">${H.peak >= 0 ? `Чаще всего заходит в ${String(H.peak).padStart(2, '0')}:00–${String(H.peak).padStart(2, '0')}:59 МСК` : ''}${starts.length ? '' : ' · по всем записям, входов нет'}</div>`
                : '<div class="vdl-row"><div class="main sub">Нет записей за период</div></div>';
            // вкладки: «Доходы», «Активность» и «Трейды» грузятся при первом открытии
            const gen = this._gen;
            const tabs = o.querySelector('[data-g="tab"]');
            // load — первая загрузка, draw — отрисовка, more — следующие страницы (share — вкладка на тех же данных)
            const T = {
                money: { load: async bg => (await this.linked(nick, ids, ips, devs, base, gen, bg)) && this.loadAll(base, gen, bg), draw: (box, d) => this.renderMoney(box, d), more: d => this.moreAll(base, gen, d), share: 'act' },
                act: { load: bg => this.loadAll(base, gen, bg), draw: (box, d) => this.renderCats(box, d), more: d => this.moreAll(base, gen, d), share: 'money' },
                tr: { load: async bg => (await this.linked(nick, ids, ips, devs, base, gen, bg)) && this.loadTrades(sel, gen, base, bg), draw: (box, l) => this.renderTrades(box, l), more: l => this.moreTrades(l, gen) },
                ac: { load: bg => this.loadAc(sel, gen, base, bg), draw: (box, d) => this.renderAc(box, d), more: d => this.moreAc(d, gen) },
                links: { load: bg => this.loadLinks(nick, ids, ips, devs, base, gen, bg), draw: (box, d) => this.renderLinks(box, d), more: d => d },
                pun: { load: bg => this.loadPun(nick, base, gen, bg), draw: (box, d) => this.renderPun(box, d), more: d => d }
            };
            if (ADM_HIDE) delete T.links, delete T.pun;
            const boxOf = t => o.querySelector(`[data-tab="${t}"] .card`);
            const paint = (t, box, d) => {
                if (gen !== this._gen || !d) return;
                T[t].draw(box, d);
                // кнопка «Загрузить ещё» может перерисовываться внутри вкладки — ловим клик на самом блоке
                box._more = async b => {
                    // «Загрузить всё» идёт — повторный клик по его кнопке останавливает
                    if (this._moreBusy) {
                        if (b === this._moreAllBtn) {
                            this._moreStop = true;
                            b.lastChild.textContent = 'Останавливаю…';
                            b.disabled = true;
                        } else toast('Подожди, ещё загружается', 'info');
                        return;
                    }
                    const all = !!b.dataset.all;
                    this._moreBusy = true;
                    this._moreStop = false;
                    this._moreAllBtn = all ? b : null;
                    box.querySelectorAll('[data-a="more"]').forEach(x => x !== b && (x.disabled = true));
                    b.lastChild.textContent = all ? 'Стоп' : 'Загружаю…';
                    b.disabled = !all;
                    let nd = d;
                    try {
                        do nd = await T[t].more(nd);
                        while (all && nd && nd.capped && !this._moreStop && gen === this._gen);
                    } catch (e) {
                        if (gen === this._gen) toast('Не загрузилось: ' + e.message, 'err');
                    } finally {
                        this._moreBusy = false;
                        this._moreStop = false;
                        this._moreAllBtn = null;
                    }
                    if (gen !== this._gen) return;
                    this.prog('');
                    paint(t, box, nd);
                    const sh = T[t].share;
                    if (sh && started[sh]) paint(sh, boxOf(sh), nd);
                };
                if (!box._moreOn) {
                    box._moreOn = true;
                    box.addEventListener('click', e => {
                        const b = e.target.closest('[data-a="more"]');
                        if (b && !b.disabled && box._more) box._more(b);
                    });
                }
            };
            const loaders = {};
            // вкладка грузится в фоне, пока её не открыли («Доходы» и «Активность» — одни данные)
            const lane = t => () => !(T[t].share ? [t, T[t].share] : [t]).includes(this.tab);
            Object.keys(T).forEach(t => (loaders[t] = box => T[t].load(lane(t)).then(d => paint(t, box, d))));
            this._moreBusy = false;
            const started = {};
            const start = t => {
                if (!loaders[t] || started[t]) return started[t];
                const box = o.querySelector(`[data-tab="${t}"] .card`);
                box.innerHTML = NewLook.on() ? '<div class="vdl-skel"><i></i><i></i><i></i></div>' : '<div class="vdl-row"><div class="main sub">Загружаю…</div></div>';
                return (started[t] = loaders[t](box).catch(err => {
                    if (gen !== this._gen) return;
                    started[t] = false;
                    if (this.tab === t) this.prog('');
                    box.innerHTML = `<div class="vdl-row"><div class="main sub">Не загрузилось: ${U.esc(err.message)}</div><div class="vdl-btns"><button class="btn" data-a="retry">Повторить</button></div></div>`;
                    box.querySelector('[data-a="retry"]').onclick = () => show(t);
                }));
            };
            let cur = null;
            const show = t => {
                this.tab = t;
                tabScroll(o, tabs, cur, t, () => {
                    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === t));
                    o.querySelectorAll('[data-tab]').forEach(x => (x.hidden = x.dataset.tab !== t));
                }, v => `[data-tab="${v}"]`);
                cur = t;
                start(t);
            };
            tabs.querySelectorAll('button').forEach(b => (b.onclick = () => show(b.dataset.v)));
            show(loaders[this.tab] || this.tab === 'in' ? this.tab : 'in');
            // остальные вкладки — потихоньку в фоне, по одной; открытая страница и кнопки идут вне очереди
            (async () => {
                for (const t of Object.keys(T)) {
                    if (gen !== this._gen) return;
                    await start(t);
                }
            })();
            o.querySelectorAll('[data-a="inmore"]').forEach(im => (im.onclick = () => this.player(sel, nick0, id, Object.assign({}, inMore, { all: !!im.dataset.all }))));
            o.querySelector('[data-a="copy"]').onclick = () => this.copy();
            this.secCopy(o);
        });
    },

    // все записи игрока за период (до 500) — одни на «Доходы» и «Активность»
    // bg() → true: грузится в фоне — без строки прогресса и с уступкой очереди
    fgOk(gen, bg) {
        return gen === this._gen && !(bg && bg());
    },
    loadAll(base, gen, bg) {
        const key = gen + '|' + JSON.stringify(base);
        if (this._all && this._all.key === key) return this._all.p;
        const LIM = 10;
        const p = Api.all(base, LIM, (pg, n) => this.fgOk(gen, bg) && this.prog(`Все записи игрока: страница ${pg}, записей ${n}…`), null, () => gen === this._gen, 0, { bg }).then(rows => {
            if (this.fgOk(gen, bg)) this.prog('');
            return { rows, capped: rows.capped, next: rows.next };
        });
        this._all = { key, p };
        p.catch(() => this._all && this._all.p === p && (this._all = null));
        return p;
    },
    // следующие страницы тех же записей — дописываются в тот же объект (его видят «Доходы» и «Активность»)
    async moreAll(base, gen, d) {
        const r = await Api.all(base, 10, (pg, n) => gen === this._gen && this.prog(`Ещё записи игрока: всего ${d.rows.length + n}…`), null, this.moreAlive(gen), d.next);
        if (gen !== this._gen) return d;
        this.prog('');
        d.rows.push(...r);
        d.capped = r.capped;
        d.next = r.next;
        return d;
    },
    // «Стоп» во время «Загрузить всё» прерывает листание на следующей странице
    moreAlive(gen) {
        return () => gen === this._gen && !this._moreStop;
    },
    moreBtn() {
        const b = (all, t) => `<button class="btn" data-a="more"${all ? ' data-all="1" title="Листать, пока записи не кончатся; можно остановить"' : ''} style="height:24px;margin-left:6px">${icon('download', 12)}${t}</button>`;
        return b(false, 'Загрузить ещё') + b(true, 'Загрузить всё');
    },
    capNote(d) {
        return `<div class="sub" style="padding:8px 2px">${d.rows.length} ${plural(d.rows.length, 'запись', 'записи', 'записей')} игрока${d.capped ? (Api.order === 'time' ? ' — посчитаны первые за период, есть ещё' : ' — посчитаны последние, за период есть ещё') + this.moreBtn() : ''}</div>`;
    },
    renderMoney(box, d) {
        return NewLook.on() ? this.renderMoneyNew(box, d) : this.renderMoneyOld(box, d);
    },
    renderMoneyNew(box, d) {
        if (!d.rows.length) return (box.innerHTML = '<div class="vdl-row"><div class="main sub">Записей за период нет</div></div>');
        const ops = d.rows.map(r => ({ r, a: amtOf(r), t: new Date(r.time).getTime() || 0 })).filter(x => Number.isFinite(x.a) && x.a !== 0);
        const inc = ops.filter(x => x.a > 0).reduce((s, x) => s + x.a, 0);
        const exp = ops.filter(x => x.a < 0).reduce((s, x) => s + x.a, 0);
        const newestFirst = Api.order === '-time';
        const bals = d.rows
            .map((r, i) => ({ b: balOf(r), t: new Date(r.time).getTime() || 0, i }))
            .filter(x => Number.isFinite(x.b))
            .sort((a, b) => a.t - b.t || (newestFirst ? b.i - a.i : a.i - b.i));
        const b0 = bals[0], b1 = bals[bals.length - 1];
        // баланс «в начале» — до первой операции периода, если её сумма известна
        if (b0) {
            const a0 = amtOf(d.rows[b0.i]);
            b0.start = Number.isFinite(a0) ? b0.b - a0 : b0.b;
        }
        // вид списка операций: сортировка, фильтр, сколько показано (сохраняется между перерисовками)
        const V = (d._mv = d._mv || { sort: 'big', f: 'all', n: 30, cats: false, gives: 15 });
        const flt = ops.filter(x => V.f === 'all' || (V.f === 'in' ? x.a > 0 : x.a < 0));
        const big = flt.slice().sort(V.sort === 'big' ? (a, b) => Math.abs(b.a) - Math.abs(a.a) : V.sort === 'new' ? (a, b) => b.t - a.t : (a, b) => a.t - b.t);
        // отдал деньги другому игроку: расход, где в тексте «передал/перевёл…» и чужой ник
        const self = new Set(d.rows.map(r => String(r.player_name || '').toLowerCase()).filter(Boolean));
        const toWhom = r => (String(r.transaction_desc || '').match(NICK_RE) || []).find(n => !self.has(n.toLowerCase()));
        const givesAll = ops.filter(x => x.a < 0 && GIVE_RE.test(String(x.r.transaction_desc || '')) && toWhom(x.r)).sort((a, b) => b.t - a.t);
        const gives = givesAll.slice(0, V.gives);
        // передачи связанным аккаунтам: запись про передачу («передал / получил…») и ник из связей
        const lk = this.linkNicks();
        const XF = /передал|передач|перев[её]л|получил|отдал|отправил|подарил/i;
        const xferOf = r => {
            const t = String(r.transaction_desc || '');
            return XF.test(t) ? (t.match(NICK_RE) || []).find(n => lk.has(n.toLowerCase()) && !self.has(n.toLowerCase())) : undefined;
        };
        const xfer = ops.filter(x => xferOf(x.r));
        // трансферы по твинкам: все переводы (часто много мелких) складываются, список — по кнопке
        const xg = new Map();
        xfer.forEach(x => {
            const n = xferOf(x.r),
                k = n.toLowerCase();
            const g = xg.get(k) || { nick: n, out: 0, inc: 0, list: [], first: Infinity, last: 0 };
            if (x.a < 0) g.out -= x.a;
            else g.inc += x.a;
            g.list.push(x);
            g.first = Math.min(g.first, x.t);
            g.last = Math.max(g.last, x.t);
            xg.set(k, g);
        });
        const xGroups = [...xg.values()].sort((p, q) => q.out + q.inc - (p.out + p.inc));
        this._xfOpen = this._xfOpen || new Set();
        const xfHtml = xGroups.length
            ? `<div class="vdl-xfs"><div class="sub" style="padding:4px 2px 6px">Трансферы на связанные аккаунты · ${fmtNum(xGroups.reduce((a, g) => a + g.out, 0))} ушло${xGroups.some(g => g.inc) ? ` · ${fmtNum(xGroups.reduce((a, g) => a + g.inc, 0))} пришло` : ''}</div>${xGroups
                  .map(
                      g => `<details class="vdl-xf" data-xf="${U.esc(g.nick.toLowerCase())}"${this._xfOpen.has(g.nick.toLowerCase()) ? ' open' : ''}><summary class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:#f5a524">трансфер</span><b>${U.esc(g.nick)}</b><span class="vdl-tag">${g.list.length} ${plural(g.list.length, 'перевод', 'перевода', 'переводов')}</span>${g.out ? `<span class="vdl-neg">→ ${fmtNum(g.out)}</span>` : ''}${g.inc ? ` <span class="vdl-pos">← ${fmtNum(g.inc)}</span>` : ''}</div><div class="sub">${fmtSpan(g.first, g.last)}</div></div><span class="btn vdl-xf-b">${icon('eye', 13)}<span class="o">Скрыть</span><span class="c">Показать</span></span></summary>${g.list
                          .slice()
                          .sort((p, q) => q.t - p.t)
                          .map(x => `<div class="vdl-row vdl-xf-r"><div class="main"><div class="ttl"><span class="${x.a < 0 ? 'vdl-neg' : 'vdl-pos'}">${fmtMoney(x.a)}</span></div><div class="sub">${fmtDate(x.t)} · ${U.esc(moneyText(String(x.r.transaction_desc || '')))}</div></div></div>`)
                          .join('')}</details>`
                  )
                  .join('')}</div>`
            : '';
        // доходы и расходы по категориям
        const byCat = sign => {
            const m = new Map();
            ops.filter(x => Math.sign(x.a) === sign).forEach(x => {
                const k = String(x.r.category_id ?? 'none');
                const g = m.get(k) || { k, sum: 0, n: 0 };
                g.sum += x.a;
                g.n++;
                m.set(k, g);
            });
            return [...m.values()].sort((a, b) => Math.abs(b.sum) - Math.abs(a.sum));
        };
        const bars = (list, cls) => {
            const max = list.length ? Math.abs(list[0].sum) : 1;
            return list
                .map(g => {
                    const L = catLabel(g.k, d.rows);
                    return `<div class="vdl-bar"><span class="nm ${L.known ? '' : 'guess'}" title="${U.esc(L.name)}"><span class="t">${U.esc(L.name)}</span>${L.known ? '' : `<button class="vdl-ren" data-cid="${U.esc(g.k)}" title="Подписать категорию">✎</button>`}</span><span class="tr"><b class="${cls}" style="width:${Math.max(3, Math.round((Math.abs(g.sum) / max) * 100))}%"></b></span><span class="n ${cls}">${fmtMoney(g.sum)}</span></div>`;
                })
                .join('');
        };
        const cInAll = byCat(1), cOutAll = byCat(-1);
        const cIn = V.cats ? cInAll : cInAll.slice(0, 6), cOut = V.cats ? cOutAll : cOutAll.slice(0, 6);
        const moreB = (a, t) => `<button class="btn" data-mv="${a}" style="height:26px;margin:6px 2px">${t}</button>`;
        const seg = (k, opts) => `<span class="seg" style="display:inline-flex;margin:0 6px 0 0">${opts.map(([v, t]) => `<button data-mk="${k}" data-v="${v}" class="${V[k] === v ? 'on' : ''}" style="height:26px">${t}</button>`).join('')}</span>`;
        this.report.money = { inc, exp, b0: b0 && !d.capped ? b0.start : NaN, b1: b1 && b1.b, n: d.rows.length, capped: d.capped };
        const cls = n => (n > 0 ? 'vdl-pos' : n < 0 ? 'vdl-neg' : '');
        box.innerHTML = `
          <div class="vdl-money">
            <div class="k"><small>Пришло</small><b class="vdl-pos">${ops.length ? fmtMoney(inc) : '—'}</b></div>
            <div class="k"><small>Ушло</small><b class="vdl-neg">${ops.length ? fmtMoney(exp) : '—'}</b></div>
            <div class="k"><small>Итог по операциям</small><b class="${cls(inc + exp)}">${ops.length ? fmtMoney(inc + exp) : '—'}</b></div>
            <div class="k"><small>${d.capped && Api.order === 'time' ? 'Баланс в конце загруженного' : 'Баланс сейчас'}</small><b>${b1 ? fmtNum(b1.b) : '—'}</b>${b0 && b0 !== b1 && !d.capped ? `<small>в начале периода ${fmtNum(b0.start)}</small>` : ''}</div>
          </div>
          ${xfHtml}
          ${ops.length ? '' : '<div class="sub" style="padding:0 2px 8px">Денежных операций за период нет (или сайт не отдаёт сумму)</div>'}
          ${cIn.length || cOut.length ? `<div class="vdl-m2">${cIn.length ? `<div><div class="vdl-sh">Откуда приходили</div>${bars(cIn, 'vdl-pos')}</div>` : ''}${cOut.length ? `<div><div class="vdl-sh">На что уходили</div>${bars(cOut, 'vdl-neg')}</div>` : ''}</div>` : ''}
          ${cInAll.length > 6 || cOutAll.length > 6 ? moreB('cats', V.cats ? 'Свернуть категории' : `Все категории (${cInAll.length + cOutAll.length})`) : ''}
          ${gives.length ? `<details class="vdl-fold" data-fold="gives"${V.givesOpen ? ' open' : ''}><summary>Передал другим игрокам <span class="vdl-sh n" style="margin:0">${givesAll.length}</span><span class="sp"></span><span class="vdl-neg">${fmtMoney(givesAll.reduce((a, x) => a + x.a, 0))}</span></summary><div>${gives.map(x => `<div class="vdl-op${xferOf(x.r) ? ' xf' : ''}"><b class="amt vdl-neg">${fmtMoney(x.a)}</b><div class="d">${U.esc(moneyText(String(x.r.transaction_desc || '')))}<small>${fmtDate(x.t)}</small></div><div class="tg"><span class="vdl-tag" style="--c:#f5a524">→ ${U.esc(toWhom(x.r))}</span></div></div>`).join('')}${givesAll.length > gives.length ? moreB('gives', `Показать ещё (осталось ${givesAll.length - gives.length})`) : ''}</div></details>` : ''}
          ${ops.length ? `<div class="vdl-sh">Все операции <span class="n">${flt.length}</span><span class="sp"></span>${seg('f', [['all', 'Все'], ['in', 'Пришло'], ['out', 'Ушло']])}${seg('sort', [['big', 'Крупные'], ['new', 'Новые'], ['old', 'Старые']])}</div>${big.slice(0, V.n).map(x => `<div class="vdl-op${xferOf(x.r) ? ' xf' : ''}"><b class="amt ${cls(x.a)}">${fmtMoney(x.a)}</b><div class="d" title="${U.esc(moneyText(String(x.r.transaction_desc || '')))}">${U.esc(moneyText(String(x.r.transaction_desc || '')))}<small>${fmtDate(x.t)}</small></div><div class="tg"><span class="vdl-tag" style="--c:#8b8f9a">${U.esc(catLabel(x.r.category_id, d.rows).name)}</span>${xferOf(x.r) ? '<span class="vdl-tag" style="--c:#f5a524">трансфер</span>' : ''}</div></div>`).join('')}${big.length > V.n ? moreB('ops', `Показать ещё 50 (осталось ${big.length - V.n})`) + moreB('opsall', 'Показать все') : ''}` : ''}
          ${this.capNote(d)}`;
        const redraw = () => {
            // перерисовка не сбрасывает прокрутку окна
            const sc = box.closest('.pane'), top = sc && sc.scrollTop;
            this.renderMoneyNew(box, d);
            if (sc) sc.scrollTop = top;
        };
        box.querySelectorAll('details.vdl-xf').forEach(el => el.addEventListener('toggle', () => (el.open ? this._xfOpen.add(el.dataset.xf) : this._xfOpen.delete(el.dataset.xf))));
        box.querySelectorAll('details[data-fold="gives"]').forEach(el => el.addEventListener('toggle', () => (V.givesOpen = el.open)));
        box.querySelectorAll('[data-mv]').forEach(
            b =>
                (b.onclick = () => {
                    const a = b.dataset.mv;
                    if (a === 'cats') V.cats = !V.cats;
                    else if (a === 'gives') V.gives += 50;
                    else if (a === 'ops') V.n += 50;
                    else if (a === 'opsall') V.n = Infinity;
                    redraw();
                })
        );
        box.querySelectorAll('[data-mk]').forEach(
            b =>
                (b.onclick = () => {
                    V[b.dataset.mk] = b.dataset.v;
                    V.n = 30;
                    redraw();
                })
        );
        this.renameButtons(box, () => this.renderMoneyNew(box, d), d.rows);
    },
    renderMoneyOld(box, d) {
        if (!d.rows.length) return (box.innerHTML = '<div class="vdl-row"><div class="main sub">Записей за период нет</div></div>');
        const ops = d.rows.map(r => ({ r, a: amtOf(r), t: new Date(r.time).getTime() || 0 })).filter(x => Number.isFinite(x.a) && x.a !== 0);
        const inc = ops.filter(x => x.a > 0).reduce((s, x) => s + x.a, 0);
        const exp = ops.filter(x => x.a < 0).reduce((s, x) => s + x.a, 0);
        const newestFirst = Api.order === '-time';
        const bals = d.rows
            .map((r, i) => ({ b: balOf(r), t: new Date(r.time).getTime() || 0, i }))
            .filter(x => Number.isFinite(x.b))
            .sort((a, b) => a.t - b.t || (newestFirst ? b.i - a.i : a.i - b.i));
        const b0 = bals[0], b1 = bals[bals.length - 1];
        // баланс «в начале» — до первой операции периода, если её сумма известна
        if (b0) {
            const a0 = amtOf(d.rows[b0.i]);
            b0.start = Number.isFinite(a0) ? b0.b - a0 : b0.b;
        }
        // вид списка операций: сортировка, фильтр, сколько показано (сохраняется между перерисовками)
        const V = (d._mv = d._mv || { sort: 'big', f: 'all', n: 30, cats: false, gives: 15 });
        const flt = ops.filter(x => V.f === 'all' || (V.f === 'in' ? x.a > 0 : x.a < 0));
        const big = flt.slice().sort(V.sort === 'big' ? (a, b) => Math.abs(b.a) - Math.abs(a.a) : V.sort === 'new' ? (a, b) => b.t - a.t : (a, b) => a.t - b.t);
        // отдал деньги другому игроку: расход, где в тексте «передал/перевёл…» и чужой ник
        const self = new Set(d.rows.map(r => String(r.player_name || '').toLowerCase()).filter(Boolean));
        const toWhom = r => (String(r.transaction_desc || '').match(NICK_RE) || []).find(n => !self.has(n.toLowerCase()));
        const givesAll = ops.filter(x => x.a < 0 && GIVE_RE.test(String(x.r.transaction_desc || '')) && toWhom(x.r)).sort((a, b) => b.t - a.t);
        const gives = givesAll.slice(0, V.gives);
        // передачи связанным аккаунтам: запись про передачу («передал / получил…») и ник из связей
        const lk = this.linkNicks();
        const XF = /передал|передач|перев[её]л|получил|отдал|отправил|подарил/i;
        const xferOf = r => {
            const t = String(r.transaction_desc || '');
            return XF.test(t) ? (t.match(NICK_RE) || []).find(n => lk.has(n.toLowerCase()) && !self.has(n.toLowerCase())) : undefined;
        };
        const xfer = ops.filter(x => xferOf(x.r));
        // трансферы по твинкам: все переводы (часто много мелких) складываются, список — по кнопке
        const xg = new Map();
        xfer.forEach(x => {
            const n = xferOf(x.r),
                k = n.toLowerCase();
            const g = xg.get(k) || { nick: n, out: 0, inc: 0, list: [], first: Infinity, last: 0 };
            if (x.a < 0) g.out -= x.a;
            else g.inc += x.a;
            g.list.push(x);
            g.first = Math.min(g.first, x.t);
            g.last = Math.max(g.last, x.t);
            xg.set(k, g);
        });
        const xGroups = [...xg.values()].sort((p, q) => q.out + q.inc - (p.out + p.inc));
        this._xfOpen = this._xfOpen || new Set();
        const xfHtml = xGroups.length
            ? `<div class="vdl-xfs"><div class="sub" style="padding:4px 2px 6px">Трансферы на связанные аккаунты · ${fmtNum(xGroups.reduce((a, g) => a + g.out, 0))} ушло${xGroups.some(g => g.inc) ? ` · ${fmtNum(xGroups.reduce((a, g) => a + g.inc, 0))} пришло` : ''}</div>${xGroups
                  .map(
                      g => `<details class="vdl-xf" data-xf="${U.esc(g.nick.toLowerCase())}"${this._xfOpen.has(g.nick.toLowerCase()) ? ' open' : ''}><summary class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:#f5a524">трансфер</span><b>${U.esc(g.nick)}</b><span class="vdl-tag">${g.list.length} ${plural(g.list.length, 'перевод', 'перевода', 'переводов')}</span>${g.out ? `<span class="vdl-neg">→ ${fmtNum(g.out)}</span>` : ''}${g.inc ? ` <span class="vdl-pos">← ${fmtNum(g.inc)}</span>` : ''}</div><div class="sub">${fmtSpan(g.first, g.last)}</div></div><span class="btn vdl-xf-b">${icon('eye', 13)}<span class="o">Скрыть</span><span class="c">Показать</span></span></summary>${g.list
                          .slice()
                          .sort((p, q) => q.t - p.t)
                          .map(x => `<div class="vdl-row vdl-xf-r"><div class="main"><div class="ttl"><span class="${x.a < 0 ? 'vdl-neg' : 'vdl-pos'}">${fmtMoney(x.a)}</span></div><div class="sub">${fmtDate(x.t)} · ${U.esc(moneyText(String(x.r.transaction_desc || '')))}</div></div></div>`)
                          .join('')}</details>`
                  )
                  .join('')}</div>`
            : '';
        // доходы и расходы по категориям
        const byCat = sign => {
            const m = new Map();
            ops.filter(x => Math.sign(x.a) === sign).forEach(x => {
                const k = String(x.r.category_id ?? 'none');
                const g = m.get(k) || { k, sum: 0, n: 0 };
                g.sum += x.a;
                g.n++;
                m.set(k, g);
            });
            return [...m.values()].sort((a, b) => Math.abs(b.sum) - Math.abs(a.sum));
        };
        const bars = (list, cls) => {
            const max = list.length ? Math.abs(list[0].sum) : 1;
            return list
                .map(g => {
                    const L = catLabel(g.k, d.rows);
                    return `<div class="vdl-bar"><span class="nm ${L.known ? '' : 'guess'}" title="${U.esc(L.name)}"><span class="t">${U.esc(L.name)}</span>${L.known ? '' : `<button class="vdl-ren" data-cid="${U.esc(g.k)}" title="Подписать категорию">✎</button>`}</span><span class="tr"><b class="${cls}" style="width:${Math.max(3, Math.round((Math.abs(g.sum) / max) * 100))}%"></b></span><span class="n ${cls}">${fmtMoney(g.sum)}</span></div>`;
                })
                .join('');
        };
        const cInAll = byCat(1), cOutAll = byCat(-1);
        const cIn = V.cats ? cInAll : cInAll.slice(0, 6), cOut = V.cats ? cOutAll : cOutAll.slice(0, 6);
        const moreB = (a, t) => `<button class="btn" data-mv="${a}" style="height:26px;margin:6px 2px">${t}</button>`;
        const seg = (k, opts) => `<span class="seg" style="display:inline-flex;margin:0 6px 0 0">${opts.map(([v, t]) => `<button data-mk="${k}" data-v="${v}" class="${V[k] === v ? 'on' : ''}" style="height:26px">${t}</button>`).join('')}</span>`;
        this.report.money = { inc, exp, b0: b0 && !d.capped ? b0.start : NaN, b1: b1 && b1.b, n: d.rows.length, capped: d.capped };
        const cls = n => (n > 0 ? 'vdl-pos' : n < 0 ? 'vdl-neg' : '');
        box.innerHTML = `
          <div class="vdl-money">
            <div class="k"><small>Пришло</small><b class="vdl-pos">${ops.length ? fmtMoney(inc) : '—'}</b></div>
            <div class="k"><small>Ушло</small><b class="vdl-neg">${ops.length ? fmtMoney(exp) : '—'}</b></div>
            <div class="k"><small>Итог по операциям</small><b class="${cls(inc + exp)}">${ops.length ? fmtMoney(inc + exp) : '—'}</b></div>
            <div class="k"><small>${d.capped && Api.order === 'time' ? 'Баланс в конце загруженного' : 'Баланс сейчас'}</small><b>${b1 ? fmtNum(b1.b) : '—'}</b>${b0 && b0 !== b1 && !d.capped ? `<small>в начале периода ${fmtNum(b0.start)}</small>` : ''}</div>
          </div>
          ${xfHtml}
          ${ops.length ? '' : '<div class="sub" style="padding:0 2px 8px">Денежных операций за период нет (или сайт не отдаёт сумму)</div>'}
          ${cIn.length ? `<div class="sub" style="padding:8px 2px 2px">Откуда приходили деньги</div>${bars(cIn, 'vdl-pos')}` : ''}
          ${cOut.length ? `<div class="sub" style="padding:8px 2px 2px">На что уходили</div>${bars(cOut, 'vdl-neg')}` : ''}
          ${cInAll.length > 6 || cOutAll.length > 6 ? moreB('cats', V.cats ? 'Свернуть категории' : `Все категории (${cInAll.length + cOutAll.length})`) : ''}
          ${gives.length ? `<div class="sub" style="padding:10px 2px 2px">Передал другим игрокам</div>${gives.map(x => `<div class="vdl-row m-give"><div class="main"><div class="ttl"><span class="vdl-neg">${fmtMoney(x.a)}</span><span class="vdl-tag" style="--c:#f5a524">→ ${U.esc(toWhom(x.r))}</span>${xferOf(x.r) ? '<span class="vdl-tag" style="--c:#f5a524">трансфер</span>' : ''}</div><div class="sub">${fmtDate(x.t)} · ${U.esc(moneyText(String(x.r.transaction_desc || '')))}</div></div></div>`).join('')}${givesAll.length > gives.length ? moreB('gives', `Показать ещё (осталось ${givesAll.length - gives.length})`) : ''}` : ''}
          ${ops.length ? `<div class="sub" style="padding:10px 2px 6px">Все операции · ${flt.length}</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px">${seg('f', [['all', 'Все'], ['in', 'Пришло'], ['out', 'Ушло']])}${seg('sort', [['big', 'Крупные'], ['new', 'Новые'], ['old', 'Старые']])}</div>${big.slice(0, V.n).map(x => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="${cls(x.a)}">${fmtMoney(x.a)}</span><span class="vdl-tag">${U.esc(catLabel(x.r.category_id, d.rows).name)}</span>${xferOf(x.r) ? '<span class="vdl-tag" style="--c:#f5a524">трансфер</span>' : ''}</div><div class="sub">${fmtDate(x.t)} · ${U.esc(moneyText(String(x.r.transaction_desc || '')))}</div></div></div>`).join('')}${big.length > V.n ? moreB('ops', `Показать ещё 50 (осталось ${big.length - V.n})`) + moreB('opsall', 'Показать все') : ''}` : ''}
          ${this.capNote(d)}`;
        const redraw = () => {
            // перерисовка не сбрасывает прокрутку окна
            const sc = box.closest('.pane'), top = sc && sc.scrollTop;
            this.renderMoneyOld(box, d);
            if (sc) sc.scrollTop = top;
        };
        box.querySelectorAll('details.vdl-xf').forEach(el => el.addEventListener('toggle', () => (el.open ? this._xfOpen.add(el.dataset.xf) : this._xfOpen.delete(el.dataset.xf))));
        box.querySelectorAll('[data-mv]').forEach(
            b =>
                (b.onclick = () => {
                    const a = b.dataset.mv;
                    if (a === 'cats') V.cats = !V.cats;
                    else if (a === 'gives') V.gives += 50;
                    else if (a === 'ops') V.n += 50;
                    else if (a === 'opsall') V.n = Infinity;
                    redraw();
                })
        );
        box.querySelectorAll('[data-mk]').forEach(
            b =>
                (b.onclick = () => {
                    V[b.dataset.mk] = b.dataset.v;
                    V.n = 30;
                    redraw();
                })
        );
        this.renameButtons(box, () => this.renderMoneyOld(box, d), d.rows);
    },
    // ✎ у категории без названия: подписать прямо в списке
    renameButtons(box, redraw, rows) {
        box.querySelectorAll('.vdl-ren').forEach(
            bt =>
                (bt.onclick = e => {
                    e.stopPropagation();
                    const id = bt.dataset.cid;
                    const nm = bt.closest('.nm');
                    nm.innerHTML = `<input class="inp" data-ren-inp maxlength="40" placeholder="Название #${U.esc(id)}" style="height:26px;width:100%">`;
                    const inp = nm.querySelector('input');
                    inp.value = guessCat(id, rows || []) || '';
                    let done = false;
                    const ok = () => {
                        if (done) return;
                        done = true;
                        const v = inp.value.trim();
                        if (v) CatLearn.name(id, v);
                        setTimeout(redraw, 0);
                    };
                    inp.addEventListener('keydown', ev => ev.key === 'Enter' && ok());
                    inp.addEventListener('blur', ok);
                    inp.focus();
                })
        );
    },
    // подозрительные сообщения игрока: упоминания админов из списка, реал, читы, разговоры про администрацию, контакты
    susScan(d) {
        const self = this.report && this.report.nick;
        const adm = admRe(self);
        const sOff = new Set(Store.get('susOff', []));
        const key = d.rows.length + '|' + admList().join(',') + '|' + [...sOff].join(',');
        if (d._sus && d._sus.key === key) return d._sus;
        let msgs = 0;
        const list = [];
        // сообщения игрока по времени — для контекста вокруг найденного
        const msgRows = [];
        // свои ники (по ID мог менять) — не собеседники
        const mine = new Set(d.rows.map(r => String(r.player_name || '').toLowerCase()).filter(Boolean));
        if (self) mine.add(String(self).toLowerCase());
        const talk = new Map();
        // собеседник — ник в тексте или в любом другом поле записи (получатель, цель и т. п.)
        const withOf = (text, r) => {
            let all = text;
            if (r) for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && k !== 'transaction_desc' && k !== 'player_name' && v.length < 64) all += ' ' + v;
            return [...new Set(all.match(NICK_RE) || [])].filter(n => !mine.has(n.toLowerCase()));
        };
        d.rows.forEach(r => {
            if (String(r.category_id) === '38') return;
            const text = String(r.transaction_desc || '');
            // служебные записи («Жалоба от … Тип: закрыта. Причина: администратор закрыл обращение») — не слова игрока
            // админ-чаты и прочие админские категории — переписка администрации, не игрока
            const cn = catName(r);
            const admCat = /админ|admin/i.test(cn);
            const msg = (MSG_CAT.test(cn) || MSG_TXT.test(text)) && !/Тип:\s*[^.]{1,30}\.\s*Причина:/i.test(text);
            if (msg && !admCat) {
                msgs++;
                msgRows.push({ r, t: new Date(r.time).getTime() || 0, c: String(r.category_id), text });
                withOf(text, r).forEach(n => {
                    const g = talk.get(n) || { k: n, n: 0, last: 0 };
                    g.n++;
                    g.last = Math.max(g.last, new Date(r.time).getTime() || 0);
                    talk.set(n, g);
                });
            }
            // админов ищем во всех записях (передачи, трейды), остальное — только в сообщениях
            // ник админа из списка — в любой записи (спек, наказания, передачи, трейды);
            // в админ-чатах из фраз — только то, что нельзя и администрации: оскорбления, родные, угрозы
            const hits = susHits(text, adm).filter(h => h.k === 'adm' || ANY.has(h.k) || (msg && (!admCat || STRICT.has(h.k))));
            // мат латиницей («cyka», «xyй»): те же слова после замены латинских двойников (длина не меняется)
            if (msg && /[acepoxykm]/i.test(text) && !/использовал\s+подмену\s+символов/i.test(text)) {
                const lat = deLat(text);
                if (lat !== text) {
                    const seen = new Set(hits.map(h => h.a));
                    susHits(lat, null)
                        .filter(h => STRICT.has(h.k) && !seen.has(h.a))
                        .forEach(h => hits.push(h));
                }
            }
            // подмена символов: сама запись не нарушение, помечаем только если спрятанный текст подозрительный
            const bm = msg && /использовал\s+подмену\s+символов/i.test(text) ? /Текст:\s*/i.exec(text) : null;
            if (bm) {
                const off = bm.index + bm[0].length,
                    raw = text.slice(off),
                    fixed = deLat(raw);
                if (fixed !== raw) {
                    const seen = new Set(hits.map(h => h.a));
                    susHits(fixed, null)
                        .filter(h => !ANY.has(h.k) && !seen.has(h.a + off))
                        .forEach(h => hits.push({ k: 'bypass', a: h.a + off, b: h.b + off }));
                }
            }
            if (sOff.size) for (let i = hits.length; i--; ) if (sOff.has(hits[i].k)) hits.splice(i, 1);
            if (hits.length) list.push({ r, text, hits, kinds: [...new Set(hits.map(h => h.k))], with: msg ? withOf(text, r) : [] });
        });
        list.sort((a, b) => new Date(b.r.time) - new Date(a.r.time));
        msgRows.sort((a, b) => a.t - b.t);
        return (d._sus = { key, msgs, list, msgRows, talk: [...talk.values()].sort((a, b) => b.n - a.n || b.last - a.last), admN: admList().length, off: (d._sus && d._sus.off) || new Set() });
    },
    susHtml(d) {
        const S = this.susScan(d);
        const cnt = k => S.list.filter(x => x.kinds.includes(k)).length;
        const kinds = SUS.filter(x => cnt(x.k));
        const shown = S.list.filter(x => x.kinds.some(k => !S.off.has(k)));
        this.report.sus = S.list.length;
        this.report.susList = S.list;
        // цвет строки — по самому серьёзному найденному (порядок в SUS)
        const top = x => SUS.find(y => x.kinds.includes(y.k));
        const adm = new Set(admList().map(n => n.toLowerCase()));
        const talkTop = S.talk.slice(0, S.talkAll ? 60 : 12);
        return `${
            S.talk.length
                ? `<div class="vdl-sus"><div class="vdl-sus-h"><h4>С кем общается</h4><span class="sub">${S.talk.length} ${plural(S.talk.length, 'игрок', 'игрока', 'игроков')} в сообщениях · нажми, чтобы разобрать</span></div>
          <div class="chips">${talkTop
              .map(g => `<span class="vdl-tag vdl-talk" style="--c:${adm.has(g.k.toLowerCase()) ? '#e5484d' : '#3e9bff'}" data-nick="${U.esc(g.k)}" title="Последний раз ${fmtDate(g.last)}${adm.has(g.k.toLowerCase()) ? ' · администрация' : ''}">${U.esc(g.k)} · ${g.n}</span>`)
              .join('')}${S.talk.length > talkTop.length ? `<button class="vdl-more-btn" data-a="talkall">ещё ${S.talk.length - talkTop.length}</button>` : ''}</div></div>`
                : ''
        }<div class="vdl-sus">
          <div class="vdl-sus-h"><h4>Подозрительное в сообщениях</h4><span class="sub">${S.list.length ? `${S.list.length} из ${S.msgs}` : `проверено ${S.msgs}, ничего не нашлось`}</span><span style="flex:1"></span><button class="vdl-more-btn" data-a="adml">админы: ${S.admN}</button></div>
          <div data-l="admed" hidden><div class="sub" style="padding:6px 0 4px">Ники администрации — по одному в строке. Ищутся «Ник_Фамилия», «Ник Фамилия» и «Ник.Фамилия».</div><textarea class="inp" data-a="admt"></textarea><div class="vdl-btns" style="margin-top:6px"><button class="btn" data-a="admr">По умолчанию</button><button class="btn pri" data-a="adms">Сохранить</button></div></div>
          ${kinds.length > 1 ? `<div class="chips">${kinds.map(x => `<span class="vdl-tag${S.off.has(x.k) ? ' off' : ''}" style="--c:${x.c}" data-sk="${x.k}">${x.name} · ${cnt(x.k)}</span>`).join('')}</div>` : ''}
          ${shown
              .slice(0, S.lim || 100)
              .map((x, i) => {
                  const cx = this.susCtx(S, x);
                  return `<div class="vdl-sus-r" style="--c:${top(x).c}"><div class="m"><span>${fmtDate(x.r.time)}</span><span>${U.esc(catName(x.r))}</span>${x.with.length ? `<span style="color:#6cb6ff">с ${x.with.slice(0, 3).map(n => U.esc(n)).join(', ')}</span>` : ''}${kinds.length === 1 ? '' : `<span style="color:${top(x).c}">${top(x).name}</span>`}${cx.msg ? `<button class="vdl-ctx-btn" data-ctx="${i}">чат вокруг</button>` : ''}</div>${cx.before}<div class="vdl-desc">${susMark(x.text, x.hits)}</div>${cx.after}<div data-l="ctx${i}" hidden></div></div>`;
              })
              .join('')}${shown.length > (S.lim || 100) ? `<div class="vdl-btns" style="padding:8px 0 2px;justify-content:flex-start"><button class="btn" data-a="susmore" style="height:28px">${icon('download', 13)}Показать ещё ${Math.min(200, shown.length - (S.lim || 100))}</button><button class="btn" data-a="susall" style="height:28px">Показать все (${shown.length})</button><span class="sub" style="align-self:center">показано ${S.lim || 100} из ${shown.length}</span></div>` : ''}
        </div>`;
    },
    // соседние сообщения игрока в том же чате (до 2 до и 1 после, в пределах 3 минут)
    susCtx(S, x) {
        const all = S.msgRows || [];
        const i = all.findIndex(m => m.r === x.r);
        if (i < 0) return { before: '', after: '', msg: false };
        const near = (from, step, n) => {
            const out = [];
            for (let j = from; j >= 0 && j < all.length && out.length < n; j += step) {
                const m = all[j];
                if (Math.abs(m.t - all[i].t) > 180e3) break;
                if (m.c === all[i].c) out.push(m);
            }
            return out;
        };
        const line = m => `<div class="c"><span>${fmtDate(m.r.time).split(' ').pop()}</span> ${U.esc(m.text.slice(0, 220))}</div>`;
        const b = near(i - 1, -1, 2).reverse(),
            a = near(i + 1, 1, 1);
        return { before: b.length ? `<div class="vdl-ctx">${b.map(line).join('')}</div>` : '', after: a.length ? `<div class="vdl-ctx">${a.map(line).join('')}</div>` : '', msg: true };
    },
    // весь чат вокруг сообщения: все игроки в той же категории, ±2 минуты
    async susChat(holder, x) {
        if (!holder.hidden) return (holder.hidden = true);
        holder.hidden = false;
        // повторный клик, пока чат грузится, второй запрос не запускает
        if (holder._done || holder._busy) return;
        holder._busy = true;
        holder.innerHTML = '<div class="sub" style="padding:4px 0">Загружаю чат…</div>';
        const t = new Date(x.r.time).getTime();
        try {
            const rows = await Api.all({ category_id__exact: x.r.category_id, time__gte: new Date(t - 120e3).toISOString(), time__lte: new Date(t + 120e3).toISOString() }, 1);
            rows.sort((a, b) => new Date(a.time) - new Date(b.time));
            holder._done = true;
            holder.innerHTML = rows.length
                ? `<div class="vdl-chat">${rows
                      .map(r => `<div class="c${r === x.r || (r.time === x.r.time && r.transaction_desc === x.r.transaction_desc) ? ' me' : ''}"><span>${fmtDate(r.time).split(' ').pop()}</span><b>${U.esc(r.player_name || '')}</b> ${U.esc(String(r.transaction_desc || '').slice(0, 300))}</div>`)
                      .join('')}</div>`
                : '<div class="sub" style="padding:4px 0">Других сообщений рядом нет</div>';
        } catch (e) {
            holder.innerHTML = '<div class="sub" style="padding:4px 0">Не удалось загрузить</div>';
        } finally {
            holder._busy = false;
        }
    },
    susWire(box, d) {
        const S = d._sus;
        const shown = S.list.filter(x => x.kinds.some(k => !S.off.has(k)));
        box.querySelectorAll('[data-ctx]').forEach(b => (b.onclick = () => this.susChat(box.querySelector(`[data-l="ctx${b.dataset.ctx}"]`), shown[Number(b.dataset.ctx)])));
        const redraw = () => this.renderCats(box, d);
        box.querySelectorAll('[data-nick]').forEach(t => (t.onclick = () => this.open('nick', t.dataset.nick)));
        const ta = box.querySelector('[data-a="talkall"]');
        if (ta) ta.onclick = () => ((S.talkAll = true), redraw());
        box.querySelectorAll('[data-sk]').forEach(t => (t.onclick = () => (S.off.has(t.dataset.sk) ? S.off.delete(t.dataset.sk) : S.off.add(t.dataset.sk), redraw())));
        box.querySelectorAll('[data-a="susmore"], [data-a="susall"]').forEach(b => (b.onclick = () => ((S.lim = b.dataset.a === 'susall' ? 1e9 : (S.lim || 100) + 200), redraw())));
        const ed = box.querySelector('[data-l="admed"]');
        box.querySelector('[data-a="adml"]').onclick = () => {
            ed.hidden = !ed.hidden;
            if (!ed.hidden) {
                const ta = ed.querySelector('textarea');
                ta.value = admList().join('\n');
                ta.focus();
            }
        };
        box.querySelector('[data-a="admr"]').onclick = () => {
            Store.set('admList', ADM_DEF);
            toast('Вернул список по умолчанию');
            redraw();
        };
        box.querySelector('[data-a="adms"]').onclick = () => {
            // по нику на строку; «Имя Фамилия» и «Имя.Фамилия» приводим к Имя_Фамилия
            const list = [...new Set(ed.querySelector('textarea').value.split(/[\n,;]+/).map(x => x.trim().replace(/^([A-Za-z0-9]+)[ .]+([A-Za-z0-9]+)$/, '$1_$2')).filter(x => /^[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(x)))];
            Store.set('admList', list);
            toast(`Сохранено ников: ${list.length}`);
            redraw();
        };
    },
    // ---- «Связи»: кто ещё заходил с IP и устройств игрока; у каждого — заблокирован ли ----
    async findLinked(nick, ids, ips, devs, base, gen, bg) {
        const range = { time__gte: base.time__gte, time__lte: base.time__lte };
        const alive = () => gen === this._gen;
        const say = t => this.fgOk(gen, bg) && this.prog(t);
        const own = new Set((ids || []).map(String));
        const found = new Map();
        const add = (r, via) => {
            const n = String(r.player_name || '').trim();
            if (!n || sameNick(n, nick) || (r.player_id != null && own.has(String(r.player_id)))) return;
            const g = found.get(n.toLowerCase()) || { nick: n, ids: new Set(), via: new Set(), n: 0, last: 0 };
            g.n++;
            g.via.add(via);
            if (r.player_id != null) g.ids.add(String(r.player_id));
            g.last = Math.max(g.last, new Date(r.time).getTime() || 0);
            found.set(n.toLowerCase(), g);
        };
        const topIps = ips.slice(0, 8),
            topDevs = devs.slice(0, 5);
        for (const [i, g] of topIps.entries()) {
            if (!alive()) return null;
            say(`Связи: IP ${i + 1} из ${topIps.length}…`);
            const r = await Api.all({ category_id__exact: 38, player_ip__exact: g.k, ...range }, 3, null, null, alive, 0, { bg });
            r.filter(x => !x.player_ip || x.player_ip === g.k).forEach(x => add(x, 'IP ' + g.k));
        }
        for (const [i, g] of topDevs.entries()) {
            if (!alive()) return null;
            say(`Связи: устройство ${i + 1} из ${topDevs.length}…`);
            const r = await Api.all({ category_id__exact: 38, transaction_desc__ilike: `%${g.k}%`, ...range }, 3, null, null, alive, 0, { bg });
            r.filter(x => devOf(x) === g.k).forEach(x => add(x, 'устройство ' + (g.k.length > 12 ? g.k.slice(0, 12) + '…' : g.k)));
        }
        const list = [...found.values()].sort((a, b) => b.via.size - a.via.size || b.n - a.n);
        return { nick, list, ips: topIps.length, devs: topDevs.length };
    },
    // связанные аккаунты — считаются один раз на отчёт и кэшируются: их берут «Связи», а «Доходы» и «Трейды» помечают ими передачи
    linked(nick, ids, ips, devs, base, gen, bg) {
        if (!this._linked || this._linked.gen !== gen) {
            const L = { gen, set: null };
            L.p = this.findLinked(nick, ids, ips, devs, base, gen, bg).then(f => {
                if (f) L.set = new Set(f.list.map(g => g.nick.toLowerCase()));
                return f;
            });
            L.p.catch(() => this._linked === L && (this._linked = null));
            this._linked = L;
        }
        return this._linked.p;
    },
    // ники связанных аккаунтов текущего отчёта (пусто, пока не посчитаны)
    linkNicks() {
        return (this._linked && this._linked.gen === this._gen && this._linked.set) || new Set();
    },
    async loadLinks(nick, ids, ips, devs, base, gen, bg) {
        const f = await this.linked(nick, ids, ips, devs, base, gen, bg);
        if (!f) return null;
        const alive = () => gen === this._gen;
        const say = t => this.fgOk(gen, bg) && this.prog(t);
        const list = f.list;
        // заблокированы ли: записи блокировок с ником за полгода (до 25 аккаунтов)
        const blk = AdminView.resolve().filter(x => ['block', 'super'].includes(x.k) && x.id);
        const since = new Date(Math.min(Date.parse(base.time__gte), Date.now() - 180 * 864e5)).toISOString();
        for (const [i, g] of list.slice(0, 25).entries()) {
            if (!alive()) return null;
            say(`Связи: блокировки ${i + 1} из ${Math.min(25, list.length)}…`);
            const rows = [];
            for (const c of blk) rows.push(...(await Api.all({ category_id__exact: c.id, transaction_desc__ilike: `%${g.nick}%`, time__gte: since }, 2, null, null, alive, 0, { bg })));
            g.banned = banState(rows, g.nick);
            g.checked = true;
        }
        if (this.fgOk(gen, bg)) this.prog('');
        return { nick, list, ips: f.ips, devs: f.devs, blk: blk.map(x => x.name) };
    },
    renderLinks(box, d) {
        if (!d) return;
        this.report.links = d.list.map(g => `${g.nick}${g.banned ? ' (заблокирован)' : ''} — ${[...g.via].join(', ')}`);
        const nb = d.list.filter(g => g.banned).length;
        box.innerHTML = d.list.length
            ? `<div class="sub" style="padding:6px 2px 8px">Проверено IP: ${d.ips}, устройств: ${d.devs}. Найдено аккаунтов: <b style="color:var(--tx)">${d.list.length}</b>${nb ? `, из них заблокировано <b class="vdl-neg">${nb}</b>` : ''}.</div>` +
              d.list
                  .map(
                      g => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-nick" data-nick="${U.esc(g.nick)}">${U.esc(g.nick)}</span>${
                          g.banned
                              ? `<span class="vdl-tag" style="--c:#e5484d" title="${U.esc(g.banned.desc.slice(0, 200))}">заблокирован ${U.esc(fmtDate(g.banned.t).split(',')[0])}${g.banned.until ? ' до ' + U.esc(fmtDate(g.banned.until).split(',')[0]) : ''}</span>`
                              : g.checked
                                ? '<span class="vdl-tag" style="--c:#2fbf71">не заблокирован</span>'
                                : ''
                      }${g.via.size > 1 ? `<span class="vdl-tag" style="--c:#f5a524">совпадений: ${g.via.size}</span>` : ''}${g.ids.size ? `<span class="vdl-tag">ID ${U.esc([...g.ids].join(', '))}</span>` : ''}</div><div class="sub">${U.esc([...g.via].join(' · '))}${g.last ? ' · последний вход ' + fmtDate(g.last) : ''}</div></div><div class="vdl-btns"><button class="btn" data-an="${U.esc(g.nick)}">${icon('search', 13)}Игрок</button></div></div>`
                  )
                  .join('')
            : '<div class="vdl-row"><div class="main sub">С IP и устройств игрока за период других аккаунтов не было</div></div>';
        box.querySelectorAll('.vdl-nick').forEach(el => copyNick(el, el.dataset.nick));
        box.querySelectorAll('[data-an]').forEach(b => (b.onclick = () => Panel.open('nick', b.dataset.an, { stack: true })));
    },

    // ---- «Наказания»: баны, муты, деморганы, варны, кики игрока из админских категорий ----
    async loadPun(nick, base, gen, bg) {
        const alive = () => gen === this._gen;
        const since = new Date(Math.min(Date.parse(base.time__gte), Date.now() - 180 * 864e5)).toISOString();
        const cats = AdminView.resolve().filter(x => ['act', 'block', 'super'].includes(x.k) && x.id);
        const seen = new Set(),
            rows = [];
        for (const [i, c] of cats.entries()) {
            for (const f of [{ transaction_desc__ilike: `%${nick}%` }, ...(c.k !== 'act' ? [{ player_name__exact: nick }] : [])]) {
                if (!alive()) return null;
                if (this.fgOk(gen, bg)) this.prog(`Наказания: ${c.name} (${i + 1}/${cats.length})…`);
                const r = await Api.all({ category_id__exact: c.id, ...f, time__gte: since, time__lte: base.time__lte }, 6, null, null, alive, 0, { bg });
                r.forEach(x => {
                    const key = `${x.time}|${x.category_id}|${x.transaction_desc}`;
                    if (seen.has(key)) return;
                    seen.add(key);
                    const txt = String(x.transaction_desc || '');
                    const t = punType(txt);
                    // наказание именно этому игроку: ник в тексте, а записал её не он сам (или запись на нём «Заблокирован администратором…»)
                    const onHim = (nickIn(txt, nick) && !sameNick(x.player_name, nick) && (!punTarget(txt) || sameNick(punTarget(txt), nick))) || (sameNick(x.player_name, nick) && /заблокирован\s+администратор|получил\s+(бан|мут|варн|предупрежд)/i.test(txt));
                    if (t && onHim) rows.push(Object.assign({}, x, { _t: t, _cat: c.name }));
                });
            }
        }
        if (this.fgOk(gen, bg)) this.prog('');
        rows.sort((a, b) => new Date(b.time) - new Date(a.time));
        return { nick, rows, since, cats: cats.map(x => x.name), banned: banState(rows, nick) };
    },
    renderPun(box, d) {
        if (!d) return;
        const by = new Map();
        d.rows.forEach(r => by.set(r._t.k, (by.get(r._t.k) || 0) + 1));
        this.report.pun = PUN_TYPES.filter(t => by.get(t.k)).map(t => `${t.name} — ${by.get(t.k)}`);
        if (!d.cats.length) return (box.innerHTML = '<div class="vdl-row"><div class="main sub">Не найдены номера админских категорий — впиши их в «Админ-действия» → «Что считать»</div></div>');
        box.innerHTML =
            `<div class="vdl-row"><div class="main"><div class="ttl">${
                d.banned
                    ? `<span class="vdl-tag" style="--c:#e5484d">сейчас заблокирован${d.banned.until ? ' до ' + U.esc(fmtDate(d.banned.until)) : ''}</span>`
                    : '<span class="vdl-tag" style="--c:#2fbf71">сейчас не заблокирован</span>'
            }${PUN_TYPES.filter(t => by.get(t.k))
                .map(t => `<span class="vdl-tag" style="--c:${t.c}">${t.name}: ${by.get(t.k)}</span>`)
                .join('')}</div><div class="sub">с ${fmtDate(d.since).split(',')[0]} · искал в: ${U.esc(d.cats.join(', '))}</div></div></div>` +
            (d.rows.length
                ? d.rows
                      .slice(0, 200)
                      .map(
                          r => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:${r._t.c}">${r._t.name}</span>${punTermTag(r.transaction_desc, r._t)}<span class="sub" style="margin:0">${fmtDate(r.time)}</span>${!sameNick(r.player_name, d.nick) ? `<span class="sub" style="margin:0">выдал <span class="vdl-nick" data-nick="${U.esc(r.player_name)}">${U.esc(r.player_name)}</span></span>` : ''}</div><div class="sub vdl-desc">${U.esc(moneyText(String(r.transaction_desc || '').slice(0, 220)))}</div></div></div>`
                      )
                      .join('')
                : '<div class="vdl-row"><div class="main sub">Наказаний за этот срок не найдено</div></div>');
        box.querySelectorAll('.vdl-nick').forEach(el => copyNick(el, el.dataset.nick));
    },
    renderCats(box, d) {
        if (!d.rows.length) return (box.innerHTML = '<div class="vdl-row"><div class="main sub">Записей за период нет</div></div>');
        const cats = group(d.rows, r => String(r.category_id ?? 'none')).slice(0, 14);
        const cmax = cats.length ? cats[0].n : 1;
        const lab = id => catLabel(id, d.rows);
        this.report.cats = cats.slice(0, 8).map(g => `${lab(g.k).name} — ${g.n}`);
        // неизвестную категорию можно подписать: клик по названию (пример записи — в подсказке)
        box.innerHTML =
            cats
                .map(g => {
                    const L = lab(g.k);
                    const ex = L.known ? null : d.rows.find(r => String(r.category_id) === g.k);
                    const tip = L.known ? L.name : `${L.name}\nпример: ${moneyText(String((ex && ex.transaction_desc) || '—').slice(0, 120))}\nнажми, чтобы подписать`;
                    return `<div class="vdl-bar"><span class="nm${L.known ? '' : ' unk'}" title="${U.esc(tip)}"${L.known ? '' : ` data-ren="${U.esc(g.k)}"`}>${U.esc(L.name)}</span><span class="tr"><b style="width:${Math.max(3, Math.round((g.n / cmax) * 100))}%"></b></span><span class="n">${g.n}</span></div>`;
                })
                .join('') +
            this.capNote(d) +
            this.susHtml(d);
        this.susWire(box, d);
        box.querySelectorAll('[data-ren]').forEach(
            el =>
                (el.onclick = () => {
                    const id = el.dataset.ren;
                    const bar = el.closest('.vdl-bar');
                    bar.outerHTML = `<div class="vdl-catex" data-id="${U.esc(id)}"><input class="inp" placeholder="Название для категории #${U.esc(id)}" maxlength="40" style="flex:1;height:30px"><button class="btn" data-a="ok">Сохранить</button></div>`;
                    const row = box.querySelector(`.vdl-catex[data-id="${CSS.escape(id)}"]`);
                    const inp = row.querySelector('input');
                    const ok = () => {
                        const v = inp.value.trim();
                        if (!v) return this.renderCats(box, d);
                        CatLearn.name(id, v);
                        this.renderCats(box, d);
                    };
                    row.querySelector('[data-a="ok"]').onclick = ok;
                    inp.addEventListener('keydown', e => (e.key === 'Enter' ? ok() : e.key === 'Escape' && this.renderCats(box, d)));
                    inp.focus();
                })
        );
    },
    // период — тот же, что у отчёта (base), а не текущие 7/30/90 дней
    async loadTrades(sel, gen, base, bg) {
        const range = base ? { time__gte: base.time__gte, time__lte: base.time__lte } : Period.range(this.days);
        const params = { ...sel, transaction_desc__ilike: '%TradeID%', ...range };
        const tr = await Api.all(params, 6, (pp, nn) => this.fgOk(gen, bg) && this.prog(`Трейды: страница ${pp}, записей ${nn}…`), null, () => gen === this._gen, 0, { bg });
        if (this.fgOk(gen, bg)) this.prog('');
        return this.tradeList(tr, sel, params);
    },
    async moreTrades(old, gen) {
        const r = await Api.all(old.params, 10, (pp, nn) => gen === this._gen && this.prog(`Ещё трейды: записей ${old.raw.length + nn}…`), null, this.moreAlive(gen), old.next);
        if (gen !== this._gen) return old;
        this.prog('');
        const tr = old.raw.concat(r);
        tr.capped = r.capped;
        tr.next = r.next;
        const list = this.tradeList(tr, old.sel, old.params);
        // уже подгруженные полные записи трейдов не теряем
        const full = new Map(old.filter(g => g.full).map(g => [g.id, g.full]));
        list.forEach(g => full.has(g.id) && (g.full = full.get(g.id)));
        return list;
    },
    tradeList(tr, sel, params) {
        const byT = new Map();
        tr.forEach(r => {
            const m = String(r.transaction_desc || '').match(/TradeID:\s*(\d+)/);
            if (!m) return;
            const g = byT.get(m[1]) || { id: m[1], n: 0, last: 0, rows: [] };
            g.n++;
            g.rows.push(r);
            g.last = Math.max(g.last, new Date(r.time).getTime() || 0);
            byT.set(m[1], g);
        });
        const list = [...byT.values()].sort((a, b) => b.last - a.last);
        // чей отчёт: ник из запроса, иначе — чаще всего встречающийся в его записях трейдов
        list.nick = sel.player_name__exact || (group(tr, r => r.player_name).sort((a, b) => b.n - a.n)[0] || {}).k || '';
        Object.assign(list, { raw: tr, sel, params, capped: tr.capped, next: tr.next });
        return list;
    },
    // все записи одного трейда (обе стороны) — чтобы было видно, что в нём было, не открывая
    async tradeRows(id) {
        this._tradeCache = this._tradeCache || new Map();
        if (this._tradeCache.has(id)) return this._tradeCache.get(id);
        const since = new Date(Date.now() - 180 * 864e5).toISOString();
        // «[TradeID: N] …»; если сайт пишет номер иначе — шире (лишние номера отсечёт точная проверка)
        const p = Api.page({ transaction_desc__ilike: `%TradeID: ${id}]%`, time__gte: since }, 0)
            .then(r => (r.length ? r : Api.page({ transaction_desc__ilike: `%TradeID:%${id}%`, time__gte: since }, 0)))
            .then(r => {
            const exact = new RegExp(`TradeID:\\s*${id}(?!\\d)`);
            return r.filter(x => exact.test(String(x.transaction_desc || ''))).sort((a, b) => new Date(a.time) - new Date(b.time));
        });
        this._tradeCache.set(id, p);
        p.catch(() => this._tradeCache.delete(id));
        return p;
    },
    // античит: категория с «античит» в названии, иначе — записи со словом «античит» / anticheat
    async loadAc(sel, gen, base, bg) {
        const range = base ? { time__gte: base.time__gte, time__lte: base.time__lte } : Period.range(this.days);
        catName({ category_id: 0 });
        const ids = Object.keys(CATS).filter(k => /^\d+$/.test(k) && CATS_SURE.has(k) && AC_RE.test(CATS[k]));
        // без категории — по тексту («античит», «анти-чит», «Anti Cheat»), но не сообщения игрока в чатах
        const qs = ids.length ? ids.map(id => ({ category_id__exact: id })) : [{ transaction_desc__ilike: '%анти%чит%' }, { transaction_desc__ilike: '%anti%cheat%' }];
        const keep = x => ids.length || (AC_RE.test(String(x.transaction_desc || '')) && !/чат|chat/i.test(catName(x)));
        const d = { rows: [], seen: new Set(), keep, capped: false, more: qs.map(q => ({ params: { ...sel, ...q, ...range }, next: 0 })) };
        return this.moreAc(d, gen, true, bg);
    },
    // first — первая загрузка; дальше продолжаем только запросы, упёршиеся в предел страниц
    async moreAc(d, gen, first, bg) {
        const left = [];
        for (const m of d.more) {
            const r = await Api.all(m.params, 10, (pp, nn) => this.fgOk(gen, bg) && this.prog(`${first ? 'Античит' : 'Ещё античит'}: страница ${pp}, записей ${d.rows.length + nn}…`), null, first ? () => gen === this._gen : this.moreAlive(gen), m.next, { bg });
            if (gen !== this._gen) return null;
            if (r.capped || this._moreStop) left.push(Object.assign(m, { next: r.next, capped: r.capped }));
            r.forEach(x => {
                if (!d.keep(x)) return;
                const k = `${x.time}|${x.category_id}|${x.transaction_desc}`;
                if (!d.seen.has(k)) d.seen.add(k) && d.rows.push(x);
            });
        }
        if (this.fgOk(gen, bg)) this.prog('');
        d.more = left;
        d.capped = left.length > 0;
        d.rows.sort((a, b) => new Date(b.time) - new Date(a.time));
        return d;
    },
    renderAc(box, d) {
        if (!d) return;
        const { rows } = d;
        this.report.ac = rows.length;
        if (!rows.length) {
            box.innerHTML = '<div class="vdl-row"><div class="main sub">Античит на игрока не срабатывал</div></div>';
            return;
        }
        // за что срабатывал: текст без чисел, ников и координат
        const kindOf = r =>
            String(r.transaction_desc || '')
                .replace(NICK_RE, '')
                .replace(/\[[^\]]*\]/g, ' ')
                .replace(/[-+]?\d+([.,]\d+)?/g, '')
                .replace(/[()":;,.]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .replace(/^(анти\s*-?\s*чит|anti\s*-?\s*cheat)\s*/i, '')
                .slice(0, 70) || 'без описания';
        rows.forEach(r => {
            r._kind = r._kind || kindOf(r);
            if (r._ak === undefined) {
                r._ak = acKind(String(r.transaction_desc || ''));
                r._lvl = r._ak ? r._ak.lvl : 0;
            }
        });
        // сверху самое опасное: аим, затем быстрое перемещение, затем остальное (внутри — по числу срабатываний)
        const kinds = group(rows, r => r._kind)
            .map(g => Object.assign(g, { lvl: Math.max(acLevel(g.k), ...rows.filter(r => r._kind === g.k).map(r => r._lvl)) }))
            .sort((a, b) => b.lvl - a.lvl || b.n - a.n);
        // сколько каких нарушений — в порядке опасности
        const perKind = AC_KINDS.map(k => ({ k, n: rows.filter(r => r._ak === k).length })).filter(x => x.n);
        const kTag = (k, extra = '') => (k ? `<span class="vdl-tag" style="--c:${AC_COL[k.lvl]}">${k.name}${extra}</span>` : '');
        const kmax = Math.max(1, ...kinds.map(g => g.n));
        const dayOf = r => AdminView.mskDay(new Date(r.time).getTime());
        const days = new Set(rows.map(dayOf)).size;
        // фильтр: выбранные типы (пусто — все), IP, период, текст, порядок
        const F = (this._acF = this._acF && this._acF.of === rows ? this._acF : { of: rows, kinds: new Set(), q: '', sort: 'danger', ser: true });
        box.innerHTML = `
          <div class="vdl-row"><div class="main"><div class="ttl">${rows.length} ${plural(rows.length, 'срабатывание', 'срабатывания', 'срабатываний')}<span class="vdl-tag" style="--c:#8b8f9a">${days} ${plural(days, 'день', 'дня', 'дней')}</span>${perKind.map(x => kTag(x.k, ': ' + x.n)).join('')}</div><div class="sub">последнее — ${fmtDate(rows[0].time)}${d.capped ? (Api.order === 'time' ? ' · показаны первые за период, есть ещё' : ' · показаны последние, есть ещё') + this.moreBtn() : ''}</div></div></div>
          <div class="sub" style="padding:10px 2px 4px">За что</div>
          <div data-l="bars">${kinds
              .slice(0, 8)
              .map(g => `<div class="vdl-bar pick${acCls(g.lvl)}" data-k="${U.esc(g.k)}"><span class="nm">${U.esc(g.k)}</span><span class="tr"><b style="width:${Math.max(3, Math.round((g.n / kmax) * 100))}%;background:${AC_COL[g.lvl]}"></b></span><span class="n">${g.n}</span></div>`)
              .join('')}</div>
          <div class="vdl-ftools" style="margin-top:12px">
            <div class="vdl-dd" data-dd="kind"><button class="btn" data-a="dd"><span data-l="kl">Все причины</span>${icon('down', 13)}</button>
              <div class="vdl-dd-pop" hidden><input class="inp" data-a="kq" placeholder="Найти причину…"><div class="vdl-dd-list">${kinds
                  .map(g => `<label class="vdl-dd-it" data-k="${U.esc(g.k)}" title="${U.esc(g.k)}"><input type="checkbox"><span>${U.esc(g.k)}</span><b>${g.n}</b></label>`)
                  .join('')}</div><div class="vdl-dd-foot"><button class="btn" data-a="kall">Все</button><button class="btn" data-a="kclose">Готово</button></div></div></div>
            <input class="inp" data-a="q" placeholder="Найти в тексте…">
            <select class="inp" data-a="sort"><option value="danger">Сначала опасные</option><option value="new">Сначала новые</option><option value="old">Сначала старые</option></select>
            <label class="vdl-chk" title="Срабатывания по одной причине с перерывом меньше 5 минут — одной строкой"><input type="checkbox" data-a="ser"> Серии</label>
            <button class="btn" data-a="reset">Сбросить</button></div>
          <div class="sub" data-l="cnt" style="padding:2px 2px 6px"></div>
          <div data-l="list"></div>`;
        const $ = q => box.querySelector(q);
        const draw = () => {
            const q = F.q.trim().toLowerCase();
            let list = rows.filter(r => (!F.kinds.size || F.kinds.has(r._kind)) && (!q || String(r.transaction_desc || '').toLowerCase().includes(q)));
            // серии: одна причина, между соседними срабатываниями не больше 5 минут (rows — от новых к старым)
            const GAP = 5 * 60e3,
                open = new Map();
            let ser = [];
            list.forEach(r => {
                const t = new Date(r.time).getTime() || 0;
                const s = F.ser && open.get(r._kind);
                if (s && s.t0 - t <= GAP) {
                    s.rows.push(r);
                    s.t0 = t;
                } else {
                    const ns = { rows: [r], t1: t, t0: t, lvl: r._lvl };
                    open.set(r._kind, ns);
                    ser.push(ns);
                }
            });
            if (F.sort === 'old') ser = ser.slice().sort((a, b) => a.t0 - b.t0);
            else if (F.sort === 'danger') ser = ser.slice().sort((a, b) => b.lvl - a.lvl || b.t1 - a.t1);
            box.querySelectorAll('[data-l="bars"] [data-k]').forEach(b => b.classList.toggle('on', F.kinds.has(b.dataset.k)));
            box.querySelectorAll('.vdl-dd-it').forEach(it => (it.querySelector('input').checked = F.kinds.has(it.dataset.k)));
            $('[data-l="kl"]').textContent = !F.kinds.size ? 'Все причины' : F.kinds.size === 1 ? [...F.kinds][0] : `Причин: ${F.kinds.size}`;
            const any = F.kinds.size || q || F.sort !== 'danger' || !F.ser;
            $('[data-a="reset"]').hidden = !any;
            $('[data-l="cnt"]').textContent = any ? `Показано ${list.length} из ${rows.length}` : '';
            const one = (s, i) => {
                const r = s.rows[0],
                    n = s.rows.length;
                const span = n > 1 ? kTag({ lvl: Math.max(1, s.lvl), name: `×${n} за ${s.t1 - s.t0 < 60e3 ? '<1 мин' : durHM(s.t1 - s.t0)}` }) : '';
                const when = n > 1 ? `${fmtDate(s.rows[n - 1].time)} — ${fmtDate(r.time).split(' ').pop()}` : fmtDate(r.time);
                const ips = [...new Set(s.rows.map(x => x.player_ip).filter(Boolean))];
                return `<div class="vdl-row${acCls(s.lvl)}"><div class="main"><div class="ttl">${kTag(r._ak)}${span}<span class="sub" style="margin:0">${when}</span>${ips.slice(0, 2).map(ip => `<span class="vdl-tag">${U.esc(ip)}</span>`).join('')}</div><div class="sub vdl-desc">${U.esc(moneyText(r.transaction_desc))}</div>${
                    n > 1 ? `<button class="vdl-more-btn" data-sx="${i}">все ${n} — показать</button><div class="vdl-ser" hidden></div>` : ''
                }</div></div>`;
            };
            const shown = ser.slice(0, 150);
            $('[data-l="list"]').innerHTML = ser.length
                ? shown.map(one).join('') + (ser.length > 150 ? `<div class="sub" style="padding:8px 2px">Показаны 150 строк из ${ser.length}</div>` : '')
                : '<div class="vdl-row"><div class="main sub">Под фильтр ничего не подходит</div></div>';
            $('[data-l="list"]').querySelectorAll('[data-sx]').forEach(
                b =>
                    (b.onclick = () => {
                        const s = shown[+b.dataset.sx],
                            box2 = b.nextElementSibling;
                        box2.hidden = !box2.hidden;
                        if (!box2.hidden && !box2.childElementCount)
                            box2.innerHTML =
                                s.rows
                                    .slice(0, 100)
                                    .map(x => `<div><span class="sub" style="margin:0">${fmtDate(x.time)}</span> ${U.esc(moneyText(x.transaction_desc))}</div>`)
                                    .join('') + (s.rows.length > 100 ? `<div class="sub">… ещё ${s.rows.length - 100}</div>` : '');
                        b.textContent = box2.hidden ? `все ${s.rows.length} — показать` : 'скрыть';
                    })
            );
        };
        const toggle = k => {
            F.kinds.has(k) ? F.kinds.delete(k) : F.kinds.add(k);
            draw();
        };
        box.querySelectorAll('[data-l="bars"] [data-k]').forEach(b => (b.onclick = () => toggle(b.dataset.k)));
        // выпадающий список причин: галочки, поиск по причинам, «Все», закрытие кликом мимо
        const dd = $('[data-dd="kind"]'),
            pop = dd.querySelector('.vdl-dd-pop'),
            kq = dd.querySelector('[data-a="kq"]');
        const shut = () => (pop.hidden = true);
        dd.querySelector('[data-a="dd"]').onclick = () => {
            pop.hidden = !pop.hidden;
            if (!pop.hidden) setTimeout(() => kq.focus(), 0);
        };
        dd.querySelectorAll('.vdl-dd-it input').forEach(ch => (ch.onchange = () => toggle(ch.closest('.vdl-dd-it').dataset.k)));
        kq.oninput = () => {
            const t = kq.value.trim().toLowerCase();
            dd.querySelectorAll('.vdl-dd-it').forEach(it => (it.hidden = t && !it.dataset.k.toLowerCase().includes(t)));
        };
        dd.querySelector('[data-a="kall"]').onclick = () => {
            F.kinds.clear();
            draw();
        };
        dd.querySelector('[data-a="kclose"]').onclick = shut;
        const root = box.getRootNode();
        const outside = e => {
            if (!box.isConnected) return root.removeEventListener('mousedown', outside, true);
            if (!dd.contains(e.target)) shut();
        };
        // перерисовка того же блока — прежний слушатель снимаем
        if (box._outside) root.removeEventListener('mousedown', box._outside, true);
        box._outside = outside;
        root.addEventListener('mousedown', outside, true);

        const qi = $('[data-a="q"]');
        qi.value = F.q;
        qi.oninput = U.debounce(() => ((F.q = qi.value), draw()), 150);
        const so = $('[data-a="sort"]');
        so.value = F.sort;
        so.onchange = () => ((F.sort = so.value), draw());
        const sr = $('[data-a="ser"]');
        sr.checked = F.ser;
        sr.onchange = () => ((F.ser = sr.checked), draw());
        $('[data-a="reset"]').onclick = () => {
            Object.assign(F, { kinds: new Set(), q: '', sort: 'danger', ser: true });
            qi.value = '';
            so.value = 'danger';
            sr.checked = true;
            draw();
        };
        draw();
    },
    renderTrades(box, list) {
        return NewLook.on() ? this.renderTradesNew(box, list) : this.renderTradesOld(box, list);
    },
    renderTradesNew(box, list) {
        this.report.trades = list.length;
        const me = String(list.nick || '').toLowerCase();
        const clean = tradeText;
        // строки трейда: «Ник: что сделал»; свои передачи — подсвечены
        const body = (g, rows) => {
            const others = [...new Set(rows.map(r => r.player_name).filter(n => n && n.toLowerCase() !== me))];
            const gave = rows.some(r => String(r.player_name || '').toLowerCase() === me && GIVE_RE.test(String(r.transaction_desc || '')));
            g.gave = gave;
            const lk = this.linkNicks();
            g.xfer = others.some(n => lk.has(n.toLowerCase()));
            g.others = others;
            // по порядку: начат → добавил → закончен
            const lines = rows
                .slice()
                .sort((a, b) => new Date(a.time) - new Date(b.time))
                .slice(0, 8)
                .map(r => {
                    const mine = String(r.player_name || '').toLowerCase() === me;
                    const give = GIVE_RE.test(String(r.transaction_desc || ''));
                    return `<div class="vdl-tline${mine && give ? ' give' : ''}"><b>${U.esc(r.player_name || '—')}</b> ${U.esc(clean(r))}</div>`;
                })
                .join('');
            return `${lines}${rows.length > 8 ? `<div class="vdl-tline">… ещё ${rows.length - 8}</div>` : ''}`;
        };
        // итог трейда: «Обмен успешно закончен» / «Обмен не завершился успешно»
        const status = rows => {
            const t = rows.map(r => String(r.transaction_desc || '')).join('\n');
            const ok = /успешно\s+закончен/i.test(t), no = /не\s+завершился/i.test(t);
            return (ok ? '<span class="vdl-st ok">состоялся</span>' : no ? '<span class="vdl-st">отменён</span>' : '') + (ok || no ? tradeDur(rows).replace('class="vdl-tag" style="--c:#8b8f9a"', 'class="vdl-dur"') : '');
        };
        // крупный трейд (деньгами от порога «bigTrade», как в «Сравнении») — красная полоса и сумма тегом
        const BIG = +Store.get('bigTrade', 1000000) || 1000000;
        const row = g => {
            const bodyHtml = body(g, g.full || g.rows);
            const sum = (g.full || g.rows).reduce((a, r) => a + rowMoney(r), 0);
            const big = sum >= BIG;
            return `<div class="vdl-row vdl-trd${big ? ' tr-big' : ''}${g.gave ? ' tr-give' : ''}" data-tr="${g.id}"><div class="main"><div class="ttl"><span class="trn">Трейд #${g.id}</span>${g.others && g.others.length ? `<span class="with">с ${g.others.map(n => `<b>${U.esc(n)}</b>`).join(', ')}</span>` : ''}<span class="vdl-stg">${status(g.full || g.rows)}${g.gave ? '<span class="vdl-tag" style="--c:#f5a524">отдал</span>' : ''}${g.xfer ? '<span class="vdl-tag" style="--c:#f5a524">трансфер</span>' : ''}</span></div><div data-l="tb">${bodyHtml}</div></div><div class="vdl-trr">${sum ? `<b class="sum${big ? ' big' : ''}" title="${big ? 'Крупный трейд' : 'Деньги в трейде'}">${fmtNum(sum)}</b>` : ''}<span class="ln"><small>${fmtDate(g.last)}</small><button class="btn" data-tid="${g.id}">${icon('eye', 13)}Открыть</button></span></div></div>`;
        };
        // сводка по трейдам с связанными аккаунтами (обновляется, когда подгрузилась вторая сторона)
        const xsum = () => {
            const xs = list.filter(g => g.xfer);
            const el = box.querySelector('[data-xsum]');
            if (el)
                el.innerHTML = xs.length
                    ? `<div class="vdl-xnote">Трансферы на связанные аккаунты: ${xs.length}, сумма ${fmtNum(xs.reduce((a, g) => a + Math.abs((g.full || g.rows).reduce((s, r) => s + rowMoney(r), 0)), 0))}</div>`
                    : '';
        };
        box.innerHTML =
            '<div data-xsum></div>' +
            (list.length ? list.map(row).join('') : '<div class="vdl-row"><div class="main sub">Трейдов за период нет</div></div>') +
            (list.capped ? `<div class="sub" style="padding:8px 2px">${list.length} ${plural(list.length, 'трейд', 'трейда', 'трейдов')} — ${Api.order === 'time' ? 'первые' : 'последние'} за период, есть ещё${this.moreBtn()}</div>` : '');
        const bind = () => box.querySelectorAll('[data-tid]').forEach(b => (b.onclick = () => TradeView.open(b.dataset.tid)));
        bind();
        xsum();
        // полные записи (и вторая сторона) — для первых 15 трейдов, по одному запросу
        const gen = this._gen;
        (async () => {
            for (const g of list.slice(0, 15)) {
                if (g.full || gen !== this._gen || !box.isConnected) continue;
                try {
                    const rows = await this.tradeRows(g.id);
                    if (gen !== this._gen || !box.isConnected) return;
                    if (!rows.length) continue;
                    g.full = rows;
                    const el = box.querySelector(`[data-tr="${g.id}"]`);
                    if (el) {
                        el.outerHTML = row(g);
                        bind();
                        xsum();
                    }
                } catch {
                    return;
                }
            }
        })();
    },
    renderTradesOld(box, list) {
        this.report.trades = list.length;
        const me = String(list.nick || '').toLowerCase();
        const clean = tradeText;
        // строки трейда: «Ник: что сделал»; свои передачи — подсвечены
        const body = (g, rows) => {
            const others = [...new Set(rows.map(r => r.player_name).filter(n => n && n.toLowerCase() !== me))];
            const gave = rows.some(r => String(r.player_name || '').toLowerCase() === me && GIVE_RE.test(String(r.transaction_desc || '')));
            g.gave = gave;
            const lk = this.linkNicks();
            g.xfer = others.some(n => lk.has(n.toLowerCase()));
            const lines = rows
                .slice(0, 8)
                .map(r => {
                    const mine = String(r.player_name || '').toLowerCase() === me;
                    const give = GIVE_RE.test(String(r.transaction_desc || ''));
                    return `<div class="vdl-tline${mine && give ? ' give' : ''}"><b>${U.esc(r.player_name || '—')}</b> ${U.esc(clean(r))}</div>`;
                })
                .join('');
            return `${others.length ? `<div class="sub">с ${others.map(n => U.esc(n)).join(', ')}</div>` : ''}${lines}${rows.length > 8 ? `<div class="sub">… ещё ${rows.length - 8}</div>` : ''}`;
        };
        // итог трейда: «Обмен успешно закончен» / «Обмен не завершился успешно»
        const status = rows => {
            const t = rows.map(r => String(r.transaction_desc || '')).join('\n');
            const ok = /успешно\s+закончен/i.test(t), no = /не\s+завершился/i.test(t);
            return (ok ? '<span class="vdl-tag" style="--c:#2fbf71">состоялся</span>' : no ? '<span class="vdl-tag" style="--c:#8b8f9a">отменён</span>' : '') + (ok || no ? tradeDur(rows) : '');
        };
        // крупный трейд (деньгами от порога «bigTrade», как в «Сравнении») — красная полоса и сумма тегом
        const BIG = +Store.get('bigTrade', 1000000) || 1000000;
        const row = g => {
            const bodyHtml = body(g, g.full || g.rows);
            const sum = (g.full || g.rows).reduce((a, r) => a + rowMoney(r), 0);
            const big = sum >= BIG;
            return `<div class="vdl-row${big ? ' tr-big' : ''}${g.gave ? ' tr-give' : ''}" data-tr="${g.id}"><div class="main"><div class="ttl">Трейд #${g.id}${status(g.full || g.rows)}${big ? `<span class="vdl-tag big" style="--c:#e5484d">крупный: ${fmtNum(sum)}</span>` : ''}${g.gave ? '<span class="vdl-tag" style="--c:#f5a524">отдал</span>' : ''}${g.xfer ? '<span class="vdl-tag" style="--c:#f5a524">трансфер</span>' : ''}<span class="vdl-tag">${fmtDate(g.last)}</span></div><div data-l="tb">${bodyHtml}</div></div><div class="vdl-btns"><button class="btn" data-tid="${g.id}">${icon('eye', 13)}Открыть</button></div></div>`;
        };
        // сводка по трейдам с связанными аккаунтами (обновляется, когда подгрузилась вторая сторона)
        const xsum = () => {
            const xs = list.filter(g => g.xfer);
            const el = box.querySelector('[data-xsum]');
            if (el)
                el.innerHTML = xs.length
                    ? `<div class="sub" style="padding:0 2px 8px">Трансферы: ${xs.length}, сумма ${fmtNum(xs.reduce((a, g) => a + Math.abs((g.full || g.rows).reduce((s, r) => s + rowMoney(r), 0)), 0))}</div>`
                    : '';
        };
        box.innerHTML =
            '<div data-xsum></div>' +
            (list.length ? list.map(row).join('') : '<div class="vdl-row"><div class="main sub">Трейдов за период нет</div></div>') +
            (list.capped ? `<div class="sub" style="padding:8px 2px">${list.length} ${plural(list.length, 'трейд', 'трейда', 'трейдов')} — ${Api.order === 'time' ? 'первые' : 'последние'} за период, есть ещё${this.moreBtn()}</div>` : '');
        const bind = () => box.querySelectorAll('[data-tid]').forEach(b => (b.onclick = () => TradeView.open(b.dataset.tid)));
        bind();
        xsum();
        // полные записи (и вторая сторона) — для первых 15 трейдов, по одному запросу
        const gen = this._gen;
        (async () => {
            for (const g of list.slice(0, 15)) {
                if (g.full || gen !== this._gen || !box.isConnected) continue;
                try {
                    const rows = await this.tradeRows(g.id);
                    if (gen !== this._gen || !box.isConnected) return;
                    if (!rows.length) continue;
                    g.full = rows;
                    const el = box.querySelector(`[data-tr="${g.id}"]`);
                    if (el) {
                        el.outerHTML = row(g);
                        bind();
                        xsum();
                    }
                } catch {
                    return;
                }
            }
        })();
    },

    byIp(ip, into, except) {
        return this.run(async () => {
            if (!IP_RE.test(ip)) throw new Error('это не IP-адрес');
            // вложенная проверка — за период отчёта, своя — за выбранный сейчас
            const days = into && this.report ? this.report.days : this.days;
            const pr = this.nestedStart(into, `Ищу, кто ещё заходил с IP ${ip}`);
            const rows = await this.ipRows(ip, (p, n) => pr(`IP ${ip}: страница ${p}, записей ${n}…`), days);
            this.prog('');
            const nicks = group(conn(rows), r => r.player_name);
            if (into) return this.stale() ? undefined : this.fillMore(into, nicks, except, 'IP', ip);
            const devN = group(rows, devOf).length;
            // пока шёл поиск, открыли другого — старые данные в новый отчёт не пишем
            if (this.stale()) return;
            this.report = { kind: 'ip', ip, days, nicks };
            const rep = this.report;
            const o = this.out(`
              <div class="card" style="padding:12px 14px;margin-bottom:12px"><div class="ttl"><span class="vdl-mono">${U.esc(ip)}</span></div><div class="sub" data-geo>определяю провайдера…</div></div>
              <div class="vdl-sum">
                <div class="k"><small>Записей</small><b>${rows.length}</b></div>
                <div class="k"><small>Аккаунтов</small><b>${nicks.length}</b></div>
                <div class="k"><small>Устройств</small><b>${devN}</b></div>
                <div class="k"><small>Период</small><b style="font-size:15px">${Period.label(days)}</b></div>
              </div>
              <div class="sec"><h4>Аккаунты с этого IP</h4><div class="card" data-l="nicks"></div></div>
              <div class="btns" style="margin-top:12px"><span style="flex:1"></span><button class="btn" data-a="copy">${icon('download', 14)}Скопировать отчёт</button></div>`);
            Geo.get(ip).then(g => {
                const el = o && o.querySelector('[data-geo]');
                if (el && g) el.innerHTML = Geo.html(g);
                else if (el) el.remove();
                rep.geo = g;
            });
            const l = o.querySelector('[data-l="nicks"]');
            if (!nicks.length) l.innerHTML = '<div class="vdl-row"><div class="main sub">С этого IP за период никто не заходил</div></div>';
            nicks.forEach(g => l.appendChild(this.nickRow(g)));
            o.querySelector('[data-a="copy"]').onclick = () => this.copy();
            this.secCopy(o);
        }, into);
    },

    byDev(dev, into, except) {
        dev = (String(dev).match(DEV_RE) || [, String(dev)])[1].trim();
        return this.run(async () => {
            const days = into && this.report ? this.report.days : this.days;
            const pr = this.nestedStart(into, 'Ищу, кто ещё заходил с этого устройства');
            const rows = await Api.all(
                Object.assign({ category_id__exact: 38, transaction_desc__ilike: `%${dev}%` }, Period.range(days)),
                6,
                (p, n) => pr(`Устройство: страница ${p}, записей ${n}…`),
                null,
                this.alive()
            );
            this.prog('');
            const nicks = group(rows.filter(r => devOf(r) === dev), r => r.player_name);
            if (into) return this.stale() ? undefined : this.fillMore(into, nicks, except, 'устройство', dev);
            // пока шёл поиск, открыли другого — старые данные в новый отчёт не пишем
            if (this.stale()) return;
            this.report = { kind: 'dev', dev, days, nicks };
            const o = this.out(`
              <div class="vdl-sum"><div class="k"><small>Записей</small><b>${rows.length}</b></div><div class="k"><small>Аккаунтов</small><b>${nicks.length}</b></div></div>
              <div class="sec"><h4>Аккаунты с этого устройства</h4><div class="card" data-l="nicks"></div></div>`);
            const l = o.querySelector('[data-l="nicks"]');
            if (!nicks.length) l.innerHTML = '<div class="vdl-row"><div class="main sub">Ничего не нашлось</div></div>';
            nicks.forEach(g => l.appendChild(this.nickRow(g)));
        }, into);
    },

    async ipRows(ip, onPage, days) {
        for (const key of ['player_ip__exact', 'player_ip__ilike', 'player_ip']) {
            const params = Object.assign({ category_id__exact: 38, [key]: ip }, Period.range(days || this.days));
            const first = await Api.page(params, 0);
            const same = r => !r.player_ip || r.player_ip === ip;
            // «похоже» (ilike) находит и 11.2.3.45 для 1.2.3.4 — берём только точный IP
            if (key === 'player_ip__ilike') {
                if (!first.length || (Api.pageSize() && first.length < Api.pageSize() && (Api._sizeOk || first.length < 20))) return first.filter(same);
                return (await Api.all(params, 10, onPage, first, this.alive())).filter(same);
            }
            if (first.length && !first.every(same)) continue;
            if (!first.length || (Api.pageSize() && first.length < Api.pageSize() && (Api._sizeOk || first.length < 20))) return first;
            return (await Api.all(params, 10, onPage, first, this.alive())).filter(same);
        }
        throw new Error('сайт логов не дал искать по IP');
    },

    ipRow(g, nick, mainIp, isMain) {
        const r = U.h(`<div><div class="vdl-row">
          <div class="main"><div class="ttl"><span class="vdl-mono">${U.esc(g.k)}</span><span class="vdl-tag">${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}</span>${isMain ? '<span class="vdl-tag" style="--c:#2fbf71" title="С этого IP заходил чаще всего">основной</span>' : ''}</div>
            <div class="sub">${fmtSpan(g.first, g.last)}<span data-geo> · …</span></div></div>
          <div class="vdl-btns"><button class="btn" data-a="who">${icon('search', 13)}Кто ещё с этого IP</button></div>
        </div><div class="vdl-more" hidden></div></div>`);
        Geo.get(g.k).then(async x => {
            g.geo = x;
            const el = r.querySelector('[data-geo]');
            if (!el) return;
            el.innerHTML = x ? ' · ' + Geo.html(x) : '';
            // от основного IP игрока (с которого заходил чаще всего)
            if (!mainIp || !x) return;
            const m = await Geo.get(mainIp);
            const km = Geo.km(m, x);
            if (km != null) {
                g.km = km;
                el.insertAdjacentHTML('beforeend', ` · <span class="vdl-tag" style="--c:${km < 30 ? '#2fbf71' : km < 500 ? '#3aa0ff' : '#f5a524'}" title="От основного IP ${U.esc(mainIp)} (${U.esc([m.city, m.country].filter(Boolean).join(', '))})">${U.esc(Geo.kmText(km, m, x))} от основного</span>`);
            }
        });
        r.querySelector('[data-a="who"]').onclick = async e => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.disabled = await this.byIp(g.k, r.querySelector('.vdl-more'), nick);
        };
        return r;
    },
    async foreign(o, con, devs, ips, nick) {
        const sec = o.querySelector('[data-sus]'),
            box = o.querySelector('[data-l="sus"]');
        if (!sec || !box) return;
        const fresh = newDevices(con, devs);
        // основная страна — по числу входов с IP (берём самые частые IP и все IP новых устройств)
        const list = [...new Set(ips.slice(0, 12).map(g => g.k).concat(...fresh.map(g => g.ips)))];
        const geo = new Map();
        await Promise.all(list.map(ip => Geo.get(ip).then(x => x && x.country && geo.set(ip, x)).catch(() => null)));
        if (!o.isConnected) return;
        const byC = new Map();
        let known = 0;
        ips.forEach(g => {
            const x = geo.get(g.k);
            if (!x) return;
            known += g.n;
            byC.set(x.country, (byC.get(x.country) || 0) + g.n);
        });
        const top = [...byC].sort((a, b) => b[1] - a[1])[0];
        const home = top && known >= 3 && top[1] / known >= 0.6 ? top[0] : '';
        const flagOf = c => ([...geo.values()].find(x => x.country === c) || {}).flag || '';
        const away = ip => {
            const x = geo.get(ip);
            return home && x && x.country !== home ? x : null;
        };
        const items = [];
        fresh.forEach(g => {
            const far = g.ips.map(away).filter(Boolean);
            const vpn = g.ips.some(ip => (geo.get(ip) || {}).host);
            items.push({ t: g.last, dev: g, far, vpn });
        });
        // входы с основного устройства, но из другой страны
        if (home)
            ips.forEach(g => {
                const x = away(g.k);
                if (!x) return;
                const onDev = con.filter(r => r.player_ip === g.k).map(devOf);
                if (fresh.some(d => onDev.includes(d.k))) return;
                items.push({ t: g.last, ip: g, far: [x], vpn: !!x.host });
            });
        if (!items.length) return;
        this.report.sus = items.length;
        const tag = (t, c) => `<span class="vdl-tag" style="--c:${c}">${t}</span>`;
        const farTag = far => (far.length ? tag(`${U.esc(far[0].flag || '')} ${U.esc(far[0].country)}${far.length > 1 ? ' и др.' : ''}`, '#e5484d') : '');
        const homeTxt = home ? ` · обычно: ${U.esc(flagOf(home))} ${U.esc(home)}` : '';
        items.sort((a, b) => b.t - a.t).forEach(it => {
            if (it.dev) {
                const g = it.dev;
                const r = U.h(`<div><div class="vdl-row">
                  <div class="main"><div class="ttl">${tag('новое устройство', '#f5a524')}<span class="vdl-mono">${U.esc(g.k.length > 24 ? g.k.slice(0, 24) + '…' : g.k)}</span>${tag(g.n + ' ' + plural(g.n, 'вход', 'входа', 'входов'), '#a970ff')}${farTag(it.far)}${it.vpn ? tag('хостинг / VPN?', '#e5484d') : ''}</div>
                    <div class="sub">впервые ${fmtDate(g.first)}${g.n > 1 ? ', последний ' + fmtDate(g.last) : ''} · до этого ${g.before} ${plural(g.before, 'вход', 'входа', 'входов')} с основного устройства (с ${fmtDate(g.mainFirst)})${homeTxt}</div></div>
                  <div class="vdl-btns"><button class="btn" data-a="who">${icon('search', 13)}Кто ещё с устройства</button></div>
                </div><div class="vdl-more" hidden></div></div>`);
                r.querySelector('[data-a="who"]').onclick = async e => {
                    const btn = e.currentTarget;
                    btn.disabled = true;
                    btn.disabled = await this.byDev(g.k, r.querySelector('.vdl-more'), nick);
                };
                box.appendChild(r);
                const row = o.querySelector(`[data-dev="${CSS.escape(g.k)}"] .ttl`);
                if (row) row.insertAdjacentHTML('beforeend', tag('новое', '#f5a524'));
            } else {
                const g = it.ip;
                const r = U.h(`<div><div class="vdl-row">
                  <div class="main"><div class="ttl">${tag('другая страна', '#e5484d')}<span class="vdl-mono">${U.esc(g.k)}</span>${tag(g.n + ' ' + plural(g.n, 'вход', 'входа', 'входов'), '#a970ff')}${farTag(it.far)}${it.vpn ? tag('хостинг / VPN?', '#e5484d') : ''}</div>
                    <div class="sub">${fmtSpan(g.first, g.last)} · с основного устройства${homeTxt}</div></div>
                  <div class="vdl-btns"><button class="btn" data-a="who">${icon('search', 13)}Кто ещё с этого IP</button></div>
                </div><div class="vdl-more" hidden></div></div>`);
                r.querySelector('[data-a="who"]').onclick = async e => {
                    const btn = e.currentTarget;
                    btn.disabled = true;
                    btn.disabled = await this.byIp(g.k, r.querySelector('.vdl-more'), nick);
                };
                box.appendChild(r);
            }
        });
        sec.hidden = false;
    },
    devRow(g, nick) {
        const r = U.h(`<div data-dev="${U.esc(g.k)}"><div class="vdl-row">
          <div class="main"><div class="ttl">${platTag(g.plat)}<span class="vdl-mono">${U.esc(g.k.length > 28 ? g.k.slice(0, 28) + '…' : g.k)}</span><span class="vdl-tag" style="--c:#a970ff">${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}</span></div>
            <div class="sub">${fmtSpan(g.first, g.last)}${g.plat ? ' · ' + U.esc(g.plat) : ''}</div></div>
          <div class="vdl-btns"><button class="btn" data-a="who">${icon('search', 13)}Кто ещё с устройства</button></div>
        </div><div class="vdl-more" hidden></div></div>`);
        r.querySelector('[data-a="who"]').onclick = async e => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.disabled = await this.byDev(g.k, r.querySelector('.vdl-more'), nick);
        };
        return r;
    },
    nickRow(g) {
        const r = U.h(`<div class="vdl-row">
          <div class="main"><div class="ttl">${U.esc(g.k)}<span class="vdl-tag">${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}</span>${g.ids.size ? `<span class="sub">ID ${U.esc([...g.ids].join(', '))}</span>` : ''}</div>
            <div class="sub">${fmtSpan(g.first, g.last)}</div></div>
          <div class="vdl-btns"><button class="btn" data-a="nick">${icon('eye', 13)}Разобрать игрока</button></div></div>`);
        r.querySelector('[data-a="nick"]').onclick = () => this.open('nick', g.k);
        return r;
    },
    // вложенный поиск («Кто ещё…») начался: уведомление внизу и ход поиска прямо под кнопкой
    nestedStart(into, text) {
        if (!into) return t => this.prog(t);
        toast(text + '…', 'info');
        into.hidden = false;
        into.innerHTML = '<div class="sub" style="margin:4px 0" data-wait>Ищу…</div>';
        return t => {
            this.prog(t);
            const w = into.querySelector('[data-wait]');
            if (w) w.textContent = t || 'Ищу…';
        };
    },
    fillMore(box, nicks, except, what, key) {
        box.hidden = false;
        const own = (this.report && this.report.idSet) || new Set();
        const others = nicks.filter(x => !sameNick(x.k, except) && ![...x.ids].some(i => own.has(i)));
        if (this.report && this.report.related) this.report.related.set(what + ' ' + key, others.map(x => x.k));
        box.innerHTML = others.length
            ? `<div class="sub" style="margin:2px 0 4px"><span class="vdl-tag" style="--c:#f5a524">возможные твинки: ${others.length}</span></div>`
            : `<div class="sub" style="margin:4px 0">С этого ${what === 'IP' ? 'IP' : 'устройства'} за ${Period.label((this.report && this.report.days) || this.days)} заходил только ${U.esc(except)}</div>`;
        others.forEach(g => box.appendChild(this.nickRow(g)));
        const src = what === 'IP' ? 'IP ' + key : 'устройство';
        Notify.done(this.scrim, 'Поиск готов', `${src}: ${others.length ? 'возможные твинки — ' + others.length : 'больше никого'}`);
        toast(`${src}: ${others.length ? 'возможные твинки — ' + others.length : 'больше никого'}`, 'ok');
    },

    // кнопка «скопировать» у каждого раздела отчёта: текст раздела строками, без кнопок и служебного
    secCopy(o) {
        o.querySelectorAll('[data-tab] .sec > h4').forEach(h => {
            if (h.querySelector('.vdl-cp')) return;
            const b = U.h(`<button class="vdl-cp" title="Скопировать этот раздел">${icon('copy', 13)}</button>`);
            b.onclick = () => {
                const sec = h.closest('.sec');
                const txt = this.secText(sec);
                navigator.clipboard.writeText(txt).then(
                    () => toast('Раздел скопирован'),
                    () => toast('Не удалось скопировать', 'err')
                );
            };
            h.appendChild(b);
        });
    },
    secText(sec) {
        // текст элемента: метки и значки не слипаются с соседним текстом («5.6.80.45 · 3 входа · основной»); кнопки и скрытое — мимо
        const T = el => {
            if (!el) return '';
            const parts = [];
            const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
                acceptNode: n => {
                    const pe = n.parentElement,
                        hid = pe && pe.closest('[hidden]');
                    return !pe || pe.closest('button, svg, .vdl-cp') || (hid && el.contains(hid)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
                }
            });
            let out = '',
                prevEl = null;
            while (w.nextNode()) {
                const n = w.currentNode,
                    raw = n.nodeValue;
                if (!raw.trim()) {
                    if (out && !/\s$/.test(out)) out += ' ';
                    continue;
                }
                const pe = n.parentElement;
                if (out && prevEl && pe !== prevEl && !/\s$/.test(out) && !/^\s/.test(raw)) {
                    const nk = pe.closest('.vdl-nk') || prevEl.closest('.vdl-nk');
                    const punct = /[(\[«"'/:,.·—–\-+−№#]$/.test(out) || /^[)\]»"',.:;!?·—–\-%]/.test(raw);
                    out += nk || punct ? '' : ' · ';
                }
                out += raw;
                prevEl = pe;
                parts.push(raw);
            }
            return out.replace(/\s+/g, ' ').replace(/( · )+/g, ' · ').trim();
        };
        const r = this.report || {};
        const h = T(sec.querySelector('h4'));
        const D = copyDoc().title(`${h}${r.nick ? ' — ' + r.nick : ''}`, `сервер ${Api.server()}`, r.days && !/\bза\s/.test(h) ? `за ${Period.label(r.days)}` : '');
        const vis = el => !el.closest('[hidden]') && !el.closest('.vdl-dd-pop');
        // часы активности: сводка, дни недели и часы с записями
        const hrs = sec.querySelector('.vdl-hours');
        if (hrs && vis(hrs)) {
            D.line('');
            sec.querySelectorAll('.vdl-hstat > span').forEach(x => D.kv(T(x.querySelector('small')), T(x.querySelector('b'))));
            const wd = [...sec.querySelectorAll('.vdl-hmap .wd')].map(w => `${T(w)} ${T(sec.querySelector(`.vdl-hmap .sm[data-r="${w.dataset.r}"]`))}`);
            if (wd.length) D.sec('По дням недели').line(wd.join(' · '));
            const hs = [...hrs.querySelectorAll('i[data-tip]')].map(i => i.dataset.tip.split('|')).filter(([, v]) => !/^0\D/.test(v));
            if (hs.length) {
                D.sec('По часам');
                hs.forEach(([h, v]) => D.line(`${h.replace(/:00–\d\d:59/, ':00').replace(' МСК', '')} — ${v}`));
            }
            return D.text();
        }
        let first = true,
            wait = false;
        sec.querySelectorAll('.vdl-sus-h h4, .vdl-sus-r, .vdl-row, .vdl-bar').forEach(el => {
            if (!vis(el)) return;
            if (first) D.line(''), (first = false);
            if (el.matches('.vdl-sus-h h4')) return D.sec(T(el));
            if (el.matches('.vdl-bar')) return D.kv(T(el.querySelector('.nm')), T(el.querySelector('.n')));
            if (el.matches('.vdl-sus-r')) {
                const meta = [...el.querySelectorAll('.m > span')].map(T).filter(Boolean).join(' · ');
                const desc = el.querySelector('.vdl-desc');
                const ctx = [...el.querySelectorAll(':scope > .vdl-ctx .c')];
                ctx.filter(c => c.compareDocumentPosition(desc) & 4).forEach(c => D.line('     ' + T(c)));
                D.item(T(desc), meta);
                ctx.filter(c => c.compareDocumentPosition(desc) & 2).forEach(c => D.line('     ' + T(c)));
                return;
            }
            if (el.closest('.vdl-sus-r')) return;
            const ttl = T(el.querySelector('.ttl')) || T(el.querySelector('.main'));
            const sub = T(el.querySelector('.sub'));
            if (/^Загружаю/.test(ttl)) return (wait = true);
            D.item(ttl, sub && sub !== ttl ? sub : '');
        });
        if (wait) D.line('(ещё загружается — скопируй, когда раздел дозагрузится)');
        return D.text();
    },
    copy() {
        const r = this.report;
        if (!r) return;
        const D = copyDoc();
        const geo = g => (g ? [g.country, g.city, g.isp].filter(Boolean).join(', ') + (g.host ? ' (хостинг/VPN?)' : '') : '');
        if (r.kind === 'nick') {
            D.title(`Игрок ${r.nick}${r.id ? ` · ID ${r.id}` : ''}`, `сервер ${Api.server()}`, `за ${Period.label(r.days)}`, `снято ${nowMsk()}`);
            D.sec('Кратко');
            D.kv('IP-адресов', r.ips.length).kv('Устройств', r.devs.length);
            if (r.plats && r.plats.length) D.kv('Платформы', r.plats.join(', '));
            if (r.ses && r.ses.n) D.kv('Сессий', `${r.ses.n} · в игре ${durHM(r.ses.total)} · в среднем ${durHM(r.ses.avg)}`);
            if (r.peak >= 0) D.kv('Чаще всего заходит', `${String(r.peak).padStart(2, '0')}:00–${String(r.peak).padStart(2, '0')}:59 МСК`);
            if (r.trades != null) D.kv('Трейдов', r.trades);
            if (r.ac != null) D.kv('Античит', r.ac ? `${r.ac} ${plural(r.ac, 'срабатывание', 'срабатывания', 'срабатываний')}` : 'не срабатывал');
            if (r.sus) D.kv('Подозрительных сообщений', r.sus);
            if (r.money) {
                D.sec('Деньги');
                D.kv('Пришло', fmtMoney(r.money.inc)).kv('Ушло', fmtMoney(r.money.exp));
                if (Number.isFinite(r.money.b0)) D.kv('Баланс', `${fmtNum(r.money.b0)} → ${fmtNum(r.money.b1)}`);
                if (r.money.capped) D.line(`(по ${r.money.n} ${Api.order === 'time' ? 'первым' : 'последним'} записям)`);
            }
            if (r.pun) {
                D.sec('Наказания', r.pun.length || '');
                if (r.pun.length) r.pun.forEach(x => D.item(x));
                else D.line('нет');
            }
            if (r.ips.length) {
                D.sec('IP-адреса', r.ips.length);
                r.ips.slice(0, 15).forEach(g => D.item(`${g.k} — ${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}`, `${fmtDate(g.first)} — ${fmtDate(g.last)}`, geo(g.geo), g.km != null ? `≈${g.km} км от основного` : ''));
                D.more(r.ips.length - 15);
            }
            if (r.devs.length) {
                D.sec('Устройства', r.devs.length);
                r.devs.slice(0, 10).forEach(g => D.item(`${g.k} — ${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}`, g.first ? `${fmtDate(g.first)} — ${fmtDate(g.last)}` : ''));
                D.more(r.devs.length - 10);
            }
            const rel = [...r.related].filter(([, list]) => list.length);
            if ((r.links && r.links.length) || rel.length) {
                D.sec('Связанные аккаунты');
                (r.links || []).forEach(x => D.item(x));
                rel.forEach(([k, list]) => D.item(`С ${k}: ${list.join(', ')}`));
            }
            if (r.cats && r.cats.length) {
                D.sec('Записи по категориям');
                r.cats.forEach(x => D.item(x));
            }
            const susL = (r.susList || []).filter(x => x.kinds.some(k => !ANY.has(k)));
            if (susL.length) {
                D.sec('Подозрительные сообщения', susL.length);
                susL.slice(0, 80).forEach(x => D.item(x.text.replace(/\s+/g, ' ').slice(0, 300), fmtDate(x.r.time), catName(x.r), x.kinds.map(k => (SUS.find(y => y.k === k) || {}).name).filter(Boolean).join(', ')));
                D.more(susL.length - 80);
            }
        } else if (r.kind === 'ip') {
            D.title(`IP ${r.ip}`, `сервер ${Api.server()}`, `за ${Period.label(r.days)}`, `снято ${nowMsk()}`);
            if (r.geo) D.sec('Где').line(geo(r.geo));
            D.sec('Заходили', r.nicks.length);
            r.nicks.forEach(g => D.item(`${g.k} — ${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}`, `${fmtDate(g.first)} — ${fmtDate(g.last)}`));
        } else if (r.kind === 'dev') {
            D.title(`Устройство ${r.dev}`, `сервер ${Api.server()}`, `за ${Period.label(r.days)}`, `снято ${nowMsk()}`);
            D.sec('Заходили', r.nicks.length);
            r.nicks.forEach(g => D.item(`${g.k} — ${g.n} ${plural(g.n, 'вход', 'входа', 'входов')}`, g.first ? `${fmtDate(g.first)} — ${fmtDate(g.last)}` : ''));
        }
        D.copy();
    }
};

function plural(n, one, few, many) {
    const a = Math.abs(n) % 100,
        b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
}

const Feedback = {
    async open() {
        Layer.closeModals();
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('chat', 16)}</span>
              <div><div class="m-title">Написать разработчику</div><div class="m-sub">VERDICT Логи · ответ появится здесь же</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="seg" data-g="kind" style="margin-bottom:10px"><button data-v="idea" class="on">Идея</button><button data-v="bug">Ошибка</button><button data-v="other">Другое</button></div>
              <input class="inp" data-a="t" placeholder="Коротко о чём" maxlength="100" style="width:100%;margin-bottom:8px">
              <textarea class="inp" data-a="b" rows="5" placeholder="Подробности. Ники и IP игроков сюда не пиши без нужды" style="width:100%;resize:vertical"></textarea>
              <div class="btns" style="margin-top:10px"><span style="flex:1"></span><button class="btn pri" data-a="send">${icon('chat', 14)}Отправить</button></div>
              <div class="sec" style="margin-top:14px"><h4>Мои обращения</h4><div class="card" data-l="mine"><div class="vdl-row"><div class="main sub">Загружаю…</div></div></div></div>
            </div></div></div>`)
        );
        const close = () => scrim.remove();
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        let kind = 'idea';
        scrim.querySelectorAll('[data-g="kind"] button').forEach(
            b =>
                (b.onclick = () => {
                    kind = b.dataset.v;
                    scrim.querySelectorAll('[data-g="kind"] button').forEach(x => x.classList.toggle('on', x === b));
                })
        );
        scrim.querySelector('[data-a="send"]').onclick = async e => {
            const btn = e.currentTarget;
            const title = scrim.querySelector('[data-a="t"]').value.trim(),
                text = scrim.querySelector('[data-a="b"]').value.trim();
            if (text.length < 3) return toast('Напиши, о чём обращение', 'err');
            btn.disabled = true;
            try {
                await mailCall({
                    action: 'send',
                    src: 'logs',
                    uid: CTX.info.lid,
                    lid: CTX.info.lid,
                    nick: CTX.logsNick || CTX.info.nick || '',
                    logsNick: CTX.logsNick,
                    kind,
                    title: title || text.slice(0, 60),
                    text,
                    diag: `VERDICT Логи ${BRAND.version} · VERDICT ${CTX.info.v} · сервер ${Api.server() || '?'}`
                });
                toast('Отправлено разработчику');
                close();
            } catch (err) {
                toast(err.message, 'err');
                btn.disabled = false;
            }
        };
        const box = scrim.querySelector('[data-l="mine"]');
        try {
            const r = await mailCall({ action: 'mine', uid: CTX.info.lid });
            const items = (r.items || []).slice().reverse();
            box.innerHTML = items.length ? '' : '<div class="vdl-row"><div class="main sub">Пока ничего не отправлял</div></div>';
            items.forEach(m => {
                const row = U.h(`<div class="vdl-row"><div class="main"><div class="ttl">${U.esc(m.title || 'Без темы')}</div>
                  <div class="sub">${U.esc(fmtDate(m.at))}${m.replies && m.replies.length ? '' : ' · ответа пока нет'}</div>
                  ${(m.replies || []).map(x => `<div class="card" style="padding:8px 10px;margin-top:6px;font-size:12.5px"><b>Разработчик:</b> ${U.esc(x.text)}</div>`).join('')}</div></div>`);
                box.appendChild(row);
            });
        } catch (err) {
            box.innerHTML = `<div class="vdl-row"><div class="main sub">Не загрузилось: ${U.esc(err.message)}</div></div>`;
        }
    }
};

// ---------- Админ-действия: подсчёт для куратора по нику администратора и периоду ----------
const NICK_RE = /\b[A-Z][A-Za-z0-9]{1,20}_[A-Z][A-Za-z0-9]{1,20}\b/g;
// что считается админ-действиями: ровно эти категории сайта
const ADMIN_CATS = [
    // на сайте: «Админ-действия», «Админ-общий-чат», «Админ-чат», «Админ-блокировки», «Админ-супердействия»
    { k: 'act', name: 'Админ действия', re: /^админ[\s-]*действ/i, def: '41' },
    { k: 'gchat', name: 'Админ общий чат', re: /^админ[\s-]*общ\S*[\s-]*чат/i, def: '43' },
    { k: 'chat', name: 'Админ чат', re: /^админ[\s-]*чат/i, def: '39' },
    { k: 'block', name: 'Админ блокировки', re: /^админ[\s-]*блок/i, def: '45' },
    { k: 'super', name: 'Админ супердействия', re: /супер[\s-]*(наказ|действ)/i, def: '46' }
    // «Жалобы/Вопросы» сюда не входят: куратор считает только категории с «Админ» в названии
];
// виды админ-действий по тексту записи (формулировки сайта логов); первое совпадение.
// main — виды, которые куратор считает всегда; остальные показываются ниже, если были
const ACT_TYPES = [
    { k: 'spec', name: 'Слежка', main: 1, re: /начал\s+следить\s+за/i },
    { k: 'specend', name: 'Выход со слежки', main: 1, re: /закончил\s+следить/i },
    { k: 'close', name: 'Закрыл репорт', re: /тип:\s*закрыта\.\s*причина:[^.]*закрыл\s+обращение/i },
    { k: 'blockform', name: 'Блокировка по чужой форме', re: /заблокировал[^|]*\|\s*by\s/i },
    { k: 'block', name: 'Блокировка', main: 1, re: /заблокировал|забанил/i },
    { k: 'form', name: 'Создал форму наказания', re: /создал\s+форму\s+для\s+администрации/i },
    { k: 'tp', name: 'ТП к себе', main: 1, re: /телепортировал\s+к\s+себе\s+(?!авто)/i },
    { k: 'unfreeze', name: 'Разморозка', main: 1, re: /разморозил/i },
    { k: 'repair', name: 'Починка машин', main: 1, re: /починил\s+транспорт|починил/i },
    { k: 'rmute', name: 'Мут репорта', re: /действие:\s*выдача\s+мута\s+репорта/i },
    { k: 'repwork', name: 'Взял репорт', re: /тип:\s*в\s+работе/i },
    { k: 'repmsg', name: 'Ответ в обращении', re: /тип:\s*сообщение/i },
    { k: 'pm', name: 'PM игроку', re: /^PM\s+для/i },
    { k: 'repclose', name: 'Обращение закрыто (мут/выход)', re: /тип:\s*(не\s+)?закрыта/i },
    { k: 'mute', name: 'Мут', re: /выдал\s+мут/i },
    { k: 'kick', name: 'Кик', re: /кикнул/i },
    { k: 'jail', name: 'Деморган', re: /деморган/i },
    { k: 'warn', name: 'Предупреждение', re: /выдал\s+предупреждение/i },
    { k: 'freeze', name: 'Заморозка', re: /заморозил/i },
    { k: 'tpcar', name: 'ТП авто к себе', re: /телепортировал\s+к\s+себе\s+авто/i },
    { k: 'tpto', name: 'ТП к игроку', re: /телепортировался\s+к/i },
    { k: 'spawn', name: 'Спавн игрока', re: /заспавнил/i },
    { k: 'slap', name: 'Подбросил', re: /подбросил/i },
    { k: 'stats', name: 'Смотрел статистику', re: /статистик/i },
    { k: 'hp', name: 'Выдал здоровье', re: /уровень\s+здоровья/i },
    { k: 'event', name: 'Мероприятия', re: /мероприяти|победител/i },
    { k: 'godmode', name: 'Бессмертие', re: /бессмерти/i },
    { k: 'adminlist', name: 'Смотрел список админов', re: /список\s+администрации/i },
    { k: 'auth', name: 'Авторизация', re: /авторизовался/i },
    { k: 'tpmenu', name: 'Меню телепортов', re: /меню\s+телепортов/i }
];
// ники вида Gm_Test, Slap_Man не должны давать «Агм» / «Слап» — вид ищем в тексте без ников
const noNicks = t => String(t || '').replace(/[A-Za-z0-9]+_[A-Za-z0-9_]+(?:\[acc:\d+\])?/g, ' ');
const actType = t => ACT_TYPES.find(x => x.re.test(noNicks(t))) || null;
// что считается админ-действием — только это идёт в число; порядок важен (первое совпадение)
const COUNT_TYPES = [
    { k: 'chat', name: 'Админ чат' },
    { k: 'reports', name: 'Работа с жалобами' },
    { k: 'perm', name: 'Пермбан', re: /навсегда\s+(?:\S+\s+)?заблокировал|пермбан|перманентн/i },
    { k: 'unlockadm', name: 'Разблокировка возможности админа', re: /разблокировал\S*\s+(?:возможност|функци|админ|команд)|вернул\S*\s+возможност/i },
    { k: 'unban', name: 'Разблокировка игрока', re: /разблокировал|разбанил/i },
    { k: 'block', name: 'Блокировка игрока', re: /заблокировал|забанил/i },
    { k: 'agm', name: 'Агм', re: /(?:^|[^a-zа-яё0-9_])(?:a?gm|агм)(?![a-zа-яё0-9_])|бессмерти/i },
    { k: 'unmute', name: 'Снятие мута', re: /размут|снял\S*\s+мут/i },
    { k: 'unjail', name: 'Выпуск из деморгана', re: /выпустил|освободил\s+из/i },
    { k: 'unwarn', name: 'Снятие предупреждения', re: /снял\S*\s+(?:предупрежд|варн)/i },
    { k: 'mute', name: 'Мут игроку', re: /выдал\S*\s+мут|замутил|заглушил/i },
    { k: 'jail', name: 'Деморган', re: /деморган|посадил\s+в\s+тюрьм/i },
    { k: 'warn', name: 'Предупреждение', re: /предупрежд|варн/i },
    { k: 'kick', name: 'Кик', re: /кикнул/i },
    { k: 'unfreeze', name: 'Разморозка игрока', re: /разморозил/i },
    { k: 'freeze', name: 'Заморозил игрока', re: /заморозил/i },
    { k: 'respawnall', name: 'Респавн всего транспорта', re: /(?:респавн|зареспавнил|заспавнил)\S*\s+(?:весь|всего|всех|все)\s/i },
    { k: 'respawncar', name: 'Респавн транспорта игрока', re: /(?:респавн|зареспавнил|заспавнил)\S*\s+(?:транспорт|авто|машин)/i },
    { k: 'createcar', name: 'Создание транспорта', re: /создал\S*\s+(?:\S+\s+){0,2}(?:транспорт|авто|машин)/i },
    { k: 'spawn', name: 'Заспавнил игрока', re: /заспавнил/i },
    { k: 'tpmenu', name: 'Использование меню телепорта', re: /меню\s+телепорт/i },
    { k: 'slap', name: 'Слап', re: /подбросил|слапнул|(?:^|[^a-z0-9_])slap(?![a-z0-9_])/i },
    { k: 'get', name: 'Получение инфы об имуществе игрока (/get)', re: /имуществ|(?:^|\s)\/get(?:\s|$)/i },
    { k: 'repair', name: 'Починка транспорта', re: /починил/i },
    { k: 'adminlist', name: 'Просмотр администрации', re: /список\s+администрации|администраци\S*\s+онлайн/i },
    { k: 'stats', name: 'Просмотр статистики игрока', re: /статистик/i },
    { k: 'spec', name: 'Слежка', re: /начал\s+следить/i },
    { k: 'removeap', name: 'Снятие с АП', re: /снял\S*\s+(?:\S+\s+){0,2}(?:с\s+)?(?:должности\s+)?(?:агент|ап)(?![а-яё])|снят\S*\s+с\s+ап(?![а-яё])/i },
    { k: 'tp', name: 'Телепорт', re: /телепортировал(?:ся)?\s+(?:игрока\s+(?:\S+\s+)?)?к\s/i },
    { k: 'setint', name: 'Установка интерьера, скина, здоровья', re: /интерьер|скин|здоровь/i },
    // любое другое админ-наказание тоже считается
    { k: 'pun', name: 'Другие наказания', re: { test: t => !!punType(t) } }
];
// «Работа с жалобами» — из «Жалоб/Вопросов»: только «закрыл обращение» и PM игроку; взял в работу, мут репорта и ответы — не в счёт
const COUNT_REP = /тип:\s*закрыта\.\s*причина:[^.]*закрыл\s+обращение|^PM\s+для/i;
const AdminView = {
    // номера категорий, вписанные вручную: { act: '70', … }
    ids() {
        return Object.assign({}, Store.get('adminIds', {}));
    },
    // категории с номерами: вписанный вручную важнее найденного по названию
    resolve() {
        catName({ category_id: 0 });
        const man = this.ids();
        // вписанные вручную номера заняты заранее — автоматом их не возьмёт другая категория
        const taken = new Set(Object.values(man).filter(v => /^\d+$/.test(String(v))).map(String));
        return ADMIN_CATS.map(c => {
            // «-» — номер стёрли вручную: эту категорию не ищем и не считаем
            let id = man[c.k] && man[c.k] !== '-' ? String(man[c.k]) : '';
            let auto = false;
            if (!id && c.re && man[c.k] !== '-') {
                const hit = Object.keys(CATS).find(k => /^\d+$/.test(k) && CATS_SURE.has(k) && !taken.has(k) && c.re.test(String(CATS[k]).trim()));
                if (hit) (id = hit), (auto = true);
            }
            // название не выучено — номер по выгрузке с сервера (одинаков на всех серверах)
            if (!id && c.def && man[c.k] !== '-' && !taken.has(c.def)) (id = c.def), (auto = true);
            if (id) taken.add(id);
            return Object.assign({}, c, { id, auto });
        });
    },
    // все известные категории сайта (для ботов: какие из них чаты)
    known() {
        catName({ category_id: 0 });
        return Object.keys(CATS)
            .filter(k => /^\d+$/.test(k))
            .map(id => ({ id, name: CATS[id] }));
    },

    // сутки — московские (00:00–23:59 МСК), на любом компьютере одинаково
    mskDay(t) {
        return Number.isFinite(t) ? new Date(t + 3 * 3600e3).toISOString().slice(0, 10) : '';
    },
    dayStart(s) {
        const [y, m, d] = s.split('-').map(Number);
        return Date.UTC(y, m - 1, d) - 3 * 3600e3;
    },
    // готовые периоды: встроенные (можно скрыть) и свои «с дня недели по день недели» — из настроек
    PER_KEYS: [
        ['today', 'Сегодня'],
        ['yday', 'Вчера'],
        ['d7', '7 дней'],
        ['d30', '30 дней'],
        ['month', 'Этот месяц'],
        ['pmonth', 'Прошлый месяц']
    ],
    WD: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    perCfg() {
        const c = Store.get('admPer', null) || {};
        return { hide: Array.isArray(c.hide) ? c.hide : [], own: Array.isArray(c.own) ? c.own.filter(x => x && x.f >= 0 && x.f < 7 && x.t >= 0 && x.t < 7) : [] };
    },
    // свой период: f, t — дни недели (0 — Пн); cur — текущий (с последнего f по сегодня), иначе последний полный (по последний t)
    ownRange(x, today = this.mskDay(Date.now())) {
        const day = k => (new Date(k + 'T12:00:00Z').getUTCDay() + 6) % 7;
        const shift = (k, n) => new Date(Date.parse(k + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
        const span = (x.t - x.f + 7) % 7;
        if (x.cur) {
            const a = shift(today, -((day(today) - x.f + 7) % 7));
            const b = shift(a, span);
            return [a, b > today ? today : b];
        }
        const b = shift(today, -((day(today) - x.t + 7) % 7));
        return [shift(b, -span), b];
    },
    ownName(x) {
        return x.name || `${this.WD[x.f]}–${x.cur ? 'сегодня' : this.WD[x.t]}`;
    },
    presets() {
        const today = this.mskDay(Date.now());
        const [y, m] = today.split('-').map(Number);
        const iso = (yy, mm, dd) => new Date(Date.UTC(yy, mm - 1, dd)).toISOString().slice(0, 10);
        const ago = n => this.mskDay(Date.now() - n * 864e5);
        const R = { today: [today, today], yday: [ago(1), ago(1)], d7: [ago(6), today], d30: [ago(29), today], month: [iso(y, m, 1), today], pmonth: [iso(y, m - 1, 1), iso(y, m, 0)] };
        const c = this.perCfg();
        const base = this.PER_KEYS.filter(([k]) => !c.hide.includes(k)).map(([k, nm]) => [nm, ...R[k], k]);
        const own = c.own.map((x, i) => [this.ownName(x), ...this.ownRange(x, today), 'own' + i]);
        // свои — сразу после «Сегодня»
        const at = base.length && base[0][3] === 'today' ? 1 : 0;
        const all = base.slice(0, at).concat(own, base.slice(at));
        return all.length ? all : [['Сегодня', today, today, 'today']];
    },

    open(nick = '') {
        if (!HAS.adm) return;
        // без нового ника — прежнее окно с подсчётом
        if (this.scrim && (!nick || nick === this._nick) && this._day === this.mskDay(Date.now())) return Layer.show(this.scrim);
        if (this.scrim) this.scrim.remove();
        this.scrim = null;
        Layer.closeModals();
        this._gen = (this._gen || 0) + 1;
        const last = Store.get('adminLast', {});
        this._day = this.mskDay(Date.now());
        let P = this.presets();
        const scrim = (this.scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal vdl">
            <div class="m-head"><span class="vic" style="--c:#7a5cff;width:34px;height:34px;border-radius:10px">${icon('lock', 16)}</span>
              <div><div class="m-title">Админ-действия</div><div class="m-sub">Сервер ${U.esc(Api.server() || '?')} · время МСК</div></div>
              <span style="flex:1"></span><button class="btn" data-a="cfg" title="Что считать">${icon('spark', 14)}Что считать</button><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="vdl-af">
                <div class="vdl-af-row">
                  <input class="inp vdl-af-nick" data-a="q" placeholder="Ник администратора, например Ivan_Petrov" value="${U.esc(nick || last.nick || '')}">
                  <button class="btn pri" data-a="go">${icon('search', 14)}Посчитать</button>
                </div>
                <div class="seg vdl-af-per"></div>
                <div class="vdl-af-custom" hidden>
                  <span class="vdl-af-l">с</span><input class="inp" type="date" data-a="from"><input class="inp vdl-af-t" type="time" data-a="tfrom" title="С какого времени (МСК); пусто — с начала суток">
                  <span class="vdl-af-l">по</span><input class="inp" type="date" data-a="to"><input class="inp vdl-af-t" type="time" data-a="tto" title="По какое время (МСК); пусто — до конца суток">
                  <span class="vdl-af-hint">время МСК, можно оставить пустым</span>
                </div>
              </div>
              <div class="vdl-prog"></div>
              <div data-nl class="vdl-out${NewLook.on() ? ' vdl-an' : ''}"></div>
            </div></div></div>`)
        ));
        const $ = s => scrim.querySelector(s);
        const close = () => Layer.hide(scrim);
        $('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        $('[data-a="cfg"]').onclick = () => this.settings();
        const from = $('[data-a="from"]'),
            to = $('[data-a="to"]'),
            tfrom = $('[data-a="tfrom"]'),
            tto = $('[data-a="tto"]'),
            q = $('[data-a="q"]'),
            custom = $('.vdl-af-custom');
        // по умолчанию — первый готовый период (обычно «Сегодня»)
        from.value = P[0][1];
        to.value = P[0][2];
        from.max = to.max = this._day;
        // подсвечен готовый период, если даты совпали и время не задано; иначе — «Свой период»
        const mark = () => {
            const hit = !tfrom.value && !tto.value ? P.findIndex(p => p[1] === from.value && p[2] === to.value) : -1;
            scrim.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === 'custom' ? hit < 0 : +b.dataset.p === hit));
            if (hit < 0) custom.hidden = false;
        };
        [from, to, tfrom, tto].forEach(x => (x.onchange = mark));
        // кнопки периодов; после правки в настройках перерисовываются без потери отчёта
        const per = $('.vdl-af-per');
        const drawPer = () => {
            P = this.presets();
            per.innerHTML = P.map((x, i) => `<button data-p="${i}" title="${x[1] === x[2] ? x[1].split('-').reverse().join('.') : `${x[1].split('-').reverse().join('.')} — ${x[2].split('-').reverse().join('.')}`}">${U.esc(x[0])}</button>`).join('') + '<button data-p="custom">Свой период</button>';
            bindPer();
            mark();
        };
        this._drawPer = drawPer;
        const bindPer = () => per.querySelectorAll('[data-p]').forEach(b => {
            b.onclick = () => {
                if (b.dataset.p === 'custom') {
                    custom.hidden = !custom.hidden;
                    if (!custom.hidden) tfrom.focus();
                    return;
                }
                const p = P[+b.dataset.p];
                from.value = p[1];
                to.value = p[2];
                tfrom.value = tto.value = '';
                custom.hidden = true;
                mark();
                if (q.value.trim()) go();
            };
        });
        drawPer();
        const go = e => {
            if (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.run && this.busy) {
                this._gen = (this._gen || 0) + 1;
                this.busy = false;
                runBtn(this.scrim, false, 'Посчитать');
                progPaint(this.scrim.querySelector('.vdl-prog'), '');
                return toast('Подсчёт прерван', 'info');
            }
            const nk = q.value.trim();
            if (!/^[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(nk)) return this.msg('Впиши ник администратора: Имя_Фамилия');
            if (!from.value || !to.value) return this.msg('Выбери даты');
            let a = from.value,
                b = to.value;
            if (a > b) [a, b] = [b, a];
            const today = this.mskDay(Date.now());
            if (a > today) return this.msg('Начало периода — в будущем');
            if (b > today) b = today;
            // в календаре — тот период, который считаем
            from.value = a;
            to.value = b;
            mark();
            if ((this.dayStart(b) - this.dayStart(a)) / 864e5 > 92) return this.msg('Период — не больше 3 месяцев');
            Store.set('adminLast', { nick: nk });
            this._nick = nk;
            const ta = tfrom.value || '',
                tb = tto.value || '';
            if (a === b && ta && tb && ta > tb) return this.msg('Время «с» позже времени «по»');
            // другой период или ник во время подсчёта — прежний останавливается, считаем заново
            if (this.busy && this._busyGen === this._gen) this._gen = (this._gen || 0) + 1;
            this.count(nk, a, b, ta, tb);
        };
        $('[data-a="go"]').onclick = go;
        q.addEventListener('keydown', e => e.key === 'Enter' && go());
        CatLearn.discover().catch(() => {});
        if (nick) go();
        else setTimeout(() => q.focus(), 50);
    },
    msg(t) {
        const o = this.scrim && this.scrim.querySelector('.vdl-out');
        if (o) o.innerHTML = `<div class="card" style="padding:14px">${icon('x', 14)} ${U.esc(t)}</div>`;
    },
    prog(t, gen) {
        if (this.scrim && gen === this._gen) progPaint(this.scrim.querySelector('.vdl-prog'), t);
    },

    // «17:30» → миллисекунды от начала суток
    hm(t) {
        const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
        return m ? (+m[1] * 60 + +m[2]) * 6e4 : null;
    },
    async count(nick, a, b, ta = '', tb = '') {
        // подсчёт из закрытого окна не мешает: он уже остановлен поколением
        if (this.busy && this._busyGen === this._gen) return toast('Подожди, подсчёт ещё идёт', 'info');
        this.busy = true;
        const gen = (this._busyGen = this._gen);
        runBtn(this.scrim, true, 'Посчитать');
        const alive = () => gen === this._gen;
        const out = this.scrim.querySelector('.vdl-out');
        out.innerHTML = '';
        const stopSnake = NewLook.on() ? snakeLoader(out.appendChild(Object.assign(document.createElement('div'), { style: 'overflow:hidden' }))) : null;
        try {
            // номера категорий ещё не известны — сначала ищем их на сайте
            if (this.resolve().some(c => !c.id && !c.opt && this.ids()[c.k] !== '-')) {
                CatLearn._disc = null;
                await CatLearn.discover().catch(() => {});
            }
            if (!alive()) return;
            const cats0 = this.resolve();
            const ids0 = new Set();
            let ready = cats0.filter(c => c.id && !ids0.has(c.id) && ids0.add(c.id));
            // категории, отмеченные вручную в «Что считать» (любые с сайта) — вместо набора по умолчанию
            // считается по списку видов — выбор категорий больше не нужен
            const cats = cats0;
            if (!ready.length) throw new Error('не найдены номера категорий — впиши их в «Что считать»');
            // конец периода — не позже «сейчас»: новые записи во время листания не сдвигают страницы
            // время суток (МСК), если задано: с ta в первый день и по tb в последний
            const t0 = this.dayStart(a) + (this.hm(ta) || 0),
                t1 = Math.min(this.hm(tb) != null ? this.dayStart(b) + this.hm(tb) + 59999 : this.dayStart(b) + 864e5 - 1, Date.now());
            const range = { time__gte: new Date(t0).toISOString(), time__lte: new Date(t1).toISOString() };
            const own = [];
            let capped = false;
            const more = [],
                noAccess = [];
            // каждая запись сайта — одно действие, одинаковые не склеиваем (сайт показывает их все)
            const addRows = (rows, cat) =>
                rows.forEach(r => {
                    // только запрошенная категория, даже если сайт вернул лишнее
                    if (r.category_id != null && String(r.category_id) !== String(cat.id)) return;
                    // запись сайта могла прийти без номера категории — проставляем тот, по которому искали
                    own.push(r.category_id == null ? Object.assign({}, r, { category_id: cat.id }) : r);
                });
            const repCat = this.known().find(x => /жалоб/i.test(x.name)) || { id: '40' };
            const evCat = this.known().find(x => /ивент|квест/i.test(x.name)) || { id: '35' };
            // по одной категории: несколько категорий в одном запросе сайт не объединяет (берёт одну)
            for (const [i, cat] of ready.entries()) {
                const step = `${cat.name} (${i + 1}/${ready.length})`;
                // как считает куратор: фильтр сайта «ник + категория» за период — число записей
                const r = await Api.all({ player_name__exact: nick, category_id__exact: cat.id, ...range }, 60, (p, n) => this.prog(`${step}: страница ${p}, записей ${n}…`, gen), null, alive, 0, { strict: true });
                // нет доступа к категории у этой учётной записи — считаем остальные и пишем об этом
                if (r.noAccess) {
                    noAccess.push(cat.name);
                    continue;
                }
                if (!alive()) return;
                capped = capped || r.capped;
                if (r.capped) more.push({ cat, params: { player_name__exact: nick, category_id__exact: cat.id, ...range }, next: r.next });
                addRows(r, cat);
            }
            // «Жалобы/Вопросы»: куратор считает «взял репорт» (Тип: в работе), «закрыл репорт» (закрыл обращение),
            // мут репорта и PM (/pm ID); ответы в репорте — справкой. Если категорию отметили в «Что считать» целиком — считается вся
            let repInfo = null;
            if (repCat && !ready.some(c => String(c.id) === String(repCat.id))) {
                // все записи админа в жалобах за период: считаются закрытия и муты репорта, остальное — для справки
                const r = await Api.all({ player_name__exact: nick, category_id__exact: repCat.id, ...range }, 60, (p, n) => this.prog(`Жалобы/вопросы: страница ${p}, записей ${n}…`, gen), null, alive, 0, { strict: true });
                if (!alive()) return;
                const RM = /действие:\s*выдача\s+мута\s+репорта/i,
                    CL = /тип:\s*закрыта\.\s*причина:[^.]*закрыл\s+обращение/i;
                const T = x => String(x.transaction_desc || '');
                const WK = /тип:\s*в\s+работе/i;
                const PM = /^PM\s+для/i;
                const rep = { k: 'rep', name: 'Жалобы/Вопросы: закрыл, PM', id: repCat.id };
                addRows(r.filter(x => CL.test(T(x)) || PM.test(T(x))), rep);
                cats.push(rep);
                capped = capped || r.capped;
                repInfo = {
                    all: r.length,
                    closes: r.filter(x => CL.test(T(x))).length,
                    rmutes: r.filter(x => RM.test(T(x))).length,
                    replies: r.filter(x => /тип:\s*сообщение/i.test(T(x))).length,
                    pm: r.filter(x => /^PM\s+для/i.test(T(x))).length,
                    work: r.filter(x => /тип:\s*в\s+работе/i.test(T(x))).length
                };
            }
            // «Ивенты и квесты»: в счёт не идут, но в журнале — участие в ивентах в рабочее время помечается.
            // Мероприятия администрации (телепорт на МП, победа, выход) пишутся в «Награды и календарь» (7) — берём их тоже
            let events = [],
                evErr = '';
            // и прогул рабочего времени: казино (3), контейнеры (30), компьютерный клуб (в «Охота, рыбалка, клуб» — 15)
            const evSrc = [
                { id: evCat.id, q: {}, n: 'Ивенты' },
                { id: '3', q: {}, n: 'Казино', re: /^(?!.*(принял|уволил) игрока)/i },
                { id: '30', q: {}, n: 'Контейнеры', re: /^(?!.*возврат ставки)/i },
                { id: '15', q: { transaction_desc__ilike: '%компьютерный клуб%' }, n: 'Компьютерный клуб', re: /компьютерный клуб/i }
            ].filter(c => !ready.some(x => String(x.id) === String(c.id)));
            for (const c of evSrc) {
                try {
                    const r = await Api.all({ player_name__exact: nick, category_id__exact: c.id, ...c.q, ...range }, 20, (p, n) => this.prog(`${c.n}: страница ${p}, записей ${n}…`, gen), null, alive, 0, { strict: true });
                    if (!alive()) return;
                    if (r.noAccess) continue;
                    r.forEach(x => {
                        if (x.category_id != null && String(x.category_id) !== String(c.id)) return;
                        if (c.re && !c.re.test(String(x.transaction_desc || ''))) return;
                        events.push(x.category_id == null ? Object.assign({}, x, { category_id: c.id }) : x);
                    });
                } catch (e) {
                    if (!alive()) return;
                    evErr = `${c.n}: ${e.message || e}`;
                }
            }
            // слежка: что админ писал в чатах, пока следил за игроком («Начал следить за X» → «Закончил следить»)
            const spec = await this.specMsgs(nick, own, range, gen, alive, new Set(ready.map(c => String(c.id)))).catch(() => []);
            if (!alive()) return;
            this.prog('', gen);
            Notify.done(this.scrim, 'Админ-действия готовы', `${nick}: ${own.length} ${plural(own.length, 'запись', 'записи', 'записей')} за период`);
            this.render(out, { nick, a, b, ta, tb, range, all: own, own, events, evErr, spec, cats, capped, more, addRows, repInfo, noAccess, tab: (this.last && this.last.tab) || 'cat' });
            if (evErr) toast('Не загрузилось — ' + evErr, 'err');
        } catch (e) {
            if (!alive()) return;
            this.prog('', gen);
            this.msg('Не получилось: ' + e.message);
        } finally {
            if (stopSnake) stopSnake();
            if (this._busyGen === gen) {
                this.busy = false;
                runBtn(this.scrim, false, 'Посчитать');
            }
        }
    },

    // периоды слежки по записям админ-действий; без «Закончил» — до следующей слежки, но не дольше часа
    specRanges(rows) {
        const T = r => new Date(r.time).getTime();
        const list = rows.filter(r => /следить/i.test(String(r.transaction_desc || ''))).sort((x, y) => T(x) - T(y));
        const out = [];
        let open = null;
        list.forEach(r => {
            const t = String(r.transaction_desc || '');
            const m = t.match(/начал\s+следить\s+за\s+(?:игроком\s+)?([A-Za-z0-9_]+)/i);
            if (m) {
                if (open) out.push(Object.assign(open, { b: Math.min(T(r), open.a + 3600e3) }));
                open = { a: T(r), who: m[1] };
            } else if (/закончил\s+следить/i.test(t) && open) {
                out.push(Object.assign(open, { b: T(r) }));
                open = null;
            }
        });
        if (open) out.push(Object.assign(open, { b: Math.min(Date.now(), open.a + 3600e3) }));
        const spec = out.filter(x => Number.isFinite(x.a) && x.b >= x.a).map(x => Object.assign(x, { kind: 'spec' }));
        // телепорт к игроку или игрока к себе: админ рядом с ним — 10 минут, или до следующей слежки/телепорта к другому
        const tps = rows
            .map(r => ({ t: T(r), m: String(r.transaction_desc || '').match(/телепортировал(?:ся\s+к|\s+к\s+себе)\s+(?:игрока\s+)?([A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+)/i) }))
            .filter(x => x.m && Number.isFinite(x.t))
            .sort((x, y) => x.t - y.t);
        const starts = spec.map(x => x.a).concat(tps.map(x => x.t)).sort((x, y) => x - y);
        const tp = tps.map(x => {
            const next = starts.find(t => t > x.t);
            return { a: x.t, b: Math.min(x.t + 600e3, next || Infinity), who: x.m[1], kind: 'tp' };
        });
        return spec.concat(tp);
    },
    // контакты с одним игроком подряд (слежка, телепорты с перерывом меньше 2 минут) — один контакт
    mergeRanges(rr) {
        const out = [];
        rr.slice()
            .sort((x, y) => x.a - y.a)
            .forEach(z => {
                const last = out[out.length - 1];
                if (last && z.a <= last.b + 120e3) {
                    last.b = Math.max(last.b, z.b + (z.kind === 'spec' ? 15e3 : 0));
                    last.kinds.add(z.kind);
                } else out.push({ a: z.a, b: z.b + (z.kind === 'spec' ? 15e3 : 0), kinds: new Set([z.kind]) });
            });
        return out;
    },
    // в какой момент админ был «с игроком»: слежка важнее телепорта
    nearOf(rr, t) {
        // 15 с запаса — только на расхождение времени в записях; дальше админ уже мог писать другому
        // подходит несколько (следит за одним, а к себе телепортировал другого) — последний по времени контакт
        const hit = rr.filter(z => t >= z.a && t <= z.b + (z.kind === 'spec' ? 15e3 : 0));
        return hit.length ? hit.reduce((x, y) => (y.a > x.a ? y : x)) : null;
    },
    async specMsgs(nick, own, range, gen, alive, counted = new Set()) {
        const rr = this.specRanges(own);
        if (!rr.length) return [];
        // чаты сайта (общий, RP, ask, семейный, ЛС…), кроме админ-чата и жалоб — они и так в журнале
        // чаты, уже отмеченные в «Что считать», есть в журнале и так — их не подгружаем, чтобы не было дублей
        const chats = this.known().filter(c => MSG_CAT.test(c.name) && !/админ|жалоб|вопрос/i.test(c.name) && !counted.has(String(c.id)));
        // засчитанные сообщения из чатов тоже помечаем, если написаны в слежке или после ТП
        own.forEach(x => {
            if (!counted.has(String(x.category_id)) || !MSG_CAT.test(String(catName(x) || '')) || /админ|жалоб/i.test(String(catName(x) || ''))) return;
            const hit = this.nearOf(rr, new Date(x.time).getTime());
            if (hit) (x._spec = hit.who), (x._near = hit.kind);
        });
        if (!chats.length) return [];
        const lo = Math.min(...rr.map(z => z.a)),
            hi = Math.max(...rr.map(z => z.b));
        const span = { time__gte: new Date(Math.max(Date.parse(range.time__gte), lo)).toISOString(), time__lte: new Date(Math.min(Date.parse(range.time__lte), hi + 60e3)).toISOString() };
        const out = [];
        const put = (rows, c) =>
            rows.forEach(x => {
                const hit = this.nearOf(rr, new Date(x.time).getTime());
                if (hit) out.push(Object.assign({}, x, { category_id: x.category_id == null ? c.id : x.category_id, _spec: hit.who, _near: hit.kind }));
            });
        // по одному чату, реже обычного: подряд много запросов — сайт отвечает 429
        const gap0 = Api.BASE_GAP;
        Api.BASE_GAP = Math.max(gap0, 2000);
        Api.gap = Math.max(Api.gap, Api.BASE_GAP);
        try {
            for (const [i, c] of chats.entries()) {
                const r = await Api.all({ player_name__exact: nick, category_id__exact: c.id, ...span }, 10, (pg, n) => this.prog(`Сообщения в слежке и после ТП: ${c.name} (${i + 1}/${chats.length}), записей ${n}…`, gen), null, alive, 0, { strict: true }).catch(() => []);
                if (!alive()) return [];
                if (r.noAccess) continue;
                put(r, c);
            }
        } finally {
            Api.BASE_GAP = gap0;
        }
        return out;
    },
    // что куратор исключил кликом по строке: { cats: ['chat'], types: ['auth'] }
    off() {
        const o = Store.get('adminOff', {}) || {};
        return { cats: new Set(o.cats || []), types: new Set(o.types || []) };
    },
    toggleOff(kind, k) {
        const o = this.off();
        o[kind].has(k) ? o[kind].delete(k) : o[kind].add(k);
        Store.set('adminOff', { cats: [...o.cats], types: [...o.types] });
    },
    render(out, d) {
        const { nick, a, b, all } = d;
        const list = d.cats || [];
        const off = this.off();
        const kOfId = new Map(list.filter(c => c.id).map(c => [String(c.id), c.k]));
        const catK = r => kOfId.get(String(r.category_id)) || '';
        // вид действия есть только у записей не из чатов
        // вид действия: админ-чат — по категории, жалобы — по типу записи, остальное — по тексту действия
        const cntK = r => {
            const ck = catK(r),
                t = String(r.transaction_desc || '');
            if (/chat/.test(ck)) return 'chat';
            if (ck === 'rep' || /жалоб|вопрос/i.test(String(catName(r) || ''))) return COUNT_REP.test(t) ? 'reports' : '';
            const tn = noNicks(t);
            const hit = COUNT_TYPES.find(x => x.re && x.re.test(tn));
            return hit ? hit.k : '';
        };
        d.own.forEach(r => (r._cnt = cntK(r)));
        const typeK = r => r._cnt || 'other';
        const typeOk = r => !!r._cnt && !off.types.has(r._cnt);
        const own = d.own.filter(typeOk);
        const notCnt = d.own.filter(r => !r._cnt);
        const cut = d.own.filter(r => r._cnt && off.types.has(r._cnt)).length;
        // контроль периода: записи, время которых не попало в выбранные сутки (МСК)
        const p0 = this.dayStart(a),
            p1 = this.dayStart(b) + 864e5;
        const times = own.map(r => new Date(r.time).getTime()).filter(Number.isFinite);
        const outside = times.filter(t => t < p0 || t >= p1).length;
        const tMin = times.length ? Math.min(...times) : 0,
            tMax = times.length ? Math.max(...times) : 0;
        const missing = list.filter(c => !c.id && !c.opt);
        const days = [];
        // в Москве нет перевода часов — сутки ровно по 24 ч
        for (let t = this.dayStart(a); t <= this.dayStart(b); t += 864e5) days.push(this.mskDay(t + 3600e3));
        const perDay = new Map(days.map(x => [x, 0]));
        own.forEach(r => {
            const k = this.mskDay(new Date(r.time).getTime());
            if (perDay.has(k)) perDay.set(k, perDay.get(k) + 1);
        });
        const active = [...perDay.values()].filter(Boolean).length;
        // по категориям — с учётом исключённых видов; у выключенной категории число показано зачёркнутым
        const cnt = new Map();
        d.own.filter(typeOk).forEach(r => cnt.set(String(r.category_id), (cnt.get(String(r.category_id)) || 0) + 1));
        const dups = own.length - new Set(own.map(r => `${r.time}|${r.category_id}|${r.player_name}|${r.transaction_desc}`)).size;
        const seenIds = new Set();
        const cats = list.filter(c => c.id && !seenIds.has(c.id) && seenIds.add(c.id)).map(c => ({ k: c.id, ck: c.k, off: off.cats.has(c.k), name: c.name, n: cnt.get(String(c.id)) || 0 }));
        // над кем работал — только по наказаниям и действиям, не по сообщениям в админ-чатах
        const actIds = new Set(list.filter(c => c.id && !/chat/.test(c.k)).map(c => String(c.id)));
        const catNm = new Map(cats.map(c => [String(c.k), c.name]));
        const dmax = Math.max(1, ...perDay.values());
        const cmax = Math.max(1, ...cats.filter(g => !g.off).map(g => g.n));
        // над кем работал: ники из описаний действий (кроме самого админа)
        const tg = new Map();
        own.forEach(r => {
            if (!actIds.has(String(r.category_id))) return;
            const seen = new Set();
            (String(r.transaction_desc || '').match(NICK_RE) || []).forEach(n => {
                if (sameNick(n, nick) || seen.has(n)) return;
                seen.add(n);
                const g = tg.get(n) || { k: n, n: 0, acts: [], kinds: new Map(), last: 0 };
                g.n++;
                const t = new Date(r.time).getTime() || 0;
                const act = actionOf(r.transaction_desc, nick);
                const hitA = ACTIONS.find(([re]) => re.test(String(r.transaction_desc || '')));
                const kind = hitA ? hitA[1] : 'действие';
                g.kinds.set(kind, (g.kinds.get(kind) || 0) + 1);
                g.acts.push({ t, act, desc: r.transaction_desc });
                g.last = Math.max(g.last, t);
                tg.set(n, g);
            });
        });
        const targets = [...tg.values()].sort((x, y) => y.n - x.n || y.last - x.last);
        const ACT = ['действие', 'действия', 'действий'];
        const H = hoursHtml(own.map(r => new Date(r.time).getTime()), false, ACT);
        const fmtDay = s => s.split('-').reverse().slice(0, 2).join('.');
        const ru = s => s.split('-').reverse().join('.');
        const wd = k => ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][new Date(k + 'T12:00:00Z').getUTCDay()];
        const nm = id => catNm.get(String(id)) || catTitle(id, all);
        this.last = d;
        this._rows = all;
        out.innerHTML = `
          <div class="vdl-sum">
            <div class="k"><small>Админ-действий</small><b>${own.length}</b></div>
            <div class="k"><small>Дней с действиями</small><b>${active} / ${days.length}</b></div>
            <div class="k"><small>В среднем в день</small><b>${days.length ? String(+(own.length / days.length).toFixed(1)) : 0}</b></div>
            <div class="k"><small>Игроков</small><b>${targets.length}</b></div>
          </div>
          <div class="muted" style="font-size:12px;margin:-4px 0 10px">${U.esc(nick)} · ${a === b ? ru(a) : `${ru(a)} — ${ru(b)}`}${d.ta || d.tb ? ` · ${d.ta || '00:00'}–${d.tb || '23:59'} МСК` : ''}${d.capped ? ` · записей очень много — посчитаны не все <button class="btn" data-a="amore" style="height:24px;margin-left:4px">${icon('download', 12)}Загрузить ещё</button><button class="btn" data-a="amore" data-all="1" style="height:24px;margin-left:4px">${icon('download', 12)}Загрузить всё</button>` : ''}${dups ? ` · <b style="color:#f5a524">повторов: ${dups}</b> (одинаковые время, категория и текст)` : ''}${d.noAccess && d.noAccess.length ? ` · <b style="color:#f5a524">нет доступа: ${d.noAccess.map(U.esc).join(', ')}</b> — эти категории не посчитаны` : ''}${times.length ? ` · записи с ${fmtDate(tMin)} по ${fmtDate(tMax)}` : ''}${outside ? ` · <b style="color:#f5a524">вне выбранных суток: ${outside}</b> (время сайта и периода расходятся — сообщи разработчику)` : ''}${cut ? ` · <b style="color:#f5a524">не считается по твоему выбору: ${cut}</b> (зачёркнутые строки ниже — нажми, чтобы вернуть)` : ''}</div>
 ${missing.filter(c => this.ids()[c.k] !== '-').length ? `<div class="card vdl-warn" style="padding:10px 12px 10px 14px;margin-bottom:10px">${icon('x', 14)}<span>Не найден номер: ${missing.filter(c => this.ids()[c.k] !== '-').map(c => `«${U.esc(c.name)}»`).join(', ')} — эти категории не посчитаны.</span><button class="btn" data-a="cfg2">Указать</button></div>` : ''}
          <div class="seg vdl-tabs" data-g="atab"><button data-v="cat">${icon('spark', 13)}Виды</button><button data-v="day">${icon('download', 13)}По дням</button><button data-v="who">${icon('shield', 13)}Игроки</button><button data-v="list">${icon('eye', 13)}Журнал</button></div>
          <div data-at="cat">
            ${(() => {
                // только виды из списка; нажатием вид можно не считать
                const per = COUNT_TYPES.map(t => ({ k: t.k, name: t.name, n: d.own.filter(r => r._cnt === t.k).length })).map(x => Object.assign(x, { off: off.types.has(x.k) }));
                const rows = per.filter(x => x.n || x.off);
                const mx = Math.max(1, ...rows.filter(x => !x.off).map(x => x.n));
                const auth = d.own
                    .filter(r => /авторизовался\s+как/i.test(String(r.transaction_desc || '')))
                    .sort((x, y) => new Date(y.time) - new Date(x.time))[0];
                const role = auth ? String(auth.transaction_desc).replace(/^.*авторизовался\s+как\s*/i, '').trim() : '';
                // что не входит в список: сгруппировано по началу текста — видно, если формулировка сайта не распознана
                const groups = new Map();
                notCnt.forEach(r => {
                    const k = String(r.transaction_desc || '').replace(/[A-Za-z0-9_]+\[acc[^\]]*\]|\b[A-Z][a-z]+_[A-Za-z0-9_]+|\d+/g, '…').split(/\s+/).slice(0, 4).join(' ');
                    const g = groups.get(k) || { k, n: 0, ex: r.transaction_desc };
                    g.n++;
                    groups.set(k, g);
                });
                const ng = [...groups.values()].sort((x, y) => y.n - x.n);
                return `<div class="sec"><h4>Действия по видам${role ? ` · ${U.esc(role)}` : ''}</h4><div class="card">${
                    rows.length
                        ? rows.map(x => `<div class="vdl-bar vdl-tog${x.off ? ' off' : ''}" data-tog="types:${x.k}" title="${x.off ? 'Не считается — нажми, чтобы вернуть' : 'Нажми, чтобы не считать'}"><span class="nm">${x.name}</span><span class="tr"><b style="width:${x.n && !x.off ? Math.max(3, Math.round((x.n / mx) * 100)) : 0}%"></b></span><span class="n">${x.n}</span></div>`).join('')
                        : '<div class="vdl-row"><div class="main sub">Админ-действий за период нет</div></div>'
                }</div></div>${
                    ng.length
                        ? `<details class="sec vdl-nocount"><summary><h4 style="display:inline">Не считается · ${notCnt.length}</h4></summary><div class="card">${ng
                              .slice(0, 40)
                              .map(g => `<div class="vdl-bar muted" title="${U.esc(String(g.ex || ''))}"><span class="nm">${U.esc(g.k)}</span><span class="tr"></span><span class="n">${g.n}</span></div>`)
                              .join('')}</div></details>`
                        : ''
                }`;
            })()}
          </div>
          <div data-at="day" hidden>
            ${own.length ? `<div class="sec"><h4>Часы активности</h4><div class="card">${H.html}<div class="sub" style="padding:0 2px 8px">Чаще всего — ${String(H.peak).padStart(2, '0')}:00–${String(H.peak).padStart(2, '0')}:59 МСК</div></div></div>` : ''}
            <div class="sec"><h4>По дням</h4>${days.length > 1 ? `<div class="card vdl-cal-card">${calHtml(days, perDay, ACT)}</div><details class="vdl-days"><summary>Списком по дням · ${days.length}</summary>` : ''}<div class="card">${days
                .slice()
                .reverse()
                .map(k => `<div class="vdl-bar"><span class="nm">${fmtDay(k)} ${wd(k)}</span><span class="tr"><b style="width:${perDay.get(k) ? Math.max(3, Math.round((perDay.get(k) / dmax) * 100)) : 0}%"></b></span><span class="n${perDay.get(k) ? '' : ' muted'}">${perDay.get(k)}</span></div>`)
                .join('')}</div>${days.length > 1 ? '</details>' : ''}</div>
          </div>
          <div data-at="who" hidden><div class="sec"><h4>Над кем работал</h4><div class="card" data-l="who">${
              targets.length
                  ? targets
                        .slice(0, 50)
                        .map(
                            g => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-nick" data-nick="${U.esc(g.k)}">${U.esc(g.k)}</span>${[...g.kinds].sort((x, y) => y[1] - x[1]).map(([k, n]) => `<span class="vdl-tag" style="--c:${/^раз|снят|выпуск/.test(k) ? '#2fbf71' : /бан|блок|деморган/.test(k) ? '#e5484d' : /мут|предупр|кик/.test(k) ? '#f5a524' : '#3aa0ff'}">${U.esc(k)}${n > 1 ? ' ×' + n : ''}</span>`).join('')}</div>${g.acts
                                .sort((x, y) => y.t - x.t)
                                .map((x, i) => `<div class="sub" ${i > 2 ? 'hidden' : ''} title="${U.esc(x.desc)}">${fmtDate(x.t)} — ${U.esc(x.act)}</div>`)
                                .join('')}${g.acts.length > 3 ? `<button class="vdl-more-btn" data-more>и ещё ${g.acts.length - 3} — показать</button>` : ''}</div><div class="vdl-btns"><button class="btn" data-an="${U.esc(g.k)}">${icon('search', 13)}Разобрать</button></div></div>`
                        )
                        .join('')
                  : '<div class="vdl-row"><div class="main sub">В действиях нет ников игроков</div></div>'
          }</div></div></div>
          <div data-at="list" hidden>
            <div class="vdl-jr-bar">
              <div class="seg vdl-jr-src"><button data-src="own">Засчитанные</button><button data-src="all" title="Все записи админа за период — сообщения в любых чатах, действия, репорты">Всё от админа</button></div>
              <button class="btn vdl-jr-ord" data-a="jord" title="Порядок записей в журнале"></button>
              <div class="vdl-jr-search">${icon('search', 14)}<input class="inp" data-a="flt" placeholder="Поиск по тексту: слово, фраза, ник…"><button class="vdl-jr-x" data-a="fltx" title="Очистить" hidden>${icon('x', 12)}</button></div>
              <div class="vdl-jr-search vdl-jr-pl" title="Всё, что админ делал с этим игроком: действия и наказания, ЛС и PM, репорты, и что писал, пока следил за ним">${icon('users', 14)}<input class="inp" data-a="pl" placeholder="С игроком: Nick_Name"><button class="vdl-jr-x" data-a="plx" title="Очистить" hidden>${icon('x', 12)}</button></div>
            </div>
            <div class="vdl-jr-chips" data-l="chips"></div>
            <div class="sub vdl-jr-info" data-l="jinfo"></div>
            <div class="vdl-jr-wrap"><div class="card" data-l="list"></div><div class="vdl-dlg" data-l="dlg" hidden></div></div>
          </div>
          <div class="btns" style="margin-top:12px"><span style="flex:1"></span><button class="btn" data-a="copy">${icon('download', 14)}Скопировать отчёт</button></div>`;
        out.querySelectorAll('[data-tog]').forEach(
            el =>
                (el.onclick = () => {
                    const [kind, k] = el.dataset.tog.split(':');
                    this.toggleOff(kind, k);
                    const sc = out.closest('.pane'),
                        top = sc && sc.scrollTop;
                    this.render(out, d);
                    if (sc) sc.scrollTop = top;
                })
        );
        // ---- журнал: засчитанные или все записи админа, поиск по тексту, фильтр по видам ----
        const J = (d._jr = d._jr || { src: 'own', q: '', kind: 'all', n: 100, allRows: null, allCapped: false });
        const listBox = out.querySelector('[data-l="list"]');
        const fInp = out.querySelector('[data-a="flt"]');
        fInp.value = J.q;
        const KINDS = [
            ['all', 'Всё'],
            ['msg', 'Сообщения'],
            ['act', 'Действия'],
            ['pun', 'Наказания'],
            ['rep', 'Репорты'],
            ['conn', 'Входы'],
            ['event', 'Ивенты'],
            ['casino', 'Казино'],
            ['cont', 'Контейнеры'],
            ['club', 'Комп. клуб']
        ];
        const kindOf = r => {
            const cn = String(catName(r) || '');
            const t = String(r.transaction_desc || '');
            if (String(r.category_id) === '38' || /подключ|отключ/i.test(cn)) return 'conn';
            const sk = slackOf(r);
            if (sk) return sk;
            if (/жалоб|вопрос/i.test(cn)) return /^PM\s+для/i.test(t) ? 'msg' : 'rep';
            if (MSG_CAT.test(cn) || /^PM\s+для/i.test(t)) return 'msg';
            const pt = punType(t);
            if (pt) return 'pun';
            return 'act';
        };
        // ивент в рабочее время админа (08:00–20:00 МСК) — нарушение
        // не работа админа: ивенты (мероприятия от администрации — можно), казино, работы, компьютерный клуб — в рабочее время это прогул
        const slackOf = r => {
            const c = String(r.category_id),
                t = String(r.transaction_desc || '');
            if (c === '35' || /ивент|квест/i.test(String(catName(r) || ''))) return 'event';
            if (c === '3') return /(принял|уволил) игрока/i.test(t) ? '' : 'casino';
            if (c === '30') return /возврат ставки/i.test(t) ? '' : 'cont';
            if (c === '15' && /компьютерный клуб/i.test(t)) return 'club';
            return '';
        };
        const SLACK = { event: 'Ивент', casino: 'Казино', cont: 'Контейнеры', club: 'Комп. клуб' };
        const isEvent = r => !!slackOf(r);
        const WORK = [8, 20];
        const viol = r => {
            if (!isEvent(r)) return false;
            const t = new Date(r.time).getTime();
            if (!Number.isFinite(t)) return false;
            const h = new Date(t + 3 * 3600e3).getUTCHours();
            return h >= WORK[0] && h < WORK[1];
        };
        const esc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // подсветка по сырому тексту: поиск «amp»/«lt» не ломает сущности &amp; и т.п.
        const mark = (txt, q) => (q ? String(txt).split(new RegExp(`(${esc(q)})`, 'gi')).map((p, i) => (i % 2 ? `<mark>${U.esc(p)}</mark>` : U.esc(p))).join('') : U.esc(txt));
        const drawList = () => {
            // в «Всё от админа» те же сообщения в слежке приходят сами — помечаем их по периодам слежки
            if (J.src === 'all' && J.allRows && !J._specMarked) {
                J._specMarked = true;
                const rr = this.specRanges(J.allRows);
                J.allRows.forEach(x => {
                    if (!MSG_CAT.test(String(catName(x) || '')) || /админ|жалоб/i.test(String(catName(x) || ''))) return;
                    const hit = this.nearOf(rr, new Date(x.time).getTime());
                    if (hit) (x._spec = hit.who), (x._near = hit.kind);
                });
            }
            // порядок: как на сайте логов — сначала новые, или как смотрит куратор — с начала дня
            const asc = Store.get('jrAsc', false);
            const base = (J.src === 'all' && J.allRows ? J.allRows : own.concat(d.events || [], d.spec || [])).slice().sort((x, y) => (asc ? 1 : -1) * (new Date(x.time) - new Date(y.time)));
            const ob = out.querySelector('[data-a="jord"]');
            if (ob) {
                ob.innerHTML = `${icon('down', 13)}${asc ? 'Сначала старые' : 'Сначала новые'}`;
                ob.classList.toggle('asc', asc);
            }
            const q = J.q.trim().toLowerCase();
            const cnt = {};
            base.forEach(r => (cnt[(r._k = r._k || kindOf(r))] = (cnt[r._k] || 0) + 1));
            const nViol = base.filter(viol).length;
            if (J.kind === 'viol' && !nViol) J.kind = 'all';
            const byKind = J.kind === 'all' ? base : J.kind === 'viol' ? base.filter(viol) : base.filter(r => r._k === J.kind);
            // взаимодействие с игроком: его ник в тексте записи (действие, наказание, ЛС, PM, репорт) или запись сделана, пока админ следил за ним
            const pl = (J.pl || '').trim().toLowerCase();
            const plRe = pl ? new RegExp(`(^|[^a-z0-9_])${pl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9_])`, 'i') : null;
            const withPl = r => (r._spec && r._spec.toLowerCase() === pl) || plRe.test(String(r.transaction_desc || ''));
            const byQ = q ? byKind.filter(r => `${r.transaction_desc || ''} ${catName(r)} ${r.player_name || ''}`.toLowerCase().includes(q)) : byKind;
            // с игроком — выделены и сверху, ниже — всё остальное, что админ делал
            const hits = pl ? byQ.filter(withPl) : [];
            const rows = pl ? hits.concat(byQ.filter(r => !hits.includes(r))) : byQ;
            out.querySelector('[data-l="chips"]').innerHTML = (nViol ? `<button class="vdl-chip vdl-chip-viol${J.kind === 'viol' ? ' on' : ''}" data-jk="${J.kind === 'viol' ? 'all' : 'viol'}">Предполагаемых нарушений<b>${nViol}</b></button>` : '') + KINDS.map(([k, n]) => {
                const c = k === 'all' ? base.length : cnt[k] || 0;
                return k !== 'all' && !c ? '' : `<button class="vdl-chip${J.kind === k ? ' on' : ''}" data-jk="${k}">${n}<b>${c}</b></button>`;
            }).join('');
            out.querySelectorAll('[data-jk]').forEach(b => (b.onclick = () => ((J.kind = b.dataset.jk), (J.n = 100), drawList())));
            out.querySelectorAll('[data-src]').forEach(b => b.classList.toggle('on', b.dataset.src === J.src));
            out.querySelector('[data-a="fltx"]').hidden = !J.q;
            out.querySelector('[data-l="jinfo"]').innerHTML =
                J.src === 'all' && !J.allRows
                    ? ''
                    : `${pl ? `С игроком ${U.esc(J.pl.trim())}: ${hits.length} ${plural(hits.length, 'запись', 'записи', 'записей')}${hits.some(r => r._near === 'spec') ? ` · в спеке за ним — ${hits.filter(r => r._near === 'spec').length}` : ''}${hits.some(r => r._near === 'tp') ? ` · рядом после ТП — ${hits.filter(r => r._near === 'tp').length}` : ''} — сверху, ниже остальные ${rows.length - hits.length} · ` : ''}${q || J.kind !== 'all' ? `Найдено ${rows.length} из ${base.length}` : `${base.length} ${plural(base.length, 'запись', 'записи', 'записей')}`}${J.src === 'all' && J.allCapped ? ' · записей очень много — показаны не все, возьми период короче' : ''}`;
            listBox.innerHTML = rows.length
                ? rows
                      .slice(0, J.n)
                      .map((r, i) => `${pl && i === hits.length && hits.length ? '<div class="vdl-jr-sep">Остальные записи админа</div>' : ''}<div class="vdl-row vdl-jr-row${viol(r) ? ' viol' : ''}${i < hits.length ? ' pl-hit' : ''}" data-k="${r._k}"><div class="main"><div class="ttl"><span class="vdl-tag">${U.esc(catName(r))}</span>${r._k === 'pun' ? punTermTag(r.transaction_desc, punType(String(r.transaction_desc || ''))) : ''}<span class="sub" style="margin:0">${fmtDate(r.time)}</span>${viol(r) ? `<span class="vdl-viol-tag" title="С 08:00 до 20:00 МСК — рабочее время администратора (п. 3.24)">${SLACK[slackOf(r)]} в рабочее время</span>` : ''}${r._spec ? (r._near === 'tp' ? `<span class="vdl-spec-tag tp" title="Написано в течение 10 минут после телепорта к этому игроку (или его к себе) — админ был рядом с ним">рядом с&nbsp;${U.esc(r._spec)} (после ТП)</span>` : `<span class="vdl-spec-tag" title="Написано, пока админ следил за этим игроком">в спеке за&nbsp;${U.esc(r._spec)}</span>`) : ''}</div><div class="sub vdl-desc">${mark(moneyText(r.transaction_desc), J.q.trim())}</div></div></div>`)
                      .join('') + (rows.length > J.n ? `<div class="btns" style="padding:8px"><button class="btn" data-a="jmore">${icon('download', 13)}Показать ещё ${Math.min(100, rows.length - J.n)} (осталось ${rows.length - J.n})</button></div>` : '')
                : `<div class="vdl-row"><div class="main sub">${J.src === 'all' && !J.allRows ? 'Загружаю все записи админа…' : 'Ничего не нашлось'}</div></div>`;
            const jm = listBox.querySelector('[data-a="jmore"]');
            if (jm) jm.onclick = () => ((J.n += 100), drawList());
            drawDlg();
        };
        // переписка с игроком: её и его сообщения в чатах за окна контакта (слежка за ним, рядом после ТП)
        const dlgBox = out.querySelector('[data-l="dlg"]');
        J.dlg = J.dlg || {};
        const drawDlg = () => {
            const pl = (J.pl || '').trim();
            const key = pl.toLowerCase();
            const wrap = out.querySelector('.vdl-jr-wrap');
            const src = J.src === 'all' && J.allRows ? J.allRows : own.concat(d.spec || []);
            const rr = pl ? this.specRanges(src).filter(z => z.who.toLowerCase() === key) : [];
            if (!rr.length) {
                dlgBox.hidden = true;
                wrap.classList.remove('two');
                return;
            }
            dlgBox.hidden = false;
            wrap.classList.add('two');
            const C = J.dlg[key];
            if (!C) {
                J.dlg[key] = { loading: true };
                dlgBox.innerHTML = `<div class="vdl-dlg-h">${icon('users', 14)}Переписка с ${U.esc(pl)}</div><div class="sub" style="padding:12px">Загружаю его сообщения за время контактов…</div>`;
                const chats = this.known().filter(c => MSG_CAT.test(c.name) && !/админ|жалоб|вопрос/i.test(c.name));
                const lo = Math.min(...rr.map(z => z.a)),
                    hi = Math.max(...rr.map(z => z.b)) + 60e3;
                const gen = this._gen;
                (async () => {
                    const his = [];
                    for (const c of chats) {
                        const r = await Api.all({ player_name__exact: pl, category_id__exact: c.id, time__gte: new Date(lo).toISOString(), time__lte: new Date(hi).toISOString() }, 6, null, null, () => gen === this._gen, 0, { strict: true }).catch(() => []);
                        if (gen !== this._gen) return;
                        if (!r.noAccess) r.forEach(x => his.push(Object.assign({}, x, { category_id: x.category_id == null ? c.id : x.category_id })));
                    }
                    J.dlg[key] = { his };
                    if (dlgBox.isConnected && (J.pl || '').trim().toLowerCase() === key) drawDlg();
                })();
                return;
            }
            if (C.loading) return;
            const T = x => new Date(x.time).getTime();
            const inR = (z, t) => t >= z.a && t <= z.b;
            // её сообщения — из журнала (чаты в окнах контакта), его — подгруженные; всё строго по времени
            const hers = src.filter(r => r._spec && r._spec.toLowerCase() === key && MSG_CAT.test(String(catName(r) || '')));
            const blocks = this.mergeRanges(rr)
                .map(z => {
                    const msgs = hers
                        .filter(r => inR(z, T(r)))
                        .map(r => ({ r, me: true }))
                        .concat(C.his.filter(r => inR(z, T(r))).map(r => ({ r, me: false })))
                        .sort((x, y) => T(x.r) - T(y.r));
                    return { z, msgs };
                })
                .filter(b => b.msgs.length);
            const hm = t => new Date(t + 3 * 3600e3).toISOString().slice(11, 16);
            const both = blocks.reduce((n, b) => n + (b.msgs.some(m => m.me) && b.msgs.some(m => !m.me) ? 1 : 0), 0);
            dlgBox.innerHTML =
                `<div class="vdl-dlg-h"><div class="vdl-dlg-t">${icon('users', 14)}<span>Переписка с <b>${U.esc(pl)}</b></span></div>${blocks.length ? `<div class="vdl-dlg-s">${blocks.length} ${plural(blocks.length, 'контакт', 'контакта', 'контактов')} · ${blocks.reduce((n, b) => n + b.msgs.length, 0)} сообщ.${both ? ` · писали оба — в ${both}` : ''}</div>` : ''}</div>` +
                (blocks.length
                    ? blocks
                          .map(
                              ({ z, msgs }) =>
                                  `<div class="vdl-dlg-sec">${z.kinds.has('spec') && z.kinds.has('tp') ? 'Слежка и рядом после ТП' : z.kinds.has('spec') ? 'Слежка' : 'Рядом после ТП'} · ${fmtDate(new Date(z.a).toISOString())} – ${hm(z.b)}</div>` +
                                  msgs
                                      .map(
                                          ({ r, me }) =>
                                              `<div class="vdl-msg ${me ? 'me' : 'he'}"><div class="vdl-msg-b">${U.esc(String(r.transaction_desc || ''))}</div><div class="vdl-msg-m">${me ? U.esc(nick) : U.esc(pl)} · ${hm(T(r))} · ${U.esc(catName(r))}</div></div>`
                                      )
                                      .join('')
                          )
                          .join('')
                    : `<div class="sub" style="padding:12px">За время контактов ни она, ни он в чатах не писали</div>`);
        };
        // все записи админа за тот же период (любые категории) — по первому выбору «Всё от админа»
        const loadAll = async () => {
            if (J.allRows || J.loading) return;
            J.loading = true;
            const gen = this._gen;
            try {
                const r = await Api.all({ player_name__exact: nick, ...d.range }, 500, (pg, n) => this.prog(`Все записи ${nick}: страница ${pg}, записей ${n}…`, gen), null, () => gen === this._gen);
                if (gen !== this._gen) return;
                J.allRows = r;
                J.allCapped = r.capped;
            } catch (e) {
                toast('Не загрузилось: ' + e.message, 'err');
                J.src = 'own';
            } finally {
                J.loading = false;
                this.prog('', gen);
            }
            if (listBox.isConnected) drawList();
        };
        out.querySelectorAll('[data-src]').forEach(
            b =>
                (b.onclick = () => {
                    J.src = b.dataset.src;
                    J.kind = 'all';
                    J.n = 100;
                    drawList();
                    if (J.src === 'all') loadAll();
                })
        );
        fInp.oninput = U.debounce(() => {
            J.q = fInp.value;
            J.n = 100;
            drawList();
        }, 150);
        const plInp = out.querySelector('[data-a="pl"]');
        plInp.value = J.pl || '';
        const plSync = () => (out.querySelector('[data-a="plx"]').hidden = !J.pl);
        plSync();
        plInp.oninput = U.debounce(() => {
            J.pl = plInp.value.replace(/\s+/g, '');
            J.n = 100;
            plSync();
            drawList();
        }, 200);
        out.querySelector('[data-a="plx"]').onclick = () => {
            plInp.value = J.pl = '';
            plSync();
            drawList();
            plInp.focus();
        };
        out.querySelector('[data-a="jord"]').onclick = () => {
            Store.set('jrAsc', !Store.get('jrAsc', false));
            J.n = 100;
            drawList();
        };
        out.querySelector('[data-a="fltx"]').onclick = () => {
            fInp.value = J.q = '';
            drawList();
            fInp.focus();
        };
        drawList();
        const tabs = out.querySelector('[data-g="atab"]');
        let cur = null;
        const show = t => {
            d.tab = t;
            tabScroll(out, tabs, cur, t, () => {
                tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === t));
                out.querySelectorAll('[data-at]').forEach(x => (x.hidden = x.dataset.at !== t));
            }, v => `[data-at="${v}"]`);
            cur = t;
        };
        tabs.querySelectorAll('button').forEach(bt => (bt.onclick = () => show(bt.dataset.v)));
        show(d.tab || 'cat');
        out.querySelectorAll('.vdl-nick').forEach(el => copyNick(el, el.dataset.nick));
        out.querySelectorAll('[data-an]').forEach(bt => (bt.onclick = () => Panel.open('nick', bt.dataset.an, { stack: true })));
        out.querySelectorAll('[data-more]').forEach(
            bt =>
                (bt.onclick = () => {
                    bt.parentElement.querySelectorAll('.sub[hidden]').forEach(x => (x.hidden = false));
                    bt.remove();
                })
        );
        const c2 = out.querySelector('[data-a="cfg2"]');
        if (c2) c2.onclick = () => this.settings();
        // догрузка категорий, упёршихся в предел страниц: продолжаем с того же места
        out.querySelectorAll('[data-a="amore"]').forEach(am => {
            if (!d.more || !d.more.length) return;
            am.onclick = async () => {
                // «Загрузить всё» идёт — второй клик останавливает
                if (this._aStop === false && am.dataset.all) {
                    this._aStop = true;
                    am.lastChild.textContent = 'Останавливаю…';
                    am.disabled = true;
                    return;
                }
                if (this.busy && this._busyGen === this._gen) return toast('Подожди, подсчёт ещё идёт', 'info');
                const all = !!am.dataset.all;
                this.busy = true;
                this._aStop = false;
                const gen = (this._busyGen = this._gen),
                    alive = () => gen === this._gen && !this._aStop;
                out.querySelectorAll('[data-a="amore"]').forEach(x => (x.disabled = x !== am || !all));
                am.lastChild.textContent = all ? 'Стоп' : 'Загружаю…';
                let left = d.more;
                try {
                    do {
                        const next = [];
                        for (const m of left) {
                            const r = await Api.all(m.params, 60, (p, n) => this.prog(`${m.cat.name}: ещё ${n} записей…`, gen), null, alive, m.next, { strict: true });
                            if (gen !== this._gen) return;
                            d.addRows(r, m.cat);
                            m.next = r.next;
                            if (r.capped) next.push(m);
                        }
                        left = next;
                    } while (all && left.length && !this._aStop);
                } catch (e) {
                    if (gen === this._gen) toast('Не загрузилось: ' + e.message, 'err');
                } finally {
                    this._aStop = null;
                    if (this._busyGen === gen) this.busy = false;
                }
                if (gen !== this._gen) return;
                this.prog('', gen);
                this.render(out, Object.assign({}, d, { capped: left.length > 0, more: left, tab: (this.last && this.last.tab) || d.tab }));
            };
        });
        out.querySelector('[data-a="copy"]').onclick = () => {
            const D = copyDoc().title(`Админ-действия — ${nick}`, a === b ? ru(a) : `${ru(a)} — ${ru(b)}`, d.ta || d.tb ? `${d.ta || '00:00'}–${d.tb || '23:59'}` : '', 'время МСК', `сервер ${Api.server()}`);
            D.sec('Итого');
            D.kv('Админ-действий', own.length).kv('Дней с действиями', `${active} из ${days.length}`);
            if (days.length > 1) D.kv('В среднем в день', String(+(own.length / days.length).toFixed(1)));
            if (targets.length) D.kv('Игроков', targets.length);
            const per = COUNT_TYPES.map(t => ({ name: t.name, n: own.filter(r => r._cnt === t.k).length })).filter(x => x.n).sort((x, y) => y.n - x.n);
            if (per.length) {
                D.sec('По видам');
                per.forEach(x => D.kv(x.name, x.n));
            }
            const evT = own.concat(d.events || []).filter(viol);
            if (evT.length) {
                const by = {};
                evT.forEach(r => (by[slackOf(r)] = (by[slackOf(r)] || 0) + 1));
                D.sec('Прогул в рабочее время, 08:00–20:00', evT.length);
                Object.keys(SLACK).filter(k => by[k]).forEach(k => D.kv(SLACK[k], by[k]));
            }
            if (days.length > 1) {
                D.sec('По дням');
                days.forEach(k => perDay.get(k) && D.kv(`${fmtDay(k)} ${wd(k)}`, perDay.get(k)));
                const zero = days.filter(k => !perDay.get(k)).length;
                if (zero) D.line(`Без действий: ${zero} ${plural(zero, 'день', 'дня', 'дней')}`);
            }
            if (targets.length) {
                D.sec('Игроки', targets.length);
                targets.slice(0, 15).forEach(g => D.item(g.k, [...g.kinds].map(([k, n]) => k + (n > 1 ? ' ×' + n : '')).join(', ')));
                D.more(targets.length - 15);
            }
            D.copy();
        };
    },

    // отмеченные вручную номера категорий (null — набор по умолчанию)
    selected() {
        const v = Store.get('adminSel', null);
        return Array.isArray(v) ? v.map(String) : null;
    },
    // категория по номеру: из набора по умолчанию или любая с сайта (чат — по названию)
    catOf(id, cats0) {
        id = String(id);
        const c = (cats0 || this.resolve()).find(x => String(x.id) === id);
        if (c) return c;
        const name = CATS[id] || 'Категория #' + id;
        return { k: (/чат|chat/i.test(name) ? 'xchat' : 'x') + id, name, id };
    },
    // что считать админ-действиями
    settings() {
        if (this.cfgScrim) this.cfgScrim.remove();
        const cats = this.resolve();
        const scrim = (this.cfgScrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:#7a5cff;width:34px;height:34px;border-radius:10px">${icon('spark', 16)}</span>
              <div><div class="m-title">Что считать админ-действиями</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="card">${cats
                  .map(
                      c => `<div class="vdl-mrow"><span class="vic" style="--c:${c.id ? '#2fbf71' : c.opt ? '#8b8f9a' : '#f5a524'};width:22px;height:22px;border-radius:7px">${icon(c.id ? 'check' : 'x', 12)}</span><span class="nm">${U.esc(c.name)}</span><input class="inp" data-k="${c.k}" inputmode="numeric" maxlength="4" placeholder="№" value="${U.esc(c.id)}" title="Номер категории на сайте логов" style="width:74px;height:30px;text-align:center"></div>`
                  )
                  .join('')}</div>
              <div class="sec"><h4>Все категории сайта</h4><div class="sub" style="padding:0 2px 6px">Отмеченные считаются админ-действиями.${this.selected() ? ' <button class="btn" data-a="def" style="height:24px;margin-left:6px">Как по умолчанию</button>' : ''}</div><div class="card vdl-catlist">${(() => {
                  const sel = this.selected();
                  const on = new Set(sel || cats.filter(c => c.id).map(c => String(c.id)));
                  return this.known()
                      .sort((a, b) => +a.id - +b.id)
                      .map(c => `<label class="vdl-mrow" style="cursor:pointer"><input type="checkbox" data-cat="${U.esc(c.id)}" ${on.has(String(c.id)) ? 'checked' : ''} style="width:18px;height:18px"><span class="vdl-tag" style="min-width:30px;text-align:center">${U.esc(c.id)}</span><span class="nm">${U.esc(c.name)}</span></label>`)
                      .join('');
              })()}</div></div>
              <div class="btns" style="margin-top:10px"><button class="btn" data-a="find">${icon('search', 14)}Найти номера</button><span style="flex:1"></span><button class="btn pri" data-a="save">Сохранить</button></div>
            </div></div></div>`)
        ));
        const close = () => {
            scrim.remove();
            if (this.cfgScrim === scrim) this.cfgScrim = null;
        };
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        scrim.querySelector('[data-a="find"]').onclick = async e => {
            const bt = e.currentTarget;
            bt.disabled = true;
            CatLearn._disc = null;
            const n = await CatLearn.discover().catch(() => 0);
            if (!scrim.isConnected) return;
            const left = this.resolve().filter(c => !c.id && !c.opt && this.ids()[c.k] !== '-').length;
            toast(left ? `Не нашлось: ${left} — впиши номера вручную` : 'Номера найдены', left ? 'info' : 'ok');
            if (n || !left) this.settings();
            else bt.disabled = false;
        };
        let catDirty = false;
        scrim.querySelectorAll('[data-cat]').forEach(x => (x.onchange = () => (catDirty = true)));
        const def = scrim.querySelector('[data-a="def"]');
        if (def)
            def.onclick = () => {
                Store.set('adminSel', null);
                toast('Набор категорий — по умолчанию');
                this.settings();
            };
        scrim.querySelector('[data-a="save"]').onclick = () => {
            if (catDirty) {
                const list = [...scrim.querySelectorAll('[data-cat]:checked')].map(x => x.dataset.cat);
                if (!list.length) return toast('Отметь хотя бы одну категорию', 'err');
                Store.set('adminSel', list);
            }
            const man = {};
            const old = this.ids();
            const auto = new Map(cats.filter(c => c.auto).map(c => [c.k, c.id]));
            let bad = false;
            scrim.querySelectorAll('[data-k]').forEach(inp => {
                const v = inp.value.trim();
                if (v && !/^\d{1,4}$/.test(v)) bad = true;
                // найденный сам — не закрепляем, чтобы сайт мог его уточнить; стёртый — больше не подставляем
                else if (v && auto.get(inp.dataset.k) !== v) man[inp.dataset.k] = v;
                else if (!v && auto.has(inp.dataset.k)) man[inp.dataset.k] = '-';
                else if (!v && old[inp.dataset.k] === '-') man[inp.dataset.k] = '-';
            });
            if (bad) return toast('Номер категории — число, например 70', 'err');
            const used = [...scrim.querySelectorAll('[data-k]')].map(i => i.value.trim()).filter(Boolean);
            if (new Set(used).size !== used.length) return toast('Один номер вписан в две категории — у каждой свой номер', 'err');
            Store.set('adminIds', man);
            toast('Сохранено');
            close();
        };
    }
};

// ---------- Боты: реклама в чатах, много аккаунтов с одного IP, низкий уровень ----------
// ищем только эти телеграмы (свои можно дописать в «Что ловить»)
const BOT_PHRASES = ['OnlinePrime', '@OnlinePrime', 'br_lavka', '@br_lavka', 'avan_br', '@avan_br'];
// латиница и цифры, похожие на русские буквы, — к русским; без пробелов и знаков
const BOT_LOOK = { a: 'а', b: 'в', c: 'с', e: 'е', g: 'г', h: 'н', k: 'к', m: 'м', n: 'п', o: 'о', p: 'р', r: 'г', t: 'т', u: 'и', x: 'х', y: 'у', 0: 'о', 3: 'з', 6: 'б', ё: 'е' };
function botNorm(s, keepLatin) {
    const t = String(s || '').toLowerCase();
    let out = '';
    for (const ch of t) {
        if (/[а-яё]/.test(ch)) out += BOT_LOOK[ch] || ch;
        else if (/[a-z0-9]/.test(ch)) out += keepLatin ? ch : BOT_LOOK[ch] || ch;
    }
    return out;
}
// рекламируемый телеграм: @ник или ссылка t.me/ник (почта вида a@b.ru — не ник)
function tgHandles(text, atOnly) {
    const t = String(text || '');
    const out = new Set();
    for (const m of t.matchAll(/(?:^|[^\w@.])@([a-z][a-z0-9_]{3,31})(?![\w@]|\.[a-z0-9])/gi)) {
        // «@Ivan_Petrov» — упоминание игрока в игре, «@admin» — служебное, это не телеграм
        if (/^[A-Z][A-Za-z0-9]*_[A-Z][A-Za-z0-9]*$/.test(m[1]) || /^(admin|admins|help|here|everyone|all|support)$/i.test(m[1])) continue;
        out.add('@' + m[1].toLowerCase());
    }
    if (!atOnly) for (const m of t.matchAll(/(?<![\w.])t\.me\/(?:s\/|joinchat\/|\+)?([a-z0-9_-]{4,40})/gi)) out.add('@' + m[1].toLowerCase());
    return [...out];
}
const Bots = {
    DEF: { phrases: BOT_PHRASES.join('\n'), level: 2, minAcc: 3, fuzzy: false, levels: true, marks: true, chats: null, hideBanned: true },
    cfg() {
        const saved = Store.get('botCfg', {});
        // 1.2.25: старый список слов («телеграм», «шок»…) заменён двумя телеграмами — один раз
        if (Store.get('botCfgV', 0) < 2) {
            if (saved.phrases != null) {
                saved.phrases = this.DEF.phrases;
                Store.set('botCfg', saved);
            }
            Store.set('botCfgV', 2);
        }
        // 1.2.129: боты сейчас пишут @br_banda — старые телеграмы (@gad_om, @Arcanum_br) убираем, @br_banda добавляем
        if (Store.get('botCfgV', 0) < 4) {
            if (saved.phrases != null) {
                const old = ['@gad_om', '@arcanum_br'];
                const list = String(saved.phrases).split(/\n|,/).map(x => x.trim()).filter(x => x && !old.includes(x.toLowerCase()));
                BOT_PHRASES.forEach(p => list.some(x => x.toLowerCase() === p.toLowerCase()) || list.unshift(p));
                saved.phrases = list.join('\n');
                Store.set('botCfg', saved);
            }
            Store.set('botCfgV', 4);
        }
        // 1.2.146: br_banda и RoyalRussia_Online больше не рекламируют — убираем; OnlinePrime, br_lavka, avan_br — добавляем
        if (Store.get('botCfgV', 0) < 5) {
            if (saved.phrases != null) {
                const old = ['br_banda', '@br_banda', 'royalrussia_online', '@royalrussia_online'];
                const list = String(saved.phrases).split(/\n|,/).map(x => x.trim()).filter(x => x && !old.includes(x.toLowerCase()));
                const seen = new Set();
                saved.phrases = [...BOT_PHRASES, ...list].filter(x => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).join('\n');
                Store.set('botCfg', saved);
            }
            Store.set('botCfgV', 5);
        }
        return Object.assign({}, this.DEF, saved);
    },
    // все известные категории чатов
    allChats() {
        return AdminView.known().filter(x => catSure(x.id) && (/чат|chat/i.test(x.name) || this.isAd(x.name)) && !/админ|admin/i.test(x.name));
    },
    // «Реклама»: P-Security мутит бота до чата — «Получил мут за слив чата. Текст: …» пишется туда
    isAd(name) {
        return /реклам/i.test(name);
    },
    // по умолчанию боты пишут в игровые чаты: RP и NonRP
    isGameChat(name) {
        return /(^|[^a-zа-яё])(non\s*-?\s*)?(rp|рп)(?![a-zа-яё])|nonrp|нонрп/i.test(name);
    },
    // где искать: выбранные вручную или игровые чаты; пусто — категории ещё неизвестны, ищем везде
    chats(c = this.cfg()) {
        const all = this.allChats();
        // «Реклама» включена по умолчанию: в выбранный вручную список добавляем один раз, дальше её можно снять
        if (Array.isArray(c.chats) && !c.adAdded) {
            const ad = all.filter(x => this.isAd(x.name)).map(x => String(x.id));
            if (ad.length) {
                const saved = Store.get('botCfg', {});
                saved.chats = [...new Set([...(saved.chats || c.chats), ...ad])];
                saved.adAdded = true;
                Store.set('botCfg', saved);
                c.chats = saved.chats;
                c.adAdded = true;
            }
        }
        if (Array.isArray(c.chats)) {
            const got = all.filter(x => c.chats.includes(String(x.id)));
            // названия выбранных чатов пока не подтверждены — ищем по их номерам
            if (got.length || !c.chats.length) return got;
            const fb = c.chats.map(id => ({ id: String(id), name: CATS[id] || 'чат #' + id }));
            fb.fallback = true;
            return fb;
        }
        const game = all.filter(x => this.isGameChat(x.name) || this.isAd(x.name));
        return game.some(x => !this.isAd(x.name)) ? game : all;
    },
    phrases(c = this.cfg()) {
        return String(c.phrases || '')
            .split(/\n|,/)
            .map(x => x.trim())
            .filter(x => x.length >= 2 && botNorm(x, true).length >= 2);
    },
    // какие фразы есть в тексте: точное совпадение и «похожее» (тeлеграм латиницей, т е л е г р а м)
    // фразы разбираем один раз на список, а не на каждое сообщение
    prep(list) {
        if (this._prepFor === list) return this._prep;
        const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const wb = '[^а-яёa-z0-9]';
        this._prepFor = list;
        return (this._prep = list.map(p => {
            // «@ник» телеграма — только как есть, с @ (не ссылкой и не похожими буквами)
            if (/^@[a-z0-9_]{3,}$/i.test(p)) return { p, at: new RegExp(`(^|[^\\w@])${esc(p)}(?![\\w])`, 'i') };
            const pl = p.toLowerCase(),
                bn = botNorm(p),
                bl = botNorm(p, true);
            return bn.length <= 4
                ? { p, short: true, word: new RegExp(`(^|${wb})${esc(pl)}($|${wb})`, 'i'), norm: new RegExp(`(^|${wb})${esc(bn)}($|${wb})`) }
                : { p, pl, bn, bl: /[a-z]/.test(pl) ? bl : '' };
        }));
    },
    match(text, list) {
        const low = String(text || '').toLowerCase();
        const norm = botNorm(text);
        const latin = botNorm(text, true);
        let words = null;
        const hit = [];
        this.prep(list || this._list || (this._list = this.phrases())).forEach(x => {
            if (x.at) {
                if (x.at.test(text)) hit.push(x.p);
                return;
            }
            // короткие фразы («шок», «тгк») — только целым словом, иначе «шоколад» тоже реклама; и по словам с латиницей-двойниками
            if (x.short) {
                if (x.word.test(low) || x.norm.test(words || (words = low.split(/\s+/).map(w => botNorm(w)).join(' ')))) hit.push(x.p);
                return;
            }
            if (low.includes(x.pl) || (x.bn && norm.includes(x.bn)) || (x.bl && latin.includes(x.bl))) hit.push(x.p);
        });
        return hit;
    },
    reset() {
        this._list = null;
    }
};

// сравнение двух игроков / админов: по нику, ID, IP или устройству
const CompareView = {
    MODES: [['nick', 'Ник'], ['id', 'ID'], ['ip', 'IP'], ['dev', 'Устройство']],
    STEP: 10,
    open() {
        if (!HAS.cmp) return;
        if (this.scrim) return Layer.show(this.scrim);
        Layer.closeModals();
        this._gen = (this._gen || 0) + 1;
        const last = Store.get('cmpLast', {});
        const side = (k, t) => `<div class="vdl-cmp-side"><div class="sub" style="margin-bottom:6px;font-weight:700">${t}</div>
            <div class="seg" data-g="m${k}">${this.MODES.map(([v, n]) => `<button data-v="${v}" class="${(last['m' + k] || 'nick') === v ? 'on' : ''}">${n}</button>`).join('')}</div>
            <input class="inp" data-a="q${k}" placeholder="Ник, ID, IP или APPMDID" value="${U.esc(last['q' + k] || '')}" style="width:100%;margin-top:6px"></div>`;
        const scrim = (this.scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal vdl">
            <div class="m-head"><span class="vic" style="--c:#2fbf71;width:34px;height:34px;border-radius:10px">${icon('users', 16)}</span>
              <div><div class="m-title">Сравнение</div><div class="m-sub">Два игрока или админа · общие IP и устройства · расстояние между IP · передачи</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="vdl-cmp-form">${side('a', 'Первый')}${side('b', 'Второй')}</div>
              <div class="vdl-form" style="margin-top:10px">
                <div class="seg" data-g="days">${[7, 30, 90, 180].map(d => `<button data-v="${d}" class="${(last.days || 30) === d ? 'on' : ''}">${d} дн.</button>`).join('')}</div>
                <span style="flex:1"></span><button class="btn pri" data-a="go">${icon('search', 14)}Сравнить</button>
              </div>
              <div class="vdl-prog"></div>
              <div class="vdl-out"></div>
            </div></div></div>`)
        ));
        const close = () => Layer.hide(scrim);
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        scrim.querySelectorAll('.seg').forEach(g =>
            g.querySelectorAll('button').forEach(b => (b.onclick = () => g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b))))
        );
        const go = e => {
            if (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.run && this.busy) {
                this._gen = (this._gen || 0) + 1;
                this.busy = false;
                runBtn(scrim, false, 'Сравнить');
                progPaint(scrim.querySelector('.vdl-prog'), '');
                return toast('Сравнение прервано', 'info');
            }
            const val = g => (scrim.querySelector(`[data-g="${g}"] .on`) || {}).dataset;
            const st = { ma: val('ma').v, mb: val('mb').v, qa: scrim.querySelector('[data-a="qa"]').value.trim(), qb: scrim.querySelector('[data-a="qb"]').value.trim(), days: +val('days').v };
            if (!st.qa || !st.qb) return toast('Впиши обоих', 'err');
            Store.set('cmpLast', st);
            this.run(st);
        };
        scrim.querySelector('[data-a="go"]').onclick = go;
        scrim.querySelectorAll('.inp').forEach(i => i.addEventListener('keydown', e => e.key === 'Enter' && go()));
        // тип определяется сам по тому, что вписали (переключатель можно поправить руками)
        ['a', 'b'].forEach(k => {
            const inp = scrim.querySelector(`[data-a="q${k}"]`);
            inp.addEventListener('input', () => {
                const m = this.guess(inp.value);
                if (m) scrim.querySelectorAll(`[data-g="m${k}"] button`).forEach(x => x.classList.toggle('on', x.dataset.v === m));
            });
        });
    },
    // что вписано: IP, ID (число), устройство (APPMDID или длинный код), иначе ник
    guess(v) {
        v = String(v || '').trim();
        if (!v) return '';
        if (IP_RE.test(v)) return 'ip';
        if (/^\d{1,9}$/.test(v)) return 'id';
        if (DEV_RE.test(v) || (/^[A-Za-z0-9+/=_-]{12,}$/.test(v) && !/^[A-Za-z]+_[A-Za-z0-9]+$/.test(v) && /\d/.test(v))) return 'dev';
        return 'nick';
    },
    prog(t, gen) {
        if (this.scrim && gen === this._gen) progPaint(this.scrim.querySelector('.vdl-prog'), t);
    },
    // админ ли: записи в «Админ действиях» за сегодня (МСК). Раньше — не годится: права могли снять
    async adminToday(nicks, gen) {
        // нет доступа к админ-категориям — оба считаются игроками
        if (AdmGate.none()) return null;
        const act = AdminView.resolve().find(x => x.k === 'act' && x.id);
        // нет категории «Админ действия» на сайте — неизвестно, а не «не админ»
        if (!act) return null;
        const since = new Date(AdminView.dayStart(AdminView.mskDay(Date.now()))).toISOString();
        for (const n of nicks.slice(0, 3)) {
            if (gen !== this._gen) return null;
            let r;
            try {
                r = await Api.page({ category_id__exact: act.id, player_name__exact: n, time__gte: since }, 0);
            } catch (e) {
                if (e.noAccess) return null;
                throw e;
            }
            const own = r.filter(x => sameNick(x.player_name, n));
            if (own.length) return { nick: n, n: own.length, last: Math.max(...own.map(x => new Date(x.time).getTime() || 0)) };
        }
        return false;
    },
    // все входы/выходы стороны за период
    async side(mode, q, range, gen, label) {
        const alive = () => gen === this._gen;
        const on = (p, n) => this.prog(`${label}: страница ${p}, записей ${n}…`, gen);
        let rows;
        if (mode === 'ip') {
            if (!IP_RE.test(q)) throw new Error(`${label}: «${q}» — это не IP-адрес`);
            rows = (await Api.all({ category_id__exact: 38, player_ip__exact: q, ...range }, 10, on, null, alive)).filter(r => !r.player_ip || r.player_ip === q);
        } else if (mode === 'dev') {
            const dev = (String(q).match(DEV_RE) || [, q])[1].trim();
            rows = (await Api.all({ category_id__exact: 38, transaction_desc__ilike: `%${dev}%`, ...range }, 10, on, null, alive)).filter(r => devOf(r) === dev);
        } else if (mode === 'id') {
            if (!/^\d+$/.test(q)) throw new Error(`${label}: ID — это число`);
            rows = await Api.all({ category_id__exact: 38, player_id__exact: q, ...range }, 10, on, null, alive);
        } else rows = await Api.all({ category_id__exact: 38, player_name__exact: q, ...range }, 10, on, null, alive);
        const con = conn(rows);
        return {
            q,
            mode,
            rows,
            nicks: group(rows, r => r.player_name),
            ids: [...new Set(rows.map(r => r.player_id).filter(x => x != null && x !== '').map(String))],
            ips: group(con, r => r.player_ip),
            devs: group(con, devOf),
            ses: sessionsOf(rows)
        };
    },
    // переписка двоих: прямые сообщения друг другу (ЛС, ник в тексте) и, если один из них админ, их сообщения за время
    // его слежки за вторым или рядом после телепорта
    async dialog(a, b, range, gen, alive) {
        const items = [];
        const seen = new Set();
        const push = (r, side, why) => {
            const k = `${r.time}|${r.player_name}|${r.transaction_desc}`;
            if (seen.has(k)) return;
            seen.add(k);
            items.push({ r, side, why });
        };
        const isMsg = r => MSG_CAT.test(String(catName(r) || '')) && !/админ-?\s*(?:чат|действ)/i.test(String(catName(r) || ''));
        for (const [from, to, side] of [
            [a, b, 'A'],
            [b, a, 'B']
        ]) {
            if (!alive()) return null;
            this.prog(`Переписка: сообщения ${from} с упоминанием ${to}…`, gen);
            const r = await Api.all({ player_name__exact: from, transaction_desc__ilike: `%${to}%`, ...range }, 4, null, null, alive).catch(() => []);
            r.filter(x => isMsg(x) && nickIn(x.transaction_desc, to)).forEach(x => push(x, side, 'direct'));
        }
        // окна контакта: админ-действия одного со вторым (слежка, телепорт)
        const act = (AdminView.known().find(c => /админ.{0,3}действ/i.test(c.name)) || { id: '41' }).id;
        const ranges = [];
        if (!AdmGate.none()) for (const [adm, pl, side] of [
            [a, b, 'A'],
            [b, a, 'B']
        ]) {
            if (!alive()) return null;
            this.prog(`Переписка: слежка и телепорты ${adm} → ${pl}…`, gen);
            const r = await Api.all({ player_name__exact: adm, category_id__exact: act, transaction_desc__ilike: `%${pl}%`, ...range }, 4, null, null, alive).catch(() => []);
            AdminView.specRanges(r)
                .filter(z => sameNick(z.who, pl))
                .forEach(z => ranges.push(Object.assign({}, z, { adm: side })));
        }
        if (ranges.length) {
            const chats = AdminView.known().filter(c => MSG_CAT.test(c.name) && !/админ|жалоб|вопрос/i.test(c.name));
            const lo = Math.min(...ranges.map(z => z.a)),
                hi = Math.max(...ranges.map(z => z.b)) + 60e3;
            const span = { time__gte: new Date(lo).toISOString(), time__lte: new Date(hi).toISOString() };
            for (const [n, side] of [
                [a, 'A'],
                [b, 'B']
            ])
                for (const c of chats) {
                    if (!alive()) return null;
                    this.prog(`Переписка: ${n} в «${c.name}» за время контактов…`, gen);
                    const r = await Api.all({ player_name__exact: n, category_id__exact: c.id, ...span }, 4, null, null, alive, 0, { strict: true }).catch(() => []);
                    if (r.noAccess) continue;
                    r.forEach(x => {
                        const t = new Date(x.time).getTime();
                        const z = AdminView.nearOf(ranges, t);
                        if (z) push(x.category_id == null ? Object.assign({}, x, { category_id: c.id }) : x, side, z.kind);
                    });
                }
        }
        if (!items.length) return null;
        items.sort((x, y) => new Date(x.r.time) - new Date(y.r.time));
        return { a, b, items, ranges };
    },
    dlgCard(d) {
        const hm = t => fmtDate(t);
        const why = { direct: 'лично', spec: 'в спеке', tp: 'рядом после ТП' };
        const both = d.items.some(x => x.side === 'A') && d.items.some(x => x.side === 'B');
        const el = U.h(`<div class="vdl-dlg vdl-dlg-cmp"><div class="vdl-dlg-h"><div class="vdl-dlg-t">${icon('users', 14)}<span>Переписка <b>${U.esc(d.a)}</b> и <b>${U.esc(d.b)}</b></span></div><div class="vdl-dlg-s">${d.items.length} ${plural(d.items.length, 'сообщение', 'сообщения', 'сообщений')}${both ? ' · писали оба' : ''}${d.ranges.length ? ` · контактов ${AdminView.mergeRanges(d.ranges).length}` : ''}</div></div>
          ${d.items
              .map(
                  ({ r, side, why: w }) =>
                      `<div class="vdl-msg ${side === 'B' ? 'me' : 'he'}"><div class="vdl-msg-b">${U.esc(String(r.transaction_desc || ''))}</div><div class="vdl-msg-m">${U.esc(r.player_name || (side === 'A' ? d.a : d.b))} · ${hm(r.time)} · ${U.esc(catName(r))} · <b>${why[w]}</b></div></div>`
              )
              .join('')}</div>`);
        return el;
    },
    async run(st) {
        if (this.busy && this._busyGen === this._gen) return toast('Подожди, сравнение ещё идёт', 'info');
        this.busy = true;
        const gen = (this._busyGen = this._gen);
        runBtn(this.scrim, true, 'Сравнить');
        const alive = () => gen === this._gen;
        const out = this.scrim.querySelector('.vdl-out');
        out.innerHTML = '';
        try {
            const range = Period.range(st.days);
            const A = await this.side(st.ma, st.qa, range, gen, 'Первый');
            if (!alive()) return;
            const B = await this.side(st.mb, st.qb, range, gen, 'Второй');
            if (!alive()) return;
            if (!A.rows.length && !B.rows.length) throw new Error('у обоих нет входов за период — возьми период длиннее');
            // местоположение IP (до 12 самых частых с каждой стороны)
            const ipsA = A.ips.slice(0, 12),
                ipsB = B.ips.slice(0, 12);
            this.prog('Определяю, где находятся IP…', gen);
            const geo = new Map();
            await Promise.all([...new Set([...ipsA, ...ipsB].map(g => g.k))].map(ip => Geo.get(ip).then(x => geo.set(ip, x))));
            if (!alive()) return;
            const nA = A.nicks.slice(0, 2).map(g => g.k),
                nB = B.nicks.slice(0, 2).map(g => g.k);
            // трейды между ними: номера трейдов, которые есть в записях обоих
            const tradeIds = async (nicks, label) => {
                const ids = new Set();
                for (const n of nicks) {
                    if (!alive()) return ids;
                    this.prog(`Трейды ${label} (${n})…`, gen);
                    const r = await Api.all({ player_name__exact: n, transaction_desc__ilike: '%TradeID%', ...range }, 30, null, null, alive);
                    r.forEach(x => {
                        const m = String(x.transaction_desc || '').match(/TradeID:\s*(\d+)/);
                        if (m) ids.add(m[1]);
                    });
                }
                return ids;
            };
            const tA = await tradeIds(nA, 'первого');
            const tB = await tradeIds(nB, 'второго');
            if (!alive()) return;
            // новые сверху (номер трейда растёт со временем); строки грузим порциями
            const common = [...tA].filter(id => tB.has(id)).sort((a, b) => +b - +a);
            const trades = [];
            for (const [i, id] of common.slice(0, this.STEP).entries()) {
                if (!alive()) return;
                this.prog(`Трейд ${i + 1} из ${Math.min(this.STEP, common.length)}…`, gen);
                trades.push({ id, rows: await Panel.tradeRows(id) });
            }
            // передачи денег мимо трейда: записи одного, где он отдаёт другому
            const tx = [];
            for (const [from, to] of [...nA.flatMap(a => nB.map(b => [a, b])), ...nB.flatMap(b => nA.map(a => [b, a]))].slice(0, 8)) {
                if (!alive()) return;
                if (sameNick(from, to)) continue;
                this.prog(`Передачи ${from} → ${to}…`, gen);
                const r = await Api.all({ player_name__exact: from, transaction_desc__ilike: `%${to}%`, ...range }, 3, null, null, alive);
                r.filter(x => nickIn(x.transaction_desc, to) && !/TradeID/i.test(x.transaction_desc) && GIVE_RE.test(String(x.transaction_desc || ''))).forEach(x => tx.push(Object.assign({}, x, { _from: from, _to: to })));
            }
            for (const [s0, t] of [[A, 'первый'], [B, 'второй']]) {
                if (!alive()) return;
                this.prog(`Админ ли ${t}: админ-действия за сегодня…`, gen);
                // дополнение: сбой проверки «админ ли» не срывает сравнение
                s0.adm = await this.adminToday(s0.nicks.map(g => g.k).concat(st['m' + (s0 === A ? 'a' : 'b')] === 'nick' ? [s0.q] : []).filter((x, i, a) => a.findIndex(y => sameNick(x, y)) === i), gen).catch(() => null);
            }
            if (!alive()) return;
            // ники для переписки: по входам, а если входов нет — тот, что вписали в поле
            const dA = nA[0] || (st.ma === 'nick' ? st.qa : ''),
                dB = nB[0] || (st.mb === 'nick' ? st.qb : '');
            // переписка — дополнение: её сбой не должен срывать уже готовое сравнение
            const dlg = dA && dB && !sameNick(dA, dB) ? await this.dialog(dA, dB, range, gen, alive).catch(() => null) : null;
            if (!alive()) return;
            this.prog('', gen);
            this.render(out, { st, A, B, ipsA, ipsB, geo, tx, trades, common, gen });
            if (dlg) out.appendChild(this.dlgCard(dlg));
            Notify.done(this.scrim, 'Сравнение готово', 'Результат сравнения игроков загружен');
        } catch (e) {
            if (!alive()) return;
            this.prog('', gen);
            out.innerHTML = `<div class="card" style="padding:14px">${icon('x', 14)} Не получилось: ${U.esc(e.message)}</div>`;
        } finally {
            if (this._busyGen === gen) {
                this.busy = false;
                runBtn(this.scrim, false, 'Сравнить');
            }
        }
    },
    render(out, d) {
        const { A, B, geo } = d;
        const keys = l => new Set(l.map(g => String(g.k).toLowerCase()));
        const inter = (a, b) => [...keys(a)].filter(k => keys(b).has(k));
        const comIp = inter(A.ips, B.ips),
            comDev = inter(A.devs, B.devs),
            comNick = inter(A.nicks, B.nicks),
            comId = A.ids.filter(x => B.ids.includes(x));
        // пары IP «первый — второй» с расстоянием
        const pairs = [];
        d.ipsA.forEach(a => d.ipsB.forEach(b => pairs.push({ a: a.k, b: b.k, km: a.k === b.k ? 0 : Geo.km(geo.get(a.k), geo.get(b.k)) })));
        const withKm = pairs.filter(p => p.km != null).sort((x, y) => x.km - y.km);
        const nearest = withKm[0];
        // основные IP (чаще всего) и расстояние между ними
        const mainKm = A.ips[0] && B.ips[0] ? (A.ips[0].k === B.ips[0].k ? 0 : Geo.km(geo.get(A.ips[0].k), geo.get(B.ips[0].k))) : null;
        // разброс внутри стороны: самое большое расстояние между своими IP
        const spread = list => {
            let best = null;
            list.forEach((x, i) => list.slice(i + 1).forEach(y => {
                const km = Geo.km(geo.get(x.k), geo.get(y.k));
                if (km != null && (!best || km > best.km)) best = { a: x.k, b: y.k, km };
            }));
            return best;
        };
        const spA = spread(d.ipsA),
            spB = spread(d.ipsB);
        // вывод
        let verdict, vc;
        if (comNick.length || comId.length) (verdict = 'Это один и тот же аккаунт (общий ник или ID)'), (vc = '#8b8f9a');
        else if (comDev.length) (verdict = 'Скорее всего один человек: общее устройство'), (vc = '#e5484d');
        else if (comIp.length) (verdict = `Возможно, связаны: ${comIp.length} ${plural(comIp.length, 'общий IP', 'общих IP', 'общих IP')}`), (vc = '#f5a524');
        else if (nearest && nearest.km < 30) (verdict = 'Общих IP нет, но заходили из одного города'), (vc = '#3aa0ff');
        else (verdict = 'Явных совпадений нет'), (vc = '#2fbf71');
        const who = s => `${s.nicks.slice(0, 3).map(g => g.k).join(', ') || s.q}${s.nicks.length > 3 ? ' и ещё ' + (s.nicks.length - 3) : ''}`;
        const place = ip => {
            const g = geo.get(ip);
            return g ? `${U.esc(g.flag)} ${U.esc([g.city, g.country].filter(Boolean).join(', '))}${g.host ? ' <span class="vdl-tag" style="--c:#e5484d">VPN?</span>' : g.mobile ? ' <span class="vdl-tag" style="--c:#3aa0ff">моб.</span>' : ''}` : '';
        };
        const flagOf = ip => (geo.get(ip) && geo.get(ip).flag ? U.esc(geo.get(ip).flag) + ' ' : '');
        const kmTag = (km, a, b) => (km == null ? '<span class="muted">нет координат</span>' : `<span class="vdl-tag" style="--c:${km < 30 ? '#2fbf71' : km < 500 ? '#3aa0ff' : '#f5a524'}">${U.esc(Geo.kmText(km, geo.get(a), geo.get(b)))}</span>`);
        const admTxt = s => (s.adm ? `админ (${s.adm.nick}: сегодня ${s.adm.n} в «Админ действиях»)` : s.adm === false ? 'не админ' : 'не проверено');
        const admTag = s =>
            s.adm
                ? `<span class="vdl-tag" style="--c:#7a5cff" title="Записи в «Админ действиях» за сегодня (МСК), последняя ${U.esc(fmtDate(s.adm.last))}">админ · сегодня ${s.adm.n}${s.adm.nick && s.nicks.length > 1 ? ' (' + U.esc(s.adm.nick) + ')' : ''}</span>`
                : '';
        const card = (s, t) => `<div class="card" style="padding:12px 14px"><div class="sub" style="font-weight:700">${t} ${admTag(s)}</div><div class="ttl" style="margin:4px 0">${U.esc(who(s))}</div>
            <div class="sub">ID: ${U.esc(s.ids.join(', ') || '—')} · IP: ${s.ips.length} · устройств: ${s.devs.length} · сессий: ${s.ses.length}</div>
            <div class="sub">${s.ips[0] ? `основной IP ${U.esc(s.ips[0].k)}${place(s.ips[0].k) ? ' — ' + place(s.ips[0].k) : ''}` : 'входов за период нет'}</div></div>`;
        const tx = d.tx.sort((x, y) => new Date(y.time) - new Date(x.time));
        const money = tx.reduce((a, x) => a + rowMoney(x), 0);
        // трейды: кто что отдал, сумма деньгами, пометки «крупный» и «в одну сторону»
        const BIG = +Store.get('bigTrade', 1000000) || 1000000;
        const mkTrades = () => (d.trades || [])
            .filter(t => t.rows.length)
            .map(t => {
                const txt = t.rows.map(r => String(r.transaction_desc || '')).join('\n');
                const givers = new Set(t.rows.filter(r => GIVE_RE.test(String(r.transaction_desc || ''))).map(r => String(r.player_name || '')).filter(Boolean));
                const people = new Set(t.rows.map(r => String(r.player_name || '')).filter(Boolean));
                const sum = t.rows.reduce((a, r) => a + rowMoney(r), 0);
                return {
                    id: t.id,
                    rows: t.rows,
                    last: Math.max(...t.rows.map(r => new Date(r.time).getTime() || 0)),
                    ok: /успешно\s+закончен/i.test(txt),
                    cancel: /не\s+завершился|отмен/i.test(txt),
                    sum,
                    big: sum >= BIG,
                    oneWay: givers.size === 1 && people.size > 1 ? [...givers][0] : ''
                };
            })
            .sort((a, b) => b.last - a.last);
        let trades = mkTrades();
        let tradeSum = trades.filter(t => !t.cancel).reduce((a, t) => a + t.sum, 0);
        this.report = { d, verdict, comIp, comDev, mainKm, nearest, tx, money, trades, tradeSum };
        const tradeRow = t => `<div class="vdl-row${t.big ? ' tr-big' : ''}"><div class="main"><div class="ttl">Трейд #${U.esc(t.id)}${t.ok ? '<span class="vdl-tag" style="--c:#2fbf71">состоялся</span>' : t.cancel ? '<span class="vdl-tag" style="--c:#8b8f9a">отменён</span>' : ''}${t.ok || t.cancel ? tradeDur(t.rows) : ''}${t.big ? `<span class="vdl-tag big" style="--c:#e5484d">крупный: ${fmtNum(t.sum)}</span>` : t.sum ? `<span class="vdl-tag">${fmtNum(t.sum)}</span>` : ''}${t.oneWay ? `<span class="vdl-tag" style="--c:#f5a524" title="Отдавал только один, второй ничего не положил">отдал только ${U.esc(t.oneWay)}</span>` : ''}<span class="vdl-tag">${fmtDate(t.last)}</span></div>${t.rows
            .slice(0, 10)
            .map(r => `<div class="vdl-tline${GIVE_RE.test(String(r.transaction_desc || '')) ? ' give' : ''}"><b>${U.esc(r.player_name || '—')}</b> ${U.esc(tradeText(r))}</div>`)
            .join('')}${t.rows.length > 10 ? `<div class="sub">… ещё ${t.rows.length - 10}</div>` : ''}</div><div class="vdl-btns"><button class="btn" data-tid="${U.esc(t.id)}">${icon('eye', 13)}Открыть</button></div></div>`;
        out.innerHTML = `
          <div class="card" style="padding:12px 14px;margin-bottom:12px;border-color:${vc}66;background:${vc}14;box-shadow:inset 3px 0 0 ${vc}"><b style="color:${vc};font-size:14px">${U.esc(verdict)}</b></div>
          <div class="vdl-cmp-form" style="margin-bottom:12px">${card(A, 'Первый')}${card(B, 'Второй')}</div>
          <div class="vdl-sum">
            <div class="k"><small>Общих IP</small><b>${comIp.length}</b></div>
            <div class="k"><small>Общих устройств</small><b>${comDev.length}</b></div>
            ${mainKm === 0 ? '<div class="k"><small>Основной IP</small><b style="font-size:15px">общий</b></div>' : `<div class="k"><small>Между основными IP</small><b style="font-size:15px">${mainKm == null ? '—' : '≈ ' + mainKm + ' км'}</b></div>`}
            ${mainKm === 0 ? '' : `<div class="k"><small>Ближайшие IP</small><b style="font-size:15px">${nearest ? (nearest.km === 0 ? 'один IP' : '≈ ' + nearest.km + ' км') : '—'}</b></div>`}
          </div>
          ${
              withKm.some(p => p.a !== p.b)
                  ? `<div class="sec"><h4>Расстояние между IP</h4><div class="card">${withKm
                        .filter(p => p.a !== p.b)
                        .slice(0, 12)
                        .map(p => `<div class="vdl-row"><div class="main"><div class="ttl">${flagOf(p.a)}<span class="vdl-mono">${U.esc(p.a)}</span> ↔ ${flagOf(p.b)}<span class="vdl-mono">${U.esc(p.b)}</span> ${kmTag(p.km, p.a, p.b)}</div><div class="sub">${place(p.a)} ↔ ${place(p.b)}</div></div></div>`)
                        .join('')}${withKm.filter(p => p.a !== p.b).length > 12 ? `<div class="sub" style="padding:6px 2px">Показаны 12 ближайших из ${withKm.filter(p => p.a !== p.b).length} пар</div>` : ''}</div></div>`
                  : ''
          }
          ${
              spA || spB
                  ? `<div class="sec"><h4>Самые далёкие свои IP</h4><div class="card">${[
                        [A, spA],
                        [B, spB]
                    ]
                        .filter(([, sp]) => sp)
                        .map(([s, sp]) => `<div class="vdl-row"><div class="main"><div class="ttl">${U.esc(who(s))} ${kmTag(sp.km, sp.a, sp.b)}</div><div class="sub"><span class="vdl-mono">${U.esc(sp.a)}</span> ${place(sp.a)} ↔ <span class="vdl-mono">${U.esc(sp.b)}</span> ${place(sp.b)}</div></div></div>`)
                        .join('')}</div></div>`
                  : ''
          }
          ${
              comIp.length || comDev.length
                  ? `<div class="sec"><h4>Совпадения</h4><div class="card">${comIp.map(ip => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:#f5a524">IP</span>${flagOf(ip)}<span class="vdl-mono">${U.esc(ip)}</span></div><div class="sub">${place(ip)}</div></div><div class="vdl-btns"><button class="btn" data-ip="${U.esc(ip)}">IP</button></div></div>`).join('')}${comDev.map(dv => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:#e5484d">устройство</span><span class="vdl-mono">${U.esc(dv)}</span></div></div></div>`).join('')}</div></div>`
                  : ''
          }
          <div class="sec"><h4>Трейды между ними</h4><div class="card" data-l="trades"></div></div>
          ${
              tx.length
                  ? `<div class="sec"><h4>Передачи денег без трейда</h4><div class="card"><div class="sub" style="padding:6px 2px">${tx.length} ${plural(tx.length, 'передача', 'передачи', 'передач')}${money ? ` · ${fmtNum(money)}` : ''}</div>${tx
                        .slice(0, 40)
                        .map(x => `<div class="vdl-row${rowMoney(x) >= BIG ? ' tr-big' : ''}"><div class="main"><div class="ttl"><span class="sub" style="margin:0">${fmtDate(x.time)} · ${U.esc(x._from)} → ${U.esc(x._to)}</span>${rowMoney(x) ? `<b class="${rowMoney(x) >= BIG ? 'vdl-neg' : ''}">${fmtNum(rowMoney(x))}</b>` : ''}${rowMoney(x) >= BIG ? '<span class="vdl-tag big" style="--c:#e5484d">крупная</span>' : ''}</div><div class="sub vdl-desc">${U.esc(moneyText(String(x.transaction_desc || '').slice(0, 200)))}</div></div></div>`)
                        .join('')}</div></div>`
                  : ''
          }
          <div class="btns" style="margin-top:12px"><span style="flex:1"></span>${A.nicks[0] ? `<button class="btn" data-an="${U.esc(A.nicks[0].k)}">${icon('search', 13)}${U.esc(A.nicks[0].k)}</button>` : ''}${B.nicks[0] ? `<button class="btn" data-an="${U.esc(B.nicks[0].k)}">${icon('search', 13)}${U.esc(B.nicks[0].k)}</button>` : ''}<button class="btn" data-a="copy">${icon('download', 14)}Скопировать отчёт</button></div>`;
        out.querySelectorAll('[data-an]').forEach(b => (b.onclick = () => Panel.open('nick', b.dataset.an, { stack: true })));
        out.querySelectorAll('[data-ip]').forEach(b => (b.onclick = () => Panel.open('ip', b.dataset.ip, { stack: true })));
        // трейды: первые 10, дальше — «Загрузить ещё» / «Загрузить всё»
        const tbox = out.querySelector('[data-l="trades"]');
        const total = (d.common || []).length;
        const drawTrades = () => {
            trades = mkTrades();
            tradeSum = trades.filter(t => !t.cancel).reduce((a, t) => a + t.sum, 0);
            this.report.trades = trades;
            this.report.tradeSum = tradeSum;
            const left = total - (d.trades || []).length;
            tbox.innerHTML = total
                ? `<div class="sub" style="padding:6px 2px">${total} ${plural(total, 'трейд', 'трейда', 'трейдов')}${left > 0 ? ` · показаны ${trades.length}` : ''}${tradeSum ? ` · деньгами ${fmtNum(tradeSum)}${left > 0 ? ' (в показанных)' : ''}` : ''}${trades.some(t => t.big) ? ` · <b style="color:#e5484d">крупных: ${trades.filter(t => t.big).length}</b>` : ''}</div>` +
                  trades.map(tradeRow).join('') +
                  (left > 0 ? `<div class="btns" style="padding:8px 2px"><button class="btn" data-a="tmore">${icon('download', 13)}Загрузить ещё ${Math.min(this.STEP, left)}</button><button class="btn" data-a="tmore" data-all="1">${icon('download', 13)}Загрузить всё (${left})</button></div>` : '')
                : '<div class="vdl-row"><div class="main sub">Трейдов между ними за период нет</div></div>';
            tbox.querySelectorAll('[data-tid]').forEach(b => (b.onclick = () => TradeView.open(b.dataset.tid)));
            tbox.querySelectorAll('[data-a="tmore"]').forEach(
                b =>
                    (b.onclick = async () => {
                        if (this._tBusy) {
                            // «Загрузить всё» идёт — повторный клик останавливает
                            if (b.dataset.all) this._tStop = true;
                            return;
                        }
                        this._tBusy = true;
                        this._tStop = false;
                        const all = !!b.dataset.all;
                        b.lastChild.textContent = all ? 'Стоп' : 'Загружаю…';
                        tbox.querySelectorAll('[data-a="tmore"]').forEach(x => x !== b && (x.disabled = true));
                        const gen = d.gen;
                        try {
                            let n = 0;
                            while ((d.trades || []).length < total && (all || n < this.STEP) && !this._tStop && gen === this._gen) {
                                const id = d.common[d.trades.length];
                                this.prog(`Трейд ${d.trades.length + 1} из ${total}…`, gen);
                                d.trades.push({ id, rows: await Panel.tradeRows(id) });
                                n++;
                            }
                        } catch (e) {
                            toast('Не загрузилось: ' + e.message, 'err');
                        } finally {
                            this._tBusy = false;
                            this.prog('', gen);
                        }
                        if (gen === this._gen && tbox.isConnected) drawTrades();
                    })
            );
        };
        drawTrades();
        out.querySelector('[data-a="copy"]').onclick = () => {
            const D = copyDoc().title(`Сравнение: ${who(A)} и ${who(B)}`, `за ${d.st.days} дн.`, `сервер ${Api.server()}`, `снято ${nowMsk()}`);
            D.sec('Итог').line(verdict);
            D.sec('Совпадения');
            D.kv('Общих IP', comIp.length ? `${comIp.length} — ${comIp.join(', ')}` : 'нет');
            D.kv('Общих устройств', comDev.length || 'нет');
            D.sec('Расстояние');
            D.kv('Между основными IP', mainKm == null ? 'неизвестно' : mainKm === 0 ? 'один IP' : '≈' + mainKm + ' км');
            if (nearest) D.kv('Ближайшие IP', `${nearest.a} и ${nearest.b} — ≈${nearest.km} км`);
            D.kv('Разброс своих IP', `первый ${spA ? '≈' + spA.km + ' км' : '—'}, второй ${spB ? '≈' + spB.km + ' км' : '—'}`);
            [A, B].filter(x => x.adm).forEach(x => D.kv('Админ', admTxt(x)));
            D.sec('Трейды и передачи');
            D.kv('Трейдов между ними', `${total}${total > trades.length ? ` (загружено ${trades.length})` : ''}${tradeSum ? ` · деньгами ${fmtNum(tradeSum)}` : ''}`);
            const big = trades.filter(t => t.big);
            if (big.length) D.kv('Крупные', big.map(t => '#' + t.id + ' — ' + fmtNum(t.sum)).join(', '));
            if (tx.length) D.kv('Передач денег без трейда', `${tx.length}${money ? ` · ${fmtNum(money)}` : ''}`);
            D.copy();
        };
    }
};

const BotView = {
    RANGES: [
        ['1 час', () => [Date.now() - 3600e3, Date.now()]],
        ['3 часа', () => [Date.now() - 3 * 3600e3, Date.now()]],
        ['Сегодня', () => [AdminView.dayStart(AdminView.mskDay(Date.now())), Date.now()]],
        ['Вчера', () => {
            const s = AdminView.dayStart(AdminView.mskDay(Date.now()));
            return [s - 864e5, s - 1];
        }],
        ['7 дней', () => [AdminView.dayStart(AdminView.mskDay(Date.now() - 6 * 864e5)), Date.now()]],
        ['30 дней', () => [AdminView.dayStart(AdminView.mskDay(Date.now() - 29 * 864e5)), Date.now()]]
    ],
    open() {
        if (!HAS.bot) return;
        if (this.scrim) return Layer.show(this.scrim);
        Layer.closeModals();
        this._gen = (this._gen || 0) + 1;
        const saved = Store.get('botRange2', 2);
        const sel = saved === 'custom' ? 'custom' : Math.min(this.RANGES.length - 1, Math.max(0, +saved || 0));
        const today = AdminView.mskDay(Date.now());
        const scrim = (this.scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal vdl">
            <div class="m-head"><span class="vic" style="--c:#f5a524;width:34px;height:34px;border-radius:10px">${icon('bot', 16)}</span>
              <div><div class="m-title">Поиск ботов</div><div class="m-sub">Реклама в чатах · аккаунты с одного IP · низкий уровень</div></div>
              <span style="flex:1"></span><button class="btn" data-a="cfg" title="Что ловить">${icon('spark', 14)}Что ловить</button><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="vdl-form">
                <div class="seg" data-g="rng">${this.RANGES.map((r, i) => `<button data-v="${i}" class="${i === sel ? 'on' : ''}">${r[0]}</button>`).join('')}<button data-v="custom" class="${sel === 'custom' ? 'on' : ''}">Свой период</button></div>
                <span style="flex:1"></span>
                <button class="btn pri" data-a="go">${icon('search', 14)}Искать</button>
              </div>
              <div class="vdl-af-custom" data-l="bcustom"${sel === 'custom' ? '' : ' hidden'} style="margin-bottom:10px">
                <span class="vdl-af-l">с</span><input class="inp" type="date" data-a="bfrom" value="${today}" max="${today}"><input class="inp vdl-af-t" type="time" data-a="btfrom">
                <span class="vdl-af-l">по</span><input class="inp" type="date" data-a="bto" value="${today}" max="${today}"><input class="inp vdl-af-t" type="time" data-a="btto">
                <span class="vdl-af-hint">время МСК, можно оставить пустым</span>
              </div>
              <div class="vdl-prog"></div>
              <div class="vdl-out"></div>
            </div></div></div>`)
        ));
        const close = () => Layer.hide(scrim);
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        scrim.querySelector('[data-a="cfg"]').onclick = () => this.settings();
        let r = sel;
        const custom = scrim.querySelector('[data-l="bcustom"]');
        scrim.querySelectorAll('[data-g="rng"] button').forEach(
            b =>
                (b.onclick = () => {
                    r = b.dataset.v === 'custom' ? 'custom' : +b.dataset.v;
                    Store.set('botRange2', r);
                    custom.hidden = r !== 'custom';
                    scrim.querySelectorAll('[data-g="rng"] button').forEach(x => x.classList.toggle('on', x === b));
                })
        );
        // свой период: даты и время МСК, как в админ-действиях
        const customRange = () => {
            const v = k => scrim.querySelector(`[data-a="${k}"]`).value;
            let a = v('bfrom'),
                b = v('bto');
            if (!a || !b) return null;
            if (a > b) [a, b] = [b, a];
            const t0 = AdminView.dayStart(a) + (AdminView.hm(v('btfrom')) || 0);
            if (a === b && AdminView.hm(v('btfrom')) != null && AdminView.hm(v('btto')) != null && AdminView.hm(v('btto')) < AdminView.hm(v('btfrom'))) return 'order';
            const t1 = Math.min(AdminView.hm(v('btto')) != null ? AdminView.dayStart(b) + AdminView.hm(v('btto')) + 59999 : AdminView.dayStart(b) + 864e5 - 1, Date.now());
            const ru = x => x.split('-').reverse().join('.');
            return [`${a === b ? ru(a) : `${ru(a)} — ${ru(b)}`}${v('btfrom') || v('btto') ? ` · ${v('btfrom') || '00:00'}–${v('btto') || '23:59'} МСК` : ''}`, () => [t0, t1]];
        };
        scrim.querySelector('[data-a="go"]').onclick = e => {
            if (e.currentTarget.dataset.run && this.busy) return this.stop();
            if (r !== 'custom') return this.search(this.RANGES[r]);
            const cr = customRange();
            if (cr === 'order') return toast('Время «по» раньше времени «с»', 'err');
            if (!cr) return toast('Выбери даты', 'err');
            this.search(cr);
        };
        CatLearn.discover().catch(() => {});
    },
    prog(t, gen, quiet) {
        if (gen !== this._gen) return;
        // лог поиска: каждый шаг со временем от прошлого шага — видно, что тормозит
        const L = this._log;
        if (L && t && !quiet) {
            const now = performance.now();
            L.push(`${((now - L.t0) / 1000).toFixed(1).padStart(7)} с  +${String(Math.round(now - L.last)).padStart(5)} мс  ${t}`);
            L.last = now;
        }
        if (this.scrim) progPaint(this.scrim.querySelector('.vdl-prog'), t);
    },
    // строка в лог без показа в строке прогресса
    note(S, t) {
        const L = S && S.log;
        if (!L) return;
        const now = performance.now();
        L.push(`${((now - L.t0) / 1000).toFixed(1).padStart(7)} с  +${String(Math.round(now - L.last)).padStart(5)} мс  ${t}`);
        L.last = now;
    },
    // скачать лог поиска: что и сколько грузилось
    saveLog(L) {
        // BOM — иначе Блокнот Windows открывает лог как cp1251 и показывает «РџРѕРёСЃРє»
        const blob = new Blob(['\ufeff' + L.join('\r\n') + '\r\n'], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `verdict-bots-log_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    // «Искать» ↔ «Прервать» на той же кнопке
    goBtn(run) {
        runBtn(this.scrim, run, 'Искать');
    },
    stop() {
        this._gen++;
        this.busy = false;
        this.goBtn(false);
        if (this._log) this._log.push('— прервано —');
        if (this.scrim) progPaint(this.scrim.querySelector('.vdl-prog'), '');
        // что уже загружено — показываем; листание продолжит с того же места
        const S = this._scan;
        if (S && S.rows.length) {
            S.loading = false;
            S.again = false;
            this.analyze(S);
            this.show(S, true);
        }
        toast('Поиск прерван', 'info');
    },
    // поиск порциями: сначала столько, чтобы хватило на 3 страницы списка; дальше — по мере листания
    async search([label, get]) {
        if (this.busy && this._busyGen === this._gen) return toast('Подожди, поиск ещё идёт', 'info');
        const out = this.scrim.querySelector('.vdl-out');
        out.innerHTML = '';
        const fail = m => (out.innerHTML = `<div class="card" style="padding:14px">${icon('x', 14)} Не получилось: ${U.esc(m)}</div>`);
        const c = Bots.cfg();
        Bots.reset();
        const list = Bots.phrases(c);
        if (!list.length) return fail('список фраз пуст — добавь их в «Что ловить»');
        const chats = Bots.chats(c);
        if (!chats.length && Array.isArray(c.chats) && Bots.allChats().length) return fail('не выбран ни один чат — отметь их в «Что ловить»');
        if (!chats.length) toast('Категории чатов ещё не известны — ищу во всех записях', 'info');
        const [t0, t1] = get();
        const range = { time__gte: new Date(t0).toISOString(), time__lte: new Date(t1).toISOString() };
        const started = performance.now();
        const L = (this._log = Object.assign([], { t0: started, last: started }));
        L.push(`Поиск ботов: ${label} · фраз ${list.length} · похожие написания: ${c.fuzzy ? 'да' : 'нет'} · уровни: ${c.levels ? 'да' : 'нет'} · заблокированные: ${c.hideBanned ? 'да' : 'нет'}`);
        L.push(`VERDICT Логи ${VERSION} · ${navigator.userAgent}`);
        L.push(`Период: ${range.time__gte} — ${range.time__lte} · сортировка ${Api.order} · страница сайта ${Api.pageSize() || '?'} · пауза ${Api.gap} мс`);
        L.push(`Фразы: ${list.join(' | ')}`);
        L.push(`Чаты (${chats.length}${chats.fallback ? ', по номерам — названия не подтверждены' : ''}): ${chats.map(x => `${x.id} ${x.name}`).join(' | ') || 'не известны — все записи'}`);
        L.push(`Выбор чатов: ${Array.isArray(c.chats) ? 'вручную (' + c.chats.join(', ') + ')' : 'игровые по умолчанию'} · известно чатов ${Bots.allChats().length}`);
        // запросы к сайту — «курсоры»: продолжаются с того места, где остановились
        // фраза, в которой целиком есть другая фраза списка, ничего нового поиском не даст;
        // «похожие написания» читают чаты целиком — тогда поиск по фразам не нужен
        const lowQ = p => p.replace(/^@/, '').toLowerCase();
        const cursors = [];
        // «br_banda» и «@br_banda», повтор одной фразы — один запрос: сайт ищет без @
        const qs = [...new Map(list.map(p => [lowQ(p), p])).values()];
        // категории чатов не известны — «похожие написания» читают все записи периода
        if (c.fuzzy) (chats.length ? chats : [{ id: null, name: 'все записи' }]).forEach(ch => cursors.push({ params: ch.id != null ? { category_id__exact: ch.id, ...range } : { ...range }, cat: ch.id, name: ch.name, next: 0, done: false }));
        else
            qs
                .filter(p => !qs.some(q => q !== p && lowQ(q).length < lowQ(p).length && lowQ(p).includes(lowQ(q))))
                // сайт берёт одну категорию за запрос: фраза × чат. Без категории фраза «тг» тянет записи со всего сервера
                // и съедает поиск (отбрасывает take); много чатов (больше 12) — одним запросом без категории
                // «@ник» ищем без @
                .forEach(p =>
                    (chats.length && chats.length <= 12 ? chats : [null]).forEach(ch =>
                        cursors.push({ params: { transaction_desc__ilike: `%${p.replace(/^@/, '')}%`, ...(ch ? { category_id__exact: ch.id } : {}), ...range }, cat: ch && ch.id, name: `«${p}»${ch ? ' · ' + ch.name : ''}`, next: 0, done: false })
                    )
                );
        L.push(`Запросов (фраза × чат): ${cursors.length} — ${cursors.map(x => x.name).join(' | ')}`);
        const S = (this._scan = {
            label,
            c,
            list,
            range,
            cursors,
            wanted: new Set(list.filter(p => /^@[a-z0-9_]{3,}$/i.test(p)).map(p => p.toLowerCase())),
            chatIds: new Set(chats.map(x => String(x.id))),
            rows: [],
            seen: new Set(),
            order: new Map(),
            seq: 0,
            banRows: null,
            probed: new Map(),
            spent: 0,
            log: L,
            view: { page: 0, hideBan: c.hideBanned !== false, showWeak: false }
        });
        await this.pump(S, true);
    },
    // записи страницы → в найденные (только чаты из списка, без повторов, только с фразами)
    take(S, arr, cat) {
        S.scanned = (S.scanned || 0) + arr.length;
        const st = { chat: 0, dup: 0, miss: 0, ok: 0, cats: new Map(), missText: [] };
        arr.forEach(x => {
            if (x.category_id == null && cat) x = Object.assign({}, x, { category_id: cat });
            if (S.chatIds.size && x.category_id != null && !S.chatIds.has(String(x.category_id))) {
                st.chat++;
                st.cats.set(x.category_id, (st.cats.get(x.category_id) || 0) + 1);
                return;
            }
            const k = `${x.time}|${x.player_name}|${x.transaction_desc}`;
            if (S.seen.has(k)) return void st.dup++;
            S.seen.add(k);
            const hit = Bots.match(x.transaction_desc, S.list);
            // телеграмы — только из списка «Что ловить» и только через @; «@Gad_Om» tgHandles принимает за ник — берём и совпадения из списка
            const tg = [...new Set([...tgHandles(x.transaction_desc, true), ...hit.map(p => p.toLowerCase())])].filter(h => S.wanted.has(h));
            if (hit.length || tg.length) {
                st.ok++;
                S.rows.push(Object.assign({ _hit: hit, _tg: tg, _tgAll: tgHandles(x.transaction_desc) }, x));
            } else {
                st.miss++;
                if (st.missText.length < 3) st.missText.push(`${x.player_name}: ${String(x.transaction_desc || '').slice(0, 140)}`);
            }
        });
        return st;
    },
    // аккаунтов в списке при текущих галочках (как фильтрует render)
    visible(S) {
        return S.arr ? S.arr.filter(g => (!S.view.hideBan || !g.banned) && (S.view.showWeak || !g.weak)) : [];
    },
    allDone(S) {
        return S.cursors.every(x => x.done);
    },
    // одна порция: записи → разбор → блокировки → уровни и проверка по нику у показанной страницы
    async pump(S, first) {
        if (S.loading) return void (S.again = true);
        const gen = this._gen;
        const alive = () => this._scan === S && this._gen === gen;
        S.loading = gen;
        // «Проверить заблокированных» во время загрузки: сначала блокировки у загруженных, потом загрузка продолжится
        const banFirst = S.banFirst;
        S.banFirst = false;
        this.busy = true;
        this._busyGen = gen;
        this.goBtn(true);
        const t = performance.now();
        try {
            const need = (S.view.page + 3) * 25;
            // бюджет — страницы с записями (пустые страницы почти не нагружают сайт); spare — страховка от бесконечного листания
            let budget = S.c.fuzzy ? 30 : 15;
            let spare = 40;
            // по кругу, по 2 страницы сайта с каждого запроса — чтобы первая порция была не из одной фразы
            while (!banFirst && (budget > 0 || spare > 0) && !this.allDone(S) && this.visible(S).length < need) {
                for (const cur of S.cursors) {
                    if (cur.done || (budget <= 0 && spare <= 0)) continue;
                    const off0 = cur.next;
                    let r;
                    try {
                        r = await Api.all(
                            cur.params,
                            2,
                            (pg, n, d) => {
                                const st = this.take(S, d, cur.cat);
                                if (d.length) budget--;
                                else spare--;
                                this.note(S, `${cur.name} · с ${off0 + n - d.length}: пришло ${d.length}, подошло ${st.ok}` + (st.dup ? `, повторы ${st.dup}` : '') + (st.chat ? `, другой чат ${st.chat} (${[...st.cats].map(([k, v]) => k + '×' + v).join(', ')})` : '') + (st.miss ? `, без фразы ${st.miss}` : '') + ` · всего строк ${S.rows.length}`);
                                st.missText.forEach(t => this.note(S, `      без фразы: ${t}`));
                                this.prog(`${cur.name}: записей ${cur.next + n}, найдено ${S.rows.length}…`, gen, true);
                            },
                            null,
                            alive,
                            cur.next
                        );
                    } catch (e) {
                        this.note(S, `${cur.name} · ошибка: ${e.message}`);
                        throw e;
                    }
                    if (!alive()) return;
                    if (r.noAccess) this.note(S, `${cur.name} · нет доступа к категории`);
                    cur.next = r.next;
                    cur.done = !r.capped;
                    if (cur.done) this.note(S, `${cur.name} · конец, записей ${r.next}`);
                }
                this.analyze(S);
                // пока ничего не нашлось — бюджет не останавливает: иначе поиск сдаётся на середине списка фраз
                if (!this.visible(S).length && budget <= 0 && spare <= 0 && !this.allDone(S)) {
                    this.note(S, 'Бюджет порции кончился, а найденных нет — продолжаю');
                    budget = 15;
                    spare = 40;
                }
            }
            {
                const left = S.cursors.filter(x => !x.done).length;
                this.note(S, `Порция: ${banFirst ? 'сначала блокировки' : this.allDone(S) ? 'все запросы пройдены' : this.visible(S).length >= need ? `хватит на страницы (${this.visible(S).length} из ${need})` : `бюджет кончился (страниц с записями ${budget}, пустых ${spare})`} · осталось запросов ${left} · строк ${S.rows.length}`);
            }
            this.analyze(S);
            this.logSum(S);
            this.show(S, true);
            // кто уже заблокирован: записи о блокировках за период — один раз за поиск, дальше применяются ко всем догруженным
            if ((S.c.hideBanned || S.forceBan) && S.banRows == null && S.arr.length) {
                await this.banLoad(S, gen, alive);
                if (!alive()) return;
                this.analyze(S);
                this.show(S);
            }
            await this.checkPage(S, gen, alive);
            if (!alive()) return;
            this.analyze(S);
            this.logSum(S, true);
            if (first) Notify.done(this.scrim, 'Поиск ботов готов', `${S.label}: найдено ${S.arr.length}`);
        } catch (e) {
            if (!alive()) return;
            S.log.push('Ошибка: ' + e.message + (e.stack ? '\n' + String(e.stack).split('\n').slice(1, 6).join('\n') : ''));
            if (S.arr && S.arr.length) toast('Не получилось: ' + e.message, 'err');
            else {
                const out = this.scrim.querySelector('.vdl-out');
                out.innerHTML = `<div class="card" style="padding:14px">${icon('x', 14)} Не получилось: ${U.esc(e.message)}</div><div class="btns" style="margin-top:12px"><span style="flex:1"></span><button class="btn" data-a="botlog">${icon('download', 14)}Лог поиска</button></div>`;
                out.querySelector('[data-a="botlog"]').onclick = () => this.saveLog(S.log);
            }
            S.failed = true;
        } finally {
            if (S.loading === gen) S.loading = false;
            S.spent += performance.now() - t;
            if (banFirst && alive() && !this.allDone(S)) S.again = true;
            if (this._busyGen === gen) {
                this.busy = false;
                this.goBtn(false);
            }
            if (alive()) {
                this.prog('', gen);
                if (!S.failed || (S.arr && S.arr.length)) this.show(S);
                S.failed = false;
                if (this.allDone(S)) S.log.push(`Готово: записей ${S.rows.length}, аккаунтов ${S.arr.length}, похожи на ботов ${S.arr.filter(g => g.bot).length}`);
                if (S.again) {
                    S.again = false;
                    setTimeout(() => this._scan === S && this.pump(S), 0);
                }
            }
        }
    },
    // итог разбора в лог: сколько аккаунтов и почему они в списке / скрыты
    logSum(S, full) {
        const a = S.arr || [];
        this.note(S, `Разбор: строк ${S.rows.length}, аккаунтов ${a.length}, ботов ${a.filter(g => g.bot).length}, слабых ${a.filter(g => g.weak).length}, заблокированы ${a.filter(g => g.banned).length}, видно в списке ${this.visible(S).length}`);
        if (!full) return;
        a.slice(0, 60).forEach(g =>
            this.note(S, `   ${g.nick}${g.id != null ? ' #' + g.id : ''}: сообщ. ${g.n}, фразы ${[...g.hits].join(',') || '—'}, тг ${[...g.tg].join(',') || '—'}, ${g.bot ? 'бот' : g.weak ? 'слабое' : 'не бот'}${g.banned ? `, заблокирован (${fmtDate(g.banned.t)} · ${g.banned.src || ''}: ${String(g.banned.desc || '').slice(0, 120)})` : ''}${g.why.length ? ' — ' + g.why.join('; ') : ''}`)
        );
        if (a.length > 60) this.note(S, `   … и ещё ${a.length - 60}`);
    },
    // показанная страница: уровни (у тех, кто ещё не бот) и точечная проверка блокировок по нику (у ботов)
    async checkPage(S, gen, alive) {
        const PER = 25;
        const page = this.visible(S).slice(S.view.page * PER, S.view.page * PER + PER);
        if ((S.c.hideBanned || S.forceBan) && S.banRows) {
            const left = page.filter(g => g.bot && !g.banned && !S.probed.has(g.key)).slice(0, 10);
            const hard = (S.blk || []).filter(x => x.k !== 'act');
            for (const [i, g] of left.entries()) {
                if (!alive()) return;
                this.prog(`Проверяю блокировки по нику: ${i + 1} из ${left.length}…`, gen);
                const got = [];
                try {
                    const qs = [];
                    if (S.banCapped) hard.forEach(cat => qs.push([cat, { transaction_desc__ilike: `%${g.nick}%` }], [cat, { player_name__exact: g.nick }]));
                    qs.push([null, { transaction_desc__ilike: `%${g.nick}%` }]);
                    for (const [cat, f] of qs) {
                        const r = await Api.page({ ...(cat ? { category_id__exact: cat.id } : {}), ...f, time__gte: S.range.time__gte }, 0);
                        if (!alive()) return;
                        got.push(...(cat ? r.map(x => (x.category_id == null ? Object.assign({}, x, { category_id: cat.id }) : x)) : r));
                        S.probed.set(g.key, got);
                        this.banApply(S, [g]);
                        if (g.banned) break;
                    }
                } catch (e) {
                    break;
                }
            }
        }
        if (S.c.levels) {
            const susp = g => g.tg.size || g.acc >= S.c.minAcc || g.hits.size > 1 || g.n >= 3;
            const todo = page.filter(g => !g.banned && !g.bot).sort((x, y) => susp(y) - susp(x));
            Bots._lvl = Bots._lvl || new Map();
            let fails = 0;
            for (const [i, g] of todo.entries()) {
                if (!alive()) return;
                const lc = Bots._lvl.get(g.nick.toLowerCase());
                if (lc && Date.now() - lc.at < 3600e3) continue;
                this.prog(`Проверяю уровень аккаунтов: ${i + 1} из ${todo.length}…`, gen);
                try {
                    // свежие входы: при сортировке «сначала старые» первая страница — давние записи, поэтому окно короче
                    const since = new Date(Date.now() - (Api.order === 'time' ? 2 : 30) * 864e5).toISOString();
                    const r = await Api.page({ player_name__exact: g.nick, category_id__exact: 38, transaction_desc__ilike: '%ровень%', time__gte: since }, 0);
                    if (!alive()) return;
                    const m = r
                        .slice()
                        .sort((x, y) => new Date(y.time) - new Date(x.time))
                        .map(x => String(x.transaction_desc || '').match(/ровень\D{0,3}(\d+)/i))
                        .find(Boolean);
                    Bots._lvl.set(g.nick.toLowerCase(), { v: m ? +m[1] : null, at: Date.now() });
                    fails = 0;
                } catch (e) {
                    // сайт не пускает или просит реже — дальше по списку не мучаем его
                    if (/не пускает|реже/.test(e.message) || ++fails >= 3) {
                        toast('Уровни проверены не у всех: ' + e.message, 'info');
                        break;
                    }
                }
            }
        }
    },
    // разбор найденного (без запросов): аккаунты, признаки, отметки блокировок, уровни из памяти
    analyze(S) {
        const { rows, c } = S;
        const sus = new Map();
        const idByNick = new Map();
        const hasId = x => x.player_id != null && x.player_id !== '';
        rows.forEach(x => hasId(x) && x.player_name && idByNick.set(String(x.player_name).trim().toLowerCase(), x.player_id));
        const knownNicks = new Set(rows.map(x => String(x.player_name || '').trim().toLowerCase()).filter(Boolean));
        for (let i = rows.length - 1; i >= 0; i--) {
            const x = rows[i];
            x._tg = (x._tg || []).filter(h => !knownNicks.has(h.slice(1)));
            if (!x._hit.length && !x._tg.length) rows.splice(i, 1);
        }
        rows.forEach(x => {
            const n = String(x.player_name || '').trim();
            if (!n) return;
            const low = n.toLowerCase();
            const k = hasId(x) ? 'id' + x.player_id : idByNick.has(low) ? 'id' + idByNick.get(low) : 'n' + low;
            const g = sus.get(k) || { nick: n, id: x.player_id, n: 0, hits: new Set(), tg: new Set(), tgAll: new Set(), texts: new Set(), ips: new Set(), sample: '', last: 0, cats: new Set() };
            g.key = k;
            (g.nicks = g.nicks || new Set()).add(n);
            if (g.id == null && hasId(x)) g.id = x.player_id;
            g.n++;
            x._hit.forEach(h => g.hits.add(h));
            (x._tgAll || []).forEach(h => !knownNicks.has(h.slice(1)) && g.tgAll.add(h));
            // текст без цифр и знаков — одинаковая рассылка с разных аккаунтов
            const norm = botNorm(String(x.transaction_desc || '')).replace(/\d+/g, '');
            if (norm.length >= 12) g.texts.add(norm);
            (x._tg || []).forEach(h => !knownNicks.has(h.slice(1)) && g.tg.add(h));
            if (x.player_ip) g.ips.add(x.player_ip);
            g.cats.add(catName(x));
            const t = new Date(x.time).getTime() || 0;
            if (t >= g.last) {
                g.last = t;
                g.sample = String(x.transaction_desc || '');
            }
            sus.set(k, g);
        });
        // сколько подозреваемых на каждом IP
        const byIp = new Map();
        sus.forEach((g, k) => g.ips.forEach(ip => byIp.set(ip, (byIp.get(ip) || new Set()).add(k))));
        sus.forEach(g => (g.acc = Math.max(1, ...[...g.ips].map(ip => byIp.get(ip).size))));
        const byTg = new Map();
        sus.forEach((g, k) => g.tg.forEach(h => byTg.set(h, (byTg.get(h) || new Set()).add(k))));
        sus.forEach(g => (g.tgAcc = Math.max(0, ...[...g.tg].map(h => byTg.get(h).size))));
        // общие признаки рассылки: один @ник/t.me (даже не из списка) или один и тот же текст у 2+ аккаунтов
        const byAnyTg = new Map(),
            byText = new Map();
        sus.forEach((g, k) => {
            g.tgAll.forEach(h => byAnyTg.set(h, (byAnyTg.get(h) || new Set()).add(k)));
            g.texts.forEach(t => byText.set(t, (byText.get(t) || new Set()).add(k)));
        });
        const arr = [...sus.values()];
        const lvl = Bots._lvl || new Map();
        arr.forEach(g => {
            const lc = lvl.get(g.nick.toLowerCase());
            g.level = lc && Date.now() - lc.at < 3600e3 ? lc.v : null;
            g.sharedTg = [...g.tgAll].filter(h => byAnyTg.get(h).size >= 2).sort((a, b) => byAnyTg.get(b).size - byAnyTg.get(a).size)[0] || '';
            g.sameText = Math.max(0, ...[...g.texts].map(t => byText.get(t).size));
            g.why = [];
            const topH = [...g.tg].sort((a, b) => byTg.get(b).size - byTg.get(a).size)[0];
            if (g.tgAcc >= 2) g.why.push(`${topH} рекламируют ${g.tgAcc} акк.`);
            else if (topH) g.why.push(`реклама ${topH}`);
            if (g.level != null && g.level <= c.level) g.why.push(`уровень ${g.level}`);
            if (g.acc >= c.minAcc) g.why.push(`${g.acc} акк. с одного IP`);
            if (g.n >= 3) g.why.push(`${g.n} сообщ.`);
            if (g.sharedTg && !g.tg.has(g.sharedTg)) g.why.push(`${g.sharedTg} у ${byAnyTg.get(g.sharedTg).size} акк.`);
            if (g.sameText >= 2) g.why.push(`одинаковый текст у ${g.sameText} акк.`);
            // бот: рекламирует @ник, рассылка (общий @ник или одинаковый текст), много аккаунтов с одного IP или низкий уровень
            g.bot = g.tg.size > 0 || !!g.sharedTg || g.sameText >= 2 || g.acc >= c.minAcc || (g.level != null && g.level <= c.level);
            // слабое совпадение: одно слово вроде «тг» без @ника, ссылки и других признаков — обычный игрок
            g.weak = !g.bot && !g.tg.size && g.hits.size <= 1 && g.n < 3;
        });
        // общий IP с уже найденным ботом — тоже бот (второй аккаунт того же человека)
        const botIps = new Map();
        arr.forEach(g => g.bot && g.ips.forEach(ip => botIps.set(ip, g.nick)));
        arr.forEach(g => {
            if (g.bot) return;
            const ip = [...g.ips].find(x => botIps.has(x));
            if (!ip) return;
            g.bot = true;
            g.weak = false;
            g.why.push(`общий IP с ботом ${botIps.get(ip)}`);
        });
        this.banApply(S, arr);
        S.arr = arr;
        S.sus = sus;
        S.byIp = byIp;
        S.byTg = byTg;
    },
    // перерисовать список; порядок не прыгает: новые аккаунты встают в конец, боты сверху — внутри своей порции
    show(S, fresh) {
        if (!this.scrim || this._scan !== S || !S.arr) return;
        if (fresh) {
            const add = S.arr.filter(g => !S.order.has(g.key));
            add.sort((x, y) => y.bot - x.bot || y.tgAcc - x.tgAcc || y.why.length - x.why.length || y.n - x.n).forEach(g => S.order.set(g.key, S.seq++));
        }
        S.arr.sort((x, y) => (S.order.has(x.key) ? S.order.get(x.key) : 1e9) - (S.order.has(y.key) ? S.order.get(y.key) : 1e9));
        const done = this.allDone(S);
        const sec = Math.round(S.spent / 1000);
        const took = sec >= 60 ? `${Math.floor(sec / 60)} мин ${sec % 60} с` : `${sec} с`;
        Object.assign(S.view, {
            scan: S,
            label: done ? `${S.label} · поиск занял ${took}` : `${S.label} · проверено записей ${S.scanned || 0}`,
            scanned: S.scanned || 0,
            more: !done,
            banReady: !(S.c.hideBanned || S.forceBan) || !!S.banRows,
            log: S.log,
            arr: S.arr,
            rows: S.rows,
            c: S.c,
            ips: S.byIp,
            nickOf: new Map([...S.sus].map(([k, g]) => [k, g.nick])),
            bannedKeys: new Set([...S.sus].filter(([, g]) => g.banned).map(([k]) => k)),
            byTg: S.byTg,
            capped: false,
            blkInfo: S.blkInfo || '',
            range: S.range
        });
        const out = this.scrim.querySelector('.vdl-out');
        try {
            this.render(out, S.view);
        } catch (e) {
            // список не нарисовался — не молчим: ошибка в лог и на экран
            S.log.push('Ошибка показа списка: ' + e.message + (e.stack ? '\n' + String(e.stack).split('\n').slice(1, 8).join('\n') : ''));
            out.innerHTML = `<div class="card" style="padding:14px">${icon('x', 14)} Найдено аккаунтов ${S.arr.length}, но список не показался: ${U.esc(e.message)}</div><div class="btns" style="margin-top:12px"><span style="flex:1"></span><button class="btn" data-a="botlog">${icon('download', 14)}Лог поиска</button></div>`;
            out.querySelector('[data-a="botlog"]').onclick = () => this.saveLog(S.log);
        }
    },
    // записи о блокировках за период (с начала периода до сейчас) — один раз за поиск
    async banLoad(S, gen, alive) {
        // где искать: «Админ-блокировки», «Супер наказания» и «Админ-действия» (там /ban, /block)
        const blkOf = () => AdminView.resolve().filter(x => ['block', 'super', 'act'].includes(x.k) && x.id);
        let blk = blkOf();
        // номера категорий ещё не узнаны — без них заблокированных не отличить: сначала ищем их на сайте
        if (!blk.some(x => x.k === 'block') && !CatLearn._blkTried) {
            CatLearn._blkTried = true;
            this.prog('Ищу категории блокировок…', gen);
            CatLearn._disc = null;
            await CatLearn.discover().catch(() => {});
            if (!alive()) return;
            blk = blkOf();
        }
        const until = new Date().toISOString();
        const rows = [];
        let capped = false;
        for (const [i, cat] of blk.entries()) {
            // в «Админ-действиях» много всего — берём только записи со словами бан/блок
            const qs = cat.k === 'act' ? [{ transaction_desc__ilike: '%бан%' }, { transaction_desc__ilike: '%блок%' }, { transaction_desc__ilike: '%ban%' }] : [{}];
            for (const f of qs) {
                const r = await Api.all({ category_id__exact: cat.id, ...f, time__gte: S.range.time__gte, time__lte: until }, cat.k === 'act' ? 8 : 15, (pg, n) => this.prog(`Кто уже заблокирован: ${cat.name} (${i + 1}/${blk.length}), страница ${pg}, записей ${n}…`, gen), null, alive);
                if (!alive()) return;
                capped = capped || r.capped;
                rows.push(...r.map(x => (x.category_id == null ? Object.assign({}, x, { category_id: cat.id }) : x)));
            }
        }
        S.blk = blk;
        S.banCapped = capped;
        S.banRows = rows.sort((x, y) => new Date(x.time) - new Date(y.time));
        this.note(S, `Блокировки: категории ${blk.map(x => `${x.id} ${x.name}`).join(' | ') || 'не найдены'} · записей ${rows.length}${capped ? ' (не все — лимит страниц)' : ''}`);
        S.blkInfo = blk.length
            ? `Блокировки искал в: ${blk.map(x => x.name).join(', ')}`
            : 'Категории блокировок не найдены — проверены только записи по нику. Номера можно вписать в «Админ-действия» → «Что считать».';
    },
    // отметки «заблокирован» по загруженным записям (без запросов); разбан снимает отметку
    banApply(S, arr) {
        arr.forEach(g => (g.banned = null));
        if (!S.banRows) return;
        const blk = S.blk || [];
        const byNick = new Map();
        arr.forEach(g => [...(g.nicks || [g.nick])].forEach(n => byNick.set(n.toLowerCase(), g)));
        const catOf = id => blk.find(x => String(x.id) === String(id));
        // «бан» отдельным словом (не «банк», «банда»): \b в JS видит только латиницу, поэтому границы — вручную
        const BAN = /заблок|забан|блокир|(^|[^а-яё])бан(а|у|е|ом|ы|ил[аи]?)?(?![а-яё])|\bban(ned)?\b|\bblock(ed)?\b/i;
        const UN = /разбан|разблок|unban|unblock|снял[аи]?\s+(бан|блок)|сня(т|ли)\s+(бан|блок)/i;
        // просмотр / проверка блокировок — не блокировка
        const VIEW = /просмотр|посмотрел|проверил|истори[яюи]|baninfo|offstat/i;
        const apply = (rows, only) =>
            rows.forEach(x => {
                const cat = catOf(x.category_id);
                const txt = String(x.transaction_desc || '');
                const un = UN.test(txt);
                // сообщения в самих чатах («сниму бан, пиши @x») — не блокировки
                if (S.chatIds.has(String(x.category_id))) return;
                if (!un && VIEW.test(txt)) return;
                // «Админ-блокировки» — любая запись; остальное — только со словами бан/блок
                if (!un && !(cat && cat.k === 'block') && !BAN.test(txt)) return;
                const t = new Date(x.time).getTime() || 0;
                const seen = new Set();
                // любые «слова» латиницей: у ботов ники часто без подчёркивания (Arcanum777), их тоже ищем в тексте блокировки
                const fromText = txt.match(/[A-Za-z0-9_]{3,49}/g) || [];
                // запись не из админских категорий (сообщение в чате «Bot_X забанят») — считаем, только если это запись самого бота
                const cands = cat ? [...fromText, String(x.player_name || '')] : [String(x.player_name || '')];
                cands.forEach(n => {
                    const g = n && byNick.get(n.toLowerCase());
                    if (!g || seen.has(g) || (only && g !== only)) return;
                    // заблокированный писать не может: аккаунт, писавший в чат позже этой записи, ею не заблокирован
                    if (!un && t && g.last && t < g.last - 60e3) return;
                    seen.add(g);
                    g.banned = un ? null : Object.assign(banInfo(x.time, txt), { src: `${cat ? cat.name : 'запись по нику'}, ${n.toLowerCase() === String(x.player_name || '').toLowerCase() ? 'сам игрок' : 'ник в тексте'}` });
                });
            });
        apply(S.banRows);
        arr.forEach(g => {
            const p = !g.banned && S.probed.get(g.key);
            if (p) apply(p.slice().sort((x, y) => new Date(x.time) - new Date(y.time)), g);
            // срок блокировки уже вышел — снова активен
            if (g.banned && g.banned.until && g.banned.until < Date.now()) g.banned = null;
        });
    },
    render(out, d) {
        const { rows, c, ips } = d;
        const nBanned = d.arr.filter(g => g.banned).length;
        const nWeak = d.arr.filter(g => g.weak && (!d.hideBan || !g.banned)).length;
        // заблокированные видны (с пометкой), галочка «Скрыть» убирает их сразу; слабые совпадения по умолчанию скрыты
        const arr = d.arr.filter(g => (!d.hideBan || !g.banned) && (d.showWeak || !g.weak));
        const shownKeys = new Set(arr.map(g => g.key));
        // «похожи на ботов» и «Ники ботов» — только те, кто ещё не заблокирован: их и надо блокировать
        const bots = arr.filter(g => g.bot && !g.banned);
        const PER = 25;
        const pages = Math.max(1, Math.ceil(arr.length / PER));
        d.page = Math.min(Math.max(0, d.page || 0), pages - 1);
        const pageRows = arr.slice(d.page * PER, d.page * PER + PER);
        // листалка — только когда есть что листать; при пустом списке вместо «0–0 из 0+» — «Искать дальше»
        const pager = arr.length && (pages > 1 || d.more) ? `<div class="vdl-pager"><button class="btn" data-pg="${d.page - 1}" ${d.page ? '' : 'disabled'}>‹</button>${[...Array(pages).keys()]
            .filter(i => i === 0 || i === pages - 1 || Math.abs(i - d.page) <= 2)
            .map((i, k, a) => `${k && i - a[k - 1] > 1 ? '<span class="muted">…</span>' : ''}<button class="btn${i === d.page ? ' pri' : ''}" data-pg="${i}">${i + 1}</button>`)
            .join('')}<button class="btn" data-pg="${d.page + 1}" ${d.page < pages - 1 || d.more ? '' : 'disabled'}>›</button><span class="muted" style="margin-left:6px">${arr.length ? d.page * PER + 1 : 0}–${Math.min(arr.length, d.page * PER + PER)} из ${arr.length}${d.more ? '+' : ''}</span></div>` : '';
        const groups = [...ips.values()].filter(s => [...s].filter(k => shownKeys.has(k)).length >= c.minAcc).length;
        const nMsg = arr.reduce((a, g) => a + g.n, 0);
        // IP, с которых писало больше всего подозреваемых аккаунтов
        const msgs = new Map();
        rows.forEach(x => x.player_ip && msgs.set(x.player_ip, (msgs.get(x.player_ip) || 0) + 1));
        const shown = new Set();
        const topIps = [];
        [...ips]
            .sort((x, y) => y[1].size - x[1].size || (msgs.get(y[0]) || 0) - (msgs.get(x[0]) || 0))
            .map(([ip, set]) => [ip, new Set([...set].filter(k => shownKeys.has(k)))])
            .filter(([, set]) => set.size)
            .forEach(([ip, set]) => {
                if (topIps.length >= 5) return;
                const fresh = [...set].filter(n => !shown.has(n));
                if (fresh.length < 2) return;
                fresh.forEach(n => shown.add(n));
                // число и цвет — по всем аккаунтам IP, ники — только ещё не показанные выше
                topIps.push([ip, set, fresh.map(k => (d.nickOf && d.nickOf.get(k)) || k)]);
            });
        const hl = (text, hits) => {
            const raw = String(text).slice(0, 180);
            const pats = hits.filter(h => raw.toLowerCase().includes(h.toLowerCase())).map(h => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
            if (!pats.length) return U.esc(raw);
            return raw
                .split(new RegExp(`(${pats.join('|')})`, 'gi'))
                .map((part, i) => (i % 2 ? `<mark>${U.esc(part)}</mark>` : U.esc(part)))
                .join('');
        };
        const topTg = [...(d.byTg || new Map())]
            .map(([h, set]) => [h, [...set].filter(k => shownKeys.has(k))])
            .filter(([, ks]) => ks.length)
            .sort((x, y) => y[1].length - x[1].length)
            .slice(0, 6);
        out.innerHTML = `
          ${
              topTg.length
                  ? `<div class="sec" style="margin:0 0 14px"><h4>Что рекламируют</h4><div class="card">${topTg
                        .map(
                            ([h, ks]) => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:#a970ff">${U.esc(h)}</span><b>${ks.length} акк.</b></div><div class="sub">${ks
                                .slice(0, 8)
                                .map(k => `<span class="vdl-nick" data-nick="${U.esc(d.nickOf.get(k))}">${U.esc(d.nickOf.get(k))}</span>`)
                                .join(', ')}${ks.length > 8 ? ` и ещё ${ks.length - 8}` : ''}</div></div></div>`
                        )
                        .join('')}</div></div>`
                  : ''
          }
          ${
              topIps.length
                  ? `<div class="sec" style="margin:0 0 14px"><h4>Самые частые IP</h4><div class="card">${topIps
                        .map(
                            ([ip, set, list]) => `<div class="vdl-row"><div class="main"><div class="ttl"><span class="vdl-tag" style="--c:${set.size >= c.minAcc ? '#f5a524' : '#3aa0ff'}">${U.esc(ip)}</span><b>${set.size} акк.</b><span class="sub" style="margin:0">${msgs.get(ip) || 0} сообщ.</span></div><div class="sub">${list
                                .slice(0, 8)
                                .map(n => `<span class="vdl-nick" data-nick="${U.esc(n)}">${U.esc(n)}</span>`)
                                .join(', ')}${list.length > 8 ? ` и ещё ${list.length - 8}` : ''}</div></div><div class="vdl-btns"><button class="btn" data-ip="${U.esc(ip)}">IP</button></div></div>`
                        )
                        .join('')}</div></div>`
                  : ''
          }
          ${(() => {
              // сводка: карточки с нулём не показываем (нечего показывать — нет и карточки)
              const ks = [
                  bots.length ? `<div class="k"><small>Похожи на ботов</small><b>${bots.length}</b></div>` : '',
                  arr.length ? `<div class="k"><small>Писали рекламу</small><b>${arr.length}</b>${nBanned && !d.hideBan ? `<small style="letter-spacing:0;text-transform:none">из них заблокировано ${nBanned}</small>` : ''}</div>` : '',
                  nMsg ? `<div class="k"><small>Сообщений</small><b>${nMsg}</b></div>` : '',
                  groups ? `<div class="k"><small>IP с ${c.minAcc}+ акк.</small><b>${groups}</b></div>` : ''
              ].filter(Boolean);
              return ks.length ? `<div class="vdl-sum">${ks.join('')}</div>` : '';
          })()}
          <div class="muted" style="font-size:12px;margin:-4px 0 10px">${U.esc(d.label)}${d.capped ? ' · сообщений очень много — проверены не все, возьми период короче' : ''}</div>
          ${d.blkInfo ? `<div class="sub" style="margin:-4px 2px 8px;font-size:11.5px">${U.esc(d.blkInfo)}</div>` : ''}
          ${d.arr.length ? `<div class="btns" style="margin:-2px 0 10px;gap:16px;align-items:center"><label class="vdl-chk" style="font-size:12.5px"><input type="checkbox" data-a="ban" ${d.hideBan ? 'checked' : ''}> Скрыть заблокированных (${nBanned})</label><button class="btn" data-a="chkban" title="Ещё раз проверить по логам, кто из найденных уже заблокирован">${icon('refresh', 13)}Проверить заблокированных</button>${nWeak ? `<label class="vdl-chk" style="font-size:12.5px" title="Одно слово вроде «тг» без @ника, ссылки и других признаков"><input type="checkbox" data-a="weak" ${d.showWeak ? 'checked' : ''}> Показать слабые совпадения (${nWeak})</label>` : ''}</div>` : ''}
          ${pager}
          <div class="card" data-l="list">${
              arr.length
                  ? pageRows
                        .map(
                            g => `<div class="vdl-row vdl-botrow ${g.banned ? 'is-banned' : g.bot ? 'is-bot' : ''}"><div class="main">
                      <div class="ttl"><span class="vdl-nick" data-nick="${U.esc(g.nick)}">${U.esc(g.nick)}</span>${g.id != null && g.id !== '' ? `<button class="vdl-idchip" data-id="${U.esc(String(g.id))}" title="Игровой ID — ник можно сменить, ID нет. Нажми, чтобы скопировать">ID ${U.esc(String(g.id))}</button><button class="vdl-idchip vdl-botcmd" data-cmd="/bot ${U.esc(String(g.id))}" title="Скопировать команду /bot ${U.esc(String(g.id))}">/bot</button>` : ''}
                        ${g.banned ? `<span class="vdl-tag" style="--c:#8b8f9a" title="${U.esc(fmtDate(g.banned.t) + ' — ' + g.banned.desc.slice(0, 160))}">заблокирован ${U.esc(fmtDate(g.banned.t).split(',')[0])}${g.banned.until ? ' до ' + U.esc(fmtDate(g.banned.until).split(',')[0]) : ''}</span>` : g.bot ? (d.banReady ? '<span class="vdl-tag" style="--c:#e5484d">похож на бота</span>' : '<span class="vdl-tag" style="--c:#8b8f9a">проверяю…</span>') : ''}
                        ${g.level != null ? `<span class="vdl-tag" style="--c:${g.level <= c.level ? '#e5484d' : '#8b8f9a'}">ур. ${g.level}</span>` : ''}
                        ${[...g.ips].slice(0, 2).map(ip => `<span class="vdl-tag" style="--c:${ips.get(ip).size >= c.minAcc ? '#f5a524' : '#3aa0ff'}">${U.esc(ip)}${ips.get(ip).size > 1 ? ` · ${ips.get(ip).size} акк.` : ''}</span>`).join('')}
                        ${[...(g.tg || [])].slice(0, 2).map(h => `<span class="vdl-tag" style="--c:#a970ff">${U.esc(h)}${d.byTg && d.byTg.get(h) && d.byTg.get(h).size > 1 ? ` · ${d.byTg.get(h).size} акк.` : ''}</span>`).join('')}
                        <span class="vdl-tag" style="--c:#8b8f9a">${g.n} сообщ.</span></div>
                      <div class="sub vdl-desc">${hl(g.sample, [...g.hits, ...[...(g.tg || [])]])}</div>
                      <div class="sub">${fmtDate(g.last)} · ${U.esc([...g.cats].join(', '))}${g.why.length ? ' · ' + U.esc(g.why.join(', ')) : ''}</div></div>
                    <div class="vdl-btns"><button class="btn" data-an="${U.esc(g.nick)}">${icon('search', 13)}Игрок</button>${g.ips.size ? `<button class="btn" data-ip="${U.esc([...g.ips][0])}">IP</button>` : ''}</div></div>`
                        )
                        .join('')
                  : `<div class="vdl-row"><div class="main sub">${!d.arr.length ? (d.more ? 'Пока ничего не нашлось' : 'За этот период рекламных сообщений не найдено') : nWeak && !d.showWeak ? 'Есть только слабые совпадения — включи «Показать слабые совпадения»' : 'Все найденные заблокированы — сними «Скрыть заблокированных», чтобы увидеть их'}</div></div>`
          }</div>
          ${pageRows.length > 10 ? pager : ''}
          ${arr.length || (d.log && !d.partial) ? `<div class="btns" style="margin-top:12px"><span style="flex:1"></span>${d.log && !d.partial ? `<button class="btn" data-a="botlog" title="Что и сколько грузилось — чтобы понять, что тормозит">${icon('download', 14)}Лог поиска</button>` : ''}${arr.length ? `<button class="btn" data-a="copyb">${icon('download', 14)}Ники ботов</button><button class="btn" data-a="copy">${icon('download', 14)}Весь список</button>` : ''}</div>` : ''}`;
        if (!arr.length && d.more && d.scan) {
            const row = out.querySelector('[data-l="list"] .vdl-row');
            if (row) {
                row.insertAdjacentHTML('beforeend', `<div class="vdl-btns"><button class="btn" data-a="more">${icon('search', 13)}Искать дальше</button></div>`);
                row.querySelector('[data-a="more"]').onclick = e => {
                    e.currentTarget.disabled = true;
                    this.pump(d.scan);
                };
            }
        }
        const lg = out.querySelector('[data-a="botlog"]');
        if (lg) lg.onclick = () => this.saveLog(d.log);
        out.querySelectorAll('[data-pg]').forEach(
            b =>
                (b.onclick = () => {
                    d.page = +b.dataset.pg;
                    this.render(out, d);
                    const l = out.querySelector('[data-l="list"]');
                    if (l) l.scrollIntoView({ block: 'nearest' });
                    // ближе к концу загруженного — догружаем; у показанной страницы — блокировки и уровни
                    if (d.scan) this.pump(d.scan);
                })
        );
        const wx = out.querySelector('[data-a="weak"]');
        if (wx)
            wx.onchange = () => {
                d.showWeak = wx.checked;
                d.page = 0;
                this.render(out, d);
                if (d.scan) this.pump(d.scan);
            };
        const bx = out.querySelector('[data-a="ban"]');
        if (bx)
            bx.onchange = () => {
                d.hideBan = bx.checked;
                d.page = 0;
                this.render(out, d);
                if (d.scan) this.pump(d.scan);
            };
        const kb = out.querySelector('[data-a="chkban"]');
        if (kb)
            kb.onclick = () => {
                const S = d.scan;
                if (!S) return;
                // заново: записи о блокировках и проверки по нику
                S.banRows = null;
                S.probed.clear();
                S.forceBan = true;
                S.banFirst = true;
                // идёт загрузка — ставим её на паузу (продолжится после проверки)
                if (S.loading) {
                    this._gen++;
                    S.loading = false;
                    S.again = false;
                    this.analyze(S);
                }
                this.pump(S);
            };
        out.querySelectorAll('.vdl-nick').forEach(el => copyNick(el, el.dataset.nick));
        out.querySelectorAll('.vdl-idchip').forEach(
            el =>
                (el.onclick = e => {
                    e.stopPropagation();
                    const v = el.dataset.cmd || el.dataset.id;
                    navigator.clipboard.writeText(v).then(
                        () => toast((el.dataset.cmd ? 'Команда скопирована: ' : 'ID скопирован: ') + v),
                        () => toast('Не удалось скопировать', 'err')
                    );
                })
        );
        out.querySelectorAll('[data-an]').forEach(b => (b.onclick = () => Panel.open('nick', b.dataset.an, { stack: true })));
        out.querySelectorAll('[data-ip]').forEach(b => (b.onclick = () => Panel.open('ip', b.dataset.ip, { stack: true })));
        const copy = (list, what) =>
            navigator.clipboard.writeText(list.map(g => `${g.nick}${g.level != null ? ` (ур. ${g.level})` : ''} — ${[...g.ips].join(', ')}${g.why.length ? ' — ' + g.why.join(', ') : ''} — «${g.sample.slice(0, 80)}»`).join('\n')).then(
                () => toast(`Скопировано: ${what}`),
                () => toast('Не удалось скопировать', 'err')
            );
        const cb = out.querySelector('[data-a="copyb"]');
        if (cb) cb.onclick = () => (bots.length ? copy(bots, `${bots.length} ботов`) : toast('Похожих на ботов нет', 'info'));
        const ca = out.querySelector('[data-a="copy"]');
        if (ca) ca.onclick = () => copy(arr, `${arr.length} ников`);
    },
    // разметка «Что ловить» — общая для отдельного окна и вкладки в «Настройках»
    cfgForm(c) {
        const chats = Bots.chats(c);
        return `<div class="sub" style="margin-bottom:6px">Фразы ботов — по одной в строке</div>
              <textarea class="inp" data-k="phrases" rows="8" style="width:100%;resize:vertical">${U.esc(c.phrases)}</textarea>
              <div class="sec"><h4>Признаки бота</h4><div class="card">
                <div class="vdl-mrow"><span class="nm">Уровень не выше</span><input class="inp" type="number" min="0" max="99" data-k="level" value="${c.level}" style="width:70px"></div>
                <div class="vdl-mrow"><span class="nm">Аккаунтов с одного IP от</span><input class="inp" type="number" min="2" max="50" data-k="minAcc" value="${c.minAcc}" style="width:70px"></div>
                <div class="vdl-mrow"><input type="checkbox" data-k="levels" ${c.levels ? 'checked' : ''} style="width:18px;height:18px"><span class="nm">Проверять уровень</span></div>
                <div class="vdl-mrow"><input type="checkbox" data-k="fuzzy" ${c.fuzzy ? 'checked' : ''} style="width:18px;height:18px"><span class="nm">Похожие написания <span class="muted">(тeлеграм латиницей, т е л е г р а м — дольше)</span></span></div>
                <div class="vdl-mrow"><input type="checkbox" data-k="marks" ${c.marks ? 'checked' : ''} style="width:18px;height:18px"><span class="nm">Пометки в таблице логов</span></div>
                <div class="vdl-mrow"><input type="checkbox" data-k="hideBanned" ${c.hideBanned ? 'checked' : ''} style="width:18px;height:18px"><span class="nm">Скрывать заблокированных</span></div>
              </div></div>
              <div class="sec"><h4>Где искать</h4><div class="card">${
                  Bots.allChats().length || chats.fallback
                      ? [...Bots.allChats(), ...(chats.fallback ? chats.filter(x => !Bots.allChats().some(y => y.id === x.id)) : [])]
                            .map(x => `<div class="vdl-mrow"><input type="checkbox" data-chat="${U.esc(x.id)}" ${chats.some(y => y.id === x.id) ? 'checked' : ''}><span class="nm">${U.esc(x.name)}</span><span class="muted">#${U.esc(x.id)}</span></div>`)
                            .join('')
                      : '<div class="vdl-mrow"><span class="nm muted">Категории чатов появятся, когда откроешь их в логах</span></div>'
              }</div></div>`;
    },
    // значения формы → botCfg (root — окно или вкладка с cfgForm)
    cfgRead(root, c) {
        const v = k => root.querySelector(`[data-k="${k}"]`);
        const ch = [...root.querySelectorAll('[data-chat]')];
        return {
            phrases: v('phrases').value,
            level: Math.max(0, parseInt(v('level').value, 10) || 0),
            minAcc: Math.max(2, parseInt(v('minAcc').value, 10) || 3),
            levels: v('levels').checked,
            fuzzy: v('fuzzy').checked,
            marks: v('marks').checked,
            hideBanned: v('hideBanned').checked,
            chats: ch.length ? ch.filter(x => x.checked).map(x => x.dataset.chat) : c.chats,
            // «Реклама» уже была в списке — снятая галочка остаётся снятой
            adAdded: !!(c.adAdded || ch.some(x => Bots.isAd(CATS[x.dataset.chat] || '')))
        };
    },
    settings() {
        const c = Bots.cfg();
        if (this.cfgScrim) this.cfgScrim.remove();
        const scrim = (this.cfgScrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:#f5a524;width:34px;height:34px;border-radius:10px">${icon('spark', 16)}</span>
              <div><div class="m-title">Что ловить</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              ${this.cfgForm(c)}
              <div class="btns" style="margin-top:10px"><button class="btn" data-a="def">Сбросить фразы</button><span style="flex:1"></span><button class="btn pri" data-a="save">Сохранить</button></div>
            </div></div></div>`)
        ));
        const close = () => {
            scrim.remove();
            this.cfgScrim = null;
        };
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        scrim.querySelector('[data-a="def"]').onclick = () => (scrim.querySelector('[data-k="phrases"]').value = Bots.DEF.phrases);
        scrim.querySelector('[data-a="save"]').onclick = () => {
            Store.set('botCfg', this.cfgRead(scrim, c));
            Bots.reset();
            toast('Сохранено');
            close();
            LogsPage.refreshMarks();
        };
    }
};

// свой ползунок прокрутки страницы: шире стандартного, тянется зажатой ЛКМ, клик по полосе — переход туда
const Rail = {
    // выключили в «Настройках»: полоса скрыта, обычная прокрутка браузера
    set(on) {
        this.paused = !on;
        if (!this.el) return on && this.start();
        document.documentElement.classList.toggle('vdl-rail-on', on);
        dispatchEvent(new Event('resize'));
    },
    start() {
        if (this.el) return;
        const el = (this.el = document.createElement('div'));
        el.className = 'vdl-rail';
        el.innerHTML = '<b></b>';
        document.body.appendChild(el);
        document.documentElement.classList.add('vdl-rail-on');
        const th = el.querySelector('b');
        const D = document.documentElement;
        const sync = () => {
            const h = innerHeight,
                H = D.scrollHeight;
            el.hidden = Rail.paused || H <= h + 2;
            if (el.hidden) return;
            const tH = Math.max(48, (h * h) / H);
            th.style.height = tH + 'px';
            th.style.top = ((h - tH) * scrollY) / (H - h) + 'px';
        };
        let raf = 0;
        const later = () => raf || (raf = requestAnimationFrame(() => ((raf = 0), sync())));
        addEventListener('scroll', later, { passive: true });
        addEventListener('resize', later);
        new ResizeObserver(later).observe(document.body);
        // перетаскивание: страница идёт за мышью
        el.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            e.preventDefault();
            const h = innerHeight,
                H = D.scrollHeight,
                tH = th.offsetHeight;
            const k = (H - h) / Math.max(1, h - tH);
            // сайт включает плавную прокрутку (scroll-behavior: smooth) — при перетаскивании страница должна идти сразу за мышью, без догоняющей анимации (в Edge особенно заметно)
            const sb = D.style.scrollBehavior;
            D.style.scrollBehavior = 'auto';
            const go = y => scrollTo({ top: y, behavior: 'instant' });
            if (e.target !== th) go(((e.clientY - tH / 2) * (H - h)) / Math.max(1, h - tH));
            const y0 = e.clientY,
                s0 = scrollY;
            el.classList.add('drag');
            el.setPointerCapture(e.pointerId);
            let raf2 = 0,
                ly = 0;
            // одна прокрутка на кадр: частые события мыши не забивают отрисовку
            const mv = ev => {
                ly = ev.clientY;
                raf2 = raf2 || requestAnimationFrame(() => ((raf2 = 0), go(s0 + (ly - y0) * k)));
            };
            const up = () => {
                D.style.scrollBehavior = sb;
                el.classList.remove('drag');
                el.removeEventListener('pointermove', mv);
                el.removeEventListener('pointerup', up);
                el.removeEventListener('pointercancel', up);
            };
            el.addEventListener('pointermove', mv);
            el.addEventListener('pointerup', up);
            el.addEventListener('pointercancel', up);
        });
        // колесо над ползунком браузер и так передаёт странице — своё не добавляем (в Edge выходила двойная прокрутка рывками)
        sync();
    }
};

// общее окно «Настройки» (шестерёнка в шапке): вкладки, всё сохраняется сразу при изменении
// доступ к админ-категориям логов: проверяется после обновления скрипта (и раз в 12 часов). Нет доступа — предлагаем скрыть
// «Админ-действия», «Связи» и «Наказания»; сравнение тогда считает обоих игроками
const AdmGate = {
    hidden: () => Store.get('admHide', false) === true,
    // админ-категории точно недоступны (или скрыты) — их не запрашиваем
    none() {
        const s = Store.get('admAccess', null);
        return ADM_HIDE || !!(s && s.ok === false);
    },
    apply() {
        ADM_HIDE = this.hidden();
        HAS.adm = !ADM_HIDE;
        const b = LogsPage.head && LogsPage.head.querySelector('[data-a="adm"]');
        if (b) b.style.display = ADM_HIDE ? 'none' : '';
    },
    set(v) {
        Store.set('admHide', !!v);
        this.apply();
    },
    async probe() {
        const act = (AdminView.resolve().find(x => x.k === 'act' && x.id) || { id: '41' }).id;
        const now = Date.now();
        try {
            await Api.page({ category_id__exact: act, time__gte: new Date(now - 60e3).toISOString(), time__lte: new Date(now).toISOString() }, 0, () => true);
            return true;
        } catch (e) {
            return e.noAccess ? false : null;
        }
    },
    async check() {
        const st = Store.get('admAccess', null);
        if (st && st.v === VERSION && Date.now() - st.at < 12 * 3600e3) return;
        const ok = await this.probe();
        if (ok == null) return;
        Store.set('admAccess', { v: VERSION, ok, at: Date.now() });
        if (ok && this.hidden()) {
            this.set(false);
            toast('Появился доступ к админ-категориям логов — «Админ-действия» снова видны');
        } else if (!ok && !this.hidden() && Store.get('admAsked', '') !== VERSION) this.ask();
    },
    ask() {
        Store.set('admAsked', VERSION);
        const t = U.h(`<div class="toast stay" style="--c:#f5a524;flex-direction:column;align-items:stretch;gap:8px;max-width:380px">
            <div style="display:flex;gap:12px;align-items:center"><span class="ti">${icon('lock', 18)}</span><span>Нет доступа к админ-категориям логов</span></div>
            <div class="sub" style="font-weight:500;font-size:12px;opacity:.8">Скрыть «Админ-действия», а в аналитике «Связи» и «Наказания»? Вернуть можно в настройках.</div>
            <div style="display:flex;gap:6px;justify-content:flex-end"><button class="btn" data-a="keep">Оставить</button><button class="btn pri" data-a="hide">Скрыть</button></div></div>`);
        const done = () => t.remove();
        t.querySelector('[data-a="keep"]').onclick = done;
        t.querySelector('[data-a="hide"]').onclick = () => {
            this.set(true);
            done();
            toast('Скрыто. Вернуть — в настройках, вкладка «Вид»');
        };
        Layer.root().querySelector('.toasts').appendChild(t);
    }
};

const SettingsUI = {
    tabs() {
        return [
            ['view', 'Вид'],
            ['mark', 'Подсветка'],
            HAS.adm && ['adm', 'Админ-действия'],
            HAS.bot && typeof BotView !== 'undefined' && ['bot', 'Боты'],
            HAS.an && ['sus', 'Подозрительное'],
            ['jr', 'Журнал']
        ].filter(Boolean);
    },
    chk(attr, label, on, extra = '') {
        return `<label class="vdl-mrow" style="cursor:pointer"><input type="checkbox" ${attr} ${on ? 'checked' : ''} style="width:18px;height:18px"><span class="nm">${label}</span>${extra}</label>`;
    },
    open() {
        Layer.closeModals();
        const tabs = this.tabs();
        let cur = Store.get('cfgTab', 'view');
        if (!tabs.some(t => t[0] === cur)) cur = tabs[0][0];
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('spark', 16)}</span>
              <div><div class="m-title">Настройки</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="seg vdl-tabs" data-g="cfgtab" style="display:flex;flex-wrap:wrap;margin-bottom:10px">${tabs.map(t => `<button data-v="${t[0]}">${t[1]}</button>`).join('')}</div>
              <div data-body></div>
            </div></div></div>`)
        );
        const body = scrim.querySelector('[data-body]');
        const show = k => {
            cur = k;
            Store.set('cfgTab', k);
            scrim.querySelectorAll('[data-g="cfgtab"] button').forEach(b => b.classList.toggle('on', b.dataset.v === k));
            body.innerHTML = this[k]();
            this[k + 'Bind'](body, () => show(k));
        };
        scrim.querySelectorAll('[data-g="cfgtab"] button').forEach(b => (b.onclick = () => show(b.dataset.v)));
        const close = () => scrim.remove();
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        show(cur);
        return scrim;
    },
    // ---- Вид
    view() {
        const c = LogsPage.cfg();
        return `<div class="card">
          <div class="vdl-mrow"><span class="nm">Размер текста в окнах</span><select class="inp" data-fs style="width:auto">${['Обычный', '+1', '+2', '+3'].map((t, i) => `<option value="${i}" ${Number(Store.get('fs', 0)) === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          ${this.chk('data-money', 'Деньги с разделителями (1 000 000)', c.money)}
          ${this.chk('data-rail', 'Большая полоса прокрутки', Store.get('rail', true))}
          ${this.chk('data-nav', 'Кнопки ⤓ / Вперёд в шапке таблицы', Store.get('navBtns', true))}
          ${this.chk('data-bigcat', 'Большой список категорий с закреплением ★', Store.get('bigCats', true))}
          ${this.chk('data-newlook', 'Новый вид аналитики и админ-действий', NewLook.on())}
          ${this.chk('data-admhide', 'Скрыть «Админ-действия», «Связи» и «Наказания»', AdmGate.hidden(), (Store.get('admAccess', null) || {}).ok === false ? '<span class="sub" style="margin-left:auto">нет доступа к админ-категориям</span>' : '')}
        </div>`;
    },
    viewBind(root) {
        root.querySelector('[data-fs]').onchange = e => {
            Store.set('fs', Number(e.target.value) || 0);
            Layer.fs();
        };
        root.querySelector('[data-money]').onchange = e => {
            Store.set('mark', Object.assign({}, LogsPage.cfg(), { money: e.target.checked }));
            LogsPage.decorate();
        };
        root.querySelector('[data-rail]').onchange = e => {
            Store.set('rail', e.target.checked);
            Rail.set(e.target.checked);
        };
        root.querySelector('[data-nav]').onchange = e => {
            Store.set('navBtns', e.target.checked);
            LogsPage.navBtns();
        };
        root.querySelector('[data-newlook]').onchange = e => NewLook.set(e.target.checked);
        root.querySelector('[data-bigcat]').onchange = e => {
            Store.set('bigCats', e.target.checked);
            LogsPage.catPins();
        };
        root.querySelector('[data-admhide]').onchange = e => AdmGate.set(e.target.checked);
    },
    // ---- Подсветка
    mark() {
        const c = LogsPage.cfg();
        const row = (k, name) => `<div class="vdl-mrow"><input type="checkbox" data-k="${k}" ${c[k].on ? 'checked' : ''} style="width:18px;height:18px"><span class="nm">${name}</span><input type="color" data-col="${k}" value="${c[k].col}"></div>`;
        return `<div class="card">${row('ip', 'Повтор IP-адресов')}${row('nick', 'Повтор ников')}${row('dev', 'Повтор устройств (APPMDID)')}</div>`;
    },
    markBind(root) {
        root.querySelectorAll('input').forEach(i =>
            i.addEventListener('change', () => {
                const n = Object.assign({}, LogsPage.cfg());
                ['ip', 'nick', 'dev'].forEach(k => (n[k] = { on: root.querySelector(`[data-k="${k}"]`).checked, col: root.querySelector(`[data-col="${k}"]`).value }));
                Store.set('mark', n);
                LogsPage.decorate();
            })
        );
    },
    // ---- Админ-действия: тот же Store('adminOff'), что и зачёркивание строк в отчёте
    adm() {
        const off = AdminView.off();
        return `<div class="sec"><h4>Периоды поиска</h4><div class="card">${(() => {
              const c = AdminView.perCfg();
              const fmt = r => r.map(d => d.split('-').reverse().slice(0, 2).join('.')).join(' — ');
              const wd = (attr, v) => `<select class="inp" ${attr} style="width:auto">${AdminView.WD.map((w, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${w}</option>`).join('')}</select>`;
              return (
                  AdminView.PER_KEYS.map(([k, nm]) => this.chk(`data-pk="${k}"`, nm, !c.hide.includes(k))).join('') +
                  c.own.map((x, i) => `<div class="vdl-mrow"><span class="nm">${U.esc(AdminView.ownName(x))}<span class="sub" style="margin-left:8px">сейчас ${fmt(AdminView.ownRange(x))}</span></span><button class="icon-btn" data-own-x="${i}" title="Убрать">${icon('x', 14)}</button></div>`).join('') +
                  `<div class="vdl-mrow vdl-per-add"><span class="nm">Свой:</span>с ${wd('data-pf', 4)} по ${wd('data-pt', 3)}<select class="inp" data-pc style="width:auto"><option value="">прошлый полный</option><option value="1">текущий, по сегодня</option></select><input class="inp" data-pn maxlength="20" placeholder="Название" style="width:110px"><button class="btn" data-a="padd">${icon('check', 13)}Добавить</button></div><div class="sub" data-pprev style="padding:6px 2px 2px"></div>`
              );
          })()}</div></div>
          <div class="sec"><h4>Что считать</h4><div class="card">${COUNT_TYPES.map(t => this.chk(`data-t="${t.k}"`, U.esc(t.name), !off.types.has(t.k))).join('')}</div></div>
          <div class="btns" style="margin-top:10px">${off.types.size ? '<button class="btn" data-a="all">Все</button>' : ''}${off.types.size || off.cats.size ? '<button class="btn" data-a="reset">Сбросить</button>' : ''}<span style="flex:1"></span><button class="btn" data-a="cats">Категории…</button></div>`;
    },
    admBind(root, again) {
        // открытый отчёт перерисовываем, чтобы число сразу совпало с галочками
        const sync = () => {
            try {
                const o = AdminView.scrim && AdminView.scrim.querySelector('.vdl-out');
                if (o && AdminView.last && o.childElementCount) AdminView.render(o, AdminView.last);
            } catch {
                /* отчёт обновится при следующем открытии */
            }
        };
        root.querySelectorAll('[data-t]').forEach(i =>
            i.addEventListener('change', () => {
                const o = AdminView.off();
                i.checked ? o.types.delete(i.dataset.t) : o.types.add(i.dataset.t);
                Store.set('adminOff', { cats: [...o.cats], types: [...o.types] });
                sync();
                again();
            })
        );
        const all = root.querySelector('[data-a="all"]');
        if (all)
            all.onclick = () => {
                Store.set('adminOff', { cats: [...AdminView.off().cats], types: [] });
                sync();
                again();
            };
        const rs = root.querySelector('[data-a="reset"]');
        if (rs)
            rs.onclick = () => {
                Store.set('adminOff', { cats: [], types: [] });
                sync();
                again();
            };
        root.querySelector('[data-a="cats"]').onclick = () => AdminView.settings();
        // периоды поиска: в открытом окне кнопки обновляются сразу
        const perSave = c => {
            Store.set('admPer', c);
            if (AdminView._drawPer && AdminView.scrim && AdminView.scrim.isConnected) AdminView._drawPer();
            again();
        };
        root.querySelectorAll('[data-pk]').forEach(i =>
            i.addEventListener('change', () => {
                const c = AdminView.perCfg();
                c.hide = c.hide.filter(k => k !== i.dataset.pk).concat(i.checked ? [] : [i.dataset.pk]);
                if (c.hide.length >= AdminView.PER_KEYS.length && !c.own.length) return (i.checked = true), toast('Оставь хотя бы один период', 'err');
                perSave(c);
            })
        );
        root.querySelectorAll('[data-own-x]').forEach(
            b =>
                (b.onclick = () => {
                    const c = AdminView.perCfg();
                    c.own.splice(+b.dataset.ownX, 1);
                    perSave(c);
                })
        );
        const nw = () => ({ f: +root.querySelector('[data-pf]').value, t: +root.querySelector('[data-pt]').value, cur: !!root.querySelector('[data-pc]').value, name: root.querySelector('[data-pn]').value.trim() });
        const prev = () => {
            const r = AdminView.ownRange(nw());
            root.querySelector('[data-pprev]').textContent = `Сегодня это ${r.map(d => d.split('-').reverse().join('.')).join(' — ')}`;
        };
        root.querySelectorAll('.vdl-per-add select').forEach(x => (x.onchange = prev));
        prev();
        root.querySelector('[data-a="padd"]').onclick = () => {
            const c = AdminView.perCfg();
            if (c.own.length >= 6) return toast('Своих периодов — не больше 6', 'err');
            c.own.push(nw());
            perSave(c);
            toast('Период добавлен');
        };
    },
    // ---- Боты
    bot() {
        return BotView.cfgForm(Bots.cfg()) + `<div class="btns" style="margin-top:10px"><button class="btn" data-a="def">Сбросить фразы</button></div>`;
    },
    botBind(root) {
        const c = Bots.cfg();
        const save = () => {
            Store.set('botCfg', BotView.cfgRead(root, c));
            Bots.reset();
            LogsPage.refreshMarks();
        };
        root.querySelectorAll('input, textarea').forEach(i => i.addEventListener('change', save));
        root.querySelector('[data-a="def"]').onclick = () => {
            root.querySelector('[data-k="phrases"]').value = Bots.DEF.phrases;
            save();
        };
    },
    // ---- Подозрительное
    sus() {
        const off = new Set(Store.get('susOff', []));
        return `<div class="card">${SUS.map(x => this.chk(`data-s="${x.k}"`, U.esc(x.name), !off.has(x.k), `<span style="width:11px;height:11px;border-radius:50%;flex:none;background:${x.c}"></span>`)).join('')}
          <div class="vdl-mrow"><span class="nm">Крупная передача от</span><input class="inp" type="number" min="1" step="1000" data-big value="${+Store.get('bigTrade', 1000000) || 1000000}" style="width:120px"></div></div>`;
    },
    susBind(root) {
        root.querySelectorAll('[data-s]').forEach(i =>
            i.addEventListener('change', () => {
                const off = new Set(Store.get('susOff', []));
                i.checked ? off.delete(i.dataset.s) : off.add(i.dataset.s);
                Store.set('susOff', [...off]);
            })
        );
        root.querySelector('[data-big]').addEventListener('change', e => {
            const v = Math.max(1, Math.round(+e.target.value) || 1000000);
            e.target.value = v;
            Store.set('bigTrade', v);
        });
    },
    // ---- Журнал
    jr() {
        return `<div class="card">
          <div class="vdl-mrow"><span class="nm">Порядок записей</span><span class="seg" style="display:inline-flex" data-g="jord"><button data-v="0">Сначала новые</button><button data-v="1">Сначала старые</button></span></div>
          ${this.chk('data-snd', 'Звук, когда поиск готов', Store.get('ntfSound', true))}
          ${this.chk('data-ntf', 'Уведомление, когда поиск готов', Store.get('ntfPush', true))}
        </div>`;
    },
    jrBind(root) {
        const g = root.querySelector('[data-g="jord"]');
        const mark = () => g.querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!Store.get('jrAsc', false)));
        g.querySelectorAll('button').forEach(b => (b.onclick = () => (Store.set('jrAsc', b.dataset.v === '1'), mark())));
        mark();
        root.querySelector('[data-snd]').onchange = e => Store.set('ntfSound', e.target.checked);
        root.querySelector('[data-ntf]').onchange = e => Store.set('ntfPush', e.target.checked);
    }
};

const LogsPage = {
    // настройки подсветки: тип → вкл и базовый цвет. По умолчанию только IP
    DEF: { ip: { on: true, col: '#3aa0ff' }, nick: { on: true, col: '#2fbf71' }, dev: { on: false, col: '#a970ff' }, money: true },
    cfg() {
        // цветные ники включаются у всех один раз (раньше подсветка ников была выключена по умолчанию)
        if (!Store.get('nickCol1', false)) {
            Store.set('nickCol1', true);
            const m = Store.get('mark', {});
            Store.set('mark', Object.assign({}, m, { nick: Object.assign({}, m.nick, { on: true }) }));
        }
        const c = Store.get('mark', {});
        return {
            ip: Object.assign({}, this.DEF.ip, c.ip),
            nick: Object.assign({}, this.DEF.nick, c.nick),
            dev: Object.assign({}, this.DEF.dev, c.dev),
            money: c.money !== false
        };
    },
    start(info) {
        const srv = Api.server();
        if (srv) Store.set('server', srv);
        Layer.accent(info);
        const acc = info.accent || '#e5484d';
        // светлый акцент (жёлтый и т. п.) — тёмный текст на кнопках шапки
        const accTx = (h => {
            const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h);
            return m && (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255 > 0.6 ? '#1a1205' : '#fff';
        })(acc);
        // кнопки — в шапке сайта рядом с «Black Log · сервер»; без шапки — внизу слева
        const head = (this.head = document.createElement('span'));
        head.className = 'vdl-head';
        head.innerHTML = [
            HAS.an && `<button type="button" class="vdl-hbtn" data-a="an" title="Аналитика по игроку, ID, IP и устройству">${icon('shield', 14)}<span class="lbl">Аналитика</span></button>`,
            `<button type="button" class="vdl-hbtn vdl-hadm" data-a="adm" title="Подсчёт админ-действий по нику администратора за период">${icon('lock', 14)}<span class="lbl">Админ-действия</span></button>`,
            HAS.bot && `<button type="button" class="vdl-hbtn vdl-hbot" data-a="bot" title="Поиск ботов: реклама, аккаунты с одного IP, низкий уровень">${icon('bot', 14)}<span class="lbl">Боты</span></button>`,
            HAS.cmp && `<button type="button" class="vdl-hbtn vdl-hcmp" data-a="cmp" title="Сравнить двух игроков или админов: общие IP и устройства, расстояние между IP, передачи">${icon('users', 14)}<span class="lbl">Сравнение</span></button>`,
            `<button type="button" class="vdl-hbtn vdl-hcog" data-a="cog" title="Настройки">${icon('spark', 14)}</button>`
        ]
            .filter(Boolean)
            .join('');
        const hb = (k, fn) => {
            const b = head.querySelector(`[data-a="${k}"]`);
            if (b) b.onclick = fn;
        };
        hb('an', () => Panel.open());
        hb('adm', () => AdminView.open());
        hb('bot', () => BotView.open());
        hb('cmp', () => CompareView.open());
        head.querySelector('[data-a="cog"]').onclick = () => this.settings();
        this.placeHead();
        const st = document.createElement('style');
        st.textContent = `.vdl-head { display: inline-flex; flex: none; align-items: center; gap: 6px; margin: 0 auto 0 12px; vertical-align: middle; }
.vdl-head.float { position: fixed; left: 18px; bottom: 18px; z-index: 2147483000; margin: 0; }
.vdl-hbtn { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border-radius: 999px; border: 0; font: 700 12.5px/1 Inter, "Segoe UI", system-ui, sans-serif; color: #fff; cursor: pointer; white-space: nowrap;
  background: linear-gradient(135deg, ${acc}, color-mix(in srgb, ${acc} 55%, #3aa0ff)); box-shadow: 0 6px 16px -8px ${acc}; }
.vdl-hbtn:hover { filter: brightness(1.1); }
.vdl-hbtn[data-a="an"] { color: ${accTx}; }
/* узкое окно: в шапке только иконки, чтобы не сжимать «Black Log» и «Выйти» */
@media (max-width: 1200px) { .vdl-hbtn .lbl { display: none; } .vdl-hbtn { padding: 0 9px; } .vdl-head { margin: 0 auto 0 8px; } }
.vdl-hadm { background: linear-gradient(135deg, color-mix(in srgb, ${acc} 55%, #7a5cff), #7a5cff); box-shadow: 0 6px 16px -8px #7a5cff; }
.vdl-hbot { background: linear-gradient(135deg, #f5a524, #e5484d); box-shadow: 0 6px 16px -8px #f5a524; }
.vdl-hcmp { background: linear-gradient(135deg, #2fbf71, #1f9fb0); box-shadow: 0 6px 16px -8px #2fbf71; }
.vdl-bot { display: inline-flex; align-items: center; margin-left: 8px; padding: 1px 8px; vertical-align: middle; border-radius: 7px; font-size: 11.5px; font-weight: 750; color: #fff; background: color-mix(in srgb, #e5484d 75%, #f5a524); cursor: help; }
.vdl-multi { display: inline-flex; align-items: center; margin-left: 6px; padding: 0 6px; height: 18px; vertical-align: middle; border-radius: 999px; font-size: 11px; font-weight: 800; color: #1a1205; background: #f5a524; cursor: help; }
.vdl-hcog { padding: 0 8px; background: rgba(255,255,255,.08); border: 1px solid color-mix(in srgb, ${acc} 40%, transparent); box-shadow: none; }
.vdl-hcog:hover { background: ${acc}; }
.vdl-mini { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; margin-left: 6px; vertical-align: middle; border-radius: 6px; border: 1px solid color-mix(in srgb, ${acc} 45%, transparent); background: color-mix(in srgb, ${acc} 16%, transparent); color: #fff; font-size: 11px; cursor: pointer; opacity: .9; }
.vdl-mini:hover { opacity: 1; background: ${acc}; }
.vdl-wait { background: radial-gradient(circle at 50% 46%, color-mix(in srgb, ${acc} 7%, rgba(9,11,16,.78)), rgba(5,6,9,.86)) !important; backdrop-filter: blur(6px) saturate(1.15) !important; opacity: 1 !important; }
.vdl-wait * { background-color: transparent !important; }
.vdl-wait-t { color: #eef0f4 !important; font: 800 22px/1.3 Inter, "Segoe UI", system-ui, sans-serif !important; letter-spacing: .06em; text-shadow: 0 0 26px color-mix(in srgb, ${acc} 70%, transparent), 0 2px 10px rgba(0,0,0,.6) !important; }
.vdl-wait [class*="spin"], .vdl-wait [class*="load"], .vdl-wait svg { color: ${acc} !important; stroke: ${acc} !important; border-color: ${acc} !important; border-right-color: transparent !important; filter: drop-shadow(0 0 10px color-mix(in srgb, ${acc} 60%, transparent)); }
.vdl-hl.vdl-solo { background: rgba(255,255,255,.13); box-shadow: inset 0 0 0 1px rgba(255,255,255,.3); }
td[data-hk] { white-space: normal; }
td[data-hk] .vdl-hl, td[data-hk] > a { white-space: nowrap; }
td.vdl-uuid { font-size: 11px; white-space: nowrap; cursor: help; }
.vdl-uuidv { display: inline-block; max-width: 92px; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
.vdl-hl { border-radius: 7px; padding: 2px 8px; font-weight: 600; transition: box-shadow .12s, filter .12s; }
.vdl-hl.hot { filter: brightness(1.3); box-shadow: 0 0 0 2px #fff7; }
.vdl-cnt { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 18px; margin-left: 6px; padding: 0 5px; vertical-align: middle; border-radius: 999px; font-size: 11px; font-weight: 800; color: #fff; cursor: pointer; }
.vdl-done { text-decoration: line-through; }
tr.vdl-done { opacity: .45; }
.vdl-dates { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 6px; margin: 0 0 10px; }
.vdl-dates button { height: 28px; padding: 0 11px; border-radius: 8px; font-weight: 650; font-size: 12px; line-height: 1; font-family: inherit; color: #fff; border: 1px solid color-mix(in srgb, ${acc} 40%, transparent); background: color-mix(in srgb, ${acc} 14%, transparent); cursor: pointer; }
.vdl-dates button:hover { background: ${acc}; }
.vdl-split { flex: 0 0 10px; align-self: flex-start; position: sticky; top: 44px; height: calc(100vh - 44px); margin: 0 -6px 0 2px; cursor: col-resize; z-index: 5; touch-action: none; }
.vdl-split[hidden] { display: none; }
/* шапка таблицы — поверх ников и значков строк при прокрутке */
#log-table thead, #log-table thead th { z-index: 6 !important; }
#log-table tbody td { position: relative; z-index: 0; }
.vdl-nav { display: inline-flex; gap: 4px; margin-right: 6px; vertical-align: middle; }
.vdl-nav button { height: 22px; min-width: 24px; padding: 0 7px; border-radius: 7px; border: 1px solid color-mix(in srgb, ${acc} 45%, transparent); background: color-mix(in srgb, ${acc} 18%, rgba(10,11,15,.8)); color: #fff; font: 700 11.5px/1 Inter, "Segoe UI", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
.vdl-nav button:hover { background: ${acc}; color: ${accTx}; }
/* свой ползунок прокрутки: широкий, тянется мышью */
html.vdl-rail-on { scrollbar-width: none !important; }
html.vdl-rail-on::-webkit-scrollbar { width: 0 !important; height: 0 !important; }
.vdl-rail { position: fixed; top: 0; right: 0; bottom: 0; width: 16px; z-index: 2147482000; background: rgba(0,0,0,.18); touch-action: none; }
.vdl-rail[hidden] { display: none; }
.vdl-rail b { position: absolute; right: 2px; width: 12px; min-height: 48px; border-radius: 8px; background: color-mix(in srgb, ${acc} 70%, transparent); box-shadow: 0 0 0 1px rgba(0,0,0,.35); cursor: grab; transition: width .12s, background .12s; }
.vdl-rail:hover b, .vdl-rail.drag b { width: 14px; right: 1px; background: ${acc}; }
.vdl-rail.drag b { cursor: grabbing; }
.vdl-split::after { content: ""; position: absolute; left: 4px; top: 50%; width: 3px; height: 36px; margin-top: -18px; border-radius: 3px; background: rgba(255,255,255,.22); transition: background .12s, height .12s; }
.vdl-split:hover::after, .vdl-split.drag::after { background: ${acc}; height: 56px; margin-top: -28px; }
html.vdl-bigcat body:has(#log-filter-form .multiselect.is-open) .vdl-split { visibility: hidden; }
/* открыт список категорий — уведомления VERDICT не закрывают его */
html.vdl-bigcat body:has(#log-filter-form .multiselect.is-open) #vdl-layer { visibility: hidden; }
.vdl-split.drag { cursor: col-resize; }
/* открыт список категорий — панель не обрезает его (он шире панели) */
html.vdl-bigcat body :is(#log-filter, #log-filter-section, #log-filter-form):has(.multiselect.is-open) { overflow: visible !important; }
/* «Категория»: большой список в три колонки поверх таблицы, закреплённые — сверху */
html.vdl-bigcat body #log-filter-form .multiselect { --ms-max-height: min(62vh, 660px); }
html.vdl-bigcat body #log-filter-form .multiselect-dropdown { left: auto !important; right: 0 !important; width: min(660px, calc(100vw - 40px)) !important; max-height: min(62vh, 660px) !important; overflow-y: auto !important; border: 1px solid rgba(255,255,255,.16) !important; border-radius: 12px !important; padding: 8px !important; z-index: 2147483000 !important; scrollbar-width: thin; }
html.vdl-bigcat body #log-filter-form .multiselect-options { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
html.vdl-bigcat body #log-filter-form .multiselect-option { position: relative; border-radius: 8px; padding: 7px 28px 7px 10px !important; font-size: 13px; line-height: 1.25; min-height: 0 !important; border: 1px solid rgba(255,255,255,.07) !important; background: rgba(255,255,255,.025) !important; transition: none !important; }
html.vdl-bigcat body #log-filter-form .multiselect-option.is-pointed { background: rgba(255,255,255,.09) !important; border-color: rgba(255,255,255,.22) !important; }
html.vdl-bigcat body #log-filter-form .multiselect-option.is-selected { background: ${acc} !important; border-color: ${acc} !important; color: ${accTx} !important; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="any"] { order: -2; grid-column: 1 / -1; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin"] { order: -1; border-color: color-mix(in srgb, ${acc} 55%, transparent) !important; background: color-mix(in srgb, ${acc} 13%, transparent) !important; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="unpin"] { order: -1; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin2"] { border-color: color-mix(in srgb, ${acc} 55%, transparent) !important; background: color-mix(in srgb, ${acc} 13%, transparent) !important; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin2"] .vdl-pin { opacity: 1; color: #ffc940; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin"].is-pointed { background: color-mix(in srgb, ${acc} 24%, transparent) !important; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin"].is-selected { background: ${acc} !important; }
html.vdl-bigcat body #log-filter-form .vdl-pin { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; font-style: normal; font-size: 13px; line-height: 1; color: rgba(232,234,238,.3); opacity: 0; cursor: pointer; }
html.vdl-bigcat body #log-filter-form .multiselect-option:hover .vdl-pin, html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin"] .vdl-pin { opacity: 1; }
html.vdl-bigcat body #log-filter-form .multiselect-option[data-vdl="pin"] .vdl-pin { color: #ffc940; }
html.vdl-bigcat body #log-filter-form .vdl-pin:hover { color: #ffc940; background: rgba(0,0,0,.3); }
@media (max-width: 700px) { html.vdl-bigcat body #log-filter-form .multiselect-dropdown { left: 0 !important; right: auto !important; width: 100% !important; } html.vdl-bigcat body #log-filter-form .multiselect-options { grid-template-columns: repeat(2, minmax(0, 1fr)); } html.vdl-bigcat body #log-filter-form .vdl-pin { opacity: 1; } }
.vdl-fx { margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,.08); display: grid; gap: 12px; }
.vdl-fx[hidden] { display: none; }
.vdl-fx-sec[hidden] { display: none; }
.vdl-fx-t { font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: rgba(232,234,238,.7); margin-bottom: 6px; }
.vdl-fx-row { display: flex; flex-wrap: wrap; gap: 6px; }
.vdl-fx-row button { height: 28px; padding: 0 10px; border-radius: 8px; font-weight: 600; font-size: 12px; line-height: 1; font-family: inherit; color: #e8eaee; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.05); cursor: pointer; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vdl-fx-row button:hover { background: color-mix(in srgb, ${acc} 30%, transparent); border-color: color-mix(in srgb, ${acc} 55%, transparent); }
.vdl-fx-row button.on { background: ${acc}; border-color: ${acc}; color: #1a1205; }
.vdl-fx-row button.ghost { border-style: dashed; background: transparent; color: rgba(232,234,238,.7); }
.vdl-fx-x { margin-left: 8px; opacity: .55; font-weight: 800; }
.vdl-fx-x:hover { opacity: 1; color: #e5484d; }
.vdl-fx-row button.pri { border-color: color-mix(in srgb, ${acc} 45%, transparent); background: color-mix(in srgb, ${acc} 16%, transparent); color: #fff; }
.vdl-trade { display: inline-flex; align-items: center; margin-left: 10px; padding: 2px 10px; vertical-align: middle; border-radius: 7px; font-size: 12px; font-weight: 700; color: #fff; cursor: pointer; background: color-mix(in srgb, ${acc} 80%, #1b6cff); box-shadow: 0 2px 8px -3px ${acc}; }
.vdl-trade:hover { filter: brightness(1.12); }
/* Bootstrap 5.3 красит ячейки светлой заливкой через inset box-shadow поверх любого фона — убираем, ячейки тёмные */
html body :is(#log-table, table.vdl-logtable) td, html body :is(#log-table, table.vdl-logtable) th { box-shadow: none !important; --bs-table-bg-type: transparent; --bs-table-bg-state: transparent; --bs-table-accent-bg: transparent; --bs-table-striped-bg: transparent; --bs-table-hover-bg: transparent; }
html body :is(#log-table, table.vdl-logtable), html body :is(#log-table, table.vdl-logtable) > tbody, html body :is(#log-table, table.vdl-logtable) > tbody > tr { background: transparent !important; --bs-table-bg: transparent; }
/* ячейки — стекло темы VERDICT (как блоки на форуме); без размытия — с длинной таблицей оно тормозит прокрутку */
html body :is(#log-table, table.vdl-logtable) { backdrop-filter: none; -webkit-backdrop-filter: none; }
html body :is(#log-table, table.vdl-logtable) > tbody > tr > td { background: var(--vd-glass, rgba(18,20,27,.42)) !important; color: #e4e6eb; }
html body :is(#log-table, table.vdl-logtable) > tbody > tr > td[colspan] { background: linear-gradient(rgba(0,0,0,.2), rgba(0,0,0,.2)), var(--vd-glass, rgba(18,20,27,.42)) !important; color: #cfd2d8; }
html body :is(#log-table, table.vdl-logtable) > tbody > tr.first-row:hover > td { background: linear-gradient(color-mix(in srgb, ${acc} 16%, transparent), color-mix(in srgb, ${acc} 16%, transparent)), var(--vd-glass, rgba(18,20,27,.42)) !important; }
/* выпадающие списки сайта (обычный select, vue-select, multiselect, choices, tom-select, listbox, автодополнение): тёмные вместо белых.
   Классы у этих компонентов свои — красим их везде, где бы фильтр ни стоял */
html body select { color-scheme: dark; }
/* «Категория» на сайте — vueform/multiselect: тёмный вместо белого */
html body .multiselect { --ms-bg: rgba(0,0,0,.35); --ms-border-color: rgba(255,255,255,.14); --ms-border-color-active: ${acc}; --ms-ring-color: color-mix(in srgb, ${acc} 30%, transparent); --ms-placeholder-color: rgba(232,234,238,.55); --ms-caret-color: #e8eaee; --ms-clear-color: #e8eaee; --ms-clear-color-hover: #fff; --ms-dropdown-bg: #14161c; --ms-dropdown-border-color: rgba(255,255,255,.12); --ms-option-color: #e8eaee; --ms-option-bg-pointed: rgba(255,255,255,.08); --ms-option-color-pointed: #fff; --ms-option-bg-selected: ${acc}; --ms-option-color-selected: #fff; --ms-option-bg-selected-pointed: ${acc}; --ms-option-color-selected-pointed: #fff; --ms-option-bg-disabled: transparent; --ms-option-color-disabled: rgba(232,234,238,.35); --ms-empty-color: rgba(232,234,238,.6); --ms-group-label-bg: #1c1f27; --ms-group-label-color: #e8eaee; --ms-tag-bg: ${acc}; --ms-tag-color: #fff; background-color: rgba(0,0,0,.35) !important; color: #e8eaee !important; border-color: rgba(255,255,255,.14) !important; }
html body .multiselect.is-active { border-color: ${acc} !important; box-shadow: 0 0 0 3px color-mix(in srgb, ${acc} 25%, transparent) !important; }
html body :is(.multiselect-search, .multiselect-tags-search) { background: transparent !important; color: #e8eaee !important; }
html body :is(.multiselect-single-label, .multiselect-single-label-text) { color: #e8eaee !important; }
html body .multiselect-placeholder { color: rgba(232,234,238,.55) !important; }
html body .multiselect-dropdown { background: #14161c !important; color: #e8eaee !important; border-color: rgba(255,255,255,.12) !important; box-shadow: 0 20px 44px -14px rgba(0,0,0,.8) !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; opacity: 1 !important; }
html body :is(.multiselect-options, .multiselect-option) { background: transparent !important; color: #e8eaee !important; }
html body .multiselect-option.is-pointed { background: rgba(255,255,255,.08) !important; color: #fff !important; }
html body .multiselect-option.is-selected, html body .multiselect-option.is-selected.is-pointed { background: ${acc} !important; color: #fff !important; }
html body .multiselect-option.is-disabled { color: rgba(232,234,238,.35) !important; }
html body :is(.multiselect-caret, .multiselect-clear-icon) { background-color: #e8eaee !important; }
/* свой тёмный список подсказок вместо системного (Edge рисует его белой пеленой) */
.vdl-dl { position: fixed; z-index: 2147483000; max-width: min(460px, 92vw); max-height: 320px; overflow: auto; background: #14161c; border: 1px solid rgba(255,255,255,.12); border-radius: 12px; box-shadow: 0 20px 44px -14px rgba(0,0,0,.8); padding: 6px; font: 14px/1.3 system-ui, sans-serif; }
.vdl-dl[hidden] { display: none; }
.vdl-dl-it { padding: 7px 10px; border-radius: 8px; color: #e8eaee; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vdl-dl-it small { margin-left: 8px; opacity: .55; }
.vdl-dl-it:hover, .vdl-dl-it.hl { background: rgba(255,255,255,.08); }
.vdl-dl-it.on { background: ${acc}; color: #fff; }
html body select, html body select option, html body select optgroup { background-color: #14161c !important; color: #e8eaee !important; }
html body select option:checked { background: ${acc} !important; color: #fff !important; }
html body :is(.vs__dropdown-toggle, .vs__dropdown-menu, .multiselect__tags, .multiselect__content-wrapper, .multiselect__input, .multiselect__single, .choices__inner, .choices__list--dropdown, .choices__list[aria-expanded], .ts-control, .ts-dropdown, .select2-selection, .select2-dropdown, .autoComplete_wrapper > ul, .dropdown-menu, [role="listbox"]):not(#vdl-layer *) { background: #14161c !important; color: #e8eaee !important; border-color: rgba(255,255,255,.12) !important; }
html body :is(.vs__dropdown-option, .multiselect__option, .choices__item--choice, .ts-dropdown .option, .select2-results__option, .autoComplete_wrapper > ul > li, .dropdown-item, [role="listbox"] [role="option"]:not(.multiselect-option)) { background: transparent !important; color: #e8eaee !important; }
html body :is(.vs__dropdown-option--highlight, .vs__dropdown-option--selected, .multiselect__option--highlight, .multiselect__option--selected.multiselect__option--highlight, .choices__item--choice.is-highlighted, .ts-dropdown .active, .select2-results__option--highlighted, .autoComplete_wrapper > ul > li:hover, .autoComplete_wrapper > ul > li[aria-selected="true"], .dropdown-item:hover, .dropdown-item.active, [role="option"][aria-selected="true"]:not(.multiselect-option), [role="option"]:hover:not(.multiselect-option)) { background: ${acc} !important; color: #fff !important; }
html body :is(.vs__search, .multiselect__input, .choices__input, .ts-control input) { color: #e8eaee !important; background: transparent !important; }
html body :is(.vs__selected, .multiselect__single, .choices__item--selectable) { color: #e8eaee !important; }
html body :is(.vs__search, .multiselect__input, .choices__input, .ts-control input)::placeholder { color: rgba(232,234,238,.5) !important; }
html body :is(.vs__open-indicator, .vs__clear) { fill: #e8eaee !important; }
`;
        document.head.appendChild(st);
        this.st = st;
        if (Store.get('rail', true)) Rail.start();
        try {
            performance.setResourceTimingBufferSize(3000);
            // полный буфер перестаёт записывать запросы сайта — тогда обучение категориям встало бы
            performance.addEventListener('resourcetimingbufferfull', () => performance.clearResourceTimings());
        } catch {
            /* старый браузер */
        }
        let queued = false;
        const run = () => {
            queued = false;
            if (this.off) return;
            mo.disconnect();
            try {
                this.placeHead();
                this.navBtns();
                this.decorate();
                this.selects();
                this.waitBox();
                CatLearn.learn().catch(() => {});
            } finally {
                if (!this.off) mo.observe(document.body, { childList: true, subtree: true, characterData: true });
            }
        };
        const mo = (this.mo = new MutationObserver(() => {
            if (queued || this.off) return;
            queued = true;
            requestAnimationFrame(run);
        }));
        run();
        this.quickDates();
        CatLearn.discover().catch(() => {});
        this.fromHash();
        this._onHash = () => this.fromHash();
        addEventListener('hashchange', this._onHash);
    },
    // окно сайта «Пожалуйста, подождите…» (белая пелена) — помечаем, оформление в CSS .vdl-wait
    waitBox() {
        if (this._wait && this._wait.isConnected) return;
        let leaf = null;
        try {
            leaf = document.evaluate("//body//*[not(self::script) and not(self::style)][contains(translate(text(),'ПОДОЖДИТЕ','подождите'),'подождите')]", document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
        } catch {
            return;
        }
        if (!leaf || leaf.closest('#vdl-layer, .vdl-fx, td')) return;
        // самый внешний слой fixed/absolute над текстом — это и есть пелена
        let box = null;
        for (let el = leaf.parentElement; el && el !== document.body; el = el.parentElement) {
            const p = getComputedStyle(el).position;
            if (p === 'fixed' || p === 'absolute') box = el;
        }
        box = box || leaf.parentElement;
        if (!box || box === document.body) return;
        box.classList.add('vdl-wait');
        leaf.classList.add('vdl-wait-t');
        this._wait = box;
    },
    // доступ закрыли — убираем всё своё со страницы и больше ничего не размечаем
    // подсказки поля ввода (<input list> + <datalist>, например «Категория»): Edge рисует их белой пеленой.
    // Поле не трогаем — только вместо системных подсказок показываем свой тёмный список
    selects() {
        document.querySelectorAll('input[list]').forEach(inp => {
            const dl = document.getElementById(inp.getAttribute('list'));
            if (!dl || dl.tagName !== 'DATALIST' || inp.dataset.vdlList) return;
            inp.dataset.vdlList = inp.getAttribute('list');
            inp.removeAttribute('list');
            const pop = document.createElement('div');
            pop.className = 'vdl-dl';
            pop.hidden = true;
            // вне body: наблюдатель таблицы не реагирует на перерисовку подсказок
            document.documentElement.appendChild(pop);
            let items = [],
                hl = -1;
            const opts = () => {
                const d = document.getElementById(inp.dataset.vdlList);
                return d ? [...d.options].map(o => ({ v: o.value, t: o.label && o.label !== o.value ? o.label : '' })) : [];
            };
            const place = () => {
                const r = inp.getBoundingClientRect();
                pop.style.left = Math.round(r.left) + 'px';
                pop.style.top = Math.round(r.bottom + 4) + 'px';
                pop.style.minWidth = Math.round(r.width) + 'px';
            };
            const draw = () => {
                const q = inp.value.trim().toLowerCase();
                const all = opts();
                // поле уже содержит точное значение — показываем весь список, иначе — подходящие
                const exact = !!q && all.some(x => x.v.toLowerCase() === q);
                items = all.filter(o => !q || exact || (o.v + ' ' + o.t).toLowerCase().includes(q)).slice(0, 300);
                hl = -1;
                pop.innerHTML = '';
                items.forEach((o, i) => {
                    const it = document.createElement('div');
                    it.className = 'vdl-dl-it' + (o.v.toLowerCase() === q ? ' on' : '');
                    it.textContent = o.v;
                    if (o.t) {
                        const s2 = document.createElement('small');
                        s2.textContent = o.t;
                        it.appendChild(s2);
                    }
                    it.onmousedown = e => {
                        e.preventDefault();
                        pick(i);
                    };
                    pop.appendChild(it);
                });
                pop.hidden = !items.length;
                if (items.length) place();
            };
            const pick = i => {
                const o = items[i];
                if (!o) return;
                inp.value = o.v;
                // сайт (Vue) слушает обычные события поля
                inp.dispatchEvent(new Event('input', { bubbles: true }));
                inp.dispatchEvent(new Event('change', { bubbles: true }));
                pop.hidden = true;
            };
            const mark = () =>
                pop.querySelectorAll('.vdl-dl-it').forEach((x, i) => {
                    x.classList.toggle('hl', i === hl);
                    if (i === hl) x.scrollIntoView({ block: 'nearest' });
                });
            const ac = new AbortController();
            const sig = { signal: ac.signal };
            inp._vdlAbort = () => ac.abort();
            inp.addEventListener('focus', draw, sig);
            inp.addEventListener('click', () => pop.hidden && draw(), sig);
            inp.addEventListener('input', e => e.isTrusted && draw(), sig);
            inp.addEventListener('blur', () => setTimeout(() => (pop.hidden = true), 120), sig);
            inp.addEventListener('keydown', e => {
                if (pop.hidden) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    hl = Math.max(0, Math.min(items.length - 1, hl + (e.key === 'ArrowDown' ? 1 : -1)));
                    mark();
                } else if (e.key === 'Enter' && hl >= 0) {
                    e.preventDefault();
                    pick(hl);
                } else if (e.key === 'Escape') pop.hidden = true;
            }, sig);
            addEventListener('scroll', () => !pop.hidden && place(), { capture: true, signal: ac.signal });
            addEventListener('resize', () => !pop.hidden && place(), sig);
            inp._vdlPop = pop;
            pop._vdlAbort = inp._vdlAbort;
            pop._vdlInp = inp;
        });
        // поле убрали со страницы — убираем и его список
        document.querySelectorAll('.vdl-dl').forEach(p => {
            const own = [...document.querySelectorAll('input[data-vdl-list]')].some(i => i._vdlPop === p);
            if (!own) {
                if (p._vdlAbort) p._vdlAbort();
                if (p._vdlInp) {
                    p._vdlInp.setAttribute('list', p._vdlInp.dataset.vdlList);
                    delete p._vdlInp.dataset.vdlList;
                }
                p.remove();
            }
        });
    },
    teardown() {
        this.off = true;
        if (this.mo) this.mo.disconnect();
        if (this.qmo) this.qmo.disconnect();
        if (this._onHash) removeEventListener('hashchange', this._onHash);
        // открытые окна и их загрузки
        Layer.closeModals(true);
        if (this.head) this.head.remove();
        document.querySelectorAll('.vdl-nav').forEach(x => x.remove());
        if (Rail.el) Rail.el.remove(), (Rail.el = null), document.documentElement.classList.remove('vdl-rail-on');
        document.querySelectorAll('.vdl-wait, .vdl-wait-t').forEach(x => x.classList.remove('vdl-wait', 'vdl-wait-t'));
        if (this.st) this.st.remove();
        document.querySelectorAll('.vdl-dl').forEach(x => x.remove());
        document.querySelectorAll('input[data-vdl-list]').forEach(x => {
            if (x._vdlAbort) x._vdlAbort();
            x.setAttribute('list', x.dataset.vdlList);
            delete x.dataset.vdlList;
        });
        document.querySelectorAll('.vdl-split, .vdl-dates, .vdl-fx, .vdl-mini, .vdl-trade, .vdl-cnt, .vdl-bot, .vdl-multi').forEach(x => x.remove());
        document.querySelectorAll('td').forEach(td => td.dataset.vdl !== undefined && this.reset(td));
    },
    fromHash() {
        if (this.off) return;
        const m = location.hash.match(/^#vd-(nick|id|ip|dev)=(.+)$/);
        if (!m) return;
        let v;
        try {
            v = decodeURIComponent(m[2]);
        } catch {
            return history.replaceState(null, '', location.pathname + location.search);
        }
        history.replaceState(null, '', location.pathname + location.search);
        if (m[1] === 'nick' && !/^[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(v)) Panel.open('nick', '') || (Panel.scrim.querySelector('[data-a="q"]').value = v);
        else Panel.open(m[1], v);
    },

    // быстрые даты: кнопки заполняют период через tstart/tend в адресе (как сам сайт)
    quickDates() {
        const place = () => {
            const form = document.querySelector('#log-filter-form, #log-filter');
            if (!form || document.querySelector('.vdl-dates')) return;
            const bar = document.createElement('div');
            bar.className = 'vdl-dates';
            // полночь по часам компьютера, как в календаре сайта
            const mskMid = back => {
                const d = new Date();
                d.setHours(0, 0, 0, 0);
                d.setDate(d.getDate() - back);
                return d.getTime();
            };
            const ranges = [
                ['15 мин', () => [Date.now() - 9e5, Date.now()]],
                ['1 час', () => [Date.now() - 36e5, Date.now()]],
                ['3 часа', () => [Date.now() - 108e5, Date.now()]],
                ['Сегодня', () => [mskMid(0), Date.now()]],
                ['Вчера', () => [mskMid(1), mskMid(0)]],
                ['7 дней', () => [Date.now() - 7 * 864e5, Date.now()]],
                ['30 дней', () => [Date.now() - 30 * 864e5, Date.now()]]
            ];
            ranges.forEach(([lbl, get]) => {
                const bt = document.createElement('button');
                bt.type = 'button';
                bt.textContent = lbl;
                bt.onclick = () => {
                    const [a, b] = get();
                    const u = new URL(location.href);
                    u.searchParams.set('tstart', Math.round(a));
                    u.searchParams.set('tend', Math.round(b));
                    location.href = u.href;
                };
                bar.appendChild(bt);
            });
            // под заголовком «Фильтры»; без него — первым в форме
            const h = document.querySelector('#log-filter-heading');
            if (h && form.contains(h)) h.after(bar);
            else form.insertBefore(bar, form.firstChild);
        };
        place();
        this.filterTools();
        this.qmo = new MutationObserver(
            U.debounce(() => {
                if (this.off) return;
                place();
                this.filterTools();
            }, 300)
        );
        this.qmo.observe(document.body, { childList: true, subtree: true });
    },

    // под фильтрами: действия с игроком из поля «Игрок», недавние ники
    // перетаскиваемая граница между таблицей и фильтрами: ширина панели — в --vdl-fw, запоминается
    splitter() {
        const sec = document.querySelector('#log-filter-section');
        const wrap = sec && sec.parentElement;
        const root = document.documentElement;
        // таблице оставляем не меньше 560 px: на ноутбуке с масштабом 125% (окно ~1050 px) панель всё равно тянется
        const lim = w => Math.round(Math.max(260, Math.min(w, 1000, innerWidth * 0.6, innerWidth - 560)));
        if (!root.style.getPropertyValue('--vdl-fw')) {
            const w = Store.get('filterW', 0);
            if (w) root.style.setProperty('--vdl-fw', lim(w) + 'px');
        }
        if (!sec || !wrap) return;
        let sp = wrap.querySelector(':scope > .vdl-split');
        if (!sp) {
            sp = document.createElement('div');
            sp.className = 'vdl-split';
            sp.title = 'Потяни, чтобы изменить ширину фильтров';
            sp.addEventListener('pointerdown', e => {
                e.preventDefault();
                sp.setPointerCapture(e.pointerId);
                sp.classList.add('drag');
                const x0 = e.clientX,
                    w0 = sec.getBoundingClientRect().width;
                const move = ev => root.style.setProperty('--vdl-fw', lim(w0 + x0 - ev.clientX) + 'px');
                const up = () => {
                    sp.classList.remove('drag');
                    sp.removeEventListener('pointermove', move);
                    Store.set('filterW', sec.getBoundingClientRect().width);
                };
                sp.addEventListener('pointermove', move);
                sp.addEventListener('pointerup', up, { once: true });
                sp.addEventListener('pointercancel', up, { once: true });
            });
            // двойной клик — обычная ширина
            sp.addEventListener('dblclick', () => {
                root.style.removeProperty('--vdl-fw');
                Store.set('filterW', 0);
            });
        }
        if (sp.nextElementSibling !== sec) wrap.insertBefore(sp, sec);
        sp.hidden = getComputedStyle(sec).display === 'none' || getComputedStyle(sec).position === 'fixed';
    },
    // «Категория» сайта: звёздочка у пункта — закрепить сверху списка
    catPins() {
        // выключено в настройках — обычный список сайта: стили сняты, звёздочки убраны
        const on = Store.get('bigCats', true) !== false;
        document.documentElement.classList.toggle('vdl-bigcat', on);
        if (!on) return document.querySelectorAll('#log-filter-form .vdl-pin').forEach(x => x.remove());
        const ul = document.querySelector('#log-filter-form .multiselect-options');
        if (!ul) return;
        const pins = Store.get('catPins', []);
        ul.querySelectorAll('.multiselect-option').forEach(li => {
            const t = (li.querySelector('span') || li).textContent.trim();
            // пометки — атрибутом: классы пункта сайт (Vue) переписывает при каждом наведении
            if (/любая/i.test(t)) return li.dataset.vdl !== 'any' && (li.dataset.vdl = 'any');
            let st = li.querySelector('.vdl-pin');
            if (!st) {
                st = document.createElement('i');
                st.className = 'vdl-pin';
                st.textContent = '★';
                li.appendChild(st);
            }
            const on = pins.includes(t);
            // нажали звёздочку при открытом списке — пункт остаётся на месте до закрытия (не прыгает из-под мыши)
            const held = this._hold && this._hold.has(t);
            const v = held ? (on ? 'pin2' : 'unpin') : on ? 'pin' : '';
            if ((li.dataset.vdl || '') !== v) li.dataset.vdl = v;
            const ti = on ? 'Открепить' : 'Закрепить сверху';
            if (st.title !== ti) st.title = ti;
        });
        if (this._pinHook) return;
        this._pinHook = true;
        // клик по звёздочке не выбирает категорию (перехват до обработчиков сайта)
        const stop = e => {
            const st = e.target.closest && e.target.closest('#log-filter-form .vdl-pin');
            if (!st) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.type !== 'click') return;
            const li = st.closest('.multiselect-option');
            const t = (li.querySelector('span') || li).textContent.replace('★', '').trim();
            const cur = Store.get('catPins', []);
            Store.set('catPins', cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]);
            (this._hold = this._hold || new Set()).has(t) ? this._hold.delete(t) : this._hold.add(t);
            this.catPins();
        };
        ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach(ev => document.addEventListener(ev, stop, true));
        const big = () => document.documentElement.classList.contains('vdl-bigcat');
        const items = () => [...document.querySelectorAll('#log-filter-form .multiselect-option')].filter(li => li.offsetParent);
        // открыли список: закреплённые сверху видны, если выбранная категория и так помещается в первый экран
        const opened = () => {
            // новое открытие — закреплённые встают наверх
            if (this._hold && this._hold.size) {
                this._hold.clear();
                this.catPins();
            }
            setTimeout(() => {
                const dd = document.querySelector('#log-filter-form .multiselect.is-open .multiselect-dropdown');
                if (!dd || !big()) return;
                // низ списка — в пределах экрана
                dd.style.setProperty('max-height', Math.max(200, Math.min(innerHeight * 0.62, 660, innerHeight - dd.getBoundingClientRect().top - 10)) + 'px', 'important');
                const sel = dd.querySelector('.multiselect-option.is-selected');
                const r = sel && sel.getBoundingClientRect(),
                    d = dd.getBoundingClientRect();
                if (!sel || sel.dataset.vdl === 'pin' || r.bottom - d.top + dd.scrollTop <= dd.clientHeight) dd.scrollTop = 0;
            }, 40);
        };
        document.addEventListener('mousedown', e => e.target.closest && e.target.closest('#log-filter-form .multiselect') && !e.target.closest('.multiselect-dropdown') && opened(), true);
        document.addEventListener('focusin', e => e.target.closest && e.target.closest('#log-filter-form .multiselect') && opened(), true);
        // стрелки — по тому, как пункты стоят на экране (три колонки, закреплённые сверху), а не по порядку сайта
        document.addEventListener(
            'keydown',
            e => {
                if (!big() || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
                const ms = e.target.closest && e.target.closest('#log-filter-form .multiselect.is-open');
                if (!ms) return;
                const all = items();
                if (!all.length) return;
                const box = li => li.getBoundingClientRect();
                const cur = ms.querySelector('.multiselect-option.is-pointed');
                if (e.key.endsWith('Left') || e.key.endsWith('Right')) {
                    // влево/вправо по полю поиска — как обычно, если в нём есть текст
                    if (e.target.value) return;
                }
                const vis = all.map(li => ({ li, r: box(li) })).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
                let next = null;
                if (!cur) next = vis[0].li;
                else {
                    const c = box(cur),
                        i = vis.findIndex(v => v.li === cur);
                    if (e.key === 'ArrowRight') next = (vis[i + 1] || {}).li;
                    else if (e.key === 'ArrowLeft') next = (vis[i - 1] || {}).li;
                    else {
                        const down = e.key === 'ArrowDown';
                        const row = vis.filter(v => (down ? v.r.top > c.top + 4 : v.r.bottom < c.bottom - 4));
                        if (row.length) {
                            const ty = down ? Math.min(...row.map(v => v.r.top)) : Math.max(...row.map(v => v.r.top));
                            const line = row.filter(v => Math.abs(v.r.top - ty) < 4);
                            const cx = c.left + c.width / 2;
                            next = line.sort((a, b) => Math.abs(a.r.left + a.r.width / 2 - cx) - Math.abs(b.r.left + b.r.width / 2 - cx))[0].li;
                        }
                    }
                }
                e.preventDefault();
                e.stopImmediatePropagation();
                if (!next) return;
                // подсветку сайт ставит по наведению — так же и выбираем пункт
                next.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
                next.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
                next.scrollIntoView({ block: 'nearest' });
            },
            true
        );
    },
    filterTools() {
        this.splitter();
        this.catPins();
        const box = document.querySelector('#log-filter');
        const form = document.querySelector('#log-filter-form');
        if (!box || !form) return;
        let fx = box.querySelector('.vdl-fx');
        if (!fx) {
            fx = document.createElement('div');
            fx.className = 'vdl-fx';
            fx.innerHTML = `<div class="vdl-fx-sec" data-s="pl"><div class="vdl-fx-t">Игрок</div><div class="vdl-fx-row" data-r="pl"></div></div>
              <div class="vdl-fx-sec" data-s="rec"><div class="vdl-fx-t">Недавние</div><div class="vdl-fx-row" data-r="rec"></div></div>`;
            form.after(fx);
            // поиск запомним по нажатию «Применить» (и Enter в форме)
            const remember = () => {
                const v = (this.nickInput() || {}).value;
                if (v) this.rememberNick(v.trim());
                const cat = this.curCat();
                if (cat) {
                    const u = Store.get('fxCatUse', {});
                    u[cat] = (u[cat] || 0) + 1;
                    Store.set('fxCatUse', u);
                }
            };
            form.addEventListener('submit', remember, true);
            form.addEventListener('click', e => e.target.closest('.btn-primary, [type="submit"]') && remember(), true);
            form.addEventListener('input', U.debounce(() => this.fillFx(), 200), true);
        }
        this.fillFx();
    },
    // поля формы сайта по подписи-заглушке
    field(re) {
        return [...document.querySelectorAll('#log-filter-form input, #log-filter-form textarea')].find(x => x.type !== 'hidden' && !x.classList.contains('multiselect-search') && re.test(x.placeholder || ''));
    },
    curCat() {
        const l = document.querySelector('#log-filter-form .multiselect-single-label');
        const t = l ? l.textContent.trim() : '';
        return /любая/i.test(t) ? '' : t;
    },
    // текущий набор фильтров (категория, ник, ID, IP, описание)
    snap() {
        const v = re => ((this.field(re) || {}).value || '').trim();
        const nk = this.nickInput();
        const desc = document.querySelector('#log-filter-form textarea');
        return { cat: this.curCat(), nick: nk ? nk.value.trim() : '', id: v(/^ID/i), ip: v(/^IP/i), desc: desc ? desc.value.trim() : '' };
    },
    nickInput() {
        return document.querySelector('#playerNameInput, #log-filter-form input[name="player_name__exact"]');
    },
    rememberNick(v) {
        if (!/^[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(v)) return;
        Store.set('fxRecent', [v, ...Store.get('fxRecent', []).filter(x => x.toLowerCase() !== v.toLowerCase())].slice(0, 8));
        this.fillFx();
    },
    // поле сайта (Vue) меняем как пользователь: значение + событие input
    setField(el, v) {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    apply() {
        const b = document.querySelector('#log-filter-form .main-btns .btn-primary, #log-filter-form .btn-primary, #log-filter-form [type="submit"]');
        if (b) b.click();
    },
    // категория — пунктом выпадающего списка сайта
    pickCat(name) {
        const ms = document.querySelector('#log-filter-form .multiselect');
        const li = [...document.querySelectorAll('#log-filter-form .multiselect-option')].find(x => (x.querySelector('span') || x).textContent.trim() === name);
        if (!ms || !li) return false;
        ms.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        ms.focus();
        li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        li.click();
        return true;
    },
    fillFx() {
        const fx = document.querySelector('#log-filter .vdl-fx');
        if (!fx) return;
        const btn = (t, on, pri) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = t;
            b.onmouseenter = () => (b.title = b.scrollWidth > b.clientWidth ? t : '');
            if (pri) b.className = 'pri';
            b.onclick = on;
            return b;
        };
        const sec = (k, items) => {
            const row = fx.querySelector(`[data-r="${k}"]`);
            row.replaceChildren(...items);
            fx.querySelector(`[data-s="${k}"]`).hidden = !items.length;
            return items.length;
        };
        const inp = this.nickInput();
        const nick = inp ? inp.value.trim() : '';
        const ok = /^[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(nick);
        // перерисовка меняет страницу и снова будит наблюдатель — без изменений ничего не трогаем
        const ipIn = this.field(/^IP/i),
            idIn = this.field(/^ID/i);
        const ip = ipIn ? ipIn.value.trim() : '',
            pid = idIn ? idIn.value.trim() : '';
        const cur = this.snap();
        const sig = [nick, ip, pid, JSON.stringify(cur), Store.get('fxRecent', []).join(','), document.querySelectorAll('#log-filter-form .multiselect-option').length].join('|');
        if (fx._sig === sig) return;
        fx._sig = sig;
        let n = sec(
            'pl',
            ok
                ? [
                      HAS.an && btn('Аналитика', () => Panel.open('nick', nick), true),
                      HAS.cmp && btn('Сравнить', () => {
                          Store.set('cmpLast', Object.assign({}, Store.get('cmpLast', {}), { ma: 'nick', qa: nick, qb: '' }));
                          if (CompareView.scrim) {
                              CompareView.scrim.remove();
                              CompareView.scrim = null;
                          }
                          CompareView.open();
                      }),
                      HAS.adm && btn('Админ-действия', () => AdminView.open(nick), !HAS.an)
                  ].filter(Boolean)
                : [
                      ...(HAS.an && IP_RE.test(ip) ? [btn('Аналитика по IP', () => Panel.open('ip', ip), true)] : []),
                      ...(HAS.an && /^\d{2,}$/.test(pid) ? [btn('Аналитика по ID', () => Panel.open('id', pid), true)] : [])
                  ]
        );
        const rec = Store.get('fxRecent', []).filter(x => x.toLowerCase() !== nick.toLowerCase());
        n += sec(
            'rec',
            rec.map(v =>
                btn(v, () => {
                    if (!inp) return;
                    this.setField(inp, v);
                    this.rememberNick(v);
                    setTimeout(() => this.apply(), 60);
                })
            )
        );
        fx.hidden = !n;
    },

    // шестерёнка в шапке
    settings() {
        SettingsUI.open();
    },

    // в шапке таблицы, слева от «Время (МСК)»: «в самый низ» и «Вперёд» (кнопка сайта внизу страницы)
    navBtns() {
        if (!Store.get('navBtns', true)) return document.querySelectorAll('.vdl-nav').forEach(x => x.remove());
        const th = document.querySelector('#log-table thead th');
        if (!th) return;
        const next = [...document.querySelectorAll('button, a')].find(b => /^\s*вперед\s*>*\s*$/i.test(b.textContent.replace(/ё/g, 'е')) && !b.closest('.vdl-nav'));
        let nav = th.querySelector('.vdl-nav');
        const want = next ? 2 : 1;
        if (nav && nav.childElementCount === want) return;
        if (nav) nav.remove();
        nav = document.createElement('span');
        nav.className = 'vdl-nav';
        nav.innerHTML = `<button type="button" data-a="down" title="В самый низ">⤓</button>${next ? '<button type="button" data-a="next" title="Следующая страница">Вперёд ›</button>' : ''}`;
        nav.querySelector('[data-a="down"]').onclick = e => {
            e.stopPropagation();
            scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        };
        const nb = nav.querySelector('[data-a="next"]');
        if (nb)
            nb.onclick = e => {
                e.stopPropagation();
                const b = [...document.querySelectorAll('button, a')].find(x => /^\s*вперед\s*>*\s*$/i.test(x.textContent.replace(/ё/g, 'е')) && !x.closest('.vdl-nav'));
                if (b) b.click();
            };
        th.prepend(nav);
    },
    placeHead() {
        const head = this.head;
        if (!head) return;
        const brand = document.querySelector('nav .navbar-brand, .navbar-brand');
        if (brand) {
            const next = brand.nextElementSibling;
            const anchor = next && /\bbadge\b/.test(next.className) ? next : brand;
            if (head.previousElementSibling !== anchor || head.classList.contains('float')) {
                head.classList.remove('float');
                anchor.after(head);
            }
        } else if (!head.isConnected) {
            head.classList.add('float');
            document.body.appendChild(head);
        }
    },

    // текст ячейки без наших добавок (⌕, «Трейд #…», ×N); подсвеченный текст — свой
    rawOf(td) {
        let s = '';
        td.childNodes.forEach(n => {
            if (n.nodeType === 3) s += n.nodeValue;
            else if (n.nodeType === 1 && !/\bvdl-(mini|trade|cnt|bot|multi)\b/.test(n.className)) s += n.textContent;
        });
        return s.replace(/\s+/g, ' ').trim();
    },
    // сайт (Vue) переиспользует ячейки под новые строки — снимаем всё наше и разбираем заново
    reset(td) {
        td.querySelectorAll(':scope > .vdl-mini, :scope > .vdl-trade, :scope > .vdl-cnt, :scope > .vdl-bot, :scope > .vdl-multi').forEach(x => x.remove());
        this.unpill(td);
        // ник-ссылка сайта: ник для копирования и подсказку — убрать
        const a = td.querySelector(':scope > a');
        for (const el of [a, td]) {
            if (el && el._vdlNick !== undefined) {
                el._vdlNick = '';
                el.title = '';
                el.style.cursor = '';
            }
        }
        if (td._vdlCopyT) {
            td.title = '';
            td.style.cursor = '';
        }
        ['vdl', 'hk', 'hv', 'trade', 'money', 'vdlSig', 'bot', 'vdlMoneyText'].forEach(k => delete td.dataset[k]);
        td.classList.remove('vdl-done');
        const tr = td.closest('tr');
        if (tr) tr.classList.remove('vdl-done');
    },

    // своя обёртка подсветки — снимаем; ссылка сайта — только класс, цвет и обработчики
    unpill(td) {
        td.querySelectorAll(':scope > .vdl-hl').forEach(p => {
            if (p.dataset.vdlOwn) {
                while (p.firstChild) td.insertBefore(p.firstChild, p);
                p.remove();
            } else {
                p.classList.remove('vdl-hl', 'hot', 'vdl-solo');
                if (!p.className) p.removeAttribute('class');
                p.style.background = p.style.boxShadow = '';
                p.onmouseenter = p.onmouseleave = null;
                delete p.dataset.vdlH;
            }
        });
    },
    // столбцы «ID игрока» и «ID аккаунта» — по заголовкам таблицы (заголовок могут дорисовать позже)
    idCols(table) {
        const key = table.tHead ? table.tHead.textContent : '';
        if (table._vdlIdCols && table._vdlIdKey === key) return table._vdlIdCols;
        const cols = new Set();
        [...((table.tHead && table.tHead.rows[table.tHead.rows.length - 1]) || { cells: [] }).cells].forEach((th, i) => /\bID\b/i.test(th.textContent) && cols.add(i));
        table._vdlIdKey = key;
        return (table._vdlIdCols = cols);
    },
    decorate() {
        const c = this.cfg();
        document.querySelectorAll('table:not(.vdl-logtable)').forEach(t => t.querySelector('tr.first-row') && t.classList.add('vdl-logtable'));
        document.querySelectorAll('td').forEach(td => {
            // сайт подменил текст в ячейке — сначала снимаем своё, потом размечаем заново
            if (td.dataset.vdlSig !== undefined && td.dataset.vdlSig !== this.rawOf(td)) this.reset(td);
            // ID игрока / аккаунта — кликом в буфер
            const tb = td.closest('table');
            if (tb && td.colSpan < 2 && (this.idCols(tb).has(td.cellIndex) || /\b(player|account)-?_?id\b/i.test(td.className))) copyText(td, () => this.rawOf(td), 'ID');
            // суммы в описании записи — с разделителями
            if (c.money && !td.dataset.vdlMoneyText && (td.colSpan > 1 || (td.closest('tr') && td.closest('tr').classList.contains('second-row')))) {
                td.dataset.vdlMoneyText = '1';
                td.childNodes.forEach(n => {
                    if (n.nodeType !== 3) return;
                    const v = moneyText(n.nodeValue);
                    if (v !== n.nodeValue) n.nodeValue = v;
                });
            }
            if (!td.dataset.vdl) {
                const t = td.textContent.trim();
                // UUID аккаунта — в одну строку, целиком в подсказке
                if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) {
                    td.classList.add('vdl-uuid');
                    td.title = t;
                    const tn = [...td.childNodes].find(x => x.nodeType === 3 && x.textContent.trim());
                    if (tn) {
                        const sp = document.createElement('span');
                        sp.className = 'vdl-uuidv';
                        td.insertBefore(sp, tn);
                        sp.appendChild(tn);
                    }
                }
                let mode = '',
                    val = '';
                if (IP_RE.test(t)) (mode = 'ip'), (val = t);
                else if (td.classList.contains('td-player-name') && /^[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(t)) (mode = 'nick'), (val = t);
                else {
                    const m = t.match(DEV_RE);
                    if (m) (mode = 'dev'), (val = m[1]);
                }
                td.dataset.vdl = '1';
                if (mode) {
                    td.dataset.hk = mode;
                    td.dataset.hv = val;
                    if (mode === 'nick') copyNick(td.querySelector('a') || td, val);
                }
                if (mode && HAS.an) {
                    const b = document.createElement('span');
                    b.className = 'vdl-mini';
                    b.title = { ip: 'Кто ещё заходил с этого IP', nick: 'IP и устройства игрока', dev: 'Кто ещё с этого устройства' }[mode];
                    b.textContent = '⌕';
                    b.onclick = e => {
                        e.preventDefault();
                        e.stopPropagation();
                        Panel.open(mode, val);
                    };
                    td.appendChild(b);
                }
            }
            // кнопка «Трейд #…» на строках трейдов
            if (!td.dataset.trade) {
                const tm = td.textContent.match(/TradeID:\s*(\d+)/);
                if (tm && !td.querySelector('.vdl-trade')) {
                    td.dataset.trade = tm[1];
                    const bt = document.createElement('span');
                    bt.className = 'vdl-trade';
                    bt.textContent = 'Трейд #' + tm[1];
                    bt.title = 'Показать все записи этого трейда';
                    bt.onclick = e => {
                        e.preventDefault();
                        e.stopPropagation();
                        TradeView.open(tm[1]);
                    };
                    td.appendChild(bt);
                }
            }
            // деньги с разделителями
            if (c.money && !td.dataset.money && /(amount|balance)/.test(td.className)) {
                td.dataset.money = '1';
                const node = [...td.childNodes].find(x => x.nodeType === 3 && /\d/.test(x.textContent));
                if (node) {
                    const raw = node.textContent.trim().replace(/\s/g, '');
                    if (/^-?\d{4,}$/.test(raw)) node.textContent = raw.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
                }
            }
            td.dataset.vdlSig = this.rawOf(td);
        });
        this.botMarks();
        this.recolor();
    },

    // пометки ботов прямо в таблице: реклама в описании и много разных аккаунтов с одного IP
    refreshMarks() {
        document.querySelectorAll('.vdl-bot, .vdl-multi').forEach(x => x.remove());
        document.querySelectorAll('td[data-bot]').forEach(td => delete td.dataset.bot);
        this.botMarks();
    },
    botMarks() {
        if (!HAS.bot) return;
        const c = Bots.cfg();
        if (!c.marks) return;
        const chosen = Bots.chats(c);
        // названия выбранных чатов неизвестны — по названию не фильтруем
        const names = new Set(chosen.fallback ? [] : chosen.map(x => x.name));
        if (Array.isArray(c.chats) && (Bots.allChats().length || chosen.length) && !chosen.length) return;
        document.querySelectorAll('td').forEach(td => {
            if (td.dataset.bot || (td.colSpan < 2 && !(td.closest('tr') && td.closest('tr').classList.contains('second-row')))) return;
            td.dataset.bot = '1';
            // категория записи — в строке над описанием
            if (names.size) {
                const tr = td.closest('tr');
                const prev = tr && tr.classList.contains('second-row') ? tr.previousElementSibling : tr;
                const cat = prev && prev.querySelector('td.td-category');
                if (cat && !names.has(this.rawOf(cat))) return;
            }
            const hit = Bots.match(this.rawOf(td));
            if (!hit.length) return;
            const b = document.createElement('span');
            b.className = 'vdl-bot';
            b.textContent = 'бот?';
            b.title = `Похоже на рекламу ботов: «${hit.join('», «')}»`;
            td.appendChild(b);
        });
        const per = new Map();
        document.querySelectorAll('td[data-hk="ip"]').forEach(td => {
            const tr = td.closest('tr');
            const nk = tr && tr.querySelector('.td-player-name');
            const g = per.get(td.dataset.hv) || per.set(td.dataset.hv, { tds: [], nicks: new Set() }).get(td.dataset.hv);
            g.tds.push(td);
            if (nk && this.rawOf(nk)) g.nicks.add(this.rawOf(nk).toLowerCase());
        });
        per.forEach(g => {
            const n = g.nicks.size;
            g.tds.forEach(td => {
                let m = td.querySelector(':scope > .vdl-multi');
                if (n >= c.minAcc) {
                    if (!m) {
                        m = document.createElement('span');
                        m.className = 'vdl-multi';
                        td.appendChild(m);
                    }
                    const t = '👥 ' + n;
                    if (m.textContent !== t) m.textContent = t;
                    m.title = `С этого IP на странице заходят ${n} разных ${plural(n, 'аккаунт', 'аккаунта', 'аккаунтов')} — возможно, твинки или боты`;
                } else if (m) m.remove();
            });
        });
    },

    hueOf(hex) {
        const m = hex.replace('#', '').match(/^(..)(..)(..)$/);
        if (!m) return 210;
        const [r, g, b] = m.slice(1).map(x => parseInt(x, 16) / 255);
        const mx = Math.max(r, g, b),
            mn = Math.min(r, g, b),
            d = mx - mn;
        if (!d) return 210;
        let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return Math.round(h * 60);
    },
    SPREAD: [0, 24, -24, 46, -46, 12, -12, 34, -34, 60, -60, 80, -80, 100, -100, 130, -130, 160],
    recolor() {
        const c = this.cfg();
        const rowsDone = new Map();
        ['ip', 'nick', 'dev'].forEach(type => {
            const base = this.hueOf(c[type].col);
            const done = Store.get(type + 'Done', {});
            const cells = [...document.querySelectorAll(`td[data-hk="${type}"]`)];
            const by = new Map();
            cells.forEach(td => (by.get(td.dataset.hv) || by.set(td.dataset.hv, []).get(td.dataset.hv)).push(td));
            let idx = 0;
            const hue = new Map();
            // ники — каждый своим цветом (как в отчётах), IP и устройства — повторы оттенками выбранного цвета
            if (c[type].on && type === 'nick') [...by.keys()].forEach(v => hue.set(v, nickHue(v)));
            else if (c[type].on) [...by.keys()].filter(v => by.get(v).length > 1).forEach(v => hue.set(v, base + this.SPREAD[idx++ % this.SPREAD.length]));
            by.forEach((tds, val) => {
                const n = tds.length;
                const h = hue.get(val);
                const isDone = !!done[val];
                // IP / устройство, встреченные один раз, — нейтральной плашкой, чтобы все были видны
                const solo = h == null && c[type].on && type !== 'nick';
                const key = solo ? 's' : String(h);
                tds.forEach(td => {
                    let pill = td.querySelector('.vdl-hl');
                    if ((h != null || solo) && !pill) {
                        const txt = [...td.childNodes].find(x => x.nodeType === 3 && x.textContent.trim());
                        const link = !txt && td.querySelector(':scope > a');
                        if (txt) {
                            pill = document.createElement('span');
                            pill.className = 'vdl-hl';
                            pill.dataset.vdlOwn = '1';
                            td.insertBefore(pill, txt);
                            pill.appendChild(txt);
                        } else if (link) {
                            // ник — ссылка сайта: не оборачиваем, только красим её саму
                            pill = link;
                            pill.classList.add('vdl-hl');
                        }
                        if (pill) {
                            pill.onmouseenter = () => this.hot(type, val, true);
                            pill.onmouseleave = () => this.hot(type, val, false);
                        }
                    }
                    // значение больше не повторяется — подсветку снимаем совсем
                    if (h == null && !solo && pill) {
                        this.unpill(td);
                        pill = null;
                    }
                    if (pill && pill.dataset.vdlH !== key) {
                        pill.dataset.vdlH = key;
                        pill.classList.toggle('vdl-solo', solo);
                                                pill.style.background = h != null ? `hsla(${h},72%,55%,.34)` : '';
                        pill.style.boxShadow = h != null ? `inset 0 0 0 1px hsla(${h},80%,65%,.7)` : '';
                    }
                    let cnt = td.querySelector('.vdl-cnt');
                    // «×N» — только у повторов (ник, встреченный один раз, просто окрашен)
                    const many = h != null && n > 1;
                    if (cnt && !many) {
                        cnt.remove();
                        cnt = null;
                    }
                    if (many && !cnt) {
                        cnt = document.createElement('span');
                        cnt.className = 'vdl-cnt';

                        cnt.onclick = e => {
                            e.preventDefault();
                            e.stopPropagation();
                            const d = Store.get(type + 'Done', {});
                            if (d[val]) delete d[val];
                            else d[val] = Date.now();
                            const keys = Object.keys(d).sort((x, y) => d[y] - d[x]);
                            keys.slice(500).forEach(k => delete d[k]);
                            Store.set(type + 'Done', d);
                            this.recolor();
                        };
                        td.appendChild(cnt);
                    }
                    if (cnt) {
                        if (cnt.textContent !== '×' + n) cnt.textContent = '×' + n;
                        const what = { ip: 'Этот IP-адрес', nick: 'Этот ник', dev: 'Это устройство (APPMDID)' }[type];
                        const t = `${what} встречается в ${n} ${plural(n, 'строке', 'строках', 'строках')} на этой странице — одинаковые подсвечены одним цветом.\n${isDone ? 'Отмечено как проверенное. Нажми, чтобы снять отметку.' : 'Нажми, чтобы отметить как проверенное (строки зачеркнутся).'}`;
                        if (cnt.title !== t) cnt.title = t;
                        if (cnt.dataset.vdlH !== String(h)) {
                            cnt.dataset.vdlH = String(h);
                            cnt.style.background = `hsl(${h},68%,45%)`;
                        }
                    }
                    // зачёркиваем, только пока есть ×N — им же отметку и снимают
                    const mark = c[type].on && isDone && many;
                    td.classList.toggle('vdl-done', mark);
                    const tr = td.closest('tr');
                    // строку зачёркиваем, если её отметил хоть один вид (иначе выключенные ники снимали отметку IP)
                    if (tr) rowsDone.set(tr, rowsDone.get(tr) || mark);
                });
            });
        });
        rowsDone.forEach((on, tr) => tr.classList.toggle('vdl-done', on));
    },
    hot(type, val, on) {
        document.querySelectorAll(`td[data-hk="${type}"][data-hv="${CSS.escape(val)}"] .vdl-hl`).forEach(p => p.classList.toggle('hot', on));
    }
};

const TradeView = {
    async open(id) {
        // открывается поверх отчёта (закрыл — вернулся к нему); прежнее окно трейда убираем
        if (this.scrim) this.scrim.remove();
        let rows = [];
        const scrim = (this.scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('shield', 16)}</span>
              <div><div class="m-title">Трейд #${U.esc(id)}</div><div class="m-sub">все записи этого трейда</div></div>
              <span style="flex:1"></span><button class="btn" data-a="copy">${icon('download', 14)}Скопировать</button><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane"><div class="vdl-prog" style="font-size:12px;color:var(--tx-3)">Загружаю…</div><div class="vdl-tv"></div></div></div></div>`)
        ));
        const close = () => {
            scrim.remove();
            if (this.scrim === scrim) this.scrim = null;
        };
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        scrim.querySelector('[data-a="copy"]').onclick = () => {
            const who = [...new Set(rows.map(r => r.player_name).filter(Boolean))];
            const D = copyDoc().title(`Трейд #${id}`, who.join(' и '), rows.length ? fmtDate(rows[rows.length - 1].time) : '');
            D.sec('Ход трейда', rows.length);
            rows.forEach(r => D.item(moneyText(String(r.transaction_desc || '').replace(/^\[TradeID:\s*\d+\]\s*/, '')), fmtDate(r.time), r.player_name || ''));
            D.copy('Трейд');
        };
        try {
            // один трейд по его номеру; широкий период, чтобы захватить весь обмен
            const q = like => Api.all({ transaction_desc__ilike: like, time__gte: new Date(Date.now() - 180 * 864e5).toISOString(), time__lte: new Date().toISOString() }, 6, null, null, () => this.scrim === scrim);
            // в записях «[TradeID: N] …» — ищем точно этот номер, а если сайт пишет иначе — шире
            rows = await q(`%TradeID: ${id}]%`);
            if (!rows.length && this.scrim === scrim) rows = await q(`%TradeID:%${id}%`);
            // широкий поиск находит и чужие номера — оставляем точный
            const exact = new RegExp(`TradeID:\\s*${id}(?!\\d)`);
            rows = rows.filter(r => exact.test(String(r.transaction_desc || '')));
            rows.sort((a, b) => new Date(a.time) - new Date(b.time));
            if (this.scrim !== scrim) return;
            scrim.querySelector('.vdl-prog').className = 'vdl-prog';
            scrim.querySelector('.vdl-prog').textContent = rows.length ? `${rows.length} записей · участники: ${[...new Set(rows.map(r => r.player_name).filter(Boolean))].join(', ')}` : '';
            const box = scrim.querySelector('.vdl-tv');
            box.innerHTML = rows.length
                ? rows
                      .map(
                          r => `<div class="vdl-tv-row"><span class="who">${U.esc(r.player_name || '—')}</span><span class="tm">${U.esc(fmtDate(r.time))}</span><span class="ds">${U.esc(moneyText(String(r.transaction_desc || '').replace(/^\[TradeID:\s*\d+\]\s*/, '')))}</span></div>`
                      )
                      .join('')
                : '<div class="vdl-tv-row"><span class="ds">По этому номеру трейда записей не нашлось (мог быть давно).</span></div>';
            box.querySelectorAll('.who').forEach(w => copyNick(w, w.textContent.trim()));
        } catch (e) {
            if (this.scrim === scrim) (scrim.querySelector('.vdl-prog').className = 'vdl-prog'), (scrim.querySelector('.vdl-prog').textContent = 'Не загрузилось: ' + e.message);
        }
    }
};

const Profile = {
    start() {
        if (!HAS.an) return;
        const wait = () => {
            const box = document.querySelector('.memberHeader-buttons');
            const name = document.querySelector('.memberHeader-name .username, .memberHeader h1 .username');
            if (!box || !name) return false;
            if (box.querySelector('.vdl-prof')) return true;
            const nick = name.textContent.trim();
            const a = document.createElement('a');
            a.className = 'button button--link vdl-prof';
            a.href = '#';
            a.title = 'Открыть сайт логов: IP-адреса, устройства и возможные твинки этого игрока';
            a.innerHTML = `<span class="button-text" style="display:inline-flex;align-items:center;gap:6px">${icon('shield', 14)}Проверить по логам</span>`;
            a.onclick = e => {
                e.preventDefault();
                let srv = Store.get('server', '');
                if (!srv || e.shiftKey) {
                    srv = (prompt('Номер сервера на сайте логов (например 49):', srv || '') || '').trim();
                    if (!/^\d{1,3}$/.test(srv)) return;
                    Store.set('server', srv);
                }
                window.open(`https://logs.blackrussia.online/gslogs/${srv}/#vd-nick=${encodeURIComponent(nick)}`, '_blank', 'noopener');
            };
            const srv = Store.get('server', '');
            a.title += srv ? ` · сервер ${srv} (Shift+клик — сменить)` : '';
            box.prepend(a);
            return true;
        };
        if (wait()) return;
        const mo = new MutationObserver(() => wait() && mo.disconnect());
        mo.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => mo.disconnect(), 15000);
    }
};

function edSwitch(ed, install) {
    if (ed === EDITION && !install) return;
    const key = (install ? 'inst:' : '') + ed + ':' + EDITION;
    const was = Store.get('edAsk', {});
    // напоминаем раз в сутки
    if (was.key === key && Date.now() - was.at < 864e5) return;
    Store.set('edAsk', { key, at: Date.now() });
    // личная ссылка с сервера отдаёт ровно ту сборку, что выдана; GitHub — только для старых установок без ключа
    const tok = VDL_TOKEN === '__VDL_' + 'TOKEN__' ? '' : VDL_TOKEN;
    const url = install || (tok ? SRV + '/s/' + tok + '/verdict-logs.user.js?t=' + Date.now() : 'https://raw.githubusercontent.com/Jeredpoi/BRr-Logs/main/' + ED_FILE[ed] + '.user.js?t=' + Date.now());
    const what = ed !== EDITION ? `Разработчик выдал тебе сборку «${ED_NAME[ed]}». Нажми «Установить» и подтверди в Tampermonkey — она заменит текущую.` : 'Есть обновление. Нажми «Установить» и подтверди в Tampermonkey — оно заменит текущую версию.';
    const card = Layer.add(
        U.h(`<div class="vdl-card"><div class="card">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span class="vic" style="--c:var(--acc)">${icon('download', 13)}</span><b>Обнови «VERDICT Логи»</b><span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x', 14)}</button></div>
        <div class="muted" style="font-size:12.5px;line-height:1.5">${what}</div>
        <div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri" data-a="go">${icon('download', 13)}Установить</button></div>
      </div></div>`)
    );
    card.querySelector('[data-a="x"]').onclick = () => card.remove();
    card.querySelector('[data-a="go"]').onclick = () => {
        window.open(url, '_blank', 'noopener');
        card.remove();
    };
}

// «доступ закрыт» с личной ссылкой выглядит как обычное обновление
function updateCard(url) {
    const card = Layer.add(
        U.h(`<div class="vdl-card"><div class="card">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span class="vic" style="--c:var(--acc)">${icon('download', 13)}</span><b>Вышла новая версия VERDICT Логи</b><span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x', 14)}</button></div>
        <div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri" data-a="go">${icon('download', 13)}Обновить</button></div>
      </div></div>`)
    );
    card.querySelector('[data-a="x"]').onclick = () => card.remove();
    card.querySelector('[data-a="go"]').onclick = () => {
        window.open(url, '_blank', 'noopener');
        card.remove();
    };
}

function notice(title, text, code) {
    const card = Layer.add(
        U.h(`<div class="vdl-card"><div class="card">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span class="vic" style="--c:var(--acc)">${icon('lock', 13)}</span><b>${U.esc(title)}</b><span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x', 14)}</button></div>
        <div class="muted" style="font-size:12.5px;line-height:1.5">${text}</div>
        ${code ? `<div style="display:flex;align-items:center;gap:8px;margin-top:10px"><span class="vdl-code">${U.esc(code)}</span><button class="btn" data-a="cp">${icon('download', 13)}Копировать</button></div>` : ''}
      </div></div>`)
    );
    card.querySelector('[data-a="x"]').onclick = () => card.remove();
    const cp = card.querySelector('[data-a="cp"]');
    if (cp) cp.onclick = () => navigator.clipboard.writeText(code).then(() => toast('Код скопирован'), () => toast('Не удалось скопировать', 'err'));
}

async function main() {
    const info = await findVerdict();
    if (!info) {
        if (ON_LOGS)
            notice('Нужен VERDICT', '«VERDICT Логи» работает только вместе с основным скриптом VERDICT. Установи или включи его в Tampermonkey и обнови страницу.');
        return;
    }
    // личная ссылка с сервера: по ней форум проверяет и ставит обновления логов («О скрипте»).
    // поставлено с GitHub (репозиторий закрыт) — берём ссылку, которую сервер выдал при проверке доступа
    const myTok = VDL_TOKEN === '__VDL_' + 'TOKEN__' ? '' : VDL_TOKEN;
    const tellForum = () => {
        const a = Store.get('access', null);
        const link = a && a.lid === info.lid && a.link ? String(a.link).replace(/\.user\.js$/, '') : '';
        document.dispatchEvent(new CustomEvent('verdict:logs', { detail: JSON.stringify({ v: VERSION, e: EDITION, u: myTok ? SRV + '/s/' + myTok + '/verdict-logs' : link }) }));
    };
    tellForum();
    if (!ON_LOGS && !/^\/members\//.test(location.pathname)) return;
    Layer.accent(info);
    if (!info.lid) return ON_LOGS && notice('Нужен VERDICT', 'Обнови VERDICT до последней версии — эта не умеет работать с «VERDICT Логи».');
    // шапку сайт может дорисовать позже — ждём ник до 8 секунд
    const nickRe = /Выйти\s*\[([^\]]{2,40})\]/;
    const nickNow = () => {
        for (const el of [...document.querySelectorAll('nav, .navbar, header'), document.body]) {
            const m = ((el && el.textContent) || '').match(nickRe);
            if (m) return m[1];
        }
        return '';
    };
    let logsNick = ON_LOGS ? nickNow() : '';
    for (let i = 0; ON_LOGS && !logsNick && i < 20; i++) {
        await new Promise(r => setTimeout(r, 400));
        logsNick = nickNow();
    }
    if (ON_LOGS && !logsNick) return;
    CTX.info = info;
    CTX.logsNick = logsNick;
    // доступ уже подтверждён недавно — запускаемся сразу, а у разработчика сверяемся в фоне
    const cached = Store.get('access', null);
    const quick = cached && cached.allowed && cached.lid === info.lid && Date.now() - cached.at < 6 * 3600e3 && (!logsNick || cached.logsNick === logsNick);
    const acc = quick ? cached : await Access.check(info, logsNick, true);
    tellForum();
    if (!acc.allowed) {
        if (!ON_LOGS) return;
        if (acc.state === 'no' && acc.update) return updateCard(acc.update);
        if (acc.state === 'no') return notice('Доступ закрыт', 'Разработчик закрыл тебе «VERDICT Логи». Чтобы открыть снова, отправь ему этот код.', acc.code);
        if (acc.why === 'nick')
            return notice('Доступ выдан на другой ник', `Доступ был открыт для ${U.esc(acc.was || 'другого ника')} в логах, а сейчас вход под ${U.esc(logsNick)}. Отправь код разработчику — он откроет заново.`, acc.code);
        if (acc.state === 'error') {
            if (/ключ|Неизвестное/i.test(acc.why || '')) return notice('Сервер не обновлён', 'На сервере разработчика старая версия почты — проверка доступа к логам там ещё не появилась. Напиши разработчику.', acc.code);
            return notice('Не проверить доступ', `Нет связи с разработчиком: ${U.esc(acc.why || '')}. Попробуй обновить страницу позже.`, acc.code);
        }
        return notice('Доступ не выдан', 'Отправь этот код разработчику. Как только он откроет доступ, обнови страницу (до пары минут).', acc.code);
    }
    // набор от разработчика: лишнее сразу скрыто; стоит не та сборка — предлагаем поставить нужную (она заменит эту)
    let ed = ['aa', 'an', 'adm'].includes(acc.ed) ? 'aa' : acc.ed === 'full' ? 'full' : EDITION;
    ADM_HIDE = AdmGate.hidden();
    setHas(ed);
    if (ON_LOGS) edSwitch(ed, quick ? '' : acc.install);
    if (ON_LOGS) LogsPage.start(info);
    if (ON_LOGS) setTimeout(() => NewLook.offer(), 2500);
    else Profile.start();
    if (ON_LOGS) {
        AdmGate.apply();
        setTimeout(() => AdmGate.check().catch(() => {}), 2500);
    }
    let dead = false;
    const recheck = async fresh => {
        if (dead) return;
        const a = await Access.check(info, logsNick, fresh);
        tellForum();
        // нет связи с разработчиком — продолжаем работать и проверим позже (до суток с последнего подтверждения)
        // разработчик сменил набор — применяем сразу, не дожидаясь перезагрузки
        if (a.allowed && !dead && a.ed && a.ed !== ed) {
            ed = a.ed;
            setHas(ed);
        }
        if (a.allowed && !dead && ON_LOGS) edSwitch(ed, a.install);
        if (a.allowed || dead || a.state === 'error') return;
        dead = true;
        // доступ закрыли (или долго нет связи с разработчиком) — убираем всё и больше не проверяем
        clearInterval(timer);
        if (ON_LOGS) LogsPage.teardown();
        document.querySelectorAll('.vdl-mini, .vdl-prof').forEach(x => x.remove());
        const host = document.getElementById('vdl-layer');
        if (host) host.remove();
        Layer._root = null;
        Layer.accent(info);
        if (ON_LOGS)
            a.state === 'no' && a.update
                ? updateCard(a.update)
                : a.state === 'no'
                ? notice('Доступ закрыт', 'Разработчик закрыл тебе «VERDICT Логи». Чтобы открыть снова, отправь ему этот код.', a.code)
                : notice('Доступ не выдан', 'Отправь этот код разработчику. Как только он откроет доступ, обнови страницу (до пары минут).', a.code);
    };
    // проверка при возврате на вкладку: забранный доступ или новый набор срабатывают без ожидания 30 минут
    let lastVis = Date.now();
    if (ON_LOGS)
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && Date.now() - lastVis > 2 * 60e3) (lastVis = Date.now()), recheck(true);
        });
    // на сайте логов сверяемся раз в 4 минуты — заодно сервер видит, что человек сейчас в логах (панель «онлайн»); в профилях форума — только при открытии
    const timer = ON_LOGS ? setInterval(() => recheck(true), 4 * 60e3) : 0;
    if (quick) setTimeout(() => recheck(true), 4000);
}

addEventListener(
    'keydown',
    e => {
        if (e.key === 'Escape' && Layer._root) {
            // Esc в поле переименования — отмена правки, а не закрытие окна
            const a = Layer._root.activeElement;
            if (a && a.matches('[data-ren-inp]')) {
                e.stopPropagation();
                a.value = '';
                a.blur();
                return;
            }
            const top = [...Layer._root.querySelectorAll('.scrim:not([hidden])')].pop();
            if (!top) return;
            e.stopPropagation();
            e.preventDefault();
            // главные окна прячутся вместе с результатами
            if (Layer.mains().includes(top)) return Layer.hide(top);
            top.remove();
            if (TradeView.scrim === top) TradeView.scrim = null;
            if (AdminView.cfgScrim === top) AdminView.cfgScrim = null;
            if (BotView.cfgScrim === top) BotView.cfgScrim = null;
            if (CompareView.scrim === top) CompareView.scrim = null;
        }
    },
    true
);

U.ready(() => main().catch(e => console.warn('VERDICT Логи:', e)));

})();
