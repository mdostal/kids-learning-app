const SHOWCASE_SHOTS = {
  village: {
    src: 'assets/hero-village.webp',
    alt: 'Ramble Hollow snowy village with 3D plushie characters and snowy pines',
    caption:
      'Snowy Village Plaza — 3D plushie friends, soft contact shadows & painted storybook cabins.',
  },
  flyin: {
    src: 'assets/flyin-3d.webp',
    alt: 'Three.js 3D camera swooping down into Ramble Hollow village',
    caption:
      'Hybrid 2.5D/3D Swoop-In — Real-time Three.js descent into 60 fps Phaser 3 play with adaptive quality tiers.',
  },
  worldmap: {
    src: 'assets/world-map.webp',
    alt: 'Painted 3x3 Ramble Hollow world map with fast-hop',
    caption:
      'Painted 3×3 Launch World — Seamless storybook map connecting all 10 learning and holiday worlds.',
  },
  phonics: {
    src: 'assets/tutorial-phonics.webp',
    alt: 'Phonics picture-word game with animated visual tutorial',
    caption:
      'Universal Animated Tutorials — Zero reading required, spoken Leda voice narration, and ? replay anytime.',
  },
  devmap: {
    src: 'assets/dev-map-editor.webp',
    alt: 'Built-in Interactive Dev Map Editor showing draggable objects, paths, and notes',
    caption:
      'Built-In Dev Map Editor (?devmap=1) — Drag buildings & plushies, trace paths, annotate & export JSON.',
  },
};

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('visible'), 2400);
}

function initShowcase() {
  const img = document.getElementById('showcase-img');
  const cap = document.getElementById('showcase-caption-text');
  const tabs = document.querySelectorAll('.showcase-tab');
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.shot;
      const shot = SHOWCASE_SHOTS[key];
      if (!shot) return;
      tabs.forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });
      img.src = shot.src;
      img.alt = shot.alt;
      cap.textContent = shot.caption;
    });
  });
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function renderCast(cast, filter = 'all') {
  const grid = document.getElementById('cast-grid');
  if (!grid) return;
  const items = filter === 'all' ? cast : cast.filter((c) => c.family === filter);
  grid.innerHTML = items
    .map(
      (c) => `
      <article class="cast-card">
        <div class="cast-portrait-wrap" style="--cast-tint:${hexToRgba(c.color, 0.28)}">
          <img src="${c.portrait}" alt="${c.name} 3D plushie character" loading="lazy" />
        </div>
        <div class="cast-meta">
          <h3 class="cast-name">${c.name}</h3>
          <span class="cast-role">${c.role}</span>
        </div>
        <p class="cast-silhouette">${c.silhouette} · ${c.eyeStyle}</p>
        <div class="cast-footer">${c.location}</div>
      </article>`,
    )
    .join('');
}

function renderWorlds(worlds, category = 'all') {
  const grid = document.getElementById('worlds-grid');
  if (!grid) return;
  const items = category === 'all' ? worlds : worlds.filter((w) => w.category === category);
  grid.innerHTML = items
    .map(
      (w) => `
      <article class="world-card">
        <div class="world-top">
          <h3>${w.name}</h3>
          <span class="world-badge">${w.category} · ${w.activityCount} games</span>
        </div>
        <p class="world-summary">${w.summary}</p>
        <div class="zone-list">
          ${w.zones.map((z) => `<span class="zone-pill">${z}</span>`).join('')}
        </div>
        <ul class="activity-list">
          ${w.highlights.map((h) => `<li>${h}</li>`).join('')}
        </ul>
      </article>`,
    )
    .join('');
}

function renderSafety(items) {
  const grid = document.getElementById('safety-cards');
  if (!grid) return;
  grid.innerHTML = items
    .map(
      (s) => `
      <article class="safety-card">
        <h3>${s.title}</h3>
        <p>${s.detail}</p>
      </article>`,
    )
    .join('');
}

function renderEngineering(pillars, timeline) {
  const pGrid = document.getElementById('pillars-grid');
  if (pGrid) {
    pGrid.innerHTML = pillars
      .map(
        (p) => `
        <article class="pillar-card">
          <span class="pillar-metric">${p.metric}</span>
          <h3>${p.title}</h3>
          <p>${p.summary}</p>
        </article>`,
      )
      .join('');
  }

  const tGrid = document.getElementById('timeline-grid');
  if (tGrid) {
    tGrid.innerHTML = timeline
      .map(
        (t) => `
        <article class="timeline-step">
          <div class="timeline-date">${t.date}</div>
          <h4>${t.phase}</h4>
          <p>${t.summary}</p>
        </article>`,
      )
      .join('');
  }
}

function renderCampaign(angles) {
  const grid = document.getElementById('campaign-grid');
  if (!grid) return;
  grid.innerHTML = angles
    .map(
      (a, idx) => `
      <article class="campaign-card">
        <div class="campaign-card-head">
          <span class="campaign-channel">${a.channel}</span>
          <button class="btn btn-outline-dark btn-sm copy-angle-btn" data-idx="${idx}">Copy Pitch</button>
        </div>
        <p class="campaign-hook">${a.hook}</p>
        <p class="campaign-focus">${a.focus}</p>
      </article>`,
    )
    .join('');

  grid.querySelectorAll('.copy-angle-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const a = angles[Number(btn.dataset.idx)];
      const text = `${a.hook}\n\n${a.focus}\n\nPlay free: https://kids-learning-app-jade.vercel.app\nWebsite: https://mdostal.github.io/kids-learning-app/\nGitHub (MIT): https://github.com/mdostal/kids-learning-app`;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copied ${a.channel} pitch to clipboard!`);
      } catch {
        showToast('Clipboard blocked — open JSON feed or Launch Campaign doc to copy.');
      }
    });
  });
}

function initSnow() {
  const canvas = document.getElementById('snow-canvas');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  const flakes = Array.from({ length: 48 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.2 + Math.random() * 2.2,
    vy: 0.00035 + Math.random() * 0.0006,
    vx: (Math.random() - 0.5) * 0.00025,
    a: 0.25 + Math.random() * 0.55,
  }));

  function resize() {
    w = canvas.width = canvas.offsetWidth;
    h = canvas.height = canvas.offsetHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy;
      f.x += f.vx;
      if (f.y > 1) f.y = -0.02;
      if (f.x < 0) f.x = 1;
      if (f.x > 1) f.x = 0;
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 249, 239, ${f.a})`;
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

async function boot() {
  initShowcase();
  initSnow();
  try {
    const res = await fetch('data/ramble-hollow.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    renderCast(data.cast, 'all');
    document.querySelectorAll('#cast-filters .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#cast-filters .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        renderCast(data.cast, chip.dataset.family);
      });
    });

    renderWorlds(data.worlds, 'all');
    document.querySelectorAll('#world-filters .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#world-filters .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        renderWorlds(data.worlds, chip.dataset.category);
      });
    });

    renderSafety(data.safetyGuarantees);
    renderEngineering(data.engineeringPillars, data.timeline);
    renderCampaign(data.campaignAngles);
  } catch (err) {
    console.error('Failed to load ramble-hollow.json:', err);
  }
}

boot();
