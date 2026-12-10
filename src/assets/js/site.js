/* site.js — reveals, navigation, menu, clock, parallax, process, work preview, enquiry form.
   No dependencies. Everything degrades to plain, readable HTML without it. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };

  /* ---- stagger indices (heading lines are split at build time, see build.mjs) ---- */
  $$('[data-stagger]').forEach(function (el) {
    [].forEach.call(el.children, function (c, i) { c.style.setProperty('--i', i); });
  });
  $$('.flow').forEach(function (el) {
    $$('.flow__node', el).forEach(function (n, i) { n.style.setProperty('--i', i); });
  });
  $$('.lots__cells').forEach(function (row) {
    $$('i', row).forEach(function (c, i) { c.style.setProperty('--i', i); });
  });

  /* ---- reveal on scroll ---- */
  var revealables = $$('[data-reveal], [data-split], [data-stagger], .section-head, .lots');
  // Only elements that start below the fold are hidden (.is-pending), so first paint is never
  // waiting on this script and LCP stays close to FCP. After the reveal the classes are dropped.
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target.__reveal || e.target;
        el.classList.add('is-in');
        io.unobserve(e.target);
        setTimeout(function () { el.classList.remove('is-pending', 'is-in'); }, 2600);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    var fold = innerHeight;
    revealables.forEach(function (el) {
      // a fully clipped element never reports as intersecting, so watch its parent instead
      var target = el.dataset.reveal === 'clip' ? el.parentNode : el;
      if (target.getBoundingClientRect().top < fold) return;
      el.classList.add('is-pending');
      if (target !== el) target.__reveal = el;
      io.observe(target);
    });
  }

  /* ---- nav: solid bar after scrolling, hides on the way down ---- */
  var nav = $('[data-nav]');
  var lastY = scrollY, ticking = false;
  function onScroll() {
    var y = scrollY;
    if (nav) {
      nav.classList.toggle('is-scrolled', y > 24);
      if (!root.classList.contains('menu-open')) nav.classList.toggle('is-hidden', y > lastY && y > 320);
    }
    lastY = y;
    parallax();
    ticking = false;
  }
  addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  if (nav) nav.addEventListener('focusin', function () { nav.classList.remove('is-hidden'); });

  /* ---- mobile menu ---- */
  var toggle = $('[data-menu-toggle]'), menu = $('[data-menu]');
  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', open);
    $('.sr-only', toggle).textContent = open ? 'Close menu' : 'Menu';
    root.classList.toggle('menu-open', open);
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(function () { menu.classList.add('is-open'); });
      var first = $('a', menu); if (first) first.focus({ preventScroll: true });
    } else {
      menu.classList.remove('is-open');
      menu.hidden = true;
    }
  }
  if (toggle && menu) {
    toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && root.classList.contains('menu-open')) { setMenu(false); toggle.focus(); }
      // keep Tab inside the open menu (toggle + menu links)
      if (e.key === 'Tab' && root.classList.contains('menu-open')) {
        var f = [toggle].concat($$('a, button', menu));
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    matchMedia('(min-width: 900px)').addEventListener('change', function (m) { if (m.matches) setMenu(false); });
  }

  /* ---- local time in India ---- */
  var clocks = $$('[data-clock]');
  if (clocks.length) {
    var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
    var tick = function () { var t = fmt.format(new Date()); clocks.forEach(function (c) { c.textContent = t; }); };
    tick(); setInterval(tick, 20000);
  }

  /* ---- subtle parallax (desktop, motion allowed) ---- */
  var plx = reduce || innerWidth < 900 ? [] : $$('[data-parallax]');
  function parallax() {
    var vh = innerHeight;
    plx.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var speed = parseFloat(el.dataset.parallax) || 0.1;
      var offset = (r.top + r.height / 2 - vh / 2) * -speed;
      el.style.transform = 'translate3d(0,' + offset.toFixed(1) + 'px,0)';
    });
  }
  onScroll();

  /* ---- process: sticky counter follows the step in view ---- */
  var steps = $$('.step');
  var count = $('[data-process-count]'), stepName = $('[data-process-name]'), bar = $('[data-process-bar]');
  if (steps.length && count && 'IntersectionObserver' in window) {
    var current = -1;
    var setStep = function (i) {
      if (i === current) return;
      current = i;
      steps.forEach(function (s, j) { s.classList.toggle('is-active', j === i); });
      var span = $('span', count);
      span.textContent = String(i + 1).padStart(2, '0');
      span.classList.remove('is-changing'); void span.offsetWidth; span.classList.add('is-changing');
      if (stepName) stepName.textContent = $('h3', steps[i]).textContent;
      if (bar) bar.style.setProperty('--p', ((i + 1) / steps.length).toFixed(3));
    };
    var sio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) setStep(steps.indexOf(e.target)); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    steps.forEach(function (s) { sio.observe(s); });
    setStep(0);
  }

  /* ---- work index: image preview follows the cursor ---- */
  var preview = $('[data-cursor-preview]');
  if (preview && finePointer && !reduce) {
    var x = 0, y = 0, cx = 0, cy = 0, raf = 0, rows = $$('[data-preview]');
    var loop = function () {
      cx += (x - cx) * 0.16; cy += (y - cy) * 0.16;
      preview.style.transform = 'translate3d(' + (cx + 28) + 'px,' + (cy - preview.offsetHeight / 2) + 'px,0)'; // sits beside the pointer so the title stays readable
      raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.5 ? requestAnimationFrame(loop) : 0;
    };
    var move = function (e) { x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(loop); };
    rows.forEach(function (row) {
      row.addEventListener('mouseenter', function (e) {
        if (!preview.classList.contains('is-on')) { cx = x = e.clientX; cy = y = e.clientY; }
        $$('img', preview).forEach(function (img) { img.classList.toggle('is-on', img.dataset.for === row.dataset.preview); });
        preview.classList.add('is-on');
        move(e);
      });
      row.addEventListener('mousemove', move);
      row.addEventListener('mouseleave', function () { preview.classList.remove('is-on'); });
    });
  }

  /* ---- enquiry form → Google Apps Script (apps-script/Code.gs) ---- */
  // Paste the Apps Script /exec URL here after deploying (see DEPLOY.md), then rebuild.
  var ENQUIRY_URL = 'https://script.google.com/macros/s/AKfycbx-bV6q6m3aVG8QMwX22j92OKNi_8hVmRgHG5cB5ZiZZ6q-j_bRiMPHrK448_J6tgJ6/exec';
  var FALLBACK_EMAIL = 'info@parixit.dev';

  $$('[data-enquiry]').forEach(function (form) {
    var status = $('[data-form-status]', form);
    var success = form.parentNode.querySelector('[data-form-success]');
    var btn = $('button[type="submit"]', form);
    var btnLabel = btn.innerHTML;

    // ?service=seo preselects the service (links from service pages)
    var want = new URLSearchParams(location.search).get('service');
    if (want && form.service) {
      [].forEach.call(form.service.options, function (o) { if (o.dataset.key === want) form.service.value = o.value; });
    }

    var messages = {
      name: 'Please enter your name.',
      email: 'Please enter a valid email address, e.g. name@company.com.',
      service: 'Please choose the service you need.',
      details: 'Please describe your project in a sentence or two (at least 20 characters).'
    };
    function check(field) {
      var bad = !field.checkValidity();
      var err = document.getElementById(field.id + '-error');
      field.setAttribute('aria-invalid', bad);
      if (err) err.textContent = bad ? (messages[field.name] || 'Please check this field.') : '';
      return !bad;
    }
    $$('input[required], select[required], textarea[required]', form).forEach(function (f) {
      f.addEventListener('blur', function () { if (f.value) check(f); });
      f.addEventListener('input', function () { if (f.getAttribute('aria-invalid') === 'true') check(f); });
      f.addEventListener('change', function () { if (f.getAttribute('aria-invalid') === 'true') check(f); });
    });

    function mailtoFallback(data) {
      var body = 'Name: ' + data.name + '\nBusiness: ' + (data.business || '-') + '\nService: ' + data.service +
        '\nBudget: ' + data.budget + '\n\n' + data.details;
      return 'mailto:' + FALLBACK_EMAIL + '?subject=' + encodeURIComponent('Project enquiry — ' + data.name) +
        '&body=' + encodeURIComponent(body);
    }
    function fail(data, reason) {
      btn.disabled = false; btn.classList.remove('is-loading'); btn.innerHTML = btnLabel;
      status.innerHTML = 'Your enquiry could not be sent from this form just now. Nothing was submitted. ' +
        '<a href="' + mailtoFallback(data) + '">Send it by email instead</a> — your details are already filled in — ' +
        'or write to <a href="mailto:' + FALLBACK_EMAIL + '">' + FALLBACK_EMAIL + '</a>.';
      // on a local preview only, show the backend's reason so setup problems are visible without devtools
      if (reason && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
        var dbg = document.createElement('small');
        dbg.style.cssText = 'display:block;margin-top:.75rem;font-family:var(--font-mono);opacity:.8';
        dbg.textContent = 'Local debug — ' + reason;
        status.appendChild(dbg);
      }
      status.focus();
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      status.innerHTML = '';
      var fields = $$('input[required], select[required], textarea[required]', form);
      var firstBad = null;
      fields.forEach(function (f) { if (!check(f) && !firstBad) firstBad = f; });
      if (firstBad) { firstBad.focus(); return; }

      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });
      if (data.website) return; // honeypot filled → bot; quietly do nothing

      btn.disabled = true; btn.classList.add('is-loading');
      btn.firstChild.textContent = 'Sending… ';

      if (ENQUIRY_URL.indexOf('PASTE_') !== -1) { fail(data); return; } // backend not deployed yet

      // text/plain body (no custom headers) avoids the CORS preflight Apps Script can't answer
      fetch(ENQUIRY_URL, { method: 'POST', body: JSON.stringify(data) })
        .then(function (r) { return r.json(); })
        .then(function (out) {
          if (!out || !out.ok) throw new Error((out && out.error) || 'send failed');
          // the enquiry is saved even if the confirmation mail failed — don't promise one that isn't coming
          if (out.mailed === false) $('p', success).textContent = 'I’ll read your message personally and reply within 48 hours.';
          form.hidden = true;
          success.hidden = false;
          success.focus();
        })
        .catch(function (err) {
          var reason = (err && err.message) || 'unknown error';
          console.warn('[enquiry] not sent:', reason); // the server's reason, for debugging; visitors see the friendly message
          fail(data, reason);
        });
    });
  });
})();
