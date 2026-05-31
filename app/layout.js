import './globals.css';

export const metadata = {
  title: '镁合金腐蚀析氢模拟平台',
  description: '基于电化学模型的镁合金腐蚀析氢模拟 - 支持SSR/SSG/电化学阻抗谱分析',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>
        <nav className="navbar">
          <div className="nav-container">
            <a href="/" className="nav-logo">🔬 MgCorrosion</a>
            <div className="nav-links">
              <a href="/">腐蚀模拟</a>
              <a href="/materials">材料数据库</a>
              <a href="/eis">电化学阻抗谱</a>
              <a href="/compare">耐蚀性比对</a>
            </div>
          </div>
        </nav>
        <main className="main-content">
          {children}
        </main>
        <footer className="footer">
          <p>镁合金腐蚀析氢模拟平台 v2.0 | 基于Next.js SSR/SSG</p>
        </footer>
      </body>
    </html>
  );
}
