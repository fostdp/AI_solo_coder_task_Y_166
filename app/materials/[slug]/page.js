import { getMaterials, getMaterialById } from '../../../lib/materials';
import EISAnalyzer from '../../../components/EISAnalyzer';

export async function generateStaticParams() {
  const materials = getMaterials();
  return materials.map(m => ({ slug: m.id }));
}

export const revalidate = 3600;

export default function MaterialDetailPage({ params }) {
  const material = getMaterialById(params.slug);

  if (!material) {
    return (
      <div className="card">
        <h2 className="text-xl font-bold mb-4">未找到材料</h2>
        <p className="text-slate-500">该材料 ID 不存在。</p>
        <a href="/materials" className="btn btn-primary mt-4">返回材料列表</a>
      </div>
    );
  }

  const compositionEntries = Object.entries(material.composition);
  const corrosionRatings = {
    '优秀': 5, '好': 4, '较好': 3, '中等': 3,
    '较差': 2, '差': 1, '轻微': 4, '较严重': 2, '严重': 1
  };

  return (
    <div>
      <div className="page-header">
        <a href="/materials" className="text-sm text-blue-600 hover:underline">← 返回材料列表</a>
        <h1 className="page-title mt-2">{material.name}</h1>
        <p className="page-subtitle">{material.description}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="card-title">基本信息</h3>
          <div className="space-y-3">
            <div>
              <span className="text-sm text-slate-500">合金分类</span>
              <div className="text-lg font-semibold">{material.category}</div>
            </div>
            <div>
              <span className="text-sm text-slate-500">熔点</span>
              <div className="text-lg font-semibold">{material.meltingPoint} °C</div>
            </div>
            <div>
              <span className="text-sm text-slate-500">密度</span>
              <div className="text-lg font-semibold">{material.density} g/cm³</div>
            </div>
          </div>

          <h3 className="card-title mt-6">化学成分</h3>
          <div className="grid grid-cols-2 gap-2">
            {compositionEntries.map(([elem, val]) => (
              <div key={elem} className="flex justify-between py-1 border-b">
                <span className="font-medium">{elem}</span>
                <span>{typeof val === 'number' ? `${val}%` : val}</span>
              </div>
            ))}
          </div>

          <h3 className="card-title mt-6">力学性能</h3>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{material.yieldStrength}</div>
              <div className="text-xs text-slate-500">屈服强度 MPa</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{material.tensileStrength}</div>
              <div className="text-xs text-slate-500">抗拉强度 MPa</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{material.elongation}</div>
              <div className="text-xs text-slate-500">伸长率 %</div>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">耐蚀性评估</h3>
          <div className="space-y-3">
            {[
              { label: '盐雾腐蚀', value: material.corrosionResistance.saltSpray },
              { label: '酸性环境', value: material.corrosionResistance.acidResistance },
              { label: '碱性环境', value: material.corrosionResistance.alkalineResistance },
              { label: '点蚀倾向', value: material.corrosionResistance.pittingCorrosion }
            ].map((item, i) => {
              const rating = corrosionRatings[item.value] || 0;
              return (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-20 text-sm">{item.label}</span>
                  <div className="flex-1 flex gap-1">
                    {[1, 2, 3, 4, 5].map(n => (
                      <div
                        key={n}
                        className={`w-6 h-3 rounded ${n <= rating ? 'bg-blue-500' : 'bg-slate-200'}`}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-medium w-16">{item.value}</span>
                </div>
              );
            })}
          </div>

          <h3 className="card-title mt-6">电化学参数</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="metric">
              <div className="metric-label">腐蚀电位</div>
              <div className="metric-value">{material.corrosionResistance.ecorrVsSCE}</div>
              <div className="metric-unit">V (vs SCE)</div>
            </div>
            <div className="metric">
              <div className="metric-label">钝化 pH</div>
              <div className="metric-value">{material.corrosionResistance.passivationPH}</div>
              <div className="metric-unit">pH</div>
            </div>
          </div>

          <h3 className="card-title mt-6">应用领域</h3>
          <div className="flex flex-wrap gap-2">
            {material.applications.map(app => (
              <span key={app} className="badge badge-info">{app}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6">
        <h2 className="text-xl font-bold mb-4">电化学阻抗谱 (EIS) 分析</h2>
        <p className="text-slate-500 mb-4">
          基于 {material.name} 合金的典型 EIS 参数进行交互式分析。调整等效电路参数观察 Nyquist 图和 Bode 图的变化。
        </p>
        <EISAnalyzer materialId={material.id} />
      </div>
    </div>
  );
}
