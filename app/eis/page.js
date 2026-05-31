import EISAnalyzer from '../../components/EISAnalyzer';
import { getMaterials } from '../../lib/materials';

export const revalidate = 3600;

export default function EISPage() {
  const materials = getMaterials();

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">电化学阻抗谱 (EIS) 交互式分析</h1>
        <p className="page-subtitle">
          基于等效电路模型的 EIS 谱图模拟与参数分析 - 服务端渲染 (SSR)
        </p>
      </div>

      <div className="card mb-6">
        <h3 className="card-title">等效电路说明</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <div className="eis-equivalent-circuit mb-4">
              <div className="text-lg font-mono font-semibold text-center">
                R<sub>s</sub> - (R<sub>ct</sub>//C<sub>dl</sub>) - (R<sub>f</sub>//C<sub>f</sub>) - W
              </div>
            </div>
            <div className="space-y-2 text-sm">
              <div><strong>R<sub>s</sub></strong>: 溶液电阻 - 电解液的欧姆电阻</div>
              <div><strong>R<sub>ct</sub></strong>: 电荷转移电阻 - 腐蚀反应的电化学阻抗</div>
              <div><strong>C<sub>dl</sub></strong>: 双电层电容 - 金属/溶液界面电容</div>
              <div><strong>R<sub>f</sub></strong>: 钝化膜电阻 - 表面膜的阻抗</div>
              <div><strong>C<sub>f</sub></strong>: 钝化膜电容 - 表面膜的电容</div>
              <div><strong>W</strong>: Warburg 阻抗 - 扩散控制过程</div>
            </div>
          </div>
          <div className="space-y-3">
            <h4 className="font-semibold">物理意义</h4>
            <div className="text-sm text-slate-600 space-y-2">
              <p>• <strong>Nyquist 图</strong>: 实部(Z') vs 虚部(-Z'')，半圆直径代表 R<sub>ct</sub></p>
              <p>• <strong>Bode 图</strong>: 频率响应，反映电极/溶液界面特性</p>
              <p>• <strong>高频区</strong>: 反映溶液电阻和钝化膜特性</p>
              <p>• <strong>中频区</strong>: 反映电荷转移过程</p>
              <p>• <strong>低频区</strong>: 反映扩散控制过程</p>
            </div>
          </div>
        </div>
      </div>

      <div className="card mb-6">
        <h3 className="card-title">选择预设材料参数</h3>
        <div className="flex flex-wrap gap-2">
          {materials.slice(0, 6).map(mat => (
            <a
              key={mat.id}
              href={`/materials/${mat.id}#eis`}
              className="px-3 py-1.5 rounded-lg text-sm bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              {mat.name}
            </a>
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-2">点击材料查看其典型 EIS 参数</p>
      </div>

      <EISAnalyzer />

      <div className="mt-6 card">
        <h3 className="card-title">EIS 参数解读指南</h3>
        <div className="grid md:grid-cols-3 gap-4">
          <div className="p-4 bg-blue-50 rounded-lg">
            <div className="font-semibold text-blue-700 mb-2">🔵 高 R<sub>ct</sub></div>
            <div className="text-sm text-slate-600">
              较大的电荷转移电阻表示腐蚀反应动力学缓慢，材料耐蚀性较好。
            </div>
          </div>
          <div className="p-4 bg-green-50 rounded-lg">
            <div className="font-semibold text-green-700 mb-2">🟢 高 R<sub>f</sub></div>
            <div className="text-sm text-slate-600">
              较大的膜电阻表明钝化膜完整致密，能有效阻挡腐蚀介质。
            </div>
          </div>
          <div className="p-4 bg-yellow-50 rounded-lg">
            <div className="font-semibold text-yellow-700 mb-2">🟡 高 Warburg</div>
            <div className="text-sm text-slate-600">
              明显的Warburg阻抗表明反应受扩散控制，可能与钝化膜传输有关。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
