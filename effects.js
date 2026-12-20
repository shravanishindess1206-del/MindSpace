/* ============================================================================
   mindgalaxy — Canvas Cosmos Engine (Stars, Ambient Meteoroids, Rain, Showers)
   & Optional Gentle Web Audio Study Soundscape
   ============================================================================ */

(function () {
  const cosmosCanvas = document.getElementById('cosmosCanvas');
  const showerCanvas = document.getElementById('showerCanvas');
  const cCtx = cosmosCanvas.getContext('2d');
  const sCtx = showerCanvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Dynamic settings driven by app.js
  const settings = {
    theme: 'night',
    starIntensity: 0.6,
    driftIntensity: 0.4,
    rainIntensity: 0,
    universeComplete: false,
  };

  let stars = [];
  let ambientMeteors = [];
  let rainDrops = [];
  let showerMeteors = [];
  let showerSparks = [];
  let cornerToggle = 0;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cosmosCanvas.width = width * dpr;
    cosmosCanvas.height = height * dpr;
    showerCanvas.width = width * dpr;
    showerCanvas.height = height * dpr;
    cCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initStars();
    initRain();
  }

  function initStars() {
    // Deliberately refined count: very few small glowing stars (more vibrant in full universe)
    const count = Math.max(46, Math.min(92, Math.floor((width * height) / 17000)));
    const palette = ['#e0f2fe', '#c4b5fd', '#67e8f9', '#ffffff', '#fde68a'];
    stars = Array.from({ length: count }, (_, i) => {
      const hero = i % 9 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: hero ? 1.6 + Math.random() * 1.4 : 0.7 + Math.random() * 1.15,
        baseAlpha: hero ? 0.55 + Math.random() * 0.35 : 0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.6,
        color: palette[Math.floor(Math.random() * palette.length)],
        hero,
      };
    });
  }

  function initRain() {
    rainDrops = Array.from({ length: 110 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      len: 12 + Math.random() * 20,
      vy: 6 + Math.random() * 6,
      alpha: 0.14 + Math.random() * 0.26,
    }));
  }

  function spawnAmbientMeteor() {
    const fromRight = Math.random() > 0.38;
    const startX = fromRight ? width * (0.35 + Math.random() * 0.75) : -40;
    const startY = Math.random() * height * 0.45 - 20;
    const speed = 2.8 + Math.random() * 2.6;
    const angle = fromRight ? Math.PI - 0.52 - Math.random() * 0.2 : 0.45 + Math.random() * 0.2;
    ambientMeteors.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      len: 60 + Math.random() * 75,
      alpha: 0,
      maxAlpha: 0.55 + Math.random() * 0.3,
      life: 0,
      maxLife: 110 + Math.random() * 80,
      color: Math.random() > 0.4 ? '#7dd3fc' : '#c084fc',
    });
  }

  // Trigger dramatic corner-to-corner Meteoroid Shower after completing any task!
  function triggerMeteorShower(intensity = 1) {
    // Alternate between top-left -> bottom-right and top-right -> bottom-left
    const dir = cornerToggle % 2;
    cornerToggle += 1;

    const count = Math.round((24 + Math.random() * 8) * intensity);
    const colors = [
      { head: '#ffffff', tail: '#7dd3fc' },
      { head: '#e0f2fe', tail: '#38bdf8' },
      { head: '#f3e8ff', tail: '#a855f7' },
      { head: '#fef9c3', tail: '#fbbf24' },
    ];

    for (let i = 0; i < count; i++) {
      const c = colors[i % colors.length];
      const stagger = i * 48 + Math.random() * 140;
      const spread = (Math.random() - 0.35) * 420;
      let x, y, vx, vy;
      const spd = 13 + Math.random() * 10;

      if (dir === 0) {
        // Top-left corner to bottom-right corner
        x = -120 + spread * 0.65;
        y = -100 - spread * 0.45;
        const ang = Math.atan2(height + 200, width + 200) + (Math.random() - 0.5) * 0.14;
        vx = Math.cos(ang) * spd;
        vy = Math.sin(ang) * spd;
      } else {
        // Top-right corner to bottom-left corner
        x = width + 120 + spread * 0.65;
        y = -100 - spread * 0.45;
        const ang = Math.atan2(height + 200, -(width + 200)) + (Math.random() - 0.5) * 0.14;
        vx = Math.cos(ang) * spd;
        vy = Math.sin(ang) * spd;
      }

      showerMeteors.push({
        x,
        y,
        vx,
        vy,
        len: 120 + Math.random() * 130,
        radius: 1.8 + Math.random() * 2.2,
        delay: stagger,
        age: 0,
        headColor: c.head,
        tailColor: c.tail,
        alpha: 0.95,
      });
    }
  }

  function hexToRgba(hex, a) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${a})`;
  }

  let lastTime = performance.now();
  let meteorSpawnTimer = 1800;

  function renderCosmos(now) {
    const dt = Math.min(48, now - lastTime);
    lastTime = now;

    cCtx.clearRect(0, 0, width, height);

    const starBoost = settings.universeComplete ? 1.45 : 1;
    const themeStarFactor = settings.theme === 'day' ? 0.58 : 1;

    // 1. Small glowing stars (gentle twinkle; brighter & richer when universe is complete)
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.55 + 0.45 * Math.sin(now * 0.0014 * s.speed + s.phase);
      const alpha = Math.min(1, s.baseAlpha * twinkle * (0.35 + settings.starIntensity * 0.85) * starBoost * themeStarFactor);
      if (alpha < 0.04) continue;

      if (s.hero || settings.universeComplete) {
        const glowR = s.r * (settings.universeComplete ? 6.5 : 5);
        const grad = cCtx.createRadialGradient(s.x, s.y, 0, s.x, s.y, glowR);
        grad.addColorStop(0, hexToRgba(s.color, alpha * 0.78));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = grad;
        cCtx.beginPath();
        cCtx.arc(s.x, s.y, glowR, 0, Math.PI * 2);
        cCtx.fill();
      }

      cCtx.fillStyle = hexToRgba(s.color, alpha);
      cCtx.beginPath();
      cCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      cCtx.fill();
    }

    // 2. Ambient drifting meteoroids across full page
    meteorSpawnTimer -= dt * (0.5 + settings.driftIntensity);
    if (meteorSpawnTimer <= 0 && ambientMeteors.length < (settings.universeComplete ? 5 : 2)) {
      spawnAmbientMeteor();
      meteorSpawnTimer = settings.universeComplete ? 1200 + Math.random() * 1400 : 3400 + Math.random() * 3800;
    }

    for (let i = ambientMeteors.length - 1; i >= 0; i--) {
      const m = ambientMeteors[i];
      m.x += m.vx;
      m.y += m.vy;
      m.life += 1;

      const progress = m.life / m.maxLife;
      const env = progress < 0.15 ? progress / 0.15 : progress > 0.75 ? (1 - progress) / 0.25 : 1;
      const a = m.maxAlpha * Math.max(0, env) * (0.4 + settings.driftIntensity * 0.7);

      const mag = Math.hypot(m.vx, m.vy) || 1;
      const tx = m.x - (m.vx / mag) * m.len;
      const ty = m.y - (m.vy / mag) * m.len;

      const grad = cCtx.createLinearGradient(m.x, m.y, tx, ty);
      grad.addColorStop(0, hexToRgba(m.color, a));
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      cCtx.strokeStyle = grad;
      cCtx.lineWidth = 1.6;
      cCtx.lineCap = 'round';
      cCtx.beginPath();
      cCtx.moveTo(m.x, m.y);
      cCtx.lineTo(tx, ty);
      cCtx.stroke();

      cCtx.fillStyle = hexToRgba('#ffffff', a);
      cCtx.beginPath();
      cCtx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
      cCtx.fill();

      if (m.life >= m.maxLife) {
        ambientMeteors.splice(i, 1);
      }
    }

    // 3. Visual Rain on Glass overlay (controlled by Atmosphere Mix slider)
    if (settings.rainIntensity > 0.02) {
      cCtx.lineWidth = 1;
      cCtx.lineCap = 'round';
      const activeCount = Math.floor(rainDrops.length * settings.rainIntensity);
      for (let i = 0; i < activeCount; i++) {
        const d = rainDrops[i];
        d.y += d.vy;
        d.x -= 0.75;
        if (d.y > height + 20) {
          d.y = -20;
          d.x = Math.random() * (width + 120);
        }
        cCtx.strokeStyle = `rgba(186, 230, 253, ${d.alpha * settings.rainIntensity})`;
        cCtx.beginPath();
        cCtx.moveTo(d.x, d.y);
        cCtx.lineTo(d.x - 2.2, d.y + d.len);
        cCtx.stroke();
      }
    }

    // 4. Celebration Meteoroid Shower Canvas
    if (showerMeteors.length > 0 || showerSparks.length > 0) {
      sCtx.clearRect(0, 0, width, height);

      for (let i = showerMeteors.length - 1; i >= 0; i--) {
        const m = showerMeteors[i];
        if (m.delay > 0) {
          m.delay -= dt;
          continue;
        }
        m.x += m.vx;
        m.y += m.vy;
        m.age += dt;

        const mag = Math.hypot(m.vx, m.vy) || 1;
        const tx = m.x - (m.vx / mag) * m.len;
        const ty = m.y - (m.vy / mag) * m.len;

        const tailGrad = sCtx.createLinearGradient(m.x, m.y, tx, ty);
        tailGrad.addColorStop(0, m.headColor);
        tailGrad.addColorStop(0.28, hexToRgba(m.tailColor, 0.92));
        tailGrad.addColorStop(1, 'rgba(0,0,0,0)');

        sCtx.strokeStyle = tailGrad;
        sCtx.lineWidth = m.radius * 1.45;
        sCtx.lineCap = 'round';
        sCtx.beginPath();
        sCtx.moveTo(m.x, m.y);
        sCtx.lineTo(tx, ty);
        sCtx.stroke();

        // Glowing meteoroid core
        const glow = sCtx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.radius * 6);
        glow.addColorStop(0, m.headColor);
        glow.addColorStop(0.35, hexToRgba(m.tailColor, 0.72));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        sCtx.fillStyle = glow;
        sCtx.beginPath();
        sCtx.arc(m.x, m.y, m.radius * 6, 0, Math.PI * 2);
        sCtx.fill();

        // Tiny trailing sparks
        if (Math.random() < 0.45) {
          showerSparks.push({
            x: m.x,
            y: m.y,
            vx: (Math.random() - 0.5) * 1.8 - m.vx * 0.08,
            vy: (Math.random() - 0.5) * 1.8 - m.vy * 0.08,
            life: 1,
            r: 0.9 + Math.random() * 1.3,
            color: m.tailColor,
          });
        }

        const out = m.x < -300 || m.x > width + 300 || m.y > height + 300 || m.age > 3400;
        if (out) {
          showerMeteors.splice(i, 1);
        }
      }

      for (let i = showerSparks.length - 1; i >= 0; i--) {
        const sp = showerSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life -= 0.032;
        if (sp.life <= 0) {
          showerSparks.splice(i, 1);
          continue;
        }
        sCtx.fillStyle = hexToRgba(sp.color, sp.life);
        sCtx.beginPath();
        sCtx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
        sCtx.fill();
      }
    } else {
      sCtx.clearRect(0, 0, width, height);
    }

    requestAnimationFrame(renderCosmos);
  }

  // ============================================================================
  // Gentle Web Audio Study Soundscape (zero external files!)
  // ============================================================================
  let audioCtx = null;
  let audioEnabled = false;
  let rainGain = null;
  let droneGain = null;

  function initAudio() {
    if (audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioCtx = new AudioContextClass();

    // Soft filtered pink-ish noise for rain
    const bufferSize = audioCtx.sampleRate * 2;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = output[i];
      output[i] *= 2.4;
    }

    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;

    rainGain = audioCtx.createGain();
    rainGain.gain.value = 0;

    noiseSrc.connect(filter);
    filter.connect(rainGain);
    rainGain.connect(audioCtx.destination);
    noiseSrc.start();

    // Soft cosmic pad drone (calm harmonic fifth)
    droneGain = audioCtx.createGain();
    droneGain.gain.value = 0;
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 110;
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 164.81;

    const padFilter = audioCtx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 260;

    osc1.connect(padFilter);
    osc2.connect(padFilter);
    padFilter.connect(droneGain);
    droneGain.connect(audioCtx.destination);
    osc1.start();
    osc2.start();
  }

  function syncAudioMix(mixValues) {
    if (!audioCtx || !audioEnabled) return;
    const now = audioCtx.currentTime;
    const rainLevel = (mixValues.rain / 100) * 0.14;
    const droneLevel = ((mixValues.nebula + mixValues.aurora) / 200) * 0.055;
    rainGain.gain.setTargetAtTime(rainLevel, now, 0.25);
    droneGain.gain.setTargetAtTime(droneLevel, now, 0.25);
  }

  function toggleAudio(mixValues) {
    initAudio();
    if (!audioCtx) return false;
    audioEnabled = !audioEnabled;
    if (audioEnabled) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      syncAudioMix(mixValues);
    } else {
      const now = audioCtx.currentTime;
      rainGain.gain.setTargetAtTime(0, now, 0.2);
      droneGain.gain.setTargetAtTime(0, now, 0.2);
    }
    return audioEnabled;
  }

  function playCompletionChime(isPlanetComplete = false) {
    if (!audioEnabled || !audioCtx) return;
    const now = audioCtx.currentTime;
    const notes = isPlanetComplete ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.07 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.75);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.8);
    });
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(renderCosmos);

  window.MindGalaxyEffects = {
    updateSettings(partial) {
      Object.assign(settings, partial);
    },
    triggerMeteorShower,
    toggleAudio,
    syncAudioMix,
    playCompletionChime,
    isAudioEnabled: () => audioEnabled,
  };
})();
