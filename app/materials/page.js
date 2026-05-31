import { getMaterials, getCategories } from '../../lib/materials';

export const revalidate = 3600;

export default function MaterialsPage() {
  const materials = getMaterials();
  const categories = getCategories();

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">镁合金材料数据库</h1>
        <p className="page-subtitle">
          常用镁合金材料的成分、力学性能与耐蚀性数据 - 静态生成 (SSG)
        </p>
      </div>

      <div className="card mb-6">
        <h3 className="card-title">材料分类</h3>
        <div className="flex flex-wrap gap-2">
          {categories.map(cat => (
            <span key={cat} className="badge badge-info">{cat}</span>
          ))}
        </div>
      </div>

      <div className="material-grid">
        {materials.map(mat => (
          <a key={mat.id} href={`/materials/${mat.id}`} className="material-card">
            <h3 className="material-name">{mat.name}</h3>
            <span className="material-category">{mat.category}</span>

            <div className="material-properties">
              <div className="material-prop">
                密度
                <strong>{mat.density} g/cm³</strong>
              </div>
              <div className="material-prop">
                屈服强度
                <strong>{mat.yieldStrength} MPa</strong>
              </div>
              <div className="material-prop">
                抗拉强度
                <strong>{mat.tensileStrength} MPa</strong>
              </div>
              <div className="material-prop">
                伸长率
                <strong>{mat.elongation}%</strong>
              </div>
            </div>

            <div className="space-y-1 text-xs text-slate-600">
              <div>盐雾耐蚀性: <strong className="text-slate-700">{mat.corrosionResistance.saltSpray}</strong></div>
              <div>钝化pH: <strong className="text-slate-700">{mat.corrosionResistance.passivationPH}</strong></div>
              <div>腐蚀电位: <strong className="text-slate-700">{mat.corrosionResistance.ecorrVsSCE} V</strong></div>
            </div>

            <div className="mt-3 pt-3 border-t text-xs text-slate-500">
              {mat.applications.slice(0, 2).join(' · ')}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
