// ==UserScript==
// @name         bahn.de: copy share link
// @namespace    https://github.com/localh0rzd/Userscripts/
// @version      0.3
// @description  Add a small "Link kopieren" button under each connection on bahn.de that copies its share link
// @author       localh0rzd
// @updateURL    https://github.com/localh0rzd/Userscripts/raw/master/bahn_copy_share_link.user.js
// @match        https://www.bahn.de/*
// @match        https://int.bahn.de/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const CARD_SELECTOR = '.reiseloesung__item';
    const RIGHT_SELECTOR = '.reiseloesung__item-right';
    const DIALOG_SELECTOR = '.ReiseTeilenModal';
    const BUTTON_ATTR = 'data-copy-share-link';
    const LABEL = 'Link kopieren';
    // The site's UI text depends on the language (bahn.de: German,
    // int.bahn.de: English), so each label accepts both.
    const MENU_BUTTON_RE = /Kontextmenü|Context menu/;
    const SHARE_ITEM_RE = /Verbindung teilen|Share journey/;
    const CLOSE_BUTTON_RE = /Dialog schließen|Close dialog/;

    let busy = false;

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    async function waitFor(fn, timeout = 3000) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            const v = fn();
            if (v) return v;
            await sleep(50);
        }
        return null;
    }

    function byText(root, selector, re) {
        return [...root.querySelectorAll(selector)].find(el => re.test(el.textContent));
    }

    // While a fetch runs, the page gets a class that hides the card menu and
    // the share dialog. Only visibility is changed, so the site's own
    // handlers still run, and the class is removed again afterwards.
    const SUPPRESS_CLASS = 'copy-share-link-busy';
    const style = document.createElement('style');
    style.textContent = `
        html.${SUPPRESS_CLASS} [role="menu"],
        html.${SUPPRESS_CLASS} div:has(> [role="menu"]),
        html.${SUPPRESS_CLASS} .db-web-plugin-dialog-container,
        html.${SUPPRESS_CLASS} ${DIALOG_SELECTOR} { visibility: hidden !important; }
    `;
    document.head.appendChild(style);

    // The share link only exists once the site's "Verbindung teilen" dialog
    // has been opened, so open it through the card's own menu, read the
    // "Verbindung ansehen" link and close the dialog again.
    // Card menus are portaled to <body>, created when opened and removed when
    // closed. Any menu that was not there before our click is this card's.
    const shareMenus = () => [...document.querySelectorAll('[role="menu"]')]
        .filter(m => SHARE_ITEM_RE.test(m.textContent));

    async function fetchShareLink(card) {
        const menuButton = byText(card, 'button', MENU_BUTTON_RE);
        if (!menuButton) return null;

        const root = document.documentElement;
        root.classList.add(SUPPRESS_CLASS);
        const before = new Set(shareMenus());
        const isNew = () => shareMenus().find(m => !before.has(m));
        let ours = null;
        try {
            menuButton.click();
            ours = await waitFor(isNew, 1000);
            if (!ours) {
                // This card's menu was already open, so the click closed it.
                menuButton.click();
                ours = await waitFor(isNew, 1000);
            }
            if (!ours) return null;

            const item = byText(ours, '[role="menuitem"]', SHARE_ITEM_RE);
            if (!item) return null;
            item.click();

            const modal = await waitFor(() => document.querySelector(DIALOG_SELECTOR));
            if (!modal) return null;
            const link = await waitFor(() => modal.querySelector('a[href*="vbid="]'));
            const url = link ? link.href : null;

            const close = byText(modal, 'button', CLOSE_BUTTON_RE);
            if (close) close.click();
            await waitFor(() => !document.querySelector(DIALOG_SELECTOR), 2000);
            return url;
        } finally {
            // If the menu is still open after our item click, close it again.
            if (ours && ours.isConnected) menuButton.click();
            root.classList.remove(SUPPRESS_CLASS);
        }
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            // Fallback for contexts where the async Clipboard API is refused.
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        }
    }

    function addButton(card) {
        const right = card.querySelector(RIGHT_SELECTOR);
        if (!right || right.querySelector(`[${BUTTON_ATTR}]`)) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute(BUTTON_ATTR, '');
        btn.textContent = LABEL;
        Object.assign(btn.style, {
            display: 'block',
            boxSizing: 'border-box',
            width: '100%',
            marginTop: '8px',
            padding: '8px 12px',
            fontSize: '14px',
            lineHeight: '20px',
            color: '#333',
            background: '#fff',
            border: '1px solid #9aa3ab',
            borderRadius: '4px',
            cursor: 'pointer',
        });

        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (busy) return;
            busy = true;
            btn.textContent = 'Lade…';
            try {
                const url = await fetchShareLink(card);
                if (!url) {
                    btn.textContent = 'Kein Link gefunden';
                } else {
                    const ok = await copyText(url);
                    btn.textContent = ok ? 'Link kopiert ✓' : 'Kopieren fehlgeschlagen';
                }
            } catch (err) {
                btn.textContent = 'Fehler';
            } finally {
                busy = false;
            }
            setTimeout(() => { btn.textContent = LABEL; }, 2000);
        });

        right.appendChild(btn);
    }

    function scan() {
        document.querySelectorAll(CARD_SELECTOR).forEach(addButton);
    }

    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    scan();
})();
