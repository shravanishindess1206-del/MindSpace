/* ============================================================================
   mindgalaxy — Core Interactive Application Engine
   ============================================================================ */

(function () {
  const STORAGE_KEY = 'mindgalaxy_state_v1';
  const DATA = window.MINDGALAXY_DATA;
  const EFFECTS = window.MindGalaxyEffects;

  // --------------------------------------------------------------------------
  // State Management
  // --------------------------------------------------------------------------
  function cloneDefaultPlanets() {
    return DATA.planets.map((p) => ({
      ...p,
      tasks: p.tasks.map((t) => ({ ...t })),
      history: [0], // live percentage progression snapshots for the SVG graph
    }));
  }

  function defaultState() {
    return {
      theme: 'night',
      filter: 'all',
      quoteIndex: 0,
      planets: cloneDefaultPlanets(),
      mood: { id: 'calm', note: '' },
      health: {
        waterCups: 2,
        sleepHours: 7.5,
        nutrients: ['Protein', 'Greens'],
      },
      mix: { nebula: 65, aurora: 50, stars: 60, drift: 40, rain: 0 },
      activePreset: 'deep-orbit',
      bannerDismissed: false,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      // Merge safely so schema stays solid
      return {
        ...base,
        ...parsed,
        mood: { ...base.mood, ...(parsed.mood || {}) },
        health: { ...base.health, ...(parsed.health || {}) },
        mix: { ...base.mix, ...(parsed.mix || {}) },
        planets: Array.isArray(parsed.planets) && parsed.planets.length === base.planets.length
          ? parsed.planets.map((p) => {
              const def = base.planets.find((d) => d.id === p.id) || base.planets[0];
              return {
                ...def,
                tasks: Array.isArray(p.tasks) ? p.tasks : def.tasks,
                history: Array.isArray(p.history) && p.history.length ? p.history : [0],
              };
            })
          : base.planets,
      };
    } catch {
      return defaultState();
    }
  }

  let state = loadState();
  let selectedPlanetId = null;
  let openDropdown = null;
  let planetElements = new Map();
  let orbitPathElements = new Map();
  let orbitalAngles = {}; // current angle in degrees per planet
  let orbitSpeedMultiplier = 0.04; // calm drift when incomplete, 1.0 when universe complete
  let wasUniverseComplete = false;

  // Focus timer live runtime state
  const timer = {
    durationSec: 25 * 60,
    remainingSec: 25 * 60,
    running: false,
    intervalId: null,
  };

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  // --------------------------------------------------------------------------
  // DOM References
  // --------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  const loadingScreen = $('loadingScreen');
  const themeToggle = $('themeToggle');
  const centralPlanet = $('centralPlanet');
  const centralCaption = $('centralCaption');
  const miniStudentOrb = $('miniStudentOrb');

  const orbitSvg = $('orbitSvg');
  const planetsLayer = $('planetsLayer');
  const galaxySystem = $('galaxySystem');
  const outerSatellite = $('outerSatellite');
  const mindSpaceship = $('mindSpaceship');
  const shipTrailPath = $('shipTrailPath');

  // Outer satellite continuous angle
  let satelliteAngleDeg = 212;

  // Spaceship flight runtime state (viewport coordinates)
  const ship = {
    x: window.innerWidth + 120,
    y: 80,
    angleDeg: 180,
    targetId: 'center', // 'center' | planet id
    ready: false,
    boosting: false,
    hoverPhase: 0,
    trailPoints: [],
  };

  function getShipTargetCoords() {
    const t = ship.hoverPhase;
    if (ship.targetId === 'center') {
      const rect = centralPlanet.getBoundingClientRect();
      return {
        x: rect.left + rect.width * 0.5 + 72 + Math.cos(t * 0.8) * 6,
        y: rect.top + rect.height * 0.5 - 46 + Math.sin(t * 1.1) * 5,
      };
    }
    const node = planetElements.get(ship.targetId);
    if (!node) {
      const rect = centralPlanet.getBoundingClientRect();
      return { x: rect.left + rect.width * 0.5 + 72, y: rect.top + rect.height * 0.5 - 46 };
    }
    const sphere = node.querySelector('.planet-tilt-wrap') || node;
    const rect = sphere.getBoundingClientRect();
    const orbitOff = Math.max(38, rect.width * 0.78);
    return {
      x: rect.left + rect.width * 0.5 + Math.cos(t * 0.9) * 5 + orbitOff * 0.85,
      y: rect.top + rect.height * 0.5 + Math.sin(t * 1.2) * 5 - orbitOff * 0.65,
    };
  }

  function sendSpaceshipTo(targetId) {
    ship.targetId = targetId;
    ship.boosting = true;
  }

  function launchSpaceshipArrival() {
    ship.x = window.innerWidth + 110;
    ship.y = Math.max(70, window.innerHeight * 0.14);
    ship.angleDeg = 192;
    ship.trailPoints = [];
    ship.targetId = 'center';
    ship.ready = true;
    ship.boosting = true;
    mindSpaceship.style.opacity = '1';
  }

  const searchToggle = $('searchToggle');
  const searchDropdown = $('searchDropdown');
  const searchInput = $('searchInput');
  const searchResults = $('searchResults');

  const notifToggle = $('notifToggle');
  const notifDropdown = $('notifDropdown');
  const notifCount = $('notifCount');
  const notifMeta = $('notifMeta');
  const notifList = $('notifList');

  const systemStatusBtn = $('systemStatusBtn');
  const statusDropdown = $('statusDropdown');
  const systemStatusLabel = $('systemStatusLabel');
  const systemStatusPct = $('systemStatusPct');
  const statusFraction = $('statusFraction');
  const statusMeterFill = $('statusMeterFill');
  const statusHint = $('statusHint');

  const filterToggle = $('filterToggle');
  const filterDropdown = $('filterDropdown');
  const filterLabel = $('filterLabel');

  const quoteText = $('quoteText');
  const quoteAuthor = $('quoteAuthor');
  const nextQuoteBtn = $('nextQuoteBtn');
  const heroDateLabel = $('heroDateLabel');
  const heroMoodDot = $('heroMoodDot');
  const heroMoodLabel = $('heroMoodLabel');
  const heroTimerLabel = $('heroTimerLabel');
  const quickMoodBtn = $('quickMoodBtn');
  const quickFocusBtn = $('quickFocusBtn');

  const universeBanner = $('universeBanner');
  const dismissUniverseBanner = $('dismissUniverseBanner');

  const mixToggle = $('mixToggle');
  const mixPanel = $('mixPanel');
  const closeMixPanel = $('closeMixPanel');
  const mixPresets = $('mixPresets');
  const audioToggle = $('audioToggle');
  const audioLabel = $('audioLabel');
  const triggerShowerBtn = $('triggerShowerBtn');
  const completeAllDemoBtn = $('completeAllDemoBtn');
  const resetDayBtn = $('resetDayBtn');

  const planetPanel = $('planetPanel');
  const panelClose = $('panelClose');
  const panelOrb = $('panelOrb');
  const panelCategory = $('panelCategory');
  const panelTitle = $('panelTitle');
  const nextMissionText = $('nextMissionText');
  const planetModule = $('planetModule');
  const panelProgressPct = $('panelProgressPct');
  const panelRingFill = $('panelRingFill');
  const panelRingCount = $('panelRingCount');
  const panelProgressChart = $('panelProgressChart');
  const checklistFilterNote = $('checklistFilterNote');
  const panelTaskList = $('panelTaskList');
  const addTaskForm = $('addTaskForm');
  const addTaskInput = $('addTaskInput');

  const toastContainer = $('toastContainer');

  // --------------------------------------------------------------------------
  // Computed Helpers
  // --------------------------------------------------------------------------
  function getPlanetStats(planet) {
    const total = planet.tasks.length;
    const done = planet.tasks.filter((t) => t.done).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    const completed = total > 0 && done === total;
    const nextTask = planet.tasks.find((t) => !t.done) || null;
    return { total, done, pct, completed, nextTask };
  }

  function getOverallStats() {
    let total = 0;
    let done = 0;
    let completedPlanets = 0;
    state.planets.forEach((p) => {
      const s = getPlanetStats(p);
      total += s.total;
      done += s.done;
      if (s.completed) completedPlanets += 1;
    });
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    const allComplete = total > 0 && done === total;
    let tier = 'junk';
    let label = 'SPACE JUNK';
    let hint = 'Just getting started — finish one small mission to ignite your orbit.';
    if (pct >= 75) {
      tier = 'shine';
      label = 'SPACE SHINE';
      hint = allComplete
        ? '100% achieved! Your entire MindGalaxy is alive in full rotation & revolution.'
        : 'Brilliant momentum! Just a few tasks left to unlock the living universe.';
    } else if (pct >= 35) {
      tier = 'glitch';
      label = 'SPACE GLITCH';
      hint = 'Solid progress! Keep clearing missions to stabilize your system into Space Shine.';
    }
    return { total, done, pct, pending: total - done, completedPlanets, allComplete, tier, label, hint };
  }

  function showToast(message, isGold = false) {
    const el = document.createElement('div');
    el.className = `toast${isGold ? ' is-gold' : ''}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[m]);
  }

  // --------------------------------------------------------------------------
  // Theme (Day = Sun, Night = Moon)
  // --------------------------------------------------------------------------
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    themeToggle.setAttribute('aria-checked', String(theme === 'day'));
    centralCaption.textContent = theme === 'day' ? 'YOU · SOLAR CORE' : 'YOU · LUNAR CORE';
    EFFECTS.updateSettings({ theme });
    saveState();
  }

  themeToggle.addEventListener('click', () => {
    const next = state.theme === 'night' ? 'day' : 'night';
    applyTheme(next);
    showToast(next === 'day' ? 'Day mode · Glowing Sun core active' : 'Night mode · Glowing Moon core active');
  });

  // --------------------------------------------------------------------------
  // Atmosphere Mixture
  // --------------------------------------------------------------------------
  function applyMix() {
    const m = state.mix;
    document.documentElement.style.setProperty('--mix-nebula', (m.nebula / 100).toFixed(2));
    document.documentElement.style.setProperty('--mix-aurora', (m.aurora / 100).toFixed(2));
    document.documentElement.style.setProperty('--mix-stars', (m.stars / 100).toFixed(2));

    const cityGlow = document.getElementById('bgCityGlow');
    if (cityGlow) cityGlow.style.opacity = ((m.nebula * 0.4 + m.aurora * 0.4) / 100).toFixed(2);

    EFFECTS.updateSettings({
      starIntensity: m.stars / 100,
      driftIntensity: m.drift / 100,
      rainIntensity: m.rain / 100,
    });
    EFFECTS.syncAudioMix(m);

    Object.entries(m).forEach(([key, val]) => {
      const input = mixPanel.querySelector(`input[data-mix="${key}"]`);
      const label = $(`val-${key}`);
      if (input) input.value = val;
      if (label) label.textContent = `${val}%`;
    });

    mixPresets.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.preset === state.activePreset);
    });
  }

  function renderMixPresets() {
    mixPresets.innerHTML = DATA.mixPresets
      .map(
        (p) =>
          `<button class="preset-chip${state.activePreset === p.id ? ' is-active' : ''}" type="button" data-preset="${p.id}">${p.label}</button>`
      )
      .join('');

    mixPresets.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = DATA.mixPresets.find((x) => x.id === btn.dataset.preset);
        if (!preset) return;
        state.activePreset = preset.id;
        state.mix = { ...preset.values };
        applyMix();
        saveState();
      });
    });

    mixPanel.querySelectorAll('input[data-mix]').forEach((input) => {
      input.addEventListener('input', () => {
        state.activePreset = '';
        state.mix[input.dataset.mix] = Number(input.value);
        applyMix();
        saveState();
      });
    });
  }

  mixToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = mixPanel.hidden;
    closeAllDropdowns();
    mixPanel.hidden = !isHidden;
    mixToggle.setAttribute('aria-expanded', String(!mixPanel.hidden));
  });

  closeMixPanel.addEventListener('click', () => {
    mixPanel.hidden = true;
    mixToggle.setAttribute('aria-expanded', 'false');
  });

  audioToggle.addEventListener('click', () => {
    const on = EFFECTS.toggleAudio(state.mix);
    audioToggle.setAttribute('aria-pressed', String(on));
    audioLabel.textContent = on ? 'Sound On' : 'Sound Off';
    showToast(on ? 'Ambient study audio enabled' : 'Ambient study audio muted');
  });

  triggerShowerBtn.addEventListener('click', () => {
    EFFECTS.triggerMeteorShower(1.1);
    EFFECTS.playCompletionChime(false);
    showToast('Meteoroid shower crossing sector ✨');
  });

  // --------------------------------------------------------------------------
  // Hero Date, Quote & Quick Chips
  // --------------------------------------------------------------------------
  function renderHeroDate() {
    const now = new Date();
    const formatted = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    heroDateLabel.textContent = `mindspace · ${formatted.toLowerCase()}`;
  }

  function renderQuote() {
    const q = DATA.quotes[state.quoteIndex % DATA.quotes.length];
    quoteText.textContent = `“${q.text}”`;
    quoteAuthor.textContent = `— ${q.author}`;
  }

  nextQuoteBtn.addEventListener('click', () => {
    state.quoteIndex = (state.quoteIndex + 1) % DATA.quotes.length;
    renderQuote();
    saveState();
  });

  function renderHeroChips() {
    const moodObj = DATA.moods.find((m) => m.id === state.mood.id) || DATA.moods[0];
    heroMoodLabel.textContent = moodObj.label;
    heroMoodDot.style.background = moodObj.color;
    heroMoodDot.style.boxShadow = `0 0 10px ${moodObj.color}`;

    const mins = String(Math.floor(timer.remainingSec / 60)).padStart(2, '0');
    const secs = String(timer.remainingSec % 60).padStart(2, '0');
    heroTimerLabel.textContent = timer.running ? `Focusing ${mins}:${secs}` : `Focus ${mins}:${secs}`;
  }

  quickMoodBtn.addEventListener('click', () => focusAndOpenPlanet('mood'));
  quickFocusBtn.addEventListener('click', () => focusAndOpenPlanet('focus'));

  // --------------------------------------------------------------------------
  // Galaxy Building & Live Orbital Animation Engine
  // --------------------------------------------------------------------------
  function buildGalaxy() {
    orbitSvg.innerHTML = '';
    planetsLayer.innerHTML = '';
    planetElements.clear();
    orbitPathElements.clear();

    const cx = 600;
    const cy = 360;

    // Largest outer oval orbit specifically for the continuous satellite
    if (DATA.satelliteOrbit) {
      const satEllipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      satEllipse.setAttribute('cx', cx);
      satEllipse.setAttribute('cy', cy);
      satEllipse.setAttribute('rx', DATA.satelliteOrbit.rx);
      satEllipse.setAttribute('ry', DATA.satelliteOrbit.ry);
      satEllipse.setAttribute('class', 'orbit-path orbit-path--satellite');
      orbitSvg.appendChild(satEllipse);
    }

    state.planets.forEach((p) => {
      // Initial orbital angle
      if (orbitalAngles[p.id] === undefined) {
        orbitalAngles[p.id] = p.angleDeg;
      }

      // Elliptical orbit SVG path
      const rx = p.orbitRadius;
      const ry = Math.round(p.orbitRadius * p.orbitTiltY);
      const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      ellipse.setAttribute('cx', cx);
      ellipse.setAttribute('cy', cy);
      ellipse.setAttribute('rx', rx);
      ellipse.setAttribute('ry', ry);
      ellipse.setAttribute('class', 'orbit-path');
      ellipse.dataset.planetId = p.id;
      orbitSvg.appendChild(ellipse);
      orbitPathElements.set(p.id, ellipse);

      // Planet interactive node
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'planet-node';
      node.dataset.planetId = p.id;
      node.style.setProperty('--planet-size', `${p.size}px`);
      node.setAttribute('aria-label', `${p.name} planet`);

      const arcR = p.size / 2 + 7;
      const arcCirc = 2 * Math.PI * arcR;
      const viewDim = p.size + 20;

      node.innerHTML = `
        <div class="planet-tilt-wrap">
          ${p.hasRing ? '<span class="planet-saturn-ring" aria-hidden="true"></span>' : ''}
          <svg class="planet-progress-svg" viewBox="0 0 ${viewDim} ${viewDim}" aria-hidden="true">
            <circle class="planet-arc-bg" cx="${viewDim / 2}" cy="${viewDim / 2}" r="${arcR}" />
            <circle class="planet-arc-fg" cx="${viewDim / 2}" cy="${viewDim / 2}" r="${arcR}"
              stroke-dasharray="${arcCirc.toFixed(2)}"
              stroke-dashoffset="${arcCirc.toFixed(2)}"
              data-circ="${arcCirc.toFixed(2)}" />
          </svg>
          <div class="planet-sphere">
            <span class="planet-texture" aria-hidden="true"></span>
            <span class="planet-specular" aria-hidden="true"></span>
            <span class="planet-glyph" aria-hidden="true">${p.glyph}</span>
          </div>
        </div>
        <span class="planet-label">
          <span>${escapeHtml(p.shortName)}</span>
          <span class="pct">0%</span>
        </span>
      `;

      // 3D hover tilt physics based on cursor position
      const tiltWrap = node.querySelector('.planet-tilt-wrap');
      node.addEventListener('pointermove', (e) => {
        const rect = tiltWrap.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        const rotY = x * 34;
        const rotX = -y * 34;
        tiltWrap.style.transform = `perspective(520px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(1.14)`;
      });
      node.addEventListener('pointerleave', () => {
        tiltWrap.style.transform = '';
      });

      node.addEventListener('click', () => {
        closeAllDropdowns();
        openPlanetPanel(p.id);
      });

      planetsLayer.appendChild(node);
      planetElements.set(p.id, node);
    });

    updateGalaxyScale();
    syncPlanetVisuals();
  }

  function updateGalaxyScale() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const panelOpen = document.body.classList.contains('panel-open');
    let scale = 1;
    if (panelOpen && w < 1340) {
      const availW = Math.max(320, w - 450);
      scale = Math.min(availW / 1180, (h * 0.78) / 640);
    } else if (w < 640) {
      scale = Math.min((w * 0.96) / 1180, (h * 0.65) / 640);
    } else if (w < 960) {
      scale = Math.min((w * 0.72) / 1160, (h * 0.8) / 640);
    } else if (w < 1380 || h < 760) {
      scale = Math.min((w * 0.72) / 1160, (h * 0.84) / 640, 0.92);
    } else {
      scale = Math.min((w * 0.74) / 1160, (h * 0.88) / 660, 1.06);
    }
    scale = Math.max(0.32, Math.min(1.06, scale));
    galaxySystem.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
  }

  function syncPlanetVisuals() {
    const overall = getOverallStats();

    state.planets.forEach((p) => {
      const stats = getPlanetStats(p);
      const node = planetElements.get(p.id);
      const orbit = orbitPathElements.get(p.id);
      if (!node || !orbit) return;

      node.classList.toggle('is-completed', stats.completed);
      node.classList.toggle('is-selected', selectedPlanetId === p.id);

      const matchesFilter =
        state.filter === 'all' ||
        (state.filter === 'finished' && stats.completed) ||
        (state.filter === 'unfinished' && !stats.completed);

      node.classList.toggle('is-dimmed', !matchesFilter);
      orbit.classList.toggle('is-done', stats.completed);
      orbit.classList.toggle('is-dimmed', !matchesFilter);
      orbit.classList.toggle('is-focused', selectedPlanetId === p.id);

      const pctEl = node.querySelector('.pct');
      if (pctEl) pctEl.textContent = `${stats.pct}%`;

      const arc = node.querySelector('.planet-arc-fg');
      if (arc) {
        const circ = parseFloat(arc.dataset.circ);
        arc.style.strokeDashoffset = (circ * (1 - stats.pct / 100)).toFixed(2);
      }
    });

    // Full living rotating & revolving universe when 100% of tasks are done!
    document.body.classList.toggle('universe-complete', overall.allComplete);
    EFFECTS.updateSettings({ universeComplete: overall.allComplete });

    if (overall.allComplete && !wasUniverseComplete) {
      wasUniverseComplete = true;
      state.bannerDismissed = false;
      EFFECTS.triggerMeteorShower(1.8);
      setTimeout(() => EFFECTS.triggerMeteorShower(1.4), 600);
      EFFECTS.playCompletionChime(true);
      showToast('✨ UNIVERSE UNLOCKED — Space Shine!', true);
    } else if (!overall.allComplete) {
      wasUniverseComplete = false;
    }

    universeBanner.hidden = !(overall.allComplete && !state.bannerDismissed);
  }

  // Smooth orbital loop
  let lastFrame = performance.now();
  function animateGalaxy(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    const overall = getOverallStats();
    // Gentle micro-drift normally; full majestic moving universe at 100%!
    const targetSpeed = overall.allComplete ? 1.0 : 0.045;
    orbitSpeedMultiplier += (targetSpeed - orbitSpeedMultiplier) * 0.04;

    const cx = 600;
    const cy = 360;

    state.planets.forEach((p) => {
      orbitalAngles[p.id] = (orbitalAngles[p.id] + p.speed * 28 * orbitSpeedMultiplier * dt) % 360;
      const rad = (orbitalAngles[p.id] * Math.PI) / 180;
      const x = cx + Math.cos(rad) * p.orbitRadius;
      const y = cy + Math.sin(rad) * p.orbitRadius * p.orbitTiltY;
      const node = planetElements.get(p.id);
      if (node) {
        node.style.left = `${x.toFixed(1)}px`;
        node.style.top = `${y.toFixed(1)}px`;
      }
    });

    // Continuous outer-orbit satellite motion (always smoothly gliding!)
    if (outerSatellite && DATA.satelliteOrbit) {
      const sat = DATA.satelliteOrbit;
      const satBoost = overall.allComplete ? 2.1 : 1;
      satelliteAngleDeg = (satelliteAngleDeg + sat.speedDegPerSec * satBoost * dt) % 360;
      const sRad = (satelliteAngleDeg * Math.PI) / 180;
      const sx = cx + Math.cos(sRad) * sat.rx;
      const sy = cy + Math.sin(sRad) * sat.ry;
      // Tangent angle along ellipse
      const dx = -Math.sin(sRad) * sat.rx;
      const dy = Math.cos(sRad) * sat.ry;
      const satRot = (Math.atan2(dy, dx) * 180) / Math.PI;
      outerSatellite.style.left = `${sx.toFixed(1)}px`;
      outerSatellite.style.top = `${sy.toFixed(1)}px`;
      outerSatellite.style.transform = `translate(-50%, -50%) rotate(${satRot.toFixed(1)}deg)`;
    }

    // Spaceship arrival & planet-to-planet navigation
    if (mindSpaceship && ship.ready) {
      ship.hoverPhase += dt * 2.2;
      const target = getShipTargetCoords();
      const dx = target.x - ship.x;
      const dy = target.y - ship.y;
      const dist = Math.hypot(dx, dy);

      // Smooth spring-like cruise
      const followRate = dist > 45 ? 3.8 : 6.0;
      const step = Math.min(1, followRate * dt);
      ship.x += dx * step;
      ship.y += dy * step;

      // Rotate ship nose smoothly along velocity when moving, settle gently when docked
      if (dist > 14) {
        const desiredAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
        let diff = ((desiredAngle - ship.angleDeg + 540) % 360) - 180;
        ship.angleDeg += diff * Math.min(1, 9 * dt);
        ship.boosting = true;
      } else {
        let diff = ((-18 - ship.angleDeg + 540) % 360) - 180;
        ship.angleDeg += diff * Math.min(1, 4.5 * dt);
        ship.boosting = false;
      }

      mindSpaceship.style.left = `${ship.x.toFixed(1)}px`;
      mindSpaceship.style.top = `${ship.y.toFixed(1)}px`;
      mindSpaceship.style.transform = `translate(-50%, -50%) rotate(${ship.angleDeg.toFixed(1)}deg)`;
      mindSpaceship.classList.toggle('is-boosting', ship.boosting);

      // Dynamic glowing trail while cruising
      if (ship.boosting) {
        ship.trailPoints.push({ x: ship.x, y: ship.y });
        if (ship.trailPoints.length > 22) ship.trailPoints.shift();
      } else if (ship.trailPoints.length > 0) {
        ship.trailPoints.shift();
      }

      if (shipTrailPath) {
        if (ship.trailPoints.length >= 2) {
          const d = ship.trailPoints
            .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
            .join(' ');
          shipTrailPath.setAttribute('d', d);
          shipTrailPath.style.opacity = '0.75';
        } else {
          shipTrailPath.style.opacity = '0';
        }
      }
    }

    requestAnimationFrame(animateGalaxy);
  }

  // --------------------------------------------------------------------------
  // Top Dashboard: Search, Notifications, System Status, Filters
  // --------------------------------------------------------------------------
  function closeAllDropdowns() {
    openDropdown = null;
    [
      [searchDropdown, searchToggle],
      [notifDropdown, notifToggle],
      [statusDropdown, systemStatusBtn],
      [filterDropdown, filterToggle],
    ].forEach(([dd, btn]) => {
      dd.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    });
    mixPanel.hidden = true;
    mixToggle.setAttribute('aria-expanded', 'false');
  }

  function toggleDropdown(name, dd, btn, onOpen) {
    const isOpening = dd.hidden;
    closeAllDropdowns();
    if (isOpening) {
      openDropdown = name;
      dd.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      if (onOpen) onOpen();
    }
  }

  searchToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDropdown('search', searchDropdown, searchToggle, () => {
      renderSearchResults(searchInput.value);
      setTimeout(() => searchInput.focus(), 30);
    });
  });

  notifToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDropdown('notif', notifDropdown, notifToggle, renderNotifications);
  });

  systemStatusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDropdown('status', statusDropdown, systemStatusBtn, updateDashboardMetrics);
  });

  filterToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDropdown('filter', filterDropdown, filterToggle, updateDashboardMetrics);
  });

  searchInput.addEventListener('input', () => renderSearchResults(searchInput.value));

  function renderSearchResults(query = '') {
    const q = query.trim().toLowerCase();
    const matches = [];

    state.planets.forEach((p) => {
      const stats = getPlanetStats(p);
      const haystack = `${p.name} ${p.category} ${p.keywords.join(' ')} ${p.tasks.map((t) => t.title).join(' ')}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        matches.push({ p, stats });
      }
    });

    if (matches.length === 0) {
      searchResults.innerHTML = `<div class="dropdown-empty">No planets or missions match “${escapeHtml(query)}”.</div>`;
      return;
    }

    searchResults.innerHTML = matches
      .map(
        ({ p, stats }) => `
        <button class="dropdown-item" type="button" data-jump-planet="${p.id}">
          <span class="item-orb ${stats.completed ? 'is-done' : 'is-pending'}"></span>
          <span class="item-copy">
            <span class="item-title">${escapeHtml(p.name)}</span>
            <span class="item-sub">${escapeHtml(p.category)}</span>
          </span>
          <span class="item-pill">${stats.pct}%</span>
        </button>`
      )
      .join('');

    searchResults.querySelectorAll('[data-jump-planet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeAllDropdowns();
        focusAndOpenPlanet(btn.dataset.jumpPlanet);
      });
    });
  }

  function renderNotifications() {
    const pending = [];
    state.planets.forEach((p) => {
      p.tasks.forEach((t) => {
        if (!t.done) pending.push({ planet: p, task: t });
      });
    });

    notifMeta.textContent = `${pending.length} left`;

    if (pending.length === 0) {
      notifList.innerHTML = `<div class="dropdown-empty">All transmissions cleared! Every planet glows light blue. ✨</div>`;
      return;
    }

    notifList.innerHTML = pending
      .map(
        ({ planet, task }) => `
        <button class="dropdown-item" type="button" data-jump-planet="${planet.id}">
          <span class="item-orb is-pending"></span>
          <span class="item-copy">
            <span class="item-title">${escapeHtml(task.title)}</span>
            <span class="item-sub">${escapeHtml(planet.shortName)}</span>
          </span>
          <span class="item-pill">Go →</span>
        </button>`
      )
      .join('');

    notifList.querySelectorAll('[data-jump-planet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeAllDropdowns();
        focusAndOpenPlanet(btn.dataset.jumpPlanet);
      });
    });
  }

  function updateDashboardMetrics() {
    const overall = getOverallStats();

    // Notifications badge
    notifCount.textContent = overall.pending;
    notifCount.classList.toggle('is-zero', overall.pending === 0);

    // System status pill
    systemStatusBtn.classList.remove('status-junk', 'status-glitch', 'status-shine');
    systemStatusBtn.classList.add(`status-${overall.tier}`);
    systemStatusLabel.textContent = overall.label;
    systemStatusPct.textContent = `${overall.pct}%`;

    statusFraction.textContent = `${overall.done} / ${overall.total} tasks`;
    statusMeterFill.style.width = `${overall.pct}%`;
    statusHint.textContent = overall.hint;

    statusDropdown.querySelectorAll('.tier-row').forEach((row) => {
      row.classList.toggle('is-active', row.dataset.tier === overall.tier);
    });

    // Filter counts
    const allCount = state.planets.length;
    const finishedCount = state.planets.filter((p) => getPlanetStats(p).completed).length;
    const unfinishedCount = allCount - finishedCount;
    $('filterCountAll').textContent = allCount;
    $('filterCountFinished').textContent = finishedCount;
    $('filterCountUnfinished').textContent = unfinishedCount;

    const labelMap = { all: 'All', finished: 'Finished', unfinished: 'Unfinished' };
    filterLabel.textContent = labelMap[state.filter] || 'All';

    filterDropdown.querySelectorAll('.filter-opt').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filter === state.filter);
    });
  }

  filterDropdown.querySelectorAll('.filter-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      saveState();
      updateDashboardMetrics();
      syncPlanetVisuals();
      if (selectedPlanetId) renderPlanetChecklist(getPlanetById(selectedPlanetId));
      closeAllDropdowns();
    });
  });

  // --------------------------------------------------------------------------
  // Planet Selection & Mission Panel
  // --------------------------------------------------------------------------
  function getPlanetById(id) {
    return state.planets.find((p) => p.id === id);
  }

  function focusAndOpenPlanet(id) {
    const node = planetElements.get(id);
    if (node) {
      node.classList.remove('is-pulse');
      void node.offsetWidth;
      node.classList.add('is-pulse');
      setTimeout(() => node.classList.remove('is-pulse'), 1800);
    }
    openPlanetPanel(id);
  }

  function openPlanetPanel(id) {
    const planet = getPlanetById(id);
    if (!planet) return;
    selectedPlanetId = id;
    document.body.classList.add('panel-open');
    planetPanel.classList.add('is-open');
    planetPanel.setAttribute('aria-hidden', 'false');
    updateGalaxyScale();
    syncPlanetVisuals();
    renderPlanetPanel();
    sendSpaceshipTo(id);
  }

  function closePlanetPanel() {
    selectedPlanetId = null;
    document.body.classList.remove('panel-open');
    planetPanel.classList.remove('is-open');
    planetPanel.setAttribute('aria-hidden', 'true');
    updateGalaxyScale();
    syncPlanetVisuals();
    sendSpaceshipTo('center');
  }

  panelClose.addEventListener('click', closePlanetPanel);

  function renderPlanetPanel() {
    const planet = getPlanetById(selectedPlanetId);
    if (!planet) return;
    const stats = getPlanetStats(planet);

    panelOrb.classList.toggle('is-completed', stats.completed);
    panelCategory.textContent = planet.category;
    panelTitle.textContent = planet.name;

    // Next Space Mission (glowing golden text!)
    if (stats.nextTask) {
      nextMissionText.textContent = stats.nextTask.title;
    } else {
      nextMissionText.textContent = 'All Missions Complete — Orbit Glowing Light Blue!';
    }

    renderPlanetModule(planet);
    renderPlanetProgressGraph(planet, stats);
    renderPlanetChecklist(planet);
  }

  function renderPlanetProgressGraph(planet, stats) {
    panelProgressPct.textContent = `${stats.pct}%`;
    panelRingCount.textContent = `${stats.done}/${stats.total}`;

    const circ = 226.19;
    panelRingFill.style.strokeDashoffset = (circ * (1 - stats.pct / 100)).toFixed(2);
    panelRingFill.classList.toggle('is-done', stats.completed);
    panelRingFill.classList.toggle('is-mid', !stats.completed && stats.pct >= 40);

    // Live SVG line + area chart built from history snapshots
    const history = planet.history && planet.history.length > 0 ? planet.history : [stats.pct];
    const pts = history.length === 1 ? [0, history[0]] : history;
    const W = 240;
    const H = 96;
    const padX = 8;
    const padY = 12;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;

    const coords = pts.map((val, i) => {
      const x = padX + (pts.length === 1 ? innerW : (i / (pts.length - 1)) * innerW);
      const y = padY + innerH - (Math.max(0, Math.min(100, val)) / 100) * innerH;
      return { x, y, val };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${H - padY} L${coords[0].x.toFixed(1)},${H - padY} Z`;

    const strokeColor = stats.completed ? '#7dd3fc' : stats.pct >= 40 ? '#a855f7' : '#d96b78';
    const fillTop = stats.completed ? 'rgba(56,189,248,0.42)' : stats.pct >= 40 ? 'rgba(139,92,246,0.34)' : 'rgba(180,74,88,0.28)';
    const last = coords[coords.length - 1];

    panelProgressChart.innerHTML = `
      <defs>
        <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${fillTop}" />
          <stop offset="100%" stop-color="rgba(0,0,0,0)" />
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padY}" x2="${W - padX}" y2="${padY}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4" />
      <line x1="${padX}" y1="${H / 2}" x2="${W - padX}" y2="${H / 2}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4" />
      <line x1="${padX}" y1="${H - padY}" x2="${W - padX}" y2="${H - padY}" stroke="rgba(255,255,255,0.12)" />
      <path d="${areaPath}" fill="url(#chartGrad)" />
      <path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      ${coords
        .map(
          (c, idx) =>
            `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${idx === coords.length - 1 ? 4.2 : 2.4}" fill="${idx === coords.length - 1 ? '#ffffff' : strokeColor}" stroke="${strokeColor}" stroke-width="${idx === coords.length - 1 ? 2 : 0}" />`
        )
        .join('')}
      <text x="${Math.min(W - 34, Math.max(padX, last.x - 12))}" y="${Math.max(12, last.y - 8)}" fill="#e0f2fe" font-family="JetBrains Mono, monospace" font-size="10">${stats.pct}%</text>
    `;
  }

  function renderPlanetChecklist(planet) {
    if (!planet) return;
    const stats = getPlanetStats(planet);
    const nextId = stats.nextTask ? stats.nextTask.id : null;

    const filterLabelMap = {
      all: 'Showing all',
      unfinished: 'Pending only',
      finished: 'Completed only',
    };
    checklistFilterNote.textContent = filterLabelMap[state.filter] || 'Showing all';

    const visibleTasks = planet.tasks.filter((t) => {
      if (state.filter === 'unfinished') return !t.done;
      if (state.filter === 'finished') return t.done;
      return true;
    });

    if (visibleTasks.length === 0) {
      panelTaskList.innerHTML = `<li class="dropdown-empty">No ${state.filter} missions here right now.</li>`;
      return;
    }

    panelTaskList.innerHTML = visibleTasks
      .map(
        (t) => `
        <li class="task-item${t.done ? ' is-done' : ''}${t.id === nextId ? ' is-next' : ''}" data-task-id="${t.id}">
          <button class="task-check" type="button" aria-label="Toggle ${escapeHtml(t.title)}" aria-pressed="${t.done}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
              <path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <span class="task-label">${escapeHtml(t.title)}</span>
          <button class="task-del" type="button" title="Remove task" aria-label="Remove ${escapeHtml(t.title)}">×</button>
        </li>`
      )
      .join('');

    panelTaskList.querySelectorAll('.task-item').forEach((row) => {
      const taskId = row.dataset.taskId;
      const toggle = () => toggleTask(planet.id, taskId);
      row.querySelector('.task-check').addEventListener('click', toggle);
      row.querySelector('.task-label').addEventListener('click', toggle);
      row.querySelector('.task-del').addEventListener('click', () => deleteTask(planet.id, taskId));
    });
  }

  function recordPlanetHistory(planet) {
    const stats = getPlanetStats(planet);
    planet.history = Array.isArray(planet.history) ? planet.history : [];
    planet.history.push(stats.pct);
    if (planet.history.length > 10) {
      planet.history = planet.history.slice(-10);
    }
  }

  function toggleTask(planetId, taskId, forceDone) {
    const planet = getPlanetById(planetId);
    if (!planet) return;
    const task = planet.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const prevCompletedPlanet = getPlanetStats(planet).completed;
    const nextDone = typeof forceDone === 'boolean' ? forceDone : !task.done;
    if (task.done === nextDone) return;

    task.done = nextDone;
    recordPlanetHistory(planet);
    saveState();

    const nowStats = getPlanetStats(planet);
    updateDashboardMetrics();
    syncPlanetVisuals();
    if (selectedPlanetId === planetId) renderPlanetPanel();

    if (nextDone) {
      // Meteoroid shower from corner to corner on EVERY completed task!
      const isPlanetJustDone = !prevCompletedPlanet && nowStats.completed;
      EFFECTS.triggerMeteorShower(isPlanetJustDone ? 1.45 : 1);
      EFFECTS.playCompletionChime(isPlanetJustDone);

      if (isPlanetJustDone) {
        showToast(`${planet.shortName} complete — now glowing light blue!`, true);
      } else {
        showToast('Mission complete! Meteoroid shower triggered ✦');
      }
    }
  }

  function deleteTask(planetId, taskId) {
    const planet = getPlanetById(planetId);
    if (!planet) return;
    planet.tasks = planet.tasks.filter((t) => t.id !== taskId);
    recordPlanetHistory(planet);
    saveState();
    updateDashboardMetrics();
    syncPlanetVisuals();
    if (selectedPlanetId === planetId) renderPlanetPanel();
  }

  addTaskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!selectedPlanetId) return;
    const title = addTaskInput.value.trim();
    if (!title) return;
    const planet = getPlanetById(selectedPlanetId);
    if (!planet) return;

    planet.tasks.push({ id: `u_${Date.now()}`, title, done: false });
    recordPlanetHistory(planet);
    addTaskInput.value = '';
    saveState();
    updateDashboardMetrics();
    syncPlanetVisuals();
    renderPlanetPanel();
    showToast(`Added mission to ${planet.shortName}`);
  });

  // --------------------------------------------------------------------------
  // Planet-Specific Interactive Modules
  // --------------------------------------------------------------------------
  function renderPlanetModule(planet) {
    if (planet.id === 'focus') {
      renderFocusModule();
    } else if (planet.id === 'health') {
      renderHealthModule();
    } else if (planet.id === 'mood') {
      renderMoodModule();
    } else if (planet.id === 'daily') {
      renderDailyModule();
    } else {
      planetModule.innerHTML = '';
    }
  }

  // 1. Focus Timer
  function renderFocusModule() {
    const mins = String(Math.floor(timer.remainingSec / 60)).padStart(2, '0');
    const secs = String(timer.remainingSec % 60).padStart(2, '0');
    const circ = 389.56;
    const progress = timer.durationSec > 0 ? 1 - timer.remainingSec / timer.durationSec : 0;
    const offset = (circ * (1 - progress)).toFixed(2);
    const activeMin = Math.round(timer.durationSec / 60);

    planetModule.innerHTML = `
      <div class="module-card timer-display">
        <div class="timer-ring-box">
          <svg class="timer-ring-svg" viewBox="0 0 140 140">
            <circle class="timer-track" cx="70" cy="70" r="62" />
            <circle class="timer-progress" id="timerRingProgress" cx="70" cy="70" r="62"
              stroke-dasharray="${circ}" stroke-dashoffset="${offset}" />
          </svg>
          <div style="text-align:center; position:relative; z-index:2;">
            <div class="timer-time" id="timerTimeDisplay">${mins}:${secs}</div>
            <div class="timer-phase" id="timerPhaseDisplay">${timer.running ? 'Deep Orbit' : 'Ready'}</div>
          </div>
        </div>
        <div class="timer-presets">
          ${[15, 25, 45, 60]
            .map((m) => `<button class="chip-btn${activeMin === m ? ' is-active' : ''}" type="button" data-timer-min="${m}">${m}m</button>`)
            .join('')}
        </div>
        <div class="timer-actions">
          <button class="btn-primary-glow" id="timerStartPauseBtn" type="button">${timer.running ? 'Pause' : 'Start Focus'}</button>
          <button class="btn-secondary-glass" id="timerResetBtn" type="button">Reset</button>
        </div>
      </div>
    `;

    planetModule.querySelectorAll('[data-timer-min]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopTimer();
        timer.durationSec = Number(btn.dataset.timerMin) * 60;
        timer.remainingSec = timer.durationSec;
        renderHeroChips();
        renderFocusModule();
      });
    });

    $('timerStartPauseBtn').addEventListener('click', toggleTimer);
    $('timerResetBtn').addEventListener('click', () => {
      stopTimer();
      timer.remainingSec = timer.durationSec;
      renderHeroChips();
      renderFocusModule();
    });
  }

  function toggleTimer() {
    if (timer.running) {
      stopTimer();
      renderFocusModule();
      renderHeroChips();
      return;
    }
    timer.running = true;
    timer.intervalId = setInterval(() => {
      timer.remainingSec -= 1;
      if (timer.remainingSec <= 0) {
        stopTimer();
        timer.remainingSec = timer.durationSec;
        // Auto-complete first unfinished focus task!
        const focusPlanet = getPlanetById('focus');
        const next = focusPlanet ? focusPlanet.tasks.find((t) => !t.done) : null;
        if (next) {
          toggleTask('focus', next.id, true);
        } else {
          EFFECTS.triggerMeteorShower(1.2);
          EFFECTS.playCompletionChime(true);
        }
        showToast('Focus sprint complete! Take a calm breath ✨', true);
      }
      renderHeroChips();
      if (selectedPlanetId === 'focus') {
        const timeEl = $('timerTimeDisplay');
        const phaseEl = $('timerPhaseDisplay');
        const ringEl = $('timerRingProgress');
        if (timeEl && ringEl) {
          const mins = String(Math.floor(timer.remainingSec / 60)).padStart(2, '0');
          const secs = String(timer.remainingSec % 60).padStart(2, '0');
          timeEl.textContent = `${mins}:${secs}`;
          if (phaseEl) phaseEl.textContent = timer.running ? 'Deep Orbit' : 'Paused';
          const circ = 389.56;
          const progress = timer.durationSec > 0 ? 1 - timer.remainingSec / timer.durationSec : 0;
          ringEl.style.strokeDashoffset = (circ * (1 - progress)).toFixed(2);
        }
      }
    }, 1000);
    renderHeroChips();
    if (selectedPlanetId === 'focus') renderFocusModule();
  }

  function stopTimer() {
    timer.running = false;
    if (timer.intervalId) {
      clearInterval(timer.intervalId);
      timer.intervalId = null;
    }
  }

  // 2. Health Tracker (Nutrient Intake, Water Intake, Sleep Tracker)
  function renderHealthModule() {
    const h = state.health;
    const nutrientOptions = ['Protein', 'Greens', 'Fruit', 'Whole Grain', 'Omega-3', 'Vitamins'];
    const sleepQuality = h.sleepHours >= 7 ? 'Restorative' : h.sleepHours >= 6 ? 'Moderate' : 'Low Rest';

    planetModule.innerHTML = `
      <div class="module-card health-grid">
        <div class="health-row">
          <div class="health-row-head">
            <strong>Water Intake</strong>
            <span>${h.waterCups} / 8 cups · ${h.waterCups * 250} ml</span>
          </div>
          <div class="water-cups">
            ${Array.from({ length: 8 }, (_, idx) => {
              const filled = idx < h.waterCups;
              return `<button class="water-cup${filled ? ' is-filled' : ''}" type="button" data-cup="${idx + 1}" title="Set ${idx + 1} cups">${filled ? '💧' : '·'}</button>`;
            }).join('')}
          </div>
        </div>

        <div class="health-row">
          <div class="health-row-head">
            <strong>Nutrient Intake</strong>
            <span>${h.nutrients.length} logged</span>
          </div>
          <div class="nutrient-pills">
            ${nutrientOptions
              .map((n) => `<button class="nutrient-pill${h.nutrients.includes(n) ? ' is-active' : ''}" type="button" data-nutrient="${n}">${n}</button>`)
              .join('')}
          </div>
        </div>

        <div class="health-row">
          <div class="health-row-head">
            <strong>Sleep Tracker</strong>
            <span id="sleepReadout">${h.sleepHours.toFixed(1)} hrs · ${sleepQuality}</span>
          </div>
          <input type="range" id="sleepSlider" min="4" max="12" step="0.5" value="${h.sleepHours}" />
        </div>
      </div>
    `;

    planetModule.querySelectorAll('[data-cup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.cup);
        state.health.waterCups = state.health.waterCups === val ? val - 1 : val;
        saveState();
        if (state.health.waterCups >= 8) {
          toggleTask('health', 'h2', true);
        } else {
          renderHealthModule();
        }
      });
    });

    planetModule.querySelectorAll('[data-nutrient]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = btn.dataset.nutrient;
        if (state.health.nutrients.includes(n)) {
          state.health.nutrients = state.health.nutrients.filter((x) => x !== n);
        } else {
          state.health.nutrients.push(n);
        }
        saveState();
        if (state.health.nutrients.length >= 3) {
          toggleTask('health', 'h1', true);
        } else {
          renderHealthModule();
        }
      });
    });

    const sleepSlider = $('sleepSlider');
    sleepSlider.addEventListener('input', () => {
      const hrs = Number(sleepSlider.value);
      state.health.sleepHours = hrs;
      const qual = hrs >= 7 ? 'Restorative' : hrs >= 6 ? 'Moderate' : 'Low Rest';
      $('sleepReadout').textContent = `${hrs.toFixed(1)} hrs · ${qual}`;
      saveState();
    });
    sleepSlider.addEventListener('change', () => {
      if (state.health.sleepHours >= 7) {
        toggleTask('health', 'h3', true);
      }
    });
  }

  // 3. Mood Check-in
  function renderMoodModule() {
    const activeMood = DATA.moods.find((m) => m.id === state.mood.id) || DATA.moods[0];
    planetModule.innerHTML = `
      <div class="module-card">
        <div class="mood-grid">
          ${DATA.moods
            .map(
              (m) => `
              <button class="mood-btn${state.mood.id === m.id ? ' is-active' : ''}" type="button" data-mood-id="${m.id}">
                <span>${m.emoji}</span>
                <span>${m.label}</span>
              </button>`
            )
            .join('')}
        </div>
        <textarea class="mood-note" id="moodNoteInput" rows="2" placeholder="One quiet line about how today feels...">${escapeHtml(state.mood.note || '')}</textarea>
        <div class="breath-bar">
          <span class="breath-orb" aria-hidden="true"></span>
          <div class="breath-copy">
            <strong>4 · 2 · 6 Calm Breath</strong>
            <span>${escapeHtml(activeMood.tip)}</span>
          </div>
        </div>
      </div>
    `;

    planetModule.querySelectorAll('[data-mood-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mood.id = btn.dataset.moodId;
        saveState();
        renderHeroChips();
        toggleTask('mood', 'm1', true);
        renderMoodModule();
      });
    });

    $('moodNoteInput').addEventListener('input', (e) => {
      state.mood.note = e.target.value;
      saveState();
    });
  }

  // 4. Daily Progress Overview across all planets
  function renderDailyModule() {
    planetModule.innerHTML = `
      <div class="module-card">
        <div class="overview-bars">
          ${state.planets
            .map((p) => {
              const s = getPlanetStats(p);
              return `
                <div class="ov-row" data-jump-planet="${p.id}">
                  <span class="ov-name">${escapeHtml(p.shortName)}</span>
                  <div class="ov-track"><div class="ov-fill${s.completed ? ' is-done' : ''}" style="width:${s.pct}%"></div></div>
                  <span class="ov-pct">${s.pct}%</span>
                </div>`;
            })
            .join('')}
        </div>
      </div>
    `;

    planetModule.querySelectorAll('[data-jump-planet]').forEach((row) => {
      row.addEventListener('click', () => focusAndOpenPlanet(row.dataset.jumpPlanet));
    });
  }

  // --------------------------------------------------------------------------
  // Demo / Complete All / Reset Utilities
  // --------------------------------------------------------------------------
  completeAllDemoBtn.addEventListener('click', () => {
    state.planets.forEach((p) => {
      p.tasks.forEach((t) => { t.done = true; });
      recordPlanetHistory(p);
    });
    saveState();
    updateDashboardMetrics();
    syncPlanetVisuals();
    if (selectedPlanetId) renderPlanetPanel();
    mixPanel.hidden = true;
    mixToggle.setAttribute('aria-expanded', 'false');
  });

  resetDayBtn.addEventListener('click', () => {
    stopTimer();
    timer.remainingSec = timer.durationSec;
    const prevTheme = state.theme;
    state = defaultState();
    state.theme = prevTheme;
    // Restore initial orbital positions and calm speed
    state.planets.forEach((p) => {
      orbitalAngles[p.id] = p.angleDeg;
    });
    orbitSpeedMultiplier = 0.045;
    wasUniverseComplete = false;
    saveState();
    applyTheme(state.theme);
    renderMixPresets();
    applyMix();
    renderHeroChips();
    updateDashboardMetrics();
    syncPlanetVisuals();
    if (selectedPlanetId) renderPlanetPanel();
    showToast('MindGalaxy reset for a fresh launch');
  });

  dismissUniverseBanner.addEventListener('click', () => {
    state.bannerDismissed = true;
    universeBanner.hidden = true;
    saveState();
  });

  centralPlanet.addEventListener('click', () => {
    closePlanetPanel();
    showToast(state.theme === 'day' ? 'You are the glowing Sun of this galaxy' : 'You are the glowing Moon of this galaxy');
  });

  miniStudentOrb.addEventListener('click', () => {
    closeAllDropdowns();
    closePlanetPanel();
    applyTheme(state.theme === 'night' ? 'day' : 'night');
  });

  // Global click-outside & keyboard shortcuts
  document.addEventListener('click', (e) => {
    if (
      !e.target.closest('.dash-item') &&
      !e.target.closest('.bottom-dock')
    ) {
      closeAllDropdowns();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      toggleDropdown('search', searchDropdown, searchToggle, () => {
        renderSearchResults(searchInput.value);
        setTimeout(() => searchInput.focus(), 20);
      });
    } else if (e.key === 'Escape') {
      closeAllDropdowns();
      closePlanetPanel();
    } else if (e.code === 'Space' && selectedPlanetId === 'focus' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      toggleTimer();
    }
  });

  window.addEventListener('resize', updateGalaxyScale);

  // --------------------------------------------------------------------------
  // Initialize
  // --------------------------------------------------------------------------
  function init() {
    applyTheme(state.theme);
    renderHeroDate();
    renderQuote();
    renderHeroChips();
    renderMixPresets();
    applyMix();
    buildGalaxy();
    updateDashboardMetrics();
    requestAnimationFrame(animateGalaxy);

    // Graceful loading screen showcasing planet revolving around student figure
    // Then launch spaceship from far edge of the screen to the central student planet!
    if (mindSpaceship) mindSpaceship.style.opacity = '0';
    setTimeout(() => {
      loadingScreen.classList.add('is-hidden');
      launchSpaceshipArrival();
    }, 1550);
  }

  init();
})();
