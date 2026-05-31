const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3003;
const dbPath = path.join(__dirname, 'corrosion.db');
const db = new sqlite3.Database(dbPath);

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function addColumnIfNotExists(table, column, definition) {
  return new Promise((resolve) => {
    db.all(`PRAGMA table_info(${table})`, (err, columns) => {
      if (err) return resolve();
      const exists = columns.some(c => c.name === column);
      if (exists) return resolve();
      db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`, (err2) => {
        if (err2) console.warn(`添加列 ${table}.${column} 警告:`, err2.message);
        resolve();
      });
    });
  });
}

function initDB() {
  return new Promise((resolve, reject) => {
    db.serialize(async () => {
      db.run(`
        CREATE TABLE IF NOT EXISTS env_params (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          chloride REAL NOT NULL,
          ph REAL NOT NULL,
          temperature REAL DEFAULT 25,
          description TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS corrosion_snapshots (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          env_id INTEGER,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          chloride REAL NOT NULL,
          ph REAL NOT NULL,
          corrosion_rate REAL NOT NULL,
          hydrogen_rate REAL NOT NULL,
          total_hydrogen REAL DEFAULT 0,
          elapsed_time REAL DEFAULT 0,
          pits TEXT,
          bubbles TEXT,
          note TEXT,
          FOREIGN KEY (env_id) REFERENCES env_params(id)
        )
      `);

      await addColumnIfNotExists('env_params', 'iron_content', 'REAL DEFAULT 0.01');

      const snapshotCols = [
        ['iron_content', 'REAL DEFAULT 0.01'],
        ['temperature', 'REAL DEFAULT 25'],
        ['max_corrosion_depth', 'REAL DEFAULT 0'],
        ['avg_corrosion_depth', 'REAL DEFAULT 0'],
        ['total_corroded_volume', 'REAL DEFAULT 0'],
        ['passive_film_thickness', 'REAL DEFAULT 0'],
        ['passive_film_stability', 'REAL DEFAULT 1'],
        ['galvanic_factor', 'REAL DEFAULT 1'],
        ['pit_count', 'INTEGER DEFAULT 0'],
        ['bubble_count', 'INTEGER DEFAULT 0'],
        ['depth_distribution', 'TEXT DEFAULT "{}"'],
        ['pit_summary', 'TEXT DEFAULT "{}"']
      ];

      for (const [col, def] of snapshotCols) {
        await addColumnIfNotExists('corrosion_snapshots', col, def);
      }

      db.run('CREATE INDEX IF NOT EXISTS idx_snapshots_env ON corrosion_snapshots(env_id)');
      db.run('CREATE INDEX IF NOT EXISTS idx_snapshots_time ON corrosion_snapshots(timestamp)', (err) => {
        if (err) reject(err); else resolve();
      });
    });
  });
}

app.get('/api/env', (req, res) => {
  db.all('SELECT * FROM env_params ORDER BY created_at DESC LIMIT 50', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/env', (req, res) => {
  const { chloride, ph, temperature, iron_content, description } = req.body;
  if (chloride == null || ph == null) {
    return res.status(400).json({ error: 'chloride 和 ph 必填' });
  }
  const temp = temperature || 25;
  const fe = iron_content != null ? iron_content : 0.01;
  const desc = description || '';
  db.run(
    'INSERT INTO env_params (chloride, ph, temperature, iron_content, description) VALUES (?, ?, ?, ?, ?)',
    [chloride, ph, temp, fe, desc],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID, chloride, ph, temperature: temp, iron_content: fe, description: desc });
    }
  );
});

app.delete('/api/env/:id', (req, res) => {
  db.run('DELETE FROM corrosion_snapshots WHERE env_id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    db.run('DELETE FROM env_params WHERE id = ?', [req.params.id], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: '未找到' });
      res.json({ ok: true });
    });
  });
});

app.get('/api/snapshots', (req, res) => {
  const { env_id, limit } = req.query;
  let sql = 'SELECT * FROM corrosion_snapshots';
  const params = [];
  if (env_id) {
    sql += ' WHERE env_id = ?';
    params.push(env_id);
  }
  sql += ' ORDER BY timestamp DESC';
  if (limit) {
    sql += ' LIMIT ?';
    params.push(parseInt(limit));
  } else {
    sql += ' LIMIT 200';
  }
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const result = (rows || []).map(row => {
      const r = { ...row };
      try { r.depth_distribution = typeof r.depth_distribution === 'string' ? JSON.parse(r.depth_distribution) : r.depth_distribution; } catch(e) { r.depth_distribution = {}; }
      try { r.pit_summary = typeof r.pit_summary === 'string' ? JSON.parse(r.pit_summary) : r.pit_summary; } catch(e) { r.pit_summary = {}; }
      try { r.pits = typeof r.pits === 'string' ? JSON.parse(r.pits) : r.pits; } catch(e) { r.pits = []; }
      try { r.bubbles = typeof r.bubbles === 'string' ? JSON.parse(r.bubbles) : r.bubbles; } catch(e) { r.bubbles = []; }
      return r;
    });
    res.json(result);
  });
});

app.post('/api/snapshots', (req, res) => {
  const {
    env_id, chloride, ph, iron_content, temperature,
    corrosion_rate, hydrogen_rate, total_hydrogen, elapsed_time,
    max_corrosion_depth, avg_corrosion_depth, total_corroded_volume,
    passive_film_thickness, passive_film_stability, galvanic_factor,
    pit_count, bubble_count, depth_distribution, pit_summary,
    pits, bubbles, note
  } = req.body;

  if (corrosion_rate == null || hydrogen_rate == null) {
    return res.status(400).json({ error: 'corrosion_rate 和 hydrogen_rate 必填' });
  }

  db.run(
    `INSERT INTO corrosion_snapshots
     (env_id, chloride, ph, iron_content, temperature,
      corrosion_rate, hydrogen_rate, total_hydrogen, elapsed_time,
      max_corrosion_depth, avg_corrosion_depth, total_corroded_volume,
      passive_film_thickness, passive_film_stability, galvanic_factor,
      pit_count, bubble_count, depth_distribution, pit_summary,
      pits, bubbles, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      env_id || null,
      chloride ?? 0,
      ph ?? 7,
      iron_content ?? 0.01,
      temperature ?? 25,
      corrosion_rate,
      hydrogen_rate,
      total_hydrogen || 0,
      elapsed_time || 0,
      max_corrosion_depth || 0,
      avg_corrosion_depth || 0,
      total_corroded_volume || 0,
      passive_film_thickness || 0,
      passive_film_stability ?? 1,
      galvanic_factor ?? 1,
      pit_count || 0,
      bubble_count || 0,
      JSON.stringify(depth_distribution || {}),
      JSON.stringify(pit_summary || {}),
      JSON.stringify(pits || []),
      JSON.stringify(bubbles || []),
      note || ''
    ],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

app.delete('/api/snapshots/:id', (req, res) => {
  db.run('DELETE FROM corrosion_snapshots WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: '未找到' });
    res.json({ ok: true });
  });
});

app.get('/api/stats', (req, res) => {
  db.get('SELECT COUNT(*) as c FROM env_params', (err, envRow) => {
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT COUNT(*) as c FROM corrosion_snapshots', (err2, snapRow) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ envCount: envRow.c, snapCount: snapRow.c });
    });
  });
});

app.get('/api/snapshots/:id/depth-profile', (req, res) => {
  db.get('SELECT pits, max_corrosion_depth, avg_corrosion_depth, total_corroded_volume, depth_distribution, pit_summary, pit_count FROM corrosion_snapshots WHERE id = ?', [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: '未找到' });
    let pits = [];
    try { pits = typeof row.pits === 'string' ? JSON.parse(row.pits) : row.pits; } catch(e) { pits = []; }
    let depthDist = {};
    try { depthDist = typeof row.depth_distribution === 'string' ? JSON.parse(row.depth_distribution) : row.depth_distribution; } catch(e) { depthDist = {}; }
    let pitSum = {};
    try { pitSum = typeof row.pit_summary === 'string' ? JSON.parse(row.pit_summary) : row.pit_summary; } catch(e) { pitSum = {}; }

    const depths = pits.map(p => ({
      x: p.x, y: p.y, depth: p.d || 0, radius: p.r || 0,
      volume: p.volume || 0, surfaceArea: p.surfaceArea || 0,
      maxDepth: p.maxDepth || 0,
      hasPassiveFilm: p.hasPassiveFilm || false,
      filmBreakdown: p.filmBreakdown || false,
      initiationTime: p.initiationTime || 0
    })).sort((a, b) => b.depth - a.depth);

    res.json({
      max_corrosion_depth: row.max_corrosion_depth,
      avg_corrosion_depth: row.avg_corrosion_depth,
      total_corroded_volume: row.total_corroded_volume,
      pit_count: row.pit_count,
      depth_distribution: depthDist,
      pit_summary: pitSum,
      pits: depths,
      deepest10: depths.slice(0, 10)
    });
  });
});

const MATERIALS_DATABASE = [
  {
    id: 'az31',
    name: 'AZ31',
    category: '镁-铝-锌系',
    composition: { Al: 3.0, Zn: 1.0, Mn: 0.2, Mg: 'balance' },
    density: 1.77,
    meltingPoint: 630,
    yieldStrength: 140,
    tensileStrength: 240,
    elongation: 12,
    corrosionResistance: {
      saltSpray: '中等',
      acidResistance: '差',
      alkalineResistance: '好',
      pittingCorrosion: '中等',
      passivationPH: 10.5,
      ecorrVsSCE: -1.56
    },
    eisParams: {
      rs: 15,
      rct: 850,
      cdl: 25,
      rf: 1200,
      cf: 8,
      warburg: 35
    },
    applications: ['航空航天', '汽车结构件', '电子设备外壳'],
    description: '最常用的镁合金之一，具有良好的综合力学性能和可加工性。'
  },
  {
    id: 'az61',
    name: 'AZ61',
    category: '镁-铝-锌系',
    composition: { Al: 6.5, Zn: 1.0, Mn: 0.15, Mg: 'balance' },
    density: 1.80,
    meltingPoint: 605,
    yieldStrength: 170,
    tensileStrength: 310,
    elongation: 12,
    corrosionResistance: {
      saltSpray: '较差',
      acidResistance: '差',
      alkalineResistance: '好',
      pittingCorrosion: '较严重',
      passivationPH: 10.2,
      ecorrVsSCE: -1.58
    },
    eisParams: {
      rs: 18,
      rct: 650,
      cdl: 30,
      rf: 950,
      cf: 10,
      warburg: 42
    },
    applications: ['航空航天结构件', '高强度应用'],
    description: '高强度镁合金，铝含量较高但耐蚀性略低于AZ31。'
  },
  {
    id: 'az91',
    name: 'AZ91',
    category: '镁-铝-锌系',
    composition: { Al: 9.0, Zn: 1.0, Mn: 0.13, Mg: 'balance' },
    density: 1.81,
    meltingPoint: 595,
    yieldStrength: 160,
    tensileStrength: 240,
    elongation: 6,
    corrosionResistance: {
      saltSpray: '较差',
      acidResistance: '差',
      alkalineResistance: '较好',
      pittingCorrosion: '较严重',
      passivationPH: 9.8,
      ecorrVsSCE: -1.52
    },
    eisParams: {
      rs: 20,
      rct: 450,
      cdl: 35,
      rf: 800,
      cf: 12,
      warburg: 55
    },
    applications: ['压铸件', '电子设备', '汽车零部件'],
    description: '最常用的压铸镁合金，具有良好的铸造性能和较高强度。'
  },
  {
    id: 'am60',
    name: 'AM60',
    category: '镁-铝-锰系',
    composition: { Al: 6.0, Mn: 0.3, Mg: 'balance' },
    density: 1.79,
    meltingPoint: 610,
    yieldStrength: 140,
    tensileStrength: 220,
    elongation: 12,
    corrosionResistance: {
      saltSpray: '中等',
      acidResistance: '差',
      alkalineResistance: '好',
      pittingCorrosion: '中等',
      passivationPH: 10.3,
      ecorrVsSCE: -1.55
    },
    eisParams: {
      rs: 16,
      rct: 750,
      cdl: 28,
      rf: 1100,
      cf: 9,
      warburg: 38
    },
    applications: ['汽车方向盘', '座椅骨架', '仪表板'],
    description: '高韧性镁合金，常用于需要耐冲击的汽车零部件。'
  },
  {
    id: 'we43',
    name: 'WE43',
    category: '镁-稀土系',
    composition: { Y: 4.0, Nd: 3.0, Gd: 0.5, Zr: 0.5, Mg: 'balance' },
    density: 1.84,
    meltingPoint: 640,
    yieldStrength: 250,
    tensileStrength: 280,
    elongation: 6,
    corrosionResistance: {
      saltSpray: '好',
      acidResistance: '中等',
      alkalineResistance: '优秀',
      pittingCorrosion: '轻微',
      passivationPH: 9.5,
      ecorrVsSCE: -1.45
    },
    eisParams: {
      rs: 12,
      rct: 1500,
      cdl: 18,
      rf: 2500,
      cf: 5,
      warburg: 22
    },
    applications: ['航空航天高温应用', '赛车组件', '医疗植入物'],
    description: '含稀土元素的高性能镁合金，具有优异的高温性能和耐蚀性。'
  },
  {
    id: 'm1a',
    name: 'M1A',
    category: '镁-锰系',
    composition: { Mn: 1.5, Mg: 'balance' },
    density: 1.76,
    meltingPoint: 650,
    yieldStrength: 150,
    tensileStrength: 250,
    elongation: 15,
    corrosionResistance: {
      saltSpray: '较好',
      acidResistance: '差',
      alkalineResistance: '好',
      pittingCorrosion: '轻微',
      passivationPH: 10.8,
      ecorrVsSCE: -1.62
    },
    eisParams: {
      rs: 14,
      rct: 1200,
      cdl: 20,
      rf: 1800,
      cf: 6,
      warburg: 28
    },
    applications: ['焊接件', '管材', '锻件'],
    description: '高纯度镁-锰合金，具有较好的耐蚀性和可焊性。'
  },
  {
    id: 'zk60',
    name: 'ZK60',
    category: '镁-锌-锆系',
    composition: { Zn: 5.5, Zr: 0.5, Mg: 'balance' },
    density: 1.80,
    meltingPoint: 625,
    yieldStrength: 260,
    tensileStrength: 360,
    elongation: 10,
    corrosionResistance: {
      saltSpray: '中等',
      acidResistance: '差',
      alkalineResistance: '中等',
      pittingCorrosion: '较严重',
      passivationPH: 10.0,
      ecorrVsSCE: -1.50
    },
    eisParams: {
      rs: 17,
      rct: 550,
      cdl: 32,
      rf: 900,
      cf: 11,
      warburg: 48
    },
    applications: ['高强度锻件', '航空结构', '运动器材'],
    description: '高强度锻造镁合金，但对腐蚀较为敏感。'
  },
  {
    id: 'ae42',
    name: 'AE42',
    category: '镁-铝-稀土系',
    composition: { Al: 4.0, RE: 2.5, Mn: 0.2, Mg: 'balance' },
    density: 1.79,
    meltingPoint: 635,
    yieldStrength: 145,
    tensileStrength: 230,
    elongation: 11,
    corrosionResistance: {
      saltSpray: '好',
      acidResistance: '中等',
      alkalineResistance: '优秀',
      pittingCorrosion: '轻微',
      passivationPH: 9.6,
      ecorrVsSCE: -1.48
    },
    eisParams: {
      rs: 15,
      rct: 1100,
      cdl: 22,
      rf: 1600,
      cf: 7,
      warburg: 30
    },
    applications: ['汽车传动件', '高温应用'],
    description: '含稀土元素的压铸镁合金，具有较好的高温蠕变抗性。'
  }
];

app.get('/api/materials', (req, res) => {
  const { category } = req.query;
  let result = MATERIALS_DATABASE;
  if (category) {
    result = result.filter(m => m.category === category);
  }
  res.json(result);
});

app.get('/api/materials/:id', (req, res) => {
  const material = MATERIALS_DATABASE.find(m => m.id === req.params.id);
  if (!material) {
    return res.status(404).json({ error: '材料未找到' });
  }
  res.json(material);
});

app.get('/api/materials/categories', (req, res) => {
  const categories = [...new Set(MATERIALS_DATABASE.map(m => m.category))];
  res.json(categories);
});

app.post('/api/materials/compare', (req, res) => {
  const { ids } = req.body;
  if (!ids || !Array.isArray(ids)) {
    return res.status(400).json({ error: 'ids 必须是数组' });
  }

  const materials = ids.map(id => MATERIALS_DATABASE.find(m => m.id === id)).filter(Boolean);

  const rankMap = { '优秀': 5, '好': 4, '较好': 3, '中等': 3, '较差': 2, '差': 1, '轻微': 4, '较严重': 2, '严重': 1 };

  const comparison = materials.map(m => ({
    id: m.id,
    name: m.name,
    category: m.category,
    density: m.density,
    yieldStrength: m.yieldStrength,
    tensileStrength: m.tensileStrength,
    elongation: m.elongation,
    saltSprayRating: rankMap[m.corrosionResistance.saltSpray] || 0,
    saltSpray: m.corrosionResistance.saltSpray,
    passivationPH: m.corrosionResistance.passivationPH,
    ecorr: m.corrosionResistance.ecorrVsSCE,
    rct: m.eisParams.rct,
    applications: m.applications.slice(0, 2)
  }));

  const corrosionRanking = [...comparison].sort((a, b) => b.saltSprayRating - a.saltSprayRating);
  const strengthRanking = [...comparison].sort((a, b) => b.tensileStrength - a.tensileStrength);
  const densityRanking = [...comparison].sort((a, b) => a.density - b.density);

  res.json({
    materials: comparison,
    rankings: {
      corrosion: corrosionRanking.map(m => ({ id: m.id, name: m.name, rating: m.saltSprayRating })),
      strength: strengthRanking.map(m => ({ id: m.id, name: m.name, tensileStrength: m.tensileStrength })),
      lightweight: densityRanking.map(m => ({ id: m.id, name: m.name, density: m.density }))
    },
    summary: {
      bestCorrosion: corrosionRanking[0]?.name || 'N/A',
      bestStrength: strengthRanking[0]?.name || 'N/A',
      mostLightweight: densityRanking[0]?.name || 'N/A'
    }
  });
});

app.get('/api/materials/:id/eis-simulation', (req, res) => {
  const material = MATERIALS_DATABASE.find(m => m.id === req.params.id);
  if (!material) {
    return res.status(404).json({ error: '材料未找到' });
  }

  const { rs, rct, cdl, rf, cf, warburg } = material.eisParams;
  const freqs = [];
  for (let f = -1; f <= 5; f += 0.05) {
    freqs.push(Math.pow(10, f));
  }

  const data = freqs.map(f => {
    const omega = 2 * Math.PI * f;
    const j = Math.sqrt(-1);
    const Zc_dl = 1 / (j * omega * cdl * 1e-6);
    const Z_parallel1 = (rct * Zc_dl) / (rct + Zc_dl);
    const Zc_f = 1 / (j * omega * cf * 1e-6);
    const Z_parallel2 = (rf * Zc_f) / (rf + Zc_f);
    const Zw = warburg / Math.sqrt(omega) * (1 - j);
    const Z = rs + Z_parallel1 + Z_parallel2 + Zw;
    return {
      freq: f,
      real: Z.re,
      imag: Math.abs(Z.im),
      phase: Math.atan2(Z.im, Z.re) * 180 / Math.PI,
      abs: Math.sqrt(Z.re * Z.re + Z.im * Z.im)
    };
  });

  res.json({
    material: material.name,
    params: { rs, rct, cdl, rf, cf, warburg },
    equivalentCircuit: 'Rs - (Rct//Cdl) - (Rf//Cf) - W',
    data
  });
});

initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`镁合金腐蚀析氢模拟服务器已启动: http://localhost:${PORT}`);
    console.log(`材料数据库已加载: ${MATERIALS_DATABASE.length} 种镁合金`);
  });
}).catch(err => {
  console.error('数据库初始化失败:', err);
});
