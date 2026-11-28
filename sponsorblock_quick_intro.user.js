// ==UserScript==
// @name         SponsorBlock Quick Intro
// @namespace    sponsorblock-quick-intro
// @version      1.0.0
// @description  One-click submit of a preconfigured SponsorBlock segment (default: 00:00-00:09 as Intro) for the current YouTube video.
// @match        https://www.youtube.com/*
// @match        https://m.youtube.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      sponsor.ajay.app
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ---- Preconfigured marker -------------------------------------------------
  const SEGMENT = {
    start: 0,          // seconds
    end: 9,            // seconds
    category: 'intro', // SponsorBlock "Intermission/Intro Animation"
    actionType: 'skip',
  };
  const HOTKEY = { key: 'i', alt: true, shift: true }; // Alt+Shift+I
  const API = 'https://sponsor.ajay.app/api/skipSegments';
  // ---------------------------------------------------------------------------

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const LABEL = `SB: ${fmt(SEGMENT.start)}–${fmt(SEGMENT.end)} ${SEGMENT.category}`;

  function getUserID(forcePrompt = false) {
    let id = GM_getValue('userID', '');
    if (!id || forcePrompt) {
      id = (prompt(
        'Paste your SponsorBlock private user ID\n' +
        '(SponsorBlock extension → Options → Backup/Restore or "Your private user ID").\n' +
        'Keep it secret — it is your login for SponsorBlock.',
        id
      ) || '').trim();
      if (id) GM_setValue('userID', id);
    }
    return id;
  }

  function getVideoID() {
    const u = new URL(location.href);
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/);
    return m ? m[1] : null;
  }

  function submitted() { return GM_getValue('submitted', {}); }

  function toast(msg, ok = true) {
    const t = document.createElement('div');
    t.textContent = msg;
    Object.assign(t.style, {
      position: 'fixed', bottom: '70px', right: '16px', zIndex: 99999,
      padding: '10px 14px', borderRadius: '8px', font: '13px/1.3 sans-serif',
      color: '#fff', background: ok ? '#1b7f3b' : '#b3261e',
      boxShadow: '0 2px 8px rgba(0,0,0,.4)', maxWidth: '320px',
    });
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 4000);
  }

  function submit() {
    const videoID = getVideoID();
    if (!videoID) return toast('No video on this page.', false);

    const done = submitted();
    if (done[videoID] && !confirm('You already submitted this marker for this video. Submit again?')) return;

    const userID = getUserID();
    if (!userID) return toast('No SponsorBlock user ID set.', false);

    const video = document.querySelector('video');
    const videoDuration = video && isFinite(video.duration) ? video.duration : undefined;
    if (videoDuration !== undefined && videoDuration <= SEGMENT.end) {
      return toast(`Video is only ${videoDuration.toFixed(1)}s long — segment doesn't fit.`, false);
    }

    btn.disabled = true;
    GM_xmlhttpRequest({
      method: 'POST',
      url: API,
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({
        videoID,
        userID,
        userAgent: 'sponsorblock-quick-intro/1.0.0',
        videoDuration,
        segments: [{
          segment: [SEGMENT.start, SEGMENT.end],
          category: SEGMENT.category,
          actionType: SEGMENT.actionType,
        }],
      }),
      onload(res) {
        btn.disabled = false;
        if (res.status === 200) {
          done[videoID] = Date.now();
          GM_setValue('submitted', done);
          toast(`Submitted ${fmt(SEGMENT.start)}–${fmt(SEGMENT.end)} as ${SEGMENT.category} ✔`);
          updateButton();
        } else {
          const reasons = {
            400: 'Bad request',
            403: 'Rejected by server',
            409: 'Already submitted (duplicate)',
            429: 'Rate limited — try again later',
          };
          toast(`Failed (${res.status}): ${reasons[res.status] || ''} ${res.responseText || ''}`.trim(), false);
          if (res.status === 409) { done[videoID] = Date.now(); GM_setValue('submitted', done); updateButton(); }
        }
      },
      onerror() { btn.disabled = false; toast('Network error contacting SponsorBlock.', false); },
    });
  }

  // Floating button (works across YouTube's SPA navigation)
  const btn = document.createElement('button');
  Object.assign(btn.style, {
    position: 'fixed', bottom: '16px', right: '16px', zIndex: 99999,
    padding: '8px 12px', border: 'none', borderRadius: '8px', cursor: 'pointer',
    font: 'bold 12px sans-serif', color: '#fff', background: '#00b2ff',
    boxShadow: '0 2px 8px rgba(0,0,0,.4)', opacity: '.85',
  });
  btn.title = 'Submit preconfigured SponsorBlock segment (Alt+Shift+I)';
  btn.addEventListener('click', submit);

  function updateButton() {
    const id = getVideoID();
    btn.style.display = id ? 'block' : 'none';
    btn.textContent = id && submitted()[id] ? `${LABEL} ✔` : LABEL;
  }

  document.body.appendChild(btn);
  updateButton();
  window.addEventListener('yt-navigate-finish', updateButton);
  window.addEventListener('popstate', updateButton);

  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === HOTKEY.key && e.altKey === HOTKEY.alt && e.shiftKey === HOTKEY.shift) {
      e.preventDefault();
      submit();
    }
  });

  GM_registerMenuCommand('Set SponsorBlock user ID', () => getUserID(true));
  GM_registerMenuCommand(`Submit ${LABEL}`, submit);
})();
