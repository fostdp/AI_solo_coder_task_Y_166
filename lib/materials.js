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

function getMaterials() {
  return MATERIALS_DATABASE;
}

function getMaterialById(id) {
  return MATERIALS_DATABASE.find(m => m.id === id);
}

function getMaterialsByCategory(category) {
  return MATERIALS_DATABASE.filter(m => m.category === category);
}

function getCategories() {
  return [...new Set(MATERIALS_DATABASE.map(m => m.category))];
}

function compareMaterials(ids) {
  const materials = ids.map(id => getMaterialById(id)).filter(Boolean);

  const metrics = [
    { key: 'density', label: '密度', unit: 'g/cm³' },
    { key: 'yieldStrength', label: '屈服强度', unit: 'MPa' },
    { key: 'tensileStrength', label: '抗拉强度', unit: 'MPa' },
    { key: 'elongation', label: '伸长率', unit: '%' },
    { key: 'corrosionResistance', label: '耐蚀性', unit: '' }
  ];

  return {
    materials,
    metrics,
    corrosionRanking: [...materials].sort((a, b) => {
      const rankMap = { '优秀': 4, '好': 3, '较好': 2, '中等': 2, '较差': 1, '差': 0, '轻微': 3, '较严重': 1, '严重': 0 };
      return (rankMap[b.corrosionResistance.saltSpray] || 0) - (rankMap[a.corrosionResistance.saltSpray] || 0);
    })
  };
}

export { MATERIALS_DATABASE, getMaterials, getMaterialById, getMaterialsByCategory, getCategories, compareMaterials };
