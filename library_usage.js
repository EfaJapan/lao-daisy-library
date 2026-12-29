// ================================================================
// library_usage.js — usage records for the Lao / Khmer DAISY Library (v1.0, 2026-12-30)
//   The same file is used by both libraries. Each page sets window.OU_CFG before loading it:
//     { api: web app URL, prefix: 'lo' or 'km', page: 'landing' | 'library' | 'register' }
//   Records are sent to the library's own Google Sheet (USAGE_LOG). No other service and no AI is used.
//   Never sent: name, email address, location. The device ID is a random number kept in this browser.
//   To stop: Config usage_log = FALSE in the library's sheet.
//
//   OU.ev(event, { book, val, det, sec })  … records one action
//   OU.ids()                               … { dev, vid } for the reading log
// ================================================================
(function () {
  'use strict';
  var C = window.OU_CFG || {}, P = (C.prefix || 'lib') + '_us_';
  var safe = function (f, d) { try { return f(); } catch (e) { return d; } };
  var rnd = function () { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 16); };
  var mem = {};                                   // used when the browser does not allow localStorage
  var get = function (k) { return safe(function () { return localStorage.getItem(P + k); }, mem[k] || null) || mem[k] || null; };
  var set = function (k, v) { mem[k] = v; safe(function () { localStorage.setItem(P + k, v); }); };

  var dev = get('dev'); if (!/^[a-z0-9]{6,24}$/.test(dev || '')) { dev = rnd(); set('dev', dev); }
  // a visit: all pages of this library until 30 minutes without any action
  function visit() {
    var v = (get('vis') || '').split('|'), now = Date.now();
    if (!v[0] || now - Number(v[1] || 0) > 1800000) v = [rnd()];
    set('vis', v[0] + '|' + now); return v[0];
  }
  var ua = navigator.userAgent;
  var device = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios'
    : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : 'other';
  var br = /FBAN|FBAV|Messenger/.test(ua) ? 'facebook' : /Line\//i.test(ua) ? 'line' : /Edg/.test(ua) ? 'edge' : /SamsungBrowser/.test(ua) ? 'samsung'
    : /OPR|Opera/.test(ua) ? 'opera' : /Firefox|FxiOS/.test(ua) ? 'firefox' : /Chrome|CriOS/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'other';
  var net = function () { return safe(function () { return navigator.connection.effectiveType || ''; }, '') || ''; };
  // where the visitor came from: only the site name, or ?from=… on our own links and flyers
  var ref = (function () {
    var f = safe(function () { return new URLSearchParams(location.search).get('from'); }, '');
    if (f) return 'from:' + f.replace(/[^\w-]/g, '').slice(0, 30);
    var h = safe(function () { return document.referrer ? new URL(document.referrer).hostname : ''; }, '');
    return !h ? 'direct' : h === location.hostname ? '' : h;
  })();

  function queue() { return safe(function () { return JSON.parse(get('q') || '[]'); }, []) || []; }
  function ev(name, o) {
    o = o || {};
    var q = queue();
    q.push({ t: new Date().toISOString(), vid: visit(), ev: name, page: C.page, book: o.book, val: o.val, det: o.det, sec: o.sec, ref: name === 'page_view' ? ref : '' });
    while (q.length > 60) q.shift();              // no connection for a long time: keep the newest
    set('q', JSON.stringify(q));
    clearTimeout(ev.t); ev.t = setTimeout(flush, 3000);
  }
  function flush(leaving) {
    var q = queue(); if (!q.length || !navigator.onLine || !C.api) return;
    var tok = safe(function () { var t = JSON.parse(localStorage.getItem(C.prefix + '_lr_token_v1') || 'null'); return t && t.exp * 1000 > Date.now() ? t.token : ''; }, '') || '';
    var body = new URLSearchParams({ action: 'visit', dev: dev, token: tok, events: JSON.stringify(q),
      ctx: JSON.stringify({ dev: device, br: br, scr: screen.width + 'x' + screen.height, lang: navigator.language || '', net: net() }) });
    set('q', '[]');
    if (leaving === true && navigator.sendBeacon && navigator.sendBeacon(C.api, body)) return;
    fetch(C.api, { method: 'POST', body: body, mode: 'no-cors', keepalive: true }).catch(function () {
      if (going) return;                                               // the page was closed after sending: it has arrived, do not send twice
      set('q', JSON.stringify(q.concat(queue()).slice(-60)));             // try again with the next action
    });
  }

  // time on the page: only while it is visible
  var shown = document.visibilityState === 'visible' ? Date.now() : 0, sec = 0, left = false, going = false;
  function leave() {
    going = true;
    if (shown) { sec += (Date.now() - shown) / 1000; shown = 0; }
    if (sec >= 1 && !left) { left = true; ev('page_leave', { sec: Math.min(Math.round(sec), 7200) }); sec = 0; }
    clearTimeout(ev.t); flush(true);
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leave(); else { shown = Date.now(); left = false; going = false; } });
  window.addEventListener('pagehide', leave);
  window.addEventListener('online', function () { flush(); });

  // errors in our own scripts (at most 3 per page)
  var errs = 0;
  window.addEventListener('error', function (e) {
    if (!e || !e.message || errs++ >= 3) return;
    ev('js_error', { det: String(e.message).slice(0, 120) + ' @' + String(e.filename || '').split('/').pop().split('?')[0] + ':' + (e.lineno || 0) });
  });
  // links to the reader apps, on any page
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return;
    var app = /play\.google\.com/.test(a.href) ? 'Android' : /apps\.apple\.com/.test(a.href) ? 'iPhone / iPad' : /apps\.microsoft\.com|thorium/i.test(a.href) ? 'Windows' : '';
    if (app) ev('app_link', { det: app });
  }, true);

  window.OU = { ev: ev, flush: flush, ids: function () { return { dev: dev, vid: visit() }; }, net: net };
  var ready = function () { setTimeout(function () {
    var n = safe(function () { return performance.getEntriesByType('navigation')[0]; }, null);
    ev('page_view', { val: n && n.loadEventStart ? Math.round(n.loadEventStart) / 1000 : '' });       // value: seconds until the page was shown
  }, 0); };
  if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready);
})();
