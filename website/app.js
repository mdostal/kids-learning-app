/* Ramble Hollow v2 — Progressive Enhancement Script
 * - Accessible mobile navigation drawer
 * - Full WAI-ARIA showcase tabs (roving tabindex + arrow keys + smooth crossfade)
 * - Balanced 4/4/4 plushie cast filter + authentic Web Audio FRIEND_GREET_TONES chimes + hop animation
 * - Age-band & subject world explorer filters with aria-live status
 * - Offscreen-paused, DPR-scaled, deltaTime-normalized snow canvas with WCAG 2.2.2 Pause button
 * - IntersectionObserver staggered scroll reveals
 */

(function () {
  'use strict';

  document.documentElement.classList.add('js-ready');

  /* ---------- Accessible Mobile Drawer ---------- */
  function initMobileNav() {
    const toggle = document.getElementById('nav-toggle');
    const nav = document.getElementById('primary-nav');
    if (!toggle || !nav) return;

    function closeNav() {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    }

    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });

    nav.addEventListener('click', (e) => {
      if (e.target.closest('a')) closeNav();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        closeNav();
        toggle.focus();
      }
    });
  }

  /* ---------- WAI-ARIA Gameplay Showcase Tabs ---------- */
  const SHOWCASE_SLIDES = {
    village: {
      src: 'assets/hero-village.webp',
      alt: 'Ramble Hollow winter village plaza with Luma the Lantern Sprite, Nubbin the Lop-Eared Bunny, snow-covered cottages, and 3D pine trees',
      caption: 'Painted winter village with 12 animated 3D plushie friends.',
    },
    flyin: {
      src: 'assets/flyin-3d.webp',
      alt: 'The village plaza where the opening film of Ramble Hollow lands, with plushie friends waving among snowy pines',
      caption: 'A short opening film swoops into the village and ends on the exact frame the game starts on.',
    },
    phonics: {
      src: 'assets/tutorial-phonics.webp',
      alt: 'Picture and word phonics activity showing an animated visual How to Play tutorial matching dog to its picture',
      caption: 'Animated visual tutorials & spoken prompts — zero reading required.',
    },
    map: {
      src: 'assets/world-map.webp',
      alt: 'Illustrated 3x3 Ramble Hollow world map showing 10 worlds with star badges and fast-hop navigation',
      caption: '10 painted worlds connected by a kid-friendly fast-hop map.',
    },
  };

  function initShowcase() {
    const tablist = document.getElementById('showcase-tablist');
    const img = document.getElementById('showcase-img');
    const caption = document.getElementById('showcase-caption-text');
    const panel = document.getElementById('showcase-panel');
    if (!tablist || !img || !caption || !panel) return;

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));

    function activate(tab, moveFocus) {
      const key = tab.dataset.slide;
      const slide = SHOWCASE_SLIDES[key];
      if (!slide) return;

      tabs.forEach((t) => {
        const active = t === tab;
        t.setAttribute('aria-selected', String(active));
        t.tabIndex = active ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', tab.id);

      img.classList.add('is-fading');
      window.setTimeout(() => {
        img.src = slide.src;
        img.alt = slide.alt;
        caption.textContent = slide.caption;
        img.classList.remove('is-fading');
      }, 110);

      if (moveFocus) tab.focus();
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activate(tab, false));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next !== null) {
          e.preventDefault();
          activate(tabs[next], true);
        }
      });
    });
  }

  /* ---------- Web Audio Authentic Plushie Greet Chimes ---------- */
  let audioCtx = null;

  function playGreetTones(tones) {
    if (!Array.isArray(tones) || tones.length === 0) return;
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return;
    if (!audioCtx) audioCtx = new AudioContextCtor();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    let t = audioCtx.currentTime + 0.01;
    tones.forEach((tone) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const dur = (tone.ms || 90) / 1000;
      osc.type = tone.wave || 'sine';
      osc.frequency.setValueAtTime(tone.freq || 660, t);
      if (tone.to) {
        osc.frequency.exponentialRampToValueAtTime(tone.to, t + dur);
      }
      const peak = Math.min(tone.vol || 0.35, 0.45);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur * 0.92;
    });
  }

  /* ---------- Cast & World Rendering / Filtering ---------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bindChimeButtons(castById) {
    document.querySelectorAll('.chime-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.castId;
        const member = castById.get(id);
        const card = btn.closest('.cast-card');
        if (card) {
          card.classList.remove('is-hopping');
          void card.offsetWidth;
          card.classList.add('is-hopping');
          window.setTimeout(() => card.classList.remove('is-hopping'), 650);
        }
        if (member && member.greetTones) {
          playGreetTones(member.greetTones);
        }
      });
    });
  }

  function initCastFilter(castList) {
    const grid = document.getElementById('cast-grid');
    const filterRow = document.getElementById('cast-filters');
    const status = document.getElementById('cast-status');
    if (!grid || !filterRow) return;

    const castById = new Map(castList.map((c) => [c.id, c]));

    function render(group) {
      const items = group === 'all' ? castList : castList.filter((c) => c.group === group);
      grid.innerHTML = items
        .map(
          (c, i) => `
          <li class="cast-card" style="--plush-tint: ${escapeHtml(c.color)}26; --plush-accent: ${escapeHtml(c.color)}; --breathe-delay: ${(i % 4) * -0.85}s;">
            <div class="cast-stage">
              <img src="${escapeHtml(c.portrait)}" alt="${escapeHtml(c.name)}, a ${escapeHtml(c.species)} plushie" width="126" height="126" decoding="async" />
            </div>
            <div class="cast-heading">
              <h3>${escapeHtml(c.name)}</h3>
              <span class="species-pill">${escapeHtml(c.species)}</span>
            </div>
            <p class="cast-bio">${escapeHtml(c.bio)}</p>
            <div class="cast-foot">
              <span>${escapeHtml(c.location)}</span>
              <button type="button" class="chime-btn" data-cast-id="${escapeHtml(c.id)}" aria-label="Play greeting chime for ${escapeHtml(c.name)} the ${escapeHtml(c.species)}">Say hi</button>
            </div>
          </li>`,
        )
        .join('');
      bindChimeButtons(castById);
      if (status) {
        status.textContent = `Showing ${items.length} of ${castList.length} plushie friends.`;
      }
    }

    render('all');

    filterRow.addEventListener('click', (e) => {
      const btn = e.target.closest('button.chip');
      if (!btn) return;
      filterRow.querySelectorAll('button.chip').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      render(btn.dataset.group || 'all');
    });
  }

  function initSpeciesGuide(speciesList) {
    const list = document.getElementById('species-guide-list');
    if (!list || !Array.isArray(speciesList)) return;
    list.innerHTML = speciesList
      .map(
        (s) => `
        <li>
          <strong>${escapeHtml(s.plural)}</strong>
          <span>${escapeHtml(s.tagline)} Home: ${escapeHtml(s.homeBiome)}.</span>
        </li>`,
      )
      .join('');
  }

  function initWorldsExplorer(worlds) {
    const grid = document.getElementById('worlds-grid');
    const subjectRow = document.getElementById('world-subject-filters');
    const indexList = document.getElementById('world-index-list');
    const status = document.getElementById('worlds-status');
    if (!grid) return;

    let activeSubject = 'all';

    if (indexList) {
      indexList.innerHTML = worlds
        .map(
          (w) => `
          <li>
            <strong>${escapeHtml(w.name)} (${w.activityCount} games)</strong>
            <span>Zones: ${w.zones.map(escapeHtml).join(', ')}. Highlights: ${w.highlights.map(escapeHtml).join(', ')}.</span>
          </li>`,
        )
        .join('');
    }

    function render() {
      const items = worlds.filter((w) => activeSubject === 'all' || w.subjectGroup === activeSubject);

      grid.innerHTML = items
        .map(
          (w) => `
          <li class="world-card">
            <div class="world-meta">
              <span class="world-pill">${escapeHtml(w.category)} · ${w.activityCount} games</span>
              <span class="world-age">${escapeHtml(w.ageLabel)}</span>
            </div>
            <h3>${escapeHtml(w.name)}</h3>
            <p class="world-summary">${escapeHtml(w.summary)}</p>
          </li>`,
        )
        .join('');

      if (status) {
        status.textContent = `Showing ${items.length} of ${worlds.length} learning worlds.`;
      }
    }

    render();

    if (subjectRow) {
      subjectRow.addEventListener('click', (e) => {
        const btn = e.target.closest('button.chip');
        if (!btn) return;
        subjectRow.querySelectorAll('button.chip').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        activeSubject = btn.dataset.subject || 'all';
        render();
      });
    }
  }

  /* ---------- Engineering Subpage Hydration ---------- */
  function initEngineeringLists(data) {
    const pillars = document.getElementById('pillars-grid');
    if (pillars && Array.isArray(data.engineeringPillars)) {
      pillars.innerHTML = data.engineeringPillars
        .map(
          (p) => `
          <li class="pillar-card">
            <span class="pillar-metric">${escapeHtml(p.metric)}</span>
            <h3>${escapeHtml(p.title)}</h3>
            <p>${escapeHtml(p.summary)}</p>
          </li>`,
        )
        .join('');
    }

    const timeline = document.getElementById('timeline-list');
    if (timeline && Array.isArray(data.timeline)) {
      timeline.innerHTML = data.timeline
        .map(
          (t) => `
          <li class="timeline-item">
            <span class="timeline-date">${escapeHtml(t.date)}</span>
            <h3>${escapeHtml(t.phase)}</h3>
            <p>${escapeHtml(t.summary)}</p>
          </li>`,
        )
        .join('');
    }
  }

  /* ---------- Offscreen-Paused, DPR-Scaled Snow Canvas with WCAG 2.2.2 Toggle ---------- */
  function initSnow() {
    const canvas = document.getElementById('snow-canvas');
    const toggle = document.getElementById('snow-toggle');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let userPaused = mq.matches;
    let inViewport = true;
    let rafId = null;
    let lastTs = 0;

    function updateToggleUi() {
      if (!toggle) return;
      toggle.setAttribute('aria-pressed', String(userPaused));
      toggle.textContent = userPaused ? 'Resume snow' : 'Pause snow';
    }

    let w = 0;
    let h = 0;
    const flakes = Array.from({ length: 38 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.2,
      vy: 14 + Math.random() * 20,
      vx: -6 + Math.random() * 12,
      a: 0.35 + Math.random() * 0.5,
    }));

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
    }

    function tick(ts) {
      if (userPaused || !inViewport || document.hidden) {
        stop();
        return;
      }
      const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
      lastTs = ts;

      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += (f.vy * dt) / h;
        f.x += (f.vx * dt) / w;
        if (f.y > 1.02) {
          f.y = -0.02;
          f.x = Math.random();
        }
        if (f.x < -0.02) f.x = 1.02;
        if (f.x > 1.02) f.x = -0.02;
        ctx.fillStyle = `rgba(255, 252, 245, ${f.a})`;
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    }

    function syncRun() {
      if (userPaused || !inViewport || document.hidden) {
        stop();
        if (userPaused) drawStatic();
      } else if (rafId === null) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    resize();
    updateToggleUi();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', syncRun);

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          inViewport = entries.some((entry) => entry.isIntersecting);
          syncRun();
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', (e) => {
        userPaused = e.matches;
        updateToggleUi();
        syncRun();
      });
    }

    if (toggle) {
      toggle.addEventListener('click', () => {
        userPaused = !userPaused;
        updateToggleUi();
        syncRun();
      });
    }

    syncRun();
  }

  /* ---------- Staggered Scroll Reveals ---------- */
  function initReveals() {
    const els = document.querySelectorAll('.reveal');
    if (!els.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -40px 0px', threshold: 0.05 },
    );
    els.forEach((el) => io.observe(el));
  }

  /* ---------- Interactive Before / After Comparison Slider ---------- */
  function initBeforeAfterSliders() {
    document.querySelectorAll('[data-ba-compare]').forEach((root) => {
      const viewport = root.querySelector('.ba-viewport');
      const range = root.querySelector('.ba-range');
      const readout = root.querySelector('[data-ba-readout]');
      if (!viewport || !range) return;

      function apply(pct) {
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        viewport.style.setProperty('--split', clamped + '%');
        range.value = String(clamped);
        range.setAttribute('aria-valuetext', `${clamped}% before view, ${100 - clamped}% after view`);
        if (readout) {
          readout.textContent = `${clamped}% Before / ${100 - clamped}% After`;
        }
      }

      apply(Number(range.value) || 50);

      range.addEventListener('input', () => apply(Number(range.value)));

      let dragging = false;
      function updateFromPointer(clientX) {
        const rect = viewport.getBoundingClientRect();
        if (!rect.width) return;
        apply(((clientX - rect.left) / rect.width) * 100);
      }

      viewport.addEventListener('pointerdown', (e) => {
        dragging = true;
        if (viewport.setPointerCapture) viewport.setPointerCapture(e.pointerId);
        updateFromPointer(e.clientX);
      });

      viewport.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        updateFromPointer(e.clientX);
      });

      const stopDrag = () => {
        dragging = false;
      };
      viewport.addEventListener('pointerup', stopDrag);
      viewport.addEventListener('pointercancel', stopDrag);
    });
  }

  /* ---------- Stories Hub Category Filter Chips ---------- */
  function initStoryFilters() {
    const filterRow = document.getElementById('story-filters');
    const stack = document.getElementById('story-stack');
    const status = document.getElementById('story-status');
    if (!filterRow || !stack) return;

    const cards = Array.from(stack.querySelectorAll('.story-card'));

    filterRow.addEventListener('click', (e) => {
      const btn = e.target.closest('button.chip');
      if (!btn) return;
      const cat = btn.dataset.category || 'all';
      filterRow.querySelectorAll('button.chip').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));

      let shown = 0;
      cards.forEach((card) => {
        const cats = (card.dataset.categories || '').split(/\s+/).filter(Boolean);
        const match = cat === 'all' || cats.includes(cat);
        card.classList.toggle('is-hidden', !match);
        if (match) shown += 1;
      });
      if (status) {
        status.textContent = `Showing ${shown} of ${cards.length} stories.`;
      }
    });
  }

  /* ---------- Shareable Anchor Copy Buttons ---------- */
  function initCopyAnchors() {
    document.querySelectorAll('.copy-link-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const anchor = btn.dataset.anchor || '';
        const url = `${window.location.origin}${window.location.pathname}#${anchor}`;
        const orig = btn.textContent;
        const markCopied = () => {
          btn.textContent = 'Link copied!';
          window.setTimeout(() => {
            btn.textContent = orig;
          }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(markCopied).catch(markCopied);
        } else {
          markCopied();
        }
      });
    });
  }

  /* ---------- Scroll Reading Progress Bar ---------- */
  function initReadingProgress() {
    const fill = document.getElementById('reading-progress-fill');
    if (!fill) return;
    function sync() {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, (window.scrollY / max) * 100));
      fill.style.width = pct.toFixed(1) + '%';
    }
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync, { passive: true });
  }

  /* ---------- Boot ---------- */
  initMobileNav();
  initShowcase();
  initSnow();
  initReveals();
  initBeforeAfterSliders();
  initStoryFilters();
  initCopyAnchors();
  initReadingProgress();

  fetch('data/ramble-hollow.json')
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then((data) => {
      if (Array.isArray(data.cast)) initCastFilter(data.cast);
      if (Array.isArray(data.speciesCatalog)) initSpeciesGuide(data.speciesCatalog);
      if (Array.isArray(data.worlds)) initWorldsExplorer(data.worlds);
      initEngineeringLists(data);
    })
    .catch(() => {
      // Static pre-rendered HTML fallback stays visible seamlessly.
    });
})();
