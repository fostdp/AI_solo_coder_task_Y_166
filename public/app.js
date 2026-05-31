const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d');

const W = canvas.width;
const H = canvas.height;

const state = {
  running: false,
  paused: false,
  speed: 1,
  time: 0,
  dt: 0.05,
  chloride: 0.5,
  ph: 7.0,
  temperature: 25,
  ironContent: 0.01,
  corrosionRate: 0,
  hydrogenRate: 0,
  totalHydrogen: 0,
  potential: -1.56,
  phChange: 0,
  pits: [],
  bubbles: [],
  alloySurface: null,
  lastSnapshotTime: 0,
  envId: null,
  autoSnapshot: true,
  passiveFilmThickness: 0,
  passiveFilmStability: 1,
  galvanicFactor: 1,
  maxCorrosionDepth: 0,
  avgCorrosionDepth: 0,
  totalCorrodedVolume: 0,
  electrochemSystem: null,
  ionFlux: { mg2plus_out: 0, ohminus_in: 0, clminus_in: 0 },
  repairRate: 0,
  breakdownProbability: 0,
  impuritySummary: { total: 0, active: 0, avgRadius: 0 },
  filmDefectCount: 0
};

function initAlloySurface() {
  const surf = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const baseNoise = Math.sin(x * 0.03) * Math.cos(y * 0.02) * 0.5 +
                        Math.sin(x * 0.07 + y * 0.05) * 0.3 +
                        Math.random() * 0.4;
      row.push(baseNoise);
    }
    surf.push(row);
  }
  state.alloySurface = surf;
}

function initElectrochemicalSystem() {
  state.electrochemSystem = new Electrochemistry.ElectrochemicalSystem({
    temperature: state.temperature + 273.15,
    chloride: state.chloride,
    ph: state.ph,
    ironContent: state.ironContent
  });
}

function calcCorrosionParams() {
  if (!state.electrochemSystem) {
    initElectrochemicalSystem();
  }

  state.electrochemSystem.update({
    temperature: state.temperature + 273.15,
    chloride: state.chloride,
    ph: state.ph,
    ironContent: state.ironContent
  });

  state.corrosionRate = state.electrochemSystem.calcOverallCorrosionRate();

  const E_corr = state.electrochemSystem.calcCorrosionPotential('Mg', 'H2', 1, 1);
  const i_corr = state.electrochemSystem.calcCorrosionCurrent(E_corr, 'Mg', 1);
  state.hydrogenRate = Math.min(state.electrochemSystem.calcHydrogenEvolutionRate(i_corr) * 1e3 * (1 + state.chloride * 0.5), 0.5);

  const avgGalvFactor = 1 + 2.5 * (state.ironContent / 0.01 - 1) / (state.ironContent / 0.01 + 1);
  state.galvanicFactor = Math.max(0.3, Math.min(3.5, avgGalvFactor));

  state.passiveFilmThickness = state.electrochemSystem.passiveFilm.nominalThickness;
  state.passiveFilmStability = state.electrochemSystem.passiveFilm.stability;

  state.ionFlux = { ...state.electrochemSystem.passiveFilm.ionFlux };
  state.repairRate = state.electrochemSystem.passiveFilm.getRepairRate();
  state.breakdownProbability = state.electrochemSystem.passiveFilm.getBreakdownProbability();
  state.impuritySummary = state.electrochemSystem.getImpurityPhaseSummary();
  state.filmDefectCount = state.electrochemSystem.passiveFilm.defects.length;

  state.potential = E_corr + (state.passiveFilmThickness > 0 ? 0.05 : 0);
  state.phChange = -0.01 * state.corrosionRate * state.time * 0.001;
}

function createPit(x, y) {
  const normX = x / W;
  const normY = (y - 170) / (H - 170);
  
  const localPitState = new Electrochemistry.LocalPitState(normX, normY);
  
  return {
    x, y,
    radius: 2,
    maxRadius: 15 + Math.random() * 45,
    depth: 0,
    maxDepth: 0.6 + Math.random() * 0.4,
    growthRate: 0.3 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    bubbleTimer: 0,
    bubbleInterval: 2 + Math.random() * 4,
    active: true,
    volume: 0,
    surfaceArea: 0,
    depthProfile: [],
    initiationTime: state.time,
    hasPassiveFilm: false,
    filmBreakdown: false,
    localState: localPitState,
    localGalvanicFactor: 1,
    filmProtection: 1
  };
}

function createBubble(pit) {
  return {
    x: pit.x + (Math.random() - 0.5) * pit.radius * 0.6,
    y: pit.y,
    radius: 1.5 + Math.random() * 3,
    vy: -0.3 - Math.random() * 0.5,
    vx: (Math.random() - 0.5) * 0.15,
    alpha: 1,
    wobble: Math.random() * Math.PI * 2,
    wobbleSpeed: 0.05 + Math.random() * 0.05,
    lifetime: 8 + Math.random() * 6
  };
}

function updatePits(dt) {
  state.maxCorrosionDepth = 0;
  state.avgCorrosionDepth = 0;
  state.totalCorrodedVolume = 0;
  let totalDepth = 0;
  let activeCount = 0;

  for (const pit of state.pits) {
    if (!pit.active) continue;
    activeCount++;

    if (state.electrochemSystem) {
      const normX = pit.x / W;
      const normY = (pit.y - 170) / (H - 170);
      pit.localState.x = normX;
      pit.localState.y = normY;
      
      const growth = state.electrochemSystem.calcPitGrowthRate(pit.localState, dt);
      pit.radius += growth.radialGrowth * 0.5;
      pit.depth += growth.depthGrowth * 0.005;
      pit.localGalvanicFactor = growth.localGalvanicFactor;
      pit.filmProtection = growth.filmProtection;
      
      pit.localState.update(dt, state.electrochemSystem);
    } else {
      const growth = pit.growthRate * state.corrosionRate * dt * 5;
      pit.radius += growth * 0.5;
      pit.depth += growth * 0.005;
    }

    if (pit.depth > pit.maxDepth) pit.depth = pit.maxDepth;
    if (pit.radius > pit.maxRadius) pit.radius = pit.maxRadius;

    pit.volume = (2 / 3) * Math.PI * pit.radius * pit.radius * pit.depth * 10;
    pit.surfaceArea = 2 * Math.PI * pit.radius * (pit.radius + pit.depth);

    if (pit.depthProfile.length < 100) {
      pit.depthProfile.push({ t: state.time, d: pit.depth, r: pit.radius });
    }

    if (state.passiveFilmThickness > 3 && pit.depth > 0.05) {
      pit.hasPassiveFilm = true;
      if (pit.filmProtection < 0.6 || Math.random() < state.breakdownProbability) {
        pit.filmBreakdown = true;
      }
    }

    if (pit.depth > state.maxCorrosionDepth) {
      state.maxCorrosionDepth = pit.depth;
    }
    totalDepth += pit.depth;
    state.totalCorrodedVolume += pit.volume;

    pit.bubbleTimer += dt;
    if (pit.bubbleTimer >= pit.bubbleInterval / Math.max(0.5, state.hydrogenRate * 0.5 + 0.3)) {
      pit.bubbleTimer = 0;
      const numBubbles = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < numBubbles; i++) {
        state.bubbles.push(createBubble(pit));
      }
    }
  }

  state.avgCorrosionDepth = activeCount > 0 ? totalDepth / activeCount : 0;
}

function updateBubbles(dt) {
  for (let i = state.bubbles.length - 1; i >= 0; i--) {
    const b = state.bubbles[i];
    b.wobble += b.wobbleSpeed;
    b.x += b.vx + Math.sin(b.wobble) * 0.3;
    b.y += b.vy * state.speed * dt * 20;
    b.vy *= 0.995;
    b.lifetime -= dt;

    if (b.lifetime <= 3) {
      b.alpha = Math.max(0, b.lifetime / 3);
    }

    if (b.y < -10 || b.lifetime <= 0) {
      state.bubbles.splice(i, 1);
    }
  }
}

function spawnNewPits() {
  const baseProb = 0.002;
  const clEffect = state.chloride * 0.008;
  const phEffect = state.ph < 4 ? (4 - state.ph) * 0.005 : 0;
  const feEffect = (state.ironContent / 0.01) * 0.003;

  let p = baseProb + clEffect + phEffect + feEffect;

  if (state.passiveFilmThickness > 5) {
    p *= Math.exp(-state.passiveFilmThickness / 10);
  }

  if (state.electrochemSystem) {
    p *= (1 + state.breakdownProbability * 5);
  }

  if (state.pits.length < 80 && Math.random() < p) {
    const margin = 40;
    const x = margin + Math.random() * (W - 2 * margin);
    const y = 180 + Math.random() * (H - 200);

    let tooClose = false;
    for (const pit of state.pits) {
      const dx = pit.x - x, dy = pit.y - y;
      if (dx * dx + dy * dy < 900) { tooClose = true; break; }
    }
    if (!tooClose) {
      state.pits.push(createPit(x, y));
    }
  }
}

function drawAlloySurface() {
  const imgData = ctx.createImageData(W, H);
  const data = imgData.data;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const noise = state.alloySurface[y][x];

      let pitDepth = 0;
      let closestPit = null;
      let minDist = Infinity;
      for (const pit of state.pits) {
        const dx = x - pit.x, dy = y - pit.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < pit.radius * 1.5) {
          const effect = (1 - d / (pit.radius * 1.5)) * pit.depth * pit.maxDepth;
          if (effect > pitDepth) {
            pitDepth = effect;
            closestPit = pit;
          }
        }
        if (d < minDist) minDist = d;
      }

      let r, g, b;

      if (y < 170) {
        const waterR = 30 + Math.sin(x * 0.02) * 10;
        const waterG = 80 + Math.cos(x * 0.015 + y * 0.01) * 20;
        const waterB = 140 + Math.sin(x * 0.01 + y * 0.02) * 30;
        r = waterR;
        g = waterG;
        b = waterB;
      } else {
        let baseR = 130 + noise * 40;
        let baseG = 140 + noise * 40;
        let baseB = 150 + noise * 40;

        if (state.passiveFilmThickness > 2) {
          const filmAlpha = Math.min(0.5, state.passiveFilmThickness / 100);
          const filmR = 180, filmG = 200, filmB = 220;
          baseR = baseR * (1 - filmAlpha) + filmR * filmAlpha;
          baseG = baseG * (1 - filmAlpha) + filmG * filmAlpha;
          baseB = baseB * (1 - filmAlpha) + filmB * filmAlpha;
        }

        if (state.ironContent > 0.005) {
          const feAlpha = Math.min(0.25, state.ironContent / 0.04);
          baseR = baseR * (1 - feAlpha) + 110 * feAlpha;
          baseG = baseG * (1 - feAlpha) + 120 * feAlpha;
          baseB = baseB * (1 - feAlpha) + 130 * feAlpha;
        }

        r = baseR - pitDepth * 180;
        g = baseG - pitDepth * 170;
        b = baseB - pitDepth * 150;

        if (pitDepth > 0.01) {
          const corrosionR = 100 + pitDepth * 80;
          const corrosionG = 80 + pitDepth * 40;
          const corrosionB = 60 + pitDepth * 20;
          r = r * (1 - pitDepth) + corrosionR * pitDepth;
          g = g * (1 - pitDepth) + corrosionG * pitDepth;
          b = b * (1 - pitDepth) + corrosionB * pitDepth;
        }

        if (closestPit && closestPit.filmBreakdown && pitDepth > 0.03) {
          r = Math.min(255, r + 40);
          g = Math.min(255, g + 20);
        }

        const shimmer = Math.sin(x * 0.05 + y * 0.03 + state.time * 0.5) * 3;
        r += shimmer; g += shimmer * 0.5;
      }

      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function drawWaterSurface() {
  ctx.strokeStyle = 'rgba(100, 180, 255, 0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 5) {
    const y = 170 + Math.sin(x * 0.03 + state.time * 2) * 3 + Math.sin(x * 0.07 + state.time * 3) * 2;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(100, 180, 255, 0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 5) {
      const y = 170 - i * 15 - 8 + Math.sin(x * 0.04 + state.time * (2 + i) + i) * 2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawImpurityPhases() {
  if (!state.electrochemSystem) return;
  
  const impurities = state.electrochemSystem.impurityPhases;
  for (const imp of impurities) {
    const px = imp.x * W;
    const py = 170 + imp.y * (H - 170);
    const pr = imp.radius * 2;
    
    ctx.fillStyle = imp.active ? 'rgba(100, 60, 40, 0.6)' : 'rgba(100, 60, 40, 0.2)';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFilmDefects() {
  if (!state.electrochemSystem || state.filmDefectCount === 0) return;
  
  const defects = state.electrochemSystem.passiveFilm.defects;
  for (const d of defects.slice(0, 30)) {
    const px = d.x * W;
    const py = 170 + d.y * (H - 170);
    const size = d.size * 3;
    
    ctx.fillStyle = d.repairing 
      ? `rgba(150, 200, 255, ${0.3 * d.severity})`
      : `rgba(255, 150, 100, ${0.5 * d.severity})`;
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitOverlay() {
  for (const pit of state.pits) {
    if (pit.radius < 2) continue;

    const grd = ctx.createRadialGradient(pit.x, pit.y, 0, pit.x, pit.y, pit.radius * 1.3);
    grd.addColorStop(0, `rgba(60, 40, 30, ${0.6 * pit.depth})`);
    grd.addColorStop(0.5, `rgba(80, 55, 40, ${0.3 * pit.depth})`);
    grd.addColorStop(1, 'rgba(80, 55, 40, 0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(pit.x, pit.y, pit.radius * 1.3, pit.radius * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(120, 90, 70, ${0.4 * pit.depth})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(pit.x, pit.y, pit.radius * 1.1, pit.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (pit.hasPassiveFilm) {
      ctx.strokeStyle = `rgba(200, 220, 255, ${0.3 * pit.depth})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(pit.x, pit.y, pit.radius * 1.4, pit.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBubbles() {
  for (const b of state.bubbles) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(200, 230, 255, ${0.3 * b.alpha})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(150, 200, 255, ${0.6 * b.alpha})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(b.x - b.radius * 0.3, b.y - b.radius * 0.3, b.radius * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * b.alpha})`;
    ctx.fill();
  }
}

function drawHUD() {
  ctx.fillStyle = 'rgba(10, 22, 40, 0.85)';
  ctx.strokeStyle = 'rgba(79, 195, 247, 0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(W - 220, H - 145, 210, 135, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4fc3f7';
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`腐蚀速率: ${state.corrosionRate.toFixed(3)} mm/年`, W - 210, H - 123);
  ctx.fillText(`析氢速率: ${(state.hydrogenRate * 100).toFixed(4)} mL/cm²·s`, W - 210, H - 107);
  ctx.fillText(`累积 H₂: ${state.totalHydrogen.toFixed(2)} mL`, W - 210, H - 91);
  ctx.fillText(`最大深度: ${state.maxCorrosionDepth.toFixed(3)} mm`, W - 210, H - 75);
  ctx.fillText(`钝化膜: ${state.passiveFilmThickness.toFixed(1)}nm | 稳:${(state.passiveFilmStability*100).toFixed(0)}%`, W - 210, H - 59);
  ctx.fillText(`电偶因子: ${state.galvanicFactor.toFixed(2)} | Fe:${(state.ironContent*100).toFixed(2)}%`, W - 210, H - 43);
  ctx.fillText(`修复率: ${state.repairRate.toFixed(2)} | 缺陷: ${state.filmDefectCount}`, W - 210, H - 27);
  ctx.fillText(`时间: ${state.time.toFixed(1)}h | 坑:${state.pits.length} | 泡:${state.bubbles.length}`, W - 210, H - 11);
}

function drawSurfaceLabel() {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NaCl 溶液', W / 2, 80);
  ctx.fillText('镁合金表面', W / 2, 220);
  ctx.fillText('腐蚀坑 →', W - 80, 400);
  ctx.fillText('↑ H₂ 气泡', W - 80, 100);

  if (state.passiveFilmThickness > 2) {
    ctx.fillStyle = 'rgba(200, 220, 255, 0.6)';
    ctx.fillText(`钝化膜 ${state.passiveFilmThickness.toFixed(0)}nm`, W / 2, 260);
  }
  if (state.ironContent > 0.015) {
    ctx.fillStyle = 'rgba(255, 180, 100, 0.6)';
    ctx.fillText(`Fe: ${(state.ironContent*100).toFixed(2)}% (微电偶)`, 80, 260);
  }
}

function render() {
  ctx.clearRect(0, 0, W, H);
  drawAlloySurface();
  drawWaterSurface();
  drawFilmDefects();
  drawImpurityPhases();
  drawPitOverlay();
  drawBubbles();
  drawHUD();
  drawSurfaceLabel();
}

function updateMetrics() {
  document.getElementById('m-corrosion').textContent = state.corrosionRate.toFixed(3);
  document.getElementById('m-hydrogen').textContent = (state.hydrogenRate * 100).toFixed(4);
  document.getElementById('m-total-h2').textContent = state.totalHydrogen.toFixed(2);
  document.getElementById('m-time').textContent = state.time.toFixed(1);
  document.getElementById('m-potential').textContent = state.potential.toFixed(3);
  document.getElementById('m-ph-change').textContent = state.phChange.toFixed(3);

  const filmEl = document.getElementById('m-film');
  if (filmEl) filmEl.textContent = state.passiveFilmThickness.toFixed(1);
  const depthEl = document.getElementById('m-max-depth');
  if (depthEl) depthEl.textContent = state.maxCorrosionDepth.toFixed(3);
  const galvEl = document.getElementById('m-galvanic');
  if (galvEl) galvEl.textContent = state.galvanicFactor.toFixed(2);

  document.getElementById('badge-cl').textContent = `Cl⁻ ${state.chloride.toFixed(2)} M`;
  document.getElementById('badge-ph').textContent = `pH ${state.ph.toFixed(1)}`;
  const feBadge = document.getElementById('badge-fe');
  if (feBadge) feBadge.textContent = `Fe ${(state.ironContent * 100).toFixed(2)}%`;
  document.getElementById('status-text').textContent =
    state.running ? (state.paused ? '已暂停' : '模拟中...') : '就绪';
}

let lastFrame = performance.now();
function loop(now) {
  const realDt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;

  if (state.running && !state.paused) {
    const dt = realDt * state.speed;
    state.time += dt / 3600;
    calcCorrosionParams();
    updatePits(dt);
    updateBubbles(dt);
    spawnNewPits();
    state.totalHydrogen += state.hydrogenRate * dt * 0.1;

    if (state.autoSnapshot && (now - state.lastSnapshotTime) > 5000) {
      saveSnapshot(false);
      state.lastSnapshotTime = now;
    }
  }

  render();
  updateMetrics();
  requestAnimationFrame(loop);
}

async function saveSnapshot(manual) {
  const depthDistribution = {};
  for (const pit of state.pits) {
    const bucket = Math.floor(pit.depth * 20) / 20;
    depthDistribution[bucket.toFixed(2)] = (depthDistribution[bucket.toFixed(2)] || 0) + 1;
  }

  const pitSummary = state.pits.reduce((acc, p) => {
    if (p.depth > acc.deepest) acc.deepest = p.depth;
    acc.totalDepth += p.depth;
    acc.count++;
    return acc;
  }, { deepest: 0, totalDepth: 0, count: 0 });

  const snap = {
    env_id: state.envId,
    chloride: state.chloride,
    ph: state.ph,
    iron_content: state.ironContent,
    temperature: state.temperature,
    corrosion_rate: state.corrosionRate,
    hydrogen_rate: state.hydrogenRate,
    total_hydrogen: state.totalHydrogen,
    elapsed_time: state.time,
    max_corrosion_depth: state.maxCorrosionDepth,
    avg_corrosion_depth: state.avgCorrosionDepth,
    total_corroded_volume: state.totalCorrodedVolume,
    passive_film_thickness: state.passiveFilmThickness,
    passive_film_stability: state.passiveFilmStability,
    galvanic_factor: state.galvanicFactor,
    pit_count: state.pits.length,
    bubble_count: state.bubbles.length,
    depth_distribution: depthDistribution,
    pit_summary: pitSummary,
    pits: state.pits.map(p => ({
      x: p.x, y: p.y, r: p.radius, d: p.depth,
      maxDepth: p.maxDepth, volume: p.volume,
      surfaceArea: p.surfaceArea, initiationTime: p.initiationTime,
      hasPassiveFilm: p.hasPassiveFilm, filmBreakdown: p.filmBreakdown,
      localGalvanicFactor: p.localGalvanicFactor,
      filmProtection: p.filmProtection
    })),
    bubbles: state.bubbles.slice(0, 50).map(b => ({
      x: b.x, y: b.y, r: b.radius, a: b.alpha
    })),
    note: manual ? '手动快照' : '自动快照'
  };
  try {
    await fetch('/api/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snap)
    });
  } catch (e) { console.warn('快照保存失败', e); }
}

async function saveEnv() {
  try {
    const res = await fetch('/api/env', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chloride: state.chloride,
        ph: state.ph,
        temperature: state.temperature,
        iron_content: state.ironContent,
        description: `Cl⁻=${state.chloride.toFixed(2)}M, pH=${state.ph.toFixed(1)}, Fe=${(state.ironContent*100).toFixed(2)}%`
      })
    });
    const data = await res.json();
    state.envId = data.id;
    alert(`环境已保存 (ID: ${data.id})`);
  } catch (e) { alert('保存失败'); }
}

async function loadEnv() {
  try {
    const res = await fetch('/api/env');
    const envs = await res.json();
    const listEl = document.getElementById('env-list');
    listEl.innerHTML = '';
    if (envs.length === 0) {
      listEl.innerHTML = '<div style="padding:10px;color:#607888;font-size:12px">暂无保存的环境</div>';
    } else {
      for (const env of envs) {
        const feVal = env.iron_content != null ? env.iron_content : 0.01;
        const div = document.createElement('div');
        div.className = 'env-item';
        div.innerHTML = `
          <div>
            <div style="color:#81d4fa">#${env.id} ${env.description || ''}</div>
            <div style="font-size:11px;color:#607888">${env.created_at}</div>
          </div>
          <div class="env-tags">
            <span class="env-tag">Cl⁻ ${env.chloride.toFixed(2)}M</span>
            <span class="env-tag">pH ${env.ph.toFixed(1)}</span>
            <span class="env-tag">Fe ${(feVal*100).toFixed(2)}%</span>
          </div>
        `;
        div.onclick = () => {
          state.chloride = env.chloride;
          state.ph = env.ph;
          state.temperature = env.temperature;
          state.ironContent = feVal;
          state.envId = env.id;
          document.getElementById('cl-slider').value = env.chloride;
          document.getElementById('ph-slider').value = env.ph;
          const feSlider = document.getElementById('fe-slider');
          if (feSlider) feSlider.value = feVal;
          document.getElementById('cl-val').textContent = env.chloride.toFixed(2);
          document.getElementById('ph-val').textContent = env.ph.toFixed(1);
          const feVal = document.getElementById('fe-val');
          if (feVal) feVal.textContent = (feVal * 100).toFixed(2);
          listEl.classList.add('hidden');
          initElectrochemicalSystem();
        };
        listEl.appendChild(div);
      }
    }
    listEl.classList.toggle('hidden');
  } catch (e) { alert('加载失败'); }
}

async function showSnapshots() {
  try {
    const res = await fetch('/api/snapshots?limit=50');
    const snaps = await res.json();
    const modal = document.getElementById('snapshot-modal');
    const list = document.getElementById('snapshot-list');
    list.innerHTML = '';
    if (snaps.length === 0) {
      list.innerHTML = '<div style="color:#607888;font-size:13px">暂无快照</div>';
    } else {
      for (const s of snaps) {
        const maxD = s.max_corrosion_depth != null ? s.max_corrosion_depth : 0;
        const avgD = s.avg_corrosion_depth != null ? s.avg_corrosion_depth : 0;
        const vol = s.total_corroded_volume != null ? s.total_corroded_volume : 0;
        const feVal = s.iron_content != null ? (s.iron_content * 100).toFixed(2) : '?';
        const div = document.createElement('div');
        div.className = 'snap-item';
        div.innerHTML = `
          <div class="snap-time">#${s.id} | ${s.timestamp} | ${s.note}</div>
          <div class="snap-data">
            <span>Cl⁻: ${s.chloride.toFixed(2)}M</span>
            <span>pH: ${s.ph.toFixed(1)}</span>
            <span>Fe: ${feVal}%</span>
            <span>腐蚀: ${s.corrosion_rate.toFixed(3)}</span>
            <span>析氢: ${s.hydrogen_rate.toFixed(4)}</span>
            <span>H₂: ${s.total_hydrogen.toFixed(2)}mL</span>
            <span>最大深: ${maxD.toFixed(3)}mm</span>
            <span>平均深: ${avgD.toFixed(3)}mm</span>
            <span>体积: ${vol.toFixed(1)}mm³</span>
            <span>时间: ${s.elapsed_time.toFixed(1)}h</span>
            <span>坑数: ${s.pit_count || 0}</span>
            <span>钝化: ${(s.passive_film_thickness || 0).toFixed(1)}nm</span>
          </div>
          <div class="snap-actions">
            <button class="btn-secondary" onclick="restoreSnapshot(${s.id})">恢复</button>
            <button class="btn-secondary" onclick="showDepthProfile(${s.id})">深度曲线</button>
            <button class="btn-danger" onclick="deleteSnapshot(${s.id})">删除</button>
          </div>
        `;
        list.appendChild(div);
      }
    }
    modal.classList.remove('hidden');
  } catch (e) { alert('加载失败'); }
}

window.showDepthProfile = async (id) => {
  try {
    const res = await fetch(`/api/snapshots?limit=200`);
    const snaps = await res.json();
    const s = snaps.find(x => x.id === id);
    if (!s) return;
    alert(
      `快照 #${s.id} 腐蚀深度统计:\n\n` +
      `最大深度: ${(s.max_corrosion_depth || 0).toFixed(3)} mm\n` +
      `平均深度: ${(s.avg_corrosion_depth || 0).toFixed(3)} mm\n` +
      `腐蚀体积: ${(s.total_corroded_volume || 0).toFixed(1)} mm³\n` +
      `坑数量: ${s.pit_count || 0}\n` +
      `钝化膜厚: ${(s.passive_film_thickness || 0).toFixed(1)} nm\n` +
      `膜稳定性: ${((s.passive_film_stability || 1) * 100).toFixed(0)}%\n` +
      `电偶因子: ${(s.galvanic_factor || 1).toFixed(2)}\n` +
      `Fe含量: ${((s.iron_content || 0.01) * 100).toFixed(2)}%\n` +
      `深度分布: ${JSON.stringify(s.depth_distribution || {}).slice(0, 80)}...`
    );
  } catch (e) { console.error(e); }
};

window.restoreSnapshot = async (id) => {
  try {
    const res = await fetch(`/api/snapshots?limit=200`);
    const snaps = await res.json();
    const s = snaps.find(x => x.id === id);
    if (!s) return;
    state.chloride = s.chloride;
    state.ph = s.ph;
    state.ironContent = s.iron_content || 0.01;
    state.corrosionRate = s.corrosion_rate;
    state.hydrogenRate = s.hydrogen_rate;
    state.totalHydrogen = s.total_hydrogen;
    state.time = s.elapsed_time;
    state.passiveFilmThickness = s.passive_film_thickness || 0;
    state.passiveFilmStability = s.passive_film_stability || 1;
    state.maxCorrosionDepth = s.max_corrosion_depth || 0;
    state.avgCorrosionDepth = s.avg_corrosion_depth || 0;
    state.totalCorrodedVolume = s.total_corroded_volume || 0;
    document.getElementById('cl-slider').value = s.chloride;
    document.getElementById('ph-slider').value = s.ph;
    const feSlider = document.getElementById('fe-slider');
    if (feSlider) feSlider.value = state.ironContent;
    document.getElementById('cl-val').textContent = s.chloride.toFixed(2);
    document.getElementById('ph-val').textContent = s.ph.toFixed(1);
    const feVal = document.getElementById('fe-val');
    if (feVal) feVal.textContent = (state.ironContent * 100).toFixed(2);
    document.getElementById('snapshot-modal').classList.add('hidden');
    initElectrochemicalSystem();
  } catch (e) { console.error(e); }
};

window.deleteSnapshot = async (id) => {
  try {
    await fetch(`/api/snapshots/${id}`, { method: 'DELETE' });
    showSnapshots();
  } catch (e) { console.error(e); }
};

function resetSim() {
  state.running = false;
  state.paused = false;
  state.time = 0;
  state.corrosionRate = 0;
  state.hydrogenRate = 0;
  state.totalHydrogen = 0;
  state.phChange = 0;
  state.pits = [];
  state.bubbles = [];
  state.envId = null;
  state.passiveFilmThickness = 0;
  state.passiveFilmStability = 1;
  state.galvanicFactor = 1;
  state.maxCorrosionDepth = 0;
  state.avgCorrosionDepth = 0;
  state.totalCorrodedVolume = 0;
  state.ionFlux = { mg2plus_out: 0, ohminus_in: 0, clminus_in: 0 };
  state.repairRate = 0;
  state.breakdownProbability = 0;
  state.filmDefectCount = 0;
  initAlloySurface();
  initElectrochemicalSystem();
}

document.getElementById('cl-slider').addEventListener('input', (e) => {
  state.chloride = parseFloat(e.target.value);
  document.getElementById('cl-val').textContent = state.chloride.toFixed(2);
});

document.getElementById('ph-slider').addEventListener('input', (e) => {
  state.ph = parseFloat(e.target.value);
  document.getElementById('ph-val').textContent = state.ph.toFixed(1);
});

const feSlider = document.getElementById('fe-slider');
if (feSlider) {
  feSlider.addEventListener('input', (e) => {
    state.ironContent = parseFloat(e.target.value);
    const feVal = document.getElementById('fe-val');
    if (feVal) feVal.textContent = (state.ironContent * 100).toFixed(2);
    if (state.electrochemSystem) {
      initElectrochemicalSystem();
    }
  });
}

document.getElementById('speed-slider').addEventListener('input', (e) => {
  state.speed = parseFloat(e.target.value);
  document.getElementById('speed-val').textContent = state.speed.toFixed(1);
});

document.getElementById('auto-snapshot').addEventListener('change', (e) => {
  state.autoSnapshot = e.target.checked;
});

document.getElementById('btn-start').addEventListener('click', () => {
  state.running = true;
  state.paused = false;
  lastFrame = performance.now();
});

document.getElementById('btn-pause').addEventListener('click', () => {
  state.paused = !state.paused;
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (confirm('确认重置模拟？')) resetSim();
});

document.getElementById('btn-save-env').addEventListener('click', saveEnv);
document.getElementById('btn-load-env').addEventListener('click', loadEnv);
document.getElementById('btn-snapshot').addEventListener('click', () => saveSnapshot(true));
document.getElementById('btn-show-snap').addEventListener('click', showSnapshots);
document.getElementById('modal-close').addEventListener('click', () => {
  document.getElementById('snapshot-modal').classList.add('hidden');
});

document.getElementById('snapshot-modal').addEventListener('click', (e) => {
  if (e.target.id === 'snapshot-modal') {
    e.target.classList.add('hidden');
  }
});

function resizeCanvas() {
  const container = document.querySelector('.canvas-area');
  const maxW = container.clientWidth - 30;
  const maxH = container.clientHeight - 30;
  const ratio = W / H;
  let cw = maxW, ch = maxW / ratio;
  if (ch > maxH) { ch = maxH; cw = maxH * ratio; }
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
initAlloySurface();
initElectrochemicalSystem();
requestAnimationFrame(loop);
