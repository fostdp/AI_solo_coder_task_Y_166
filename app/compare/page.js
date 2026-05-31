'use client';

import { useState, useEffect } from 'react';

export default function ComparePage() {
  const [materials, setMaterials] = useState([]);
  const [selected, setSelected] = useState(['az31', 'we43', 'm1a']);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/materials')
      .then(res => res.json())
      .then(data => setMaterials(data));
  }, []);

  useEffect(() => {
    if (selected.length >= 2) {
      setLoading(true);
      fetch('/api/materials/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selected })
      })
        .then(res => res.json())
        .then(data => {
          setComparison(data);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [selected]);

  const toggleSelect = (id) => {
    setSelected(prev => {
      if (prev.includes(id)) {
        return prev.filter(i => i !== id);
      } else if (prev.length < 5) {
        return [...prev, id];
      }
      return prev;
    });
  };

  const getRatingColor = (rating) => {
    if (rating >= 4) return 'bg-green-500';
    if (rating >= 3) return 'bg-blue-500';
    if (rating >= 2) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">镁合金耐蚀性比对</h1>
        <p className="page-subtitle">
          多维度对比不同镁合金的耐蚀性、力学性能和电化学参数
        </p>
      </div>

      <div className="card mb-6">
        <h3 className="card-title">选择要比对的材料（最多5个）</h3>
        <div className="flex flex-wrap gap-2">
          {materials.map(mat => (
            <button
              key={mat.id}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                selected.includes(mat.id)
                  ? 'bg-blue-500 text-white shadow-md'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              onClick={() => toggleSelect(mat.id)}
            >
              {mat.name}
              {selected.includes(mat.id) && <span className="ml-1">✓</span>}
            </button>
          ))}
        </div>
        {selected.length > 0 && (
          <div className="mt-4 text-sm text-slate-500">
            已选择 {selected.length} 种材料
            {selected.length < 2 && '（至少选择2种进行比对）'}
          </div>
        )}
      </div>

      {loading && (
        <div className="card text-center py-8">
          <div className="text-slate-500">正在分析比对...</div>
        </div>
      )}

      {comparison && !loading && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="card text-center">
              <div className="text-sm text-slate-500 mb-1">🏆 最佳耐蚀性</div>
              <div className="text-2xl font-bold text-green-600">{comparison.summary.bestCorrosion}</div>
            </div>
            <div className="card text-center">
              <div className="text-sm text-slate-500 mb-1">💪 最高强度</div>
              <div className="text-2xl font-bold text-blue-600">{comparison.summary.bestStrength}</div>
            </div>
            <div className="card text-center">
              <div className="text-sm text-slate-500 mb-1">🪶 最轻密度</div>
              <div className="text-2xl font-bold text-purple-600">{comparison.summary.mostLightweight}</div>
            </div>
          </div>

          <div className="card overflow-x-auto mb-6">
            <h3 className="card-title">性能对比表</h3>
            <table className="comparison-table">
              <thead>
                <tr>
                  <th>性能指标</th>
                  {comparison.materials.map(m => (
                    <th key={m.id}>{m.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>合金分类</td>
                  {comparison.materials.map(m => (
                    <td key={m.id}>{m.category}</td>
                  ))}
                </tr>
                <tr>
                  <td>密度 (g/cm³)</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.density}</td>
                  ))}
                </tr>
                <tr>
                  <td>屈服强度 (MPa)</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.yieldStrength}</td>
                  ))}
                </tr>
                <tr>
                  <td>抗拉强度 (MPa)</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.tensileStrength}</td>
                  ))}
                </tr>
                <tr>
                  <td>伸长率 (%)</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.elongation}</td>
                  ))}
                </tr>
                <tr>
                  <td>盐雾耐蚀性</td>
                  {comparison.materials.map(m => (
                    <td key={m.id}>
                      <div className="flex items-center gap-2">
                        <div className="flex gap-1">
                          {[1,2,3,4,5].map(n => (
                            <div key={n} className={`w-3 h-3 rounded ${n <= m.saltSprayRating ? getRatingColor(m.saltSprayRating) : 'bg-slate-200'}`} />
                          ))}
                        </div>
                        <span className="text-sm">{m.saltSpray}</span>
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>钝化 pH</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.passivationPH}</td>
                  ))}
                </tr>
                <tr>
                  <td>腐蚀电位 (V)</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.ecorr}</td>
                  ))}
                </tr>
                <tr>
                  <td>电荷转移电阻 (Ω)</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="font-mono">{m.rct}</td>
                  ))}
                </tr>
                <tr>
                  <td>典型应用</td>
                  {comparison.materials.map(m => (
                    <td key={m.id} className="text-sm">{m.applications.join(', ')}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="card">
              <h4 className="font-semibold mb-3">🏆 耐蚀性排名</h4>
              <div className="space-y-2">
                {comparison.rankings.corrosion.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-3">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      i === 0 ? 'bg-yellow-400 text-yellow-900' : i === 1 ? 'bg-slate-300 text-slate-700' : i === 2 ? 'bg-orange-400 text-orange-900' : 'bg-slate-100 text-slate-600'
                    }`}>{i + 1}</span>
                    <span className="font-medium">{m.name}</span>
                    <span className="ml-auto text-sm text-slate-500">{m.rating}分</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h4 className="font-semibold mb-3">💪 强度排名</h4>
              <div className="space-y-2">
                {comparison.rankings.strength.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-3">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      i === 0 ? 'bg-yellow-400 text-yellow-900' : i === 1 ? 'bg-slate-300 text-slate-700' : i === 2 ? 'bg-orange-400 text-orange-900' : 'bg-slate-100 text-slate-600'
                    }`}>{i + 1}</span>
                    <span className="font-medium">{m.name}</span>
                    <span className="ml-auto text-sm text-slate-500">{m.tensileStrength} MPa</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h4 className="font-semibold mb-3">🪶 轻量化排名</h4>
              <div className="space-y-2">
                {comparison.rankings.lightweight.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-3">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      i === 0 ? 'bg-yellow-400 text-yellow-900' : i === 1 ? 'bg-slate-300 text-slate-700' : i === 2 ? 'bg-orange-400 text-orange-900' : 'bg-slate-100 text-slate-600'
                    }`}>{i + 1}</span>
                    <span className="font-medium">{m.name}</span>
                    <span className="ml-auto text-sm text-slate-500">{m.density} g/cm³</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
