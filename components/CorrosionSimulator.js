'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  ElectrochemicalSystem,
  LocalPitState
} from '../lib/electrochemistry';

export default function CorrosionSimulator() {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const stateRef = useRef(null);

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [chloride, setChloride] = useState(0.5);
  const [ph, setPh] = useState(7.0);
  const [ironContent, setIronContent] = useState(0.01);
  const [corrosionRate, setCorrosionRate] = useState(0);
  const [hydrogenRate, setHydrogenRate] = useState(0);
  const [totalHydrogen, setTotalHydrogen] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [potential, setPotential] = useState(-1.56);
  const [filmThickness, setFilmThickness] = useState(0);
  const [filmStability, setFilmStability] = useState(1);
  const [galvanicFactor, setGalvanicFactor] = useState(1);
  const [maxDepth, setMaxDepth] = useState(0);
  const [impuritySummary, setImpuritySummary] = useState({ total: 0, active: 0 });
  const [snapshots, setSnapshots] = useState([]);
  const [envList, setEnvList] = useState([]);
  const [autoSnapshot, setAutoSnapshot] = useState(true);
  const [showEnvList, setShowEnvList] = useState(false);
  const [showSnapshots, setShowSnapshots] = useState(false);

  useEffect(() => {
    if (!stateRef.current) {
      stateRef.current = {
        time: 0,
        dt: 0.05,
        pits: [],
        bubbles: [],
        alloySurface: null,
        electrochemSystem: null,
        lastSnapshotTime: 0,
        phaseSeed: Date.now()
      };
      initAlloySurface(stateRef.current);
    }
    const sys = new ElectrochemicalSystem({
      temperature: 298.15,
      chloride,
      ph,
      ironContent
    });
    stateRef.current.electrochemSystem = sys;
    const summary = sys.getImpurityPhaseSummary();
    setImpuritySummary(summary);
    drawCanvas();
  }, []);

  useEffect(() => {
    if (stateRef.current && stateRef.current.electrochemSystem) {
      stateRef.current.electrochemSystem.update({
        temperature: 298.15,
        chloride,
        ph,
        ironContent
      });
      const summary = stateRef.current.electrochemSystem.getImpurityPhaseSummary();
      setImpuritySummary(summary);
    }
  }, [chloride, ph, ironContent]);

  const initAlloySurface = (s) => {
    const W = 900, H = 600;
    const surf = [];
    for (let y = 0; y < 60; y++) {
      const row = [];
      for (let x = 0; x < 90; x++) {
        const baseNoise = Math.sin(x * 0.3) * Math.cos(y * 0.2) * 0.5 +
                         Math.sin(x * 0.7 + y * 0.5) * 0.3 +
                         Math.random() * 0.4;
        row.push(baseNoise);
      }
      surf.push(row);
    }
    s.alloySurface = surf;
  };

  const calcCorrosionParams = useCallback(() => {
    const s = stateRef.current;
    if (!s.electrochemSystem) return;

    s.electrochemSystem.update({
      temperature: 298.15,
      chloride,
      ph,
      ironContent
    });

    const rate = s.electrochemSystem.calcOverallCorrosionRate();
    const E_corr = s.electrochemSystem.calcCorrosionPotential('Mg', 'H2', 1, 1);
    const i_corr = s.electrochemSystem.calcCorrosionCurrent(E_corr, 'Mg', 1);
    const h2 = s.electrochemSystem.calcHydrogenEvolutionRate(i_corr);

    const film = s.electrochemSystem.passiveFilm;
    const galv = s.electrochemSystem.calcGalvanicCoupling(1, 0.01);

    setCorrosionRate(Math.min(rate, 12));
    setHydrogenRate(h2);
    setPotential(E_corr);
    setFilmThickness(film?.nominalThickness || 0);
    setFilmStability(film?.stability || 1);
    setGalvanicFactor(galv.enhancement);
  }, [chloride, ph, ironContent]);

  const updatePits = useCallback((dt) => {
    const s = stateRef.current;
    if (!s.electrochemSystem) return;

    const effRate = corrosionRate / 12;
    const depthRate = effRate * 0.01 * dt * speed;
    const h2Gen = hydrogenRate * dt * speed;

    s.pits.forEach(pit => {
      const pitState = new LocalPitState(pit.x / 900, pit.y / 600);
      pitState.depth = pit.d;
      pitState.update(0.1, s.electrochemSystem);
      const growth = s.electrochemSystem.calcPitGrowthRate(pitState, 0.1);
      pit.r += growth.radialGrowth * 3;
      pit.d += growth.depthGrowth * 3;
      pit.volume = (2/3) * Math.PI * pit.r * pit.r * pit.d;
    });

    if (Math.random() < 0.02 * speed && s.pits.length < 50) {
      const x = Math.random() * 900;
      const y = Math.random() * 600;
      s.pits.push({
        x, y,
        r: 3 + Math.random() * 5,
        d: 0.1 + Math.random() * 0.2,
        volume: 0,
        initiationTime: s.time
      });
    }

    if (Math.random() < 0.05 * speed && s.bubbles.length < 200) {
      const nearPit = s.pits[Math.floor(Math.random() * s.pits.length)];
      if (nearPit) {
        s.bubbles.push({
          x: nearPit.x + (Math.random() - 0.5) * 10,
          y: nearPit.y,
          r: 2 + Math.random() * 3,
          vy: -0.5 - Math.random() * 1.5,
          life: 1
        });
      }
    }

    s.bubbles.forEach(b => {
      b.y += b.vy * speed;
      b.r += 0.02 * speed;
      b.life -= 0.01;
    });
    s.bubbles = s.bubbles.filter(b => b.life > 0 && b.y > 0);

    let maxD = 0, totalVol = 0;
    s.pits.forEach(p => {
      maxD = Math.max(maxD, p.d);
      totalVol += p.volume;
    });
    setMaxDepth(maxD);
    setTotalHydrogen(h => h + h2Gen * 1000);
  }, [corrosionRate, hydrogenRate, speed]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const s = stateRef.current;
    const W = canvas.width, H = canvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);

    if (s.alloySurface) {
      const cellW = W / 90, cellH = H / 60;
      for (let y = 0; y < 60; y++) {
        for (let x = 0; x < 90; x++) {
          const v = s.alloySurface[y][x];
          const gray = 140 + v * 60;
          ctx.fillStyle = `rgb(${gray}, ${gray - 10}, ${gray - 20})`;
          ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
        }
      }
    }

    if (filmThickness > 0) {
      ctx.fillStyle = `rgba(56, 189, 248, ${Math.min(0.3, filmThickness / 50)})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (s.electrochemSystem) {
      s.electrochemSystem.impurityPhases.forEach(phase => {
        ctx.beginPath();
        ctx.arc(phase.x * W, phase.y * H, phase.radius * 20, 0, Math.PI * 2);
        ctx.fillStyle = phase.active ? 'rgba(239, 68, 68, 0.6)' : 'rgba(100, 116, 139, 0.4)';
        ctx.fill();
      });

      if (s.electrochemSystem.passiveFilm) {
        s.electrochemSystem.passiveFilm.defects.forEach(defect => {
          ctx.beginPath();
          ctx.arc(defect.x * W, defect.y * H, 3 + defect.severity * 5, 0, Math.PI * 2);
          ctx.fillStyle = defect.repairing ? 'rgba(34, 197, 94, 0.6)' : 'rgba(239, 68, 68, 0.7)';
          ctx.fill();
        });
      }
    }

    s.pits.forEach(pit => {
      const gradient = ctx.createRadialGradient(pit.x, pit.y, 0, pit.x, pit.y, pit.r);
      gradient.addColorStop(0, '#1e293b');
      gradient.addColorStop(0.7, '#334155');
      gradient.addColorStop(1, 'rgba(51, 65, 85, 0)');
      ctx.beginPath();
      ctx.ellipse(pit.x, pit.y, pit.r, pit.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    });

    s.bubbles.forEach(b => {
      const alpha = Math.max(0, Math.min(1, b.life));
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(147, 197, 253, ${alpha * 0.4})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(191, 219, 254, ${alpha * 0.6})`;
      ctx.lineWidth = 0.5;
      ctx.stroke();
    });
  }, [filmThickness]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas, filmThickness, impuritySummary]);

  const animate = useCallback(() => {
    if (!running || paused) {
      animationRef.current = requestAnimationFrame(animate);
      return;
    }

    const s = stateRef.current;
    s.time += s.dt * speed;
    setElapsedTime(s.time);

    calcCorrosionParams();
    updatePits(s.dt);
    drawCanvas();

    if (autoSnapshot && s.time - s.lastSnapshotTime >= 5) {
      s.lastSnapshotTime = s.time;
      saveSnapshot();
    }

    animationRef.current = requestAnimationFrame(animate);
  }, [running, paused, speed, calcCorrosionParams, updatePits, drawCanvas, autoSnapshot]);

  useEffect(() => {
    animationRef.current = requestAnimationFrame(animate);
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [animate]);

  const startSimulation = () => {
    setRunning(true);
    setPaused(false);
    stateRef.current.pits = [];
    stateRef.current.bubbles = [];
    stateRef.current.time = 0;
    setTotalHydrogen(0);
    setElapsedTime(0);
  };

  const pauseSimulation = () => {
    setPaused(!paused);
  };

  const resetSimulation = () => {
    setRunning(false);
    setPaused(false);
    stateRef.current.pits = [];
    stateRef.current.bubbles = [];
    stateRef.current.time = 0;
    setTotalHydrogen(0);
    setElapsedTime(0);
    setCorrosionRate(0);
    setHydrogenRate(0);
    setMaxDepth(0);
  };

  const saveSnapshot = async () => {
    const s = stateRef.current;
    const snapshot = {
      chloride,
      ph,
      iron_content: ironContent,
      corrosion_rate: corrosionRate,
      hydrogen_rate: hydrogenRate,
      total_hydrogen: totalHydrogen,
      elapsed_time: elapsedTime,
      max_corrosion_depth: maxDepth,
      passive_film_thickness: filmThickness,
      passive_film_stability: filmStability,
      galvanic_factor: galvanicFactor,
      pit_count: s.pits.length,
      pits: s.pits.map(p => ({ x: p.x, y: p.y, d: p.d, r: p.r, volume: p.volume }))
    };

    try {
      const res = await fetch('/api/snapshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot)
      });
      if (res.ok) {
        const data = await res.json();
        setSnapshots(prev => [...prev, { ...snapshot, id: data.id, timestamp: new Date().toISOString() }]);
      }
    } catch (e) {
      console.warn('快照保存失败:', e);
    }
  };

  const loadSnapshots = async () => {
    try {
      const res = await fetch('/api/snapshots?limit=20');
      if (res.ok) {
        const data = await res.json();
        setSnapshots(data);
        setShowSnapshots(true);
      }
    } catch (e) {
      console.warn('加载快照失败:', e);
    }
  };

  const saveEnv = async () => {
    try {
      const res = await fetch('/api/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chloride,
          ph,
          iron_content: ironContent,
          temperature: 25,
          description: `Cl⁻${chloride.toFixed(2)}M pH${ph.toFixed(1)} Fe${(ironContent*100).toFixed(2)}%`
        })
      });
      if (res.ok) {
        loadEnvList();
      }
    } catch (e) {
      console.warn('保存环境失败:', e);
    }
  };

  const loadEnvList = async () => {
    try {
      const res = await fetch('/api/env');
      if (res.ok) {
        const data = await res.json();
        setEnvList(data);
        setShowEnvList(true);
      }
    } catch (e) {
      console.warn('加载环境失败:', e);
    }
  };

  const applyEnv = (env) => {
    setChloride(env.chloride);
    setPh(env.ph);
    setIronContent(env.iron_content || 0.01);
    setShowEnvList(false);
  };

  return (
    <div className="grid" style={{ gridTemplateColumns: '320px 1fr', gap: '1.5rem' }}>
      <div className="flex flex-col gap-4">
        <div className="card">
          <h3 className="card-title">环境参数</h3>
          <div className="slider-group">
            <label>Cl⁻ 浓度 <span className="val">{chloride.toFixed(2)}</span> M</label>
            <input
              type="range"
              className="slider"
              min="0.01"
              max="3"
              step="0.01"
              value={chloride}
              onChange={(e) => setChloride(parseFloat(e.target.value))}
            />
          </div>
          <div className="slider-group">
            <label>pH <span className="val">{ph.toFixed(1)}</span></label>
            <input
              type="range"
              className="slider"
              min="0"
              max="14"
              step="0.1"
              value={ph}
              onChange={(e) => setPh(parseFloat(e.target.value))}
            />
          </div>
          <div className="slider-group">
            <label>Fe 杂质 <span className="val">{(ironContent * 100).toFixed(2)}</span>%</label>
            <input
              type="range"
              className="slider"
              min="0.001"
              max="0.05"
              step="0.001"
              value={ironContent}
              onChange={(e) => setIronContent(parseFloat(e.target.value))}
            />
          </div>
          <div className="text-xs text-slate-500 italic mb-4">
            低Fe(高纯度)→腐蚀慢；高Fe→微电偶加速腐蚀
          </div>
          <div className="flex gap-2 mb-4">
            <button className="btn btn-primary flex-1" onClick={saveEnv}>
              💾 保存
            </button>
            <button className="btn btn-secondary flex-1" onClick={loadEnvList}>
              📂 加载
            </button>
          </div>
          {showEnvList && envList.length > 0 && (
            <div className="max-h-40 overflow-y-auto border rounded-lg p-2 mb-4">
              {envList.map(env => (
                <div
                  key={env.id}
                  className="p-2 hover:bg-slate-100 cursor-pointer rounded text-sm"
                  onClick={() => applyEnv(env)}
                >
                  {env.description}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">模拟控制</h3>
          <div className="flex gap-2 mb-4">
            <button
              className={`btn ${running ? 'btn-secondary' : 'btn-primary'} flex-1`}
              onClick={startSimulation}
            >
              {running ? '⟳ 重启' : '▶ 开始'}
            </button>
            <button className="btn btn-secondary flex-1" onClick={pauseSimulation}>
              {paused ? '▶ 继续' : '⏸ 暂停'}
            </button>
            <button className="btn btn-danger flex-1" onClick={resetSimulation}>
              ⟲
            </button>
          </div>
          <div className="slider-group">
            <label>速度 x<span className="val">{speed.toFixed(1)}</span></label>
            <input
              type="range"
              className="slider"
              min="0.2"
              max="10"
              step="0.2"
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
            />
          </div>
          <label className="flex items-center gap-2 text-sm mb-4">
            <input
              type="checkbox"
              checked={autoSnapshot}
              onChange={(e) => setAutoSnapshot(e.target.checked)}
            />
            <span>自动保存快照 (每5秒)</span>
          </label>
          <div className="flex gap-2">
            <button className="btn btn-secondary flex-1" onClick={saveSnapshot}>
              📸 快照
            </button>
            <button className="btn btn-secondary flex-1" onClick={loadSnapshots}>
              📋 历史
            </button>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">实时数据</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="metric">
              <div className="metric-label">腐蚀速率</div>
              <div className="metric-value">{corrosionRate.toFixed(2)}</div>
              <div className="metric-unit">mm/年</div>
            </div>
            <div className="metric">
              <div className="metric-label">析氢速率</div>
              <div className="metric-value">{hydrogenRate.toExponential(1)}</div>
              <div className="metric-unit">mL/cm²·s</div>
            </div>
            <div className="metric">
              <div className="metric-label">累积H₂</div>
              <div className="metric-value">{totalHydrogen.toFixed(1)}</div>
              <div className="metric-unit">mL</div>
            </div>
            <div className="metric">
              <div className="metric-label">模拟时间</div>
              <div className="metric-value">{elapsedTime.toFixed(1)}</div>
              <div className="metric-unit">h</div>
            </div>
            <div className="metric">
              <div className="metric-label">腐蚀电位</div>
              <div className="metric-value">{potential.toFixed(2)}</div>
              <div className="metric-unit">V</div>
            </div>
            <div className="metric">
              <div className="metric-label">钝化膜厚</div>
              <div className="metric-value">{filmThickness.toFixed(1)}</div>
              <div className="metric-unit">nm</div>
            </div>
            <div className="metric">
              <div className="metric-label">最大深度</div>
              <div className="metric-value">{maxDepth.toFixed(3)}</div>
              <div className="metric-unit">mm</div>
            </div>
            <div className="metric">
              <div className="metric-label">电偶因子</div>
              <div className="metric-value">{galvanicFactor.toFixed(2)}</div>
              <div className="metric-unit">×</div>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t">
            <div className="text-sm text-slate-600 mb-2">杂质相分布</div>
            <div className="flex gap-4 text-sm">
              <span className="badge badge-info">总数: {impuritySummary.total}</span>
              <span className="badge badge-danger">活性: {impuritySummary.active}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="canvas-container">
        <div className="env-row">
          <span className="env-badge">🌡️ 25°C</span>
          <span className="env-badge">🧪 Cl⁻ {chloride.toFixed(2)} M</span>
          <span className="env-badge">⚗️ pH {ph.toFixed(1)}</span>
          <span className="env-badge">⚙️ Fe {(ironContent*100).toFixed(2)}%</span>
          <span className="env-badge">🔵 坑洞: {stateRef.current?.pits.length || 0}</span>
          <span className="env-badge">💨 气泡: {stateRef.current?.bubbles.length || 0}</span>
        </div>
        <div className="canvas-wrapper">
          <canvas ref={canvasRef} width={900} height={600} className="w-full" />
          <div className="status-overlay">
            {running ? (paused ? '⏸ 已暂停' : '▶ 运行中') : '⏹ 就绪'}
          </div>
        </div>

        {showSnapshots && snapshots.length > 0 && (
          <div className="mt-4 p-4 bg-slate-50 rounded-lg">
            <div className="flex justify-between items-center mb-2">
              <h4 className="font-semibold">📋 快照历史 ({snapshots.length})</h4>
              <button
                className="text-slate-500 hover:text-slate-700"
                onClick={() => setShowSnapshots(false)}
              >
                ✕
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1">
              {snapshots.slice(0, 10).map(snap => (
                <div key={snap.id || snap.timestamp} className="p-2 bg-white rounded text-xs">
                  <span className="text-slate-500">
                    {new Date(snap.timestamp).toLocaleString()}
                  </span>
                  <div className="flex gap-4 mt-1">
                    <span>速率: {snap.corrosion_rate?.toFixed(2)} mm/年</span>
                    <span>深度: {snap.max_corrosion_depth?.toFixed(3)} mm</span>
                    <span>坑洞: {snap.pit_count || 0}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
