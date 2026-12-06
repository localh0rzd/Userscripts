// ==UserScript==
// @name         WIRmachenDRUCK: price per sticker
// @namespace    https://github.com/localh0rzd/Userscripts/
// @version      1.0
// @description  Show the price per piece next to each "Auflage" choice on wir-machen-druck.de product pages
// @author       localh0rzd
// @updateURL    https://github.com/localh0rzd/Userscripts/raw/master/wmd_price_per_sticker.user.js
// @match        https://www.wir-machen-druck.de/*
// @match        https://wir-machen-druck.de/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // "1.000 Stück (7,83 Euro netto)" -> { qty: 1000, price: 7.83 }
    const OPTION_RE = /^\s*([\d.]+)\s*Stück\s*\(\s*([\d.]+,\d+)\s*Euro/i;
    const deNum = s => parseFloat(s.replace(/\./g, '').replace(',', '.'));

    function formatUnit(p) {
        const digits = p >= 1 ? 2 : p >= 0.1 ? 3 : 4;
        return p.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }

    function augmentOption(opt) {
        const original = opt.dataset.wmdOrig ?? opt.text;
        // The site may rewrite an option in place; start over from its fresh text then.
        if (opt.dataset.wmdOrig !== undefined && opt.text !== opt.dataset.wmdShown) {
            delete opt.dataset.wmdOrig;
            return augmentOption(opt);
        }
        if (opt.dataset.wmdOrig !== undefined) return;
        const m = OPTION_RE.exec(original);
        if (!m) return;
        const qty = deNum(m[1]);
        const price = deNum(m[2]);
        if (!qty) return;
        const shown = `${original} – ${formatUnit(price / qty)} €/Stk`;
        opt.dataset.wmdOrig = original;
        opt.dataset.wmdShown = shown;
        opt.text = shown;
        // The label attribute takes precedence over the text when rendering.
        if (opt.hasAttribute('label')) opt.label = shown;
    }

    function augmentAll() {
        document.querySelectorAll('select[name="auflage"] option').forEach(augmentOption);
    }

    augmentAll();
    // Changing material/size reloads the Auflage options, so keep watching.
    let pending = false;
    new MutationObserver(() => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; augmentAll(); });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
