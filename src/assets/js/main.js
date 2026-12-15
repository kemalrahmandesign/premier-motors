/* Premier Motors: motion, header, open/closed status, appointment form. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PM = window.PM || {};

  /* ---------- Motion: reveals, word-rise headlines, count-ups ---------- */
  function splitWords(el) {
    if (el.dataset.split === 'done') return;
    var accent = (el.dataset.accent || '').toLowerCase().split(',').map(function (w) { return w.trim(); }).filter(Boolean);
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.textContent = '';
    words.forEach(function (w, i) {
      var wrap = document.createElement('span');
      wrap.className = 'word';
      wrap.setAttribute('aria-hidden', 'true');
      var bare = w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
      var acc = accent.map(function (a) { return a.normalize('NFD').replace(/[̀-ͯ]/g, ''); });
      if (acc.indexOf(bare) > -1) wrap.classList.add('word--accent');
      var inner = document.createElement('span');
      inner.textContent = w;
      inner.style.setProperty('--wd', i * 55 + 'ms');
      wrap.appendChild(inner);
      el.appendChild(wrap);
      el.appendChild(document.createTextNode(' '));
    });
    el.dataset.split = 'done';
  }

  function countUp(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    var target = parseFloat(el.dataset.count);
    var start = performance.now();
    var dur = 1500;
    function frame(now) {
      var p = Math.min((now - start) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = target;
    }
    requestAnimationFrame(frame);
  }

  function initMotion() {
    document.querySelectorAll('.split').forEach(splitWords);
    var targets = Array.prototype.slice.call(document.querySelectorAll('[data-reveal], .split'));
    function reveal(el) {
      if (el.classList.contains('in')) return;
      el.classList.add('in');
      el.querySelectorAll('[data-count]').forEach(countUp);
    }
    if (reduce || !('IntersectionObserver' in window)) {
      targets.forEach(reveal);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    targets.forEach(function (el) { io.observe(el); });
    function inView() {
      var vh = window.innerHeight;
      targets.forEach(function (el) {
        if (el.classList.contains('in')) return;
        var r = el.getBoundingClientRect();
        if (r.top < vh * 0.96 && r.bottom > 0) reveal(el);
      });
    }
    inView();
    window.addEventListener('load', inView);
    // Anchor jumps skip past sections; reveal everything above the viewport too.
    window.addEventListener('hashchange', function () { setTimeout(function () {
      targets.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight) reveal(el); });
    }, 60); });
  }

  /* ---------- Header, progress bar, mobile bar ---------- */
  function initScrollUI() {
    var prog = document.querySelector('.scroll-prog');
    var header = document.getElementById('header');
    var bar = document.getElementById('mobileCta');
    var form = document.getElementById('bookForm');
    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var st = window.scrollY;
        var h = document.documentElement.scrollHeight - window.innerHeight;
        if (prog) prog.style.width = (h > 0 ? (st / h) * 100 : 0) + '%';
        if (header) header.classList.toggle('scrolled', st > 12);
        if (bar && form) {
          var r = form.getBoundingClientRect();
          bar.classList.toggle('hide', r.top < window.innerHeight * 0.85 && r.bottom > 80);
        }
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    var toggle = document.getElementById('menuToggle');
    var links = document.getElementById('navLinks');
    if (toggle && links) {
      toggle.addEventListener('click', function () {
        var open = links.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      links.addEventListener('click', function (e) {
        if (e.target.closest('a')) { links.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && links.classList.contains('open')) { links.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); }
      });
    }
  }

  /* ---------- Open / closed status (shop time, America/New_York) ---------- */
  function initStatus() {
    var els = document.querySelectorAll('[data-open-status]');
    if (!els.length || !PM.hours) return;
    function nowNY() {
      try {
        var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
        var o = {};
        parts.forEach(function (p) { o[p.type] = p.value; });
        return { day: o.weekday, mins: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
      } catch (e) { return null; }
    }
    function toMin(s) { var a = s.split(':'); return +a[0] * 60 + +a[1]; }
    function render() {
      var n = nowNY();
      if (!n) return;
      var weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].indexOf(n.day) > -1;
      var open = toMin(PM.hours.open), close = toMin(PM.hours.close);
      var isOpen = weekday && n.mins >= open && n.mins < close;
      els.forEach(function (el) {
        var es = el.dataset.lang === 'es';
        var txt;
        if (isOpen) txt = es ? 'Abierto ahora · cierra a las 5:00 PM' : 'Open now · closes 5:00 PM';
        else if (weekday && n.mins < open) txt = es ? 'Cerrado · abre hoy a las 8:00 AM' : 'Closed · opens today 8:00 AM';
        else if (n.day === 'Fri' || n.day === 'Sat' || n.day === 'Sun') txt = es ? 'Cerrado · abre el lunes 8:00 AM' : 'Closed · opens Monday 8:00 AM';
        else txt = es ? 'Cerrado · abre mañana 8:00 AM' : 'Closed · opens tomorrow 8:00 AM';
        el.innerHTML = '<span class="status-dot' + (isOpen ? ' open' : '') + '"></span><span>' + txt + '</span>';
      });
    }
    render();
    setInterval(render, 60000);
  }

  /* ---------- Appointment form ---------- */
  function initForm() {
    var form = document.getElementById('bookForm');
    if (!form) return;
    var es = form.dataset.lang === 'es';
    var status = document.getElementById('formStatus');
    var boxes = Array.prototype.slice.call(form.querySelectorAll('[name="services"]'));
    // Tick one or more services; a link can pass several separated by "|".
    function pick(list) {
      String(list || '').split('|').forEach(function (v) {
        boxes.forEach(function (b) { if (b.value === v.trim()) b.checked = true; });
      });
    }
    var msg = form.querySelector('[name="message"]');
    var date = form.querySelector('[name="preferred_date"]');
    if (date) { try { date.min = new Date().toISOString().slice(0, 10); } catch (e) {} }
    // Service pages link here as /?service=Brakes#contact: pre-select that service.
    try {
      var want = new URLSearchParams(location.search).get('service');
      if (want) pick(want);
    } catch (e) {}

    // "Book this special" / "Get a free estimate" buttons pre-fill the service.
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-service]');
      if (!a) return;
      pick(a.dataset.service);
      if (a.dataset.special && msg && !msg.value) msg.value = (es ? 'Me interesa el especial: ' : 'I’d like to book the special: ') + a.dataset.special;
    });

    // ---- Spam defenses (no captcha, nothing extra for real customers) ----
    // 1) honeypot "botcheck"  2) a real person touched the form and took a few seconds
    // 3) sales-pitch score: high = silently dropped (sender still sees "Thank you"),
    //    medium = delivered with "[Possible spam]" in the subject so a real customer is never lost.
    var loadedAt = Date.now(), touched = false;
    ['keydown', 'input', 'pointerdown', 'touchstart', 'paste'].forEach(function (ev) {
      form.addEventListener(ev, function () { touched = true; }, { passive: true, once: true });
    });
    var SPAM_RULES = [
      [3, /opt[\s-]?out|reply\s+["“]?(yes|stop)\b|\bunsubscribe\b|\bstop to\b|\bto opt\b/i],
      [2, /\bzoom\b|\b\d{1,2}[\s-]?min(ute)?s?\b[^.]{0,20}\bcall\b|\b(quick|short|brief) (call|chat)\b/i],
      [2, /[Vv]irtual ([Aa]ssistant|[Hh]and)|\bVA\b|\bAI\b|[Aa]rtificial [Ii]ntelligence|[Cc]hat\s?GPT|\b[Aa]utomat(e|ion)\b/],
      [2, /\bSEO\b|backlinks?|search engine|first page of google|google (ranking|maps ranking)|rank (higher|your)|lead[\s-]?gen|more (leads|customers|clients)|marketing (agency|services)/i],
      [2, /web\s?(site)? ?(design|redesign|development|developer)|app development|social media (management|marketing)/i],
      [2, /(free for|first|free) \d+ days|free trial|no obligation|limited time/i],
      [2, /\b(funding|loan|merchant|cash advance|credit line|invoice factoring|crypto|bitcoin|investment opportunity)\b/i],
      [1, /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|ai|biz)\/\S*/i],
      [1, /\byour (website|site|online presence|google (listing|profile)|business listing)\b/i],
      [1, /[\w.+-]+@[\w-]+\.[\w.]+/],
      [1, /per (accepted )?(hour|month|worker)|\$\d[\d,]*\s*(per|\/)\s*(month|hour)/i],
      [1, /\b(our|my) (company|agency|team|firm) (helps|works with|specializes)|\bbusiness owners?\b|\bpartnership\b/i],
    ];
    function spamScore(d, chosen) {
      var text = [d.message, d.name, d.vehicle].join(' ');
      var s = 0;
      SPAM_RULES.forEach(function (r) { if (r[1].test(text)) s += r[0]; });
      if ((d.message || '').length > 450) s += 1;
      if (!d.vehicle && !chosen.length) s += 1;
      return s;
    }
    function fakeSuccess() {
      form.classList.add('sent');
      status.className = 'form-status';
      status.textContent = es ? '¡Gracias! Recibimos su solicitud.' : 'Thank you! We got your request.';
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.querySelector('[name="name"]');
      var phone = form.querySelector('[name="phone"]');
      var bad = [];
      [name, phone].forEach(function (f) { f.classList.remove('invalid'); if (!f.value.trim()) bad.push(f); });
      if (phone.value.trim() && phone.value.replace(/\D/g, '').length < 10) bad.push(phone);
      if (bad.length) {
        bad.forEach(function (f) { f.classList.add('invalid'); });
        bad[0].focus();
        status.className = 'form-status error';
        status.textContent = es ? 'Por favor escriba su nombre y un número de teléfono válido.' : 'Please enter your name and a valid phone number.';
        return;
      }
      if (form.querySelector('[name="botcheck"]').checked) return fakeSuccess();
      if (!touched || Date.now() - loadedAt < 3000) return fakeSuccess();
      if (!PM.formReady) {
        status.className = 'form-status error';
        status.innerHTML = (es ? 'El formulario aún no está conectado. Llámenos al ' : 'Online requests aren\u2019t connected yet. Please call us at ') + '<a href="tel:+13013402130"><u>(301) 340-2130</u></a>.';
        if (window.console) console.warn('Booking form: set web3formsKey in src/data/site.json');
        return;
      }

      var data = {};
      new FormData(form).forEach(function (v, k) { if (k !== 'botcheck' && k !== 'services') data[k] = v; });
      var chosen = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      data.services = chosen.length ? chosen.join(', ') : (es ? 'No especificado' : 'Not specified');
      var score = spamScore(data, chosen);
      if (score >= 4) return fakeSuccess();
      if (score >= 2) data.subject = '[Possible spam] ' + data.subject;
      if (data.email) data.replyto = data.email;
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      status.className = 'form-status';
      status.textContent = es ? 'Enviando…' : 'Sending…';

      fetch(PM.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j || res.j.success !== true) throw new Error((res.j && res.j.message) || 'send failed');
          form.classList.add('sent');
          status.className = 'form-status';
          status.textContent = es
            ? '¡Gracias! Recibimos su solicitud y le llamaremos pronto para confirmar.'
            : 'Thank you! We got your request and will call you shortly to confirm.';
          if (window.gtag) window.gtag('event', 'generate_lead', { form: 'appointment' });
        })
        .catch(function () {
          btn.disabled = false;
          status.className = 'form-status error';
          status.innerHTML = (es ? 'No se pudo enviar. Llámenos al ' : 'Something went wrong. Please call us at ') + '<a href="tel:+13013402130"><u>(301) 340-2130</u></a>.';
        });
    });
  }

  /* ---------- Call-click analytics ---------- */
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-tel]') && window.gtag) window.gtag('event', 'click_to_call');
  });

  /* ---------- Live Google reviews (Maps JavaScript API, Place class) ---------- */
  function initReviews() {
    var grid = document.querySelector('[data-google-reviews]');
    if (!grid) return;
    var started = false;
    function esc(t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }
    function stars(n) {
      var out = '<span class="stars" aria-label="' + n + ' out of 5 stars">';
      for (var k = 1; k <= 5; k++) out += '<svg class="icon' + (k <= Math.round(n) ? ' on' : '') + '" aria-hidden="true"><use href="#i-star"></use></svg>';
      return out + '</span>';
    }
    function render(place) {
      var list = (place.reviews || []).filter(function (r) { return r && r.text; });
      if (!list.length) return;
      grid.innerHTML = list.slice(0, 6).map(function (r, i) {
        var a = r.authorAttribution || {};
        var name = a.displayName || 'Google user';
        return '<article class="rev-card in" style="--rd:' + (i % 3) * 90 + 'ms"><div class="rev-top">' + stars(r.rating || 0) +
          '<span class="rev-src"><svg class="icon" aria-hidden="true"><use href="#i-google"></use></svg>Google</span></div>' +
          '<p class="quote">' + esc(r.text) + '</p><div class="rev-foot">' +
          (a.photoURI ? '<img class="rev-ava" src="' + esc(a.photoURI) + '" alt="" width="46" height="46" loading="lazy" referrerpolicy="no-referrer">' : '<div class="rev-ava">' + esc(name.charAt(0)) + '</div>') +
          '<div><div class="rev-name">' + (a.uri ? '<a href="' + esc(a.uri) + '" target="_blank" rel="noopener">' + esc(name) + '</a>' : esc(name)) + '</div>' +
          '<div class="rev-meta">' + esc(r.relativePublishTimeDescription || '') + '</div></div></div></article>';
      }).join('');
      var sum = document.querySelector('[data-rev-summary]');
      if (sum && place.rating) {
        sum.innerHTML = '<span class="rev-score">' + Number(place.rating).toFixed(1) + '</span>' + stars(place.rating) +
          '<span class="rev-count">' + (place.userRatingCount ? esc(place.userRatingCount) + ' reviews on Google' : 'on Google') + '</span>';
        sum.hidden = false;
      }
      if (place.googleMapsURI) document.querySelectorAll('[data-rev-all]').forEach(function (l) { l.href = place.googleMapsURI; });
    }
    function load() {
      if (started) return;
      started = true;
      window.__pmReviews = function () {
        google.maps.importLibrary('places').then(function (lib) {
          var place = new lib.Place({ id: grid.dataset.placeId });
          return place.fetchFields({ fields: ['rating', 'userRatingCount', 'reviews', 'googleMapsURI'] }).then(function () { render(place); });
        }).catch(function (e) { if (window.console) console.warn('Google reviews:', e && e.message); });
      };
      var s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(grid.dataset.key) + '&v=weekly&loading=async&callback=__pmReviews';
      s.async = true;
      document.head.appendChild(s);
    }
    // Only call Google when the reviews section is close to the screen (keeps API usage low).
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
      io.observe(grid);
    } else load();
  }

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  initMotion();
  initScrollUI();
  initStatus();
  // Hide specials past their expiry date (end of day, shop time).
  try {
    var todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    document.querySelectorAll('[data-expires]').forEach(function (el) { if (el.getAttribute('data-expires') < todayET) el.remove(); });
  } catch (e) {}

  initForm();
  initReviews();
})();
