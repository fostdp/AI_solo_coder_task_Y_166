'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

function calcImpedance(freq, rs, rct, cdl, rf, cf, warburg) {
  const omega = 2 * Math.PI * freq;
  const j = Math.sqrt(-1);

  const Zc_dl = 1 / (j * omega * cdl * 1e-6);
  const Z_rct = rct;
  const Z_parallel1 = (Z_rct * Zc_dl) / (Z_rct + Zc_dl);

  const Zc_f = 1 / (j * omega * cf * 1e-6);
  const Z_rf = rf;
  const Z_parallel2 = (Z_rf * Zc_f) / (Z_rf + Zc_f);

  const Zw = warburg / Math.sqrt(omega) * (1 - j);

  return rs + Z_parallel1 + Z_parallel2 + Zw;
}

export default function EISAnalyzer({ materialId = 'az31' }) {
  const canvasRef = useRef(null);
  const bodeRef = useRef(null);
  const [rs, setRs] = useState(15);
  const [rct, setRct] = useState(850);
  const [cdl, setCdl] = useState(25);
  const [rf, setRf] = useState(1200);
  const [cf, setCf] = useState(8);
  const [warburg, setWarburg] = useState(35);
  const [freqRange, setFreqRange] = useState([0.1, 100000]);
  const [cursor, setCursor] = useState(null);
  const [data, setData] = useState([]);

  useEffect(() => {
    const freqs = [];
    for (let f = Math.log10(freqRange[0]); f <= Math.log10(freqRange[1]); f += 0.05) {
      freqs.push(Math.pow(10, f));
    }

    const result = freqs.map(f => {
      const Z = calcImpedance(f, rs, rct, cdl, rf, cf, warburg);
      return {
        freq: f,
        real: Z.re,
        imag: Math.abs(Z.im),
        phase: Math.atan2(Z.im, Z.re) * 180 / Math.PI
      };
    });
    setData(result);
  }, [rs, rct, cdl, rf, cf, warburg, freqRange]);

  const drawNyquist = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length === 0) return;

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const padding = { top: 40, right: 40, bottom: 60, left: 80 };
    const plotW = W - padding.left - padding.right;
    const plotH = H - padding.top - padding.bottom;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    const maxReal = Math.max(...data.map(d => d.real)) * 1.1;
    const maxImag = Math.max(...data.map(d => d.imag)) * 1.3;

    const scaleX = (v) => padding.left + (v / maxReal) * plotW;
    const scaleY = (v) => padding.top + plotH - (v / maxImag) * plotH;

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const x = padding.left + (i / 5) * plotW;
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + plotH);
      ctx.stroke();

      const y = padding.top + (i / 5) * plotH;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + plotW, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top + plotH);
    ctx.lineTo(padding.left + plotW, padding.top + plotH);
    ctx.lineTo(padding.left + plotW, padding.top);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i <= 5; i++) {
      const val = (maxReal * i / 5).toFixed(0);
      ctx.fillText(val, padding.left + (i / 5) * plotW, padding.top + plotH + 20);
    }

    ctx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
      const val = (maxImag * i / 5).toFixed(0);
      ctx.fillText(val, padding.left - 10, padding.top + plotH - (i / 5) * plotH + 4);
    }

    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("Z' (Ω) - 实部", padding.left + plotW / 2, H - 15);

    ctx.save();
    ctx.translate(25, padding.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("-Z'' (Ω) - 虚部", 0, 0);
    ctx.restore();

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = scaleX(d.real);
      const y = scaleY(d.imag);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = '#2563eb';
    data.forEach((d, i) => {
      if (i % 5 === 0) {
        const x = scaleX(d.real);
        const y = scaleY(d.imag);
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    if (cursor) {
      const cx = scaleX(cursor.real);
      const cy = scaleY(cursor.imag);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(cx, padding.top);
      ctx.lineTo(cx, padding.top + plotH);
      ctx.moveTo(padding.left, cy);
      ctx.lineTo(padding.left + plotW, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`f=${cursor.freq.toExponential(1)} Hz`, cx + 10, cy - 10);
      ctx.fillText(`Z=${cursor.real.toFixed(0)}-${cursor.imag.toFixed(0)}j Ω`, cx + 10, cy + 5);
    }
  }, [data, cursor]);

  const drawBode = useCallback(() => {
    const canvas = bodeRef.current;
    if (!canvas || data.length === 0) return;

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const padding = { top: 40, right: 80, bottom: 60, left: 80 };
    const plotW = W - padding.left - padding.right;
    const plotH = H - padding.top - padding.bottom;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    const logFmin = Math.log10(freqRange[0]);
    const logFmax = Math.log10(freqRange[1]);
    const scaleX = (f) => {
      const logF = Math.log10(f);
      return padding.left + ((logF - logFmin) / (logFmax - logFmin)) * plotW;
    };

    const absData = data.map(d => ({
      ...d,
      abs: Math.sqrt(d.real * d.real + d.imag * d.imag)
    }));
    const maxAbs = Math.max(...absData.map(d => d.abs));
    const minAbs = Math.min(...absData.map(d => d.abs));
    const scaleY1 = (v) => {
      const logV = Math.log10(v);
      const logMin = Math.log10(minAbs);
      const logMax = Math.log10(maxAbs);
      return padding.top + plotH - ((logV - logMin) / (logMax - logMin)) * plotH;
    };

    const maxPhase = 90;
    const minPhase = 0;
    const scaleY2 = (v) => padding.top + plotH - ((v - minPhase) / (maxPhase - minPhase)) * plotH;

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const x = padding.left + (i / 5) * plotW;
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + plotH);
      ctx.stroke();
    }

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top + plotH);
    ctx.lineTo(padding.left + plotW, padding.top + plotH);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    const freqTicks = [0.1, 1, 10, 100, 1000, 10000, 100000];
    freqTicks.forEach(f => {
      if (f >= freqRange[0] && f <= freqRange[1]) {
        const x = scaleX(f);
        ctx.fillText(f >= 1000 ? `${f/1000}k` : f.toFixed(f < 1 ? 1 : 0), x, padding.top + plotH + 20);
      }
    });

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    absData.forEach((d, i) => {
      const x = scaleX(d.freq);
      const y = scaleY1(d.abs);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = scaleX(d.freq);
      const y = scaleY2(Math.abs(d.phase));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#475569';
    ctx.fillText('频率 (Hz)', padding.left + plotW / 2, H - 15);

    ctx.save();
    ctx.translate(25, padding.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#2563eb';
    ctx.fillText('|Z| (Ω)', 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(W - 20, padding.top + plotH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#16a34a';
    ctx.fillText('相位角 (°)', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#475569';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('— |Z|', padding.left, padding.top - 25);
    ctx.fillStyle = '#16a34a';
    ctx.fillText('— 相位', padding.left + 80, padding.top - 25);
  }, [data, freqRange]);

  useEffect(() => {
    drawNyquist();
    drawBode();
  }, [drawNyquist, drawBode]);

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const padding = { left: 80, right: 40, top: 40, bottom: 60 };
    const plotW = canvas.width - padding.left - padding.right;
    const maxReal = Math.max(...data.map(d => d.real)) * 1.1;

    const realVal = ((clickX - padding.left) / plotW) * maxReal;
    if (realVal < 0 || realVal > maxReal) return;

    let closest = null;
    let minDist = Infinity;
    data.forEach(d => {
      const dist = Math.abs(d.real - realVal);
      if (dist < minDist) {
        minDist = dist;
        closest = d;
      }
    });

    if (closest) setCursor(closest);
  };

  const resetParams = () => {
    setRs(15);
    setRct(850);
    setCdl(25);
    setRf(1200);
    setCf(8);
    setWarburg(35);
    setCursor(null);
  };

  return (
    <div className="eis-container">
      <div className="eis-canvas">
        <h3 className="card-title">Nyquist 图 (复数阻抗)</h3>
        <canvas
          ref={canvasRef}
          width={600}
          height={400}
          onClick={handleCanvasClick}
          style={{ cursor: 'crosshair', width: '100%' }}
        />

        <h3 className="card-title mt-8">Bode 图 (幅频/相频)</h3>
        <canvas
          ref={bodeRef}
          width={600}
          height={300}
          style={{ width: '100%' }}
        />

        <div className="eis-legend">
          <div className="eis-legend-item">
            <div className="eis-legend-color" style={{ background: '#2563eb' }}></div>
            <span>Nyquist |Z|</span>
          </div>
          <div className="eis-legend-item">
            <div className="eis-legend-color" style={{ background: '#16a34a' }}></div>
            <span>相位角</span>
          </div>
          <div className="eis-legend-item">
            <div className="eis-legend-color" style={{ background: '#dc2626' }}></div>
            <span>选中点</span>
          </div>
        </div>
      </div>

      <div className="eis-controls">
        <h3 className="card-title">等效电路参数</h3>

        <div className="eis-equivalent-circuit">
          <div className="text-sm text-slate-600 mb-2">
            Rs - (Rct//Cdl) - (Rf//Cf) - W
          </div>
        </div>

        <div className="eis-params">
          <div className="eis-param">
            <label className="label">溶液电阻 Rs: <strong>{rs.toFixed(1)} Ω</strong></label>
            <input
              type="range"
              className="slider"
              min="5"
              max="50"
              step="0.5"
              value={rs}
              onChange={(e) => setRs(parseFloat(e.target.value))}
            />
          </div>
          <div className="eis-param">
            <label className="label">电荷转移电阻 Rct: <strong>{rct.toFixed(0)} Ω</strong></label>
            <input
              type="range"
              className="slider"
              min="100"
              max="2000"
              step="10"
              value={rct}
              onChange={(e) => setRct(parseFloat(e.target.value))}
            />
          </div>
          <div className="eis-param">
            <label className="label">双电层电容 Cdl: <strong>{cdl.toFixed(1)} μF</strong></label>
            <input
              type="range"
              className="slider"
              min="5"
              max="100"
              step="1"
              value={cdl}
              onChange={(e) => setCdl(parseFloat(e.target.value))}
            />
          </div>
          <div className="eis-param">
            <label className="label">膜电阻 Rf: <strong>{rf.toFixed(0)} Ω</strong></label>
            <input
              type="range"
              className="slider"
              min="200"
              max="3000"
              step="10"
              value={rf}
              onChange={(e) => setRf(parseFloat(e.target.value))}
            />
          </div>
          <div className="eis-param">
            <label className="label">膜电容 Cf: <strong>{cf.toFixed(1)} μF</strong></label>
            <input
              type="range"
              className="slider"
              min="1"
              max="30"
              step="0.5"
              value={cf}
              onChange={(e) => setCf(parseFloat(e.target.value))}
            />
          </div>
          <div className="eis-param">
            <label className="label">Warburg 元素 W: <strong>{warburg.toFixed(0)} Ω·s^0.5</strong></label>
            <input
              type="range"
              className="slider"
              min="5"
              max="100"
              step="1"
              value={warburg}
              onChange={(e) => setWarburg(parseFloat(e.target.value))}
            />
          </div>
          <div className="eis-param">
            <label className="label">频率范围 (Hz): <strong>{freqRange[0].toExponential(1)} - {freqRange[1].toExponential(0)}</strong></label>
            <div className="flex gap-2">
              <input
                type="number"
                className="input"
                min="0.01"
                max="1000000"
                step="0.1"
                value={freqRange[0]}
                onChange={(e) => setFreqRange([Math.max(0.01, parseFloat(e.target.value)), freqRange[1]])}
              />
              <input
                type="number"
                className="input"
                min="0.1"
                max="1000000"
                step="10"
                value={freqRange[1]}
                onChange={(e) => setFreqRange([freqRange[0], Math.max(0.1, parseFloat(e.target.value))])}
              />
            </div>
          </div>
        </div>

        <button className="btn btn-secondary w-full mt-4" onClick={resetParams}>
          ↺ 重置参数
        </button>

        {cursor && (
          <div className="card mt-4 bg-slate-50">
            <h4 className="text-sm font-semibold mb-2">选中点数据</h4>
            <div className="text-xs space-y-1">
              <div>频率: <strong>{cursor.freq.toExponential(2)} Hz</strong></div>
              <div>实部 Z': <strong>{cursor.real.toFixed(1)} Ω</strong></div>
              <div>虚部 -Z'': <strong>{cursor.imag.toFixed(1)} Ω</strong></div>
              <div>模 |Z|: <strong>{Math.sqrt(cursor.real**2 + cursor.imag**2).toFixed(1)} Ω</strong></div>
              <div>相位角: <strong>{cursor.phase.toFixed(1)}°</strong></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
