import CorrosionSimulator from '../components/CorrosionSimulator';

export default function Home() {
  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">镁合金腐蚀析氢模拟</h1>
        <p className="page-subtitle">
          基于统一电化学框架的镁合金腐蚀行为模拟 - 集成微电偶腐蚀、钝化膜形成与析氢动力学
        </p>
      </div>
      <CorrosionSimulator />
    </div>
  );
}
