/* ==========================================================
   LUNE — interactions & scroll choreography
   ========================================================== */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* ---------- Smooth scroll ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ duration: 1.2, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
    window.lenis = lenis;
  }
  const scrollTo = (target) => {
    if (lenis) lenis.scrollTo(target, { duration: 1.8, easing: t => 1 - Math.pow(1 - t, 4) });
    else (typeof target === 'number' ? window.scrollTo(0, target) : target.scrollIntoView({ behavior: 'smooth' }));
  };

  /* ---------- Menu + anchors ---------- */
  const burger = $('.nav__burger');
  const setMenu = (open) => {
    document.body.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open);
    $('.menu').setAttribute('aria-hidden', !open);
    if (lenis) open ? lenis.stop() : lenis.start();
  };
  burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    const t = id.length > 1 ? $(id) : null;
    if (!t) return;
    e.preventDefault();
    setMenu(false);
    // the hero is a long zoom — jump past it for in-page links
    scrollTo(id === '#top' ? 0 : t);
  }));

  /* ---------- Text splitting ---------- */
  function splitWords(el, mask = true) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const w = document.createElement('span');
        w.className = mask ? 'w mask' : 'w';
        const i = document.createElement('span');
        i.className = 'wi';
        i.textContent = part;
        w.appendChild(i);
        frag.appendChild(w);
      });
      n.parentNode.replaceChild(frag, n);
    });
    return $$('.wi', el);
  }

  /* ---------- Orb ---------- */
  const canvas = $('#orb');
  let orb = null;
  if (window.LuneOrb) {
    orb = new LuneOrb(canvas, 'assets/img/moon.jpg');
    if (orb.failed) { orb = null; document.documentElement.classList.add('no-webgl'); canvas.remove(); }
  }
  const intro = { v: 0 };
  const hero = $('.hero');
  const cta = $('.cta');
  const word = $('.hero__word');
  const orbit = $('.orbit');
  let wordSize = 0;

  gsap.ticker.add((time) => {
    if (!orb) return;
    const H = window.innerHeight;
    const s = orb.state;
    const hr = hero.getBoundingClientRect();
    if (hr.bottom > 1) {
      // Hero: the moon on cream; scrolling falls into it
      const p = clamp(-hr.top / (hr.height - H), 0, 1);
      const k = smooth(0, .9, p);
      const W = document.documentElement.clientWidth, m = Math.min(W, H);
      const R0 = W < H ? .36 : .3;
      const baseCy = .035 - (1 - intro.v) * .08;
      const R = lerp(R0, 2.4, k * k * k) * lerp(.55, 1, intro.v);
      s.r = R;
      s.cx = 0;
      s.cy = lerp(baseCy, .16 * R, k);
      s.horizon = -1e5;
      s.reflect = 0;
      s.opacity = intro.v;
      // the wordmark rides on the moon, like the logo
      const fs = Math.round(.9 * R0 * m);
      if (fs !== wordSize) { wordSize = fs; word.style.fontSize = fs + 'px'; }
      word.style.top = (H / 2 - baseCy * m) + 'px';
      // the orbit ring circles the moon
      const os = Math.round(2 * R0 * m * 1.2 / .955);
      orbit.style.width = orbit.style.height = os + 'px';
      orbit.style.top = (H / 2 - baseCy * m) + 'px';
      s.glow = 1 - k * .6;
      s.detail = 1 - smooth(.25, .8, p);
      s.spin = time * .05 + p * 2.2;
      s.visible = p < .995;
      s.clipMin = Math.max(0, H - hr.bottom + 2);
      s.clipMax = H;
    } else {
      const cr = cta.getBoundingClientRect();
      if (cr.top < H && cr.bottom > 0) {
        // CTA: the moon rises over the night
        const p = clamp(-cr.top / (cr.height - H), 0, 1);
        const enter = clamp(1 - cr.top / H, 0, 1);
        const rise = smooth(0, 1, enter * .55 + p * .9);
        s.cx = 0;
        s.r = lerp(.36, .5, smooth(.2, 1, p));
        s.cy = lerp(-1.2, -.62, 1 - Math.pow(1 - rise, 3));
        s.glow = 1.25;
        s.detail = 1;
        s.reflect = 0;
        s.horizon = -1e5;
        s.spin = time * .05 + p * 1.5;
        s.opacity = 1;
        s.visible = true;
        s.clipMin = Math.max(0, H - cr.bottom);
        s.clipMax = Math.min(H, H - cr.top);
      } else {
        s.visible = false;
      }
    }
    orb.render(time);
  });

  /* ---------- Hero scroll choreography ---------- */
  const heroLetters = $$('.hero__word .hl');
  const heroTl = gsap.timeline({
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom bottom', scrub: true }
  });
  heroTl
    .fromTo(heroLetters, { x: 0 }, { x: (i) => `${(i - 1.5) * 26}vw`, ease: 'power2.in', duration: .55, immediateRender: false }, 0)
    .fromTo(heroLetters, { opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(10px)', ease: 'power1.in', duration: .35, immediateRender: false }, .2)
    .fromTo('.hero__tag', { y: 0, opacity: 1 }, { y: -60, opacity: 0, ease: 'none', duration: .22, immediateRender: false }, 0)
    .fromTo(['.hero__top', '.hero__bottom'], { opacity: 1, y: 0 }, { opacity: 0, y: 0, ease: 'none', duration: .15, immediateRender: false }, 0)
    .fromTo('.orbit', { opacity: 1, scale: 1 }, { opacity: 0, scale: 1.6, ease: 'power1.in', duration: .3, immediateRender: false }, 0)
    .fromTo('.hero__veil', { opacity: 0 }, { opacity: 1, ease: 'none', duration: .14, immediateRender: false }, .86)
    .set({}, {}, 1);

  /* ---------- Preloader → hero intro ---------- */
  const pre = $('.preloader');
  const countEl = $('.preloader__count');
  const phases = $$('.phase');
  const count = { v: 0 };
  const loadAnim = gsap.to(count, {
    v: 100, duration: reduce ? .2 : 1.3, ease: 'power2.inOut',
    onUpdate() {
      countEl.textContent = String(Math.round(count.v)).padStart(3, '0');
      const idx = Math.min(phases.length - 1, Math.floor(count.v / 100 * phases.length));
      phases.forEach((p, i) => p.classList.toggle('on', i <= idx));
    }
  });
  const fontsLoaded = document.fonts ? document.fonts.ready : Promise.resolve();
  const timeout = new Promise(r => setTimeout(r, 1500)); // never hold the page for slow images

  gsap.set('.hero__word .hli', { yPercent: 110 });
  gsap.set(['.hero__tag', '.hero__top', '.hero__bottom'], { opacity: 0, y: 20 });
  gsap.set('.orbit', { xPercent: -50, yPercent: -50, opacity: 0, scale: .8 });
  if (!reduce) gsap.to('.orbit', { rotation: 360, duration: 70, repeat: -1, ease: 'none' });

  Promise.all([loadAnim.then(), Promise.race([fontsLoaded, timeout])]).then(() => {
    const tl = gsap.timeline({
      onComplete() { pre.remove(); }
    });
    tl.to('.preloader__inner', { y: -40, opacity: 0, duration: .7, ease: 'power3.in' })
      .to(pre, { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut' }, '-=.25')
      .add(() => {
        // the page is usable the moment the curtain lifts
        document.body.classList.remove('is-loading');
        if (lenis) lenis.start();
        ScrollTrigger.refresh();
      }, '<.15')
      .to(intro, { v: 1, duration: 2.4, ease: 'expo.out' }, '-=.75')
      .to('.orbit', { opacity: 1, scale: 1, duration: 2.2, ease: 'expo.out' }, '<.3')
      .to('.hero__word .hli', { yPercent: 0, duration: 1.6, stagger: .08, ease: 'expo.out' }, '<.35')
      .to(['.hero__top', '.hero__tag', '.hero__bottom'], { opacity: 1, y: 0, duration: 1.2, stagger: .1, ease: 'expo.out' }, '<.3')
      .add(() => document.body.classList.add('nav-in'), '<');
    if (reduce) tl.progress(1);
  });

  /* ---------- Nav behaviour ---------- */
  const nav = $('.nav');
  let lastY = 0;
  const onScroll = (y) => {
    const dir = y > lastY ? 1 : -1;
    nav.classList.toggle('nav--solid', y > 60);
    nav.classList.toggle('nav--hidden', dir === 1 && y > 300 && !document.body.classList.contains('menu-open'));
    lastY = y;
  };
  if (lenis) lenis.on('scroll', ({ scroll }) => onScroll(scroll));
  else window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });

  $$('[data-theme="dark"]').forEach(sec => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 40px', end: 'bottom 40px',
      onToggle: () => {
        const any = $$('[data-theme="dark"]').some(d => { const r = d.getBoundingClientRect(); return r.top <= 40 && r.bottom >= 40; });
        document.body.classList.toggle('nav-dark', any);
      }
    });
  });

  /* ---------- Instagram strip: endless, follows scroll speed ---------- */
  const igIn = $('.igstrip__in');
  if (igIn) {
    igIn.innerHTML += igIn.innerHTML;
    let ix = 0;
    gsap.ticker.add(() => {
      const r = igIn.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const v = lenis ? Math.min(Math.abs(lenis.velocity), 60) : 0;
      ix -= .6 + v * .15;
      const half = igIn.scrollWidth / 2;
      if (ix <= -half) ix += half;
      igIn.style.transform = `translate3d(${ix.toFixed(1)}px,0,0)`;
    });
    gsap.from('.ig', { y: 60, opacity: 0, duration: 1.2, stagger: .05, ease: 'expo.out', scrollTrigger: { trigger: '.igstrip', start: 'top 85%' } });
  }

  /* ---------- Generic reveals ---------- */
  $$('[data-split]').forEach(el => {
    const ws = splitWords(el);
    gsap.from(ws, {
      yPercent: 115, rotate: 4, duration: 1.4, ease: 'expo.out', stagger: .06,
      scrollTrigger: { trigger: el, start: 'top 88%' }
    });
  });
  $$('[data-fade]').forEach(el => gsap.from(el, {
    y: 36, opacity: 0, duration: 1.3, ease: 'expo.out',
    scrollTrigger: { trigger: el, start: 'top 92%' }
  }));
  $$('[data-img-reveal]').forEach(el => {
    const img = $('img', el);
    gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%' } })
      .fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut' })
      .fromTo(img, { scale: 1.4 }, { scale: 1, duration: 2, ease: 'expo.out' }, '<.15');
  });

  /* ---------- Parallax ---------- */
  $$('[data-speed]').forEach(el => {
    const sp = parseFloat(el.dataset.speed);
    gsap.fromTo(el, { y: () => sp * 90 }, {
      y: () => -sp * 90, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true }
    });
  });

  /* ---------- Classes: horizontal journey ---------- */
  const classes = $('.classes');
  const track = $('.classes__track');
  const bar = $('.classes__progress span');
  const dist = () => Math.max(0, track.scrollWidth - document.documentElement.clientWidth);
  const mmClasses = gsap.matchMedia();
  mmClasses.add('(min-width: 901px)', () => {
    const hTween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: classes, start: 'top top', end: () => '+=' + Math.max(dist() * 1.5, window.innerHeight * 2.2), pin: true, scrub: 1,
        invalidateOnRefresh: true, anticipatePin: 1, refreshPriority: 20,
        onUpdate: self => gsap.set(bar, { scaleX: self.progress })
      }
    });
    $$('.card').forEach((card) => {
      const img = $('.card__media img', card);
      if (img) {
        gsap.fromTo(img, { xPercent: -8 }, {
          xPercent: 8, ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: hTween, start: 'left right', end: 'right left', scrub: true }
        });
      }
      gsap.from(card, {
        y: 80, rotate: 3, opacity: 0, duration: 1.2, ease: 'expo.out',
        scrollTrigger: { trigger: card, containerAnimation: hTween, start: 'left 92%' }
      });
    });
  });
  mmClasses.add('(max-width: 900px)', () => {
    const onSwipe = () => {
      const max = track.scrollWidth - track.clientWidth;
      gsap.set(bar, { scaleX: max > 0 ? track.scrollLeft / max : 0 });
    };
    track.addEventListener('scroll', onSwipe, { passive: true });
    onSwipe();
    return () => track.removeEventListener('scroll', onSwipe);
  });
  gsap.from('.classes__intro > *', {
    y: 40, opacity: 0, duration: 1.3, ease: 'expo.out', stagger: .1,
    scrollTrigger: { trigger: classes, start: 'top 70%' }
  });

  /* ---------- Space: click a frame to open it ---------- */
  const panels = $$('.panel');
  panels.forEach((pn, i) => {
    const open = () => panels.forEach((q, j) => {
      q.classList.toggle('is-open', j === i);
      q.setAttribute('aria-expanded', String(j === i));
    });
    pn.addEventListener('click', open);
    pn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
  gsap.from(panels, {
    y: 80, opacity: 0, duration: 1.4, stagger: .08, ease: 'expo.out',
    scrollTrigger: { trigger: '.panels', start: 'top 85%' }
  });

  /* ---------- Lagree: truths swap the photo ---------- */
  const lImgs = $$('.lagree__img');
  const truths = $$('.truth');
  const lCount = $('.lagree__count-n');
  const setTruth = (i) => {
    lImgs.forEach((im, j) => im.classList.toggle('is-on', j <= i));
    truths.forEach((t, j) => t.classList.toggle('is-active', j === i));
    lCount.textContent = String(i + 1).padStart(2, '0');
  };
  truths.forEach((t, i) => ScrollTrigger.create({
    trigger: t, start: 'top 60%', end: 'bottom 60%',
    onEnter: () => setTruth(i), onEnterBack: () => setTruth(i)
  }));

  /* ---------- Accordion ---------- */
  $$('.acc__btn').forEach(btn => btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') === 'true';
    const panel = btn.nextElementSibling;
    $$('.acc__btn[aria-expanded="true"]').forEach(b => {
      if (b === btn) return;
      b.setAttribute('aria-expanded', 'false');
      gsap.to(b.nextElementSibling, { height: 0, duration: .7, ease: 'expo.inOut' });
    });
    btn.setAttribute('aria-expanded', String(!open));
    gsap.to(panel, { height: open ? 0 : 'auto', duration: .8, ease: 'expo.inOut', onComplete: () => ScrollTrigger.refresh() });
  }));

  /* ---------- CTA: title rises with the moon ---------- */
  gsap.timeline({ scrollTrigger: { trigger: cta, start: 'top 60%', end: 'top -40%', scrub: 1 } })
    .from('.cta__line > span', { yPercent: 110, stagger: .15, ease: 'power3.out' })
    .from(['.cta__eyebrow', '.cta__actions'], { opacity: 0, y: 30, stagger: .1 }, '<.2');

  gsap.from('.footer__word', {
    yPercent: 40, opacity: 0, ease: 'expo.out', duration: 1.8,
    scrollTrigger: { trigger: '.footer__word', start: 'top 95%' }
  });

  /* ---------- Cursor ---------- */
  if (fine) {
    const cursor = $('.cursor');
    const dot = $('.cursor__dot');
    const ring = $('.cursor__ring');
    const label = $('.cursor__label');
    const rx = gsap.quickTo(ring, 'x', { duration: .55, ease: 'power3.out' });
    const ry = gsap.quickTo(ring, 'y', { duration: .55, ease: 'power3.out' });
    window.addEventListener('pointermove', e => {
      gsap.set(dot, { x: e.clientX, y: e.clientY });
      rx(e.clientX); ry(e.clientY);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      cursor.classList.toggle('on-dark', !!(el && el.closest('[data-theme="dark"], .preloader')));
    }, { passive: true });
    $$('a, button').forEach(el => {
      el.addEventListener('mouseenter', () => cursor.classList.add('is-hover'));
      el.addEventListener('mouseleave', () => cursor.classList.remove('is-hover'));
    });
    $$('[data-cursor]').forEach(el => {
      el.addEventListener('mouseenter', () => { label.textContent = el.dataset.cursor; cursor.classList.add('has-label'); });
      el.addEventListener('mouseleave', () => cursor.classList.remove('has-label'));
    });
    // cards book on click
    $$('.card:not(.card--end)').forEach(card => card.addEventListener('click', () => window.open('https://in.app.link/YHy348ImG5b', '_blank', 'noopener')));

    /* Magnetic buttons */
    $$('.magnetic').forEach(el => {
      const xTo = gsap.quickTo(el, 'x', { duration: .8, ease: 'elastic.out(1, .4)' });
      const yTo = gsap.quickTo(el, 'y', { duration: .8, ease: 'elastic.out(1, .4)' });
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * .35);
        yTo((e.clientY - (r.top + r.height / 2)) * .35);
      });
      el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
    });

    /* Tilt */
    $$('.tilt').forEach(el => {
      const rX = gsap.quickTo(el, 'rotateX', { duration: .9, ease: 'power3.out' });
      const rY = gsap.quickTo(el, 'rotateY', { duration: .9, ease: 'power3.out' });
      gsap.set(el, { transformPerspective: 900 });
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        rY(((e.clientX - r.left) / r.width - .5) * 10);
        rX(-((e.clientY - r.top) / r.height - .5) * 10);
      });
      el.addEventListener('pointerleave', () => { rX(0); rY(0); });
    });
  }

  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
