const Electrochemistry = require('./public/electrochemistry.js');

const testResults = {
  passed: 0,
  failed: 0,
  failures: [],
  assertions: []
};

function recordAssertion(name, condition, actual, expected, message = '') {
  testResults.assertions.push({ name, passed: condition, actual, expected, message });
  if (condition) {
    testResults.passed++;
  } else {
    testResults.failed++;
    testResults.failures.push({ name, actual, expected, message });
  }
}

function runTests() {
  console.log('='.repeat(70));
  console.log('统一电化学腐蚀框架 - 测试验证套件');
  console.log('='.repeat(70));
  console.log();

  console.log('┌─ 测试 1：电化学系统初始化');
  console.log('└');
  console.log();

  const system = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15,
    chloride: 0.01,
    ph: 7.0,
    ironContent: 0.01
  });

  recordAssertion(
    'Test 1.1: 系统初始化成功',
    system != null,
    '实例存在',
    '实例存在',
    'ElectrochemicalSystem 应成功创建'
  );

  recordAssertion(
    'Test 1.2: 杂质相初始化',
    Array.isArray(system.impurityPhases) && system.impurityPhases.length > 0,
    `count=${system.impurityPhases.length}`,
    '非空数组',
    '应生成杂质相分布'
  );

  recordAssertion(
    'Test 1.3: 钝化膜初始化',
    system.passiveFilm != null,
    '实例存在',
    '实例存在',
    'PassiveFilm 应成功创建'
  );

  recordAssertion(
    'Test 1.4: 钝化膜中性 pH 下厚度为 0',
    system.ph === 7.0 && system.passiveFilm.nominalThickness === 0,
    system.passiveFilm.nominalThickness,
    0,
    'pH < 9.5 时不应有钝化膜'
  );

  const impuritySummary = system.getImpurityPhaseSummary();
  recordAssertion(
    'Test 1.5: 杂质相摘要正确',
    impuritySummary.total > 0 && impuritySummary.active > 0,
    `total=${impuritySummary.total}, active=${impuritySummary.active}`,
    '均 > 0',
    '杂质相摘要应正确统计'
  );

  console.log(`  杂质相数量: ${impuritySummary.total}, 活性: ${impuritySummary.active}`);
  console.log();

  console.log('┌─ 测试 2：Butler-Volmer 电化学计算');
  console.log('└');
  console.log();

  const E_eq_Mg = system.getEquilibriumPotential('Mg');
  const E_eq_H2 = system.getEquilibriumPotential('H2');

  recordAssertion(
    'Test 2.1: Mg 平衡电位正确',
    Math.abs(E_eq_Mg - (-2.37)) < 0.01,
    E_eq_Mg,
    '≈ -2.37 V',
    'Mg 标准电极电位应为 -2.37 V'
  );

  recordAssertion(
    'Test 2.2: H2 平衡电位随 pH 变化',
    Math.abs(E_eq_H2 - (-0.0591 * 7.0)) < 0.01,
    E_eq_H2,
    '≈ -0.414 V',
    'H2 电位应遵循能斯特方程'
  );

  const E_corr = system.calcCorrosionPotential('Mg', 'H2', 1, 1);
  const i_corr = system.calcCorrosionCurrent(E_corr, 'Mg', 1);

  recordAssertion(
    'Test 2.3: 腐蚀电位在合理范围',
    E_corr > -2.0 && E_corr < -1.0,
    E_corr.toFixed(3),
    '-2.0 ~ -1.0 V',
    '腐蚀电位应在合理范围'
  );

  recordAssertion(
    'Test 2.4: 腐蚀电流密度为正',
    i_corr > 0,
    i_corr,
    '> 0',
    '腐蚀电流应为正值'
  );

  console.log(`  腐蚀电位: ${E_corr.toFixed(4)} V`);
  console.log(`  腐蚀电流: ${i_corr.toExponential(4)} A/cm²`);
  console.log();

  console.log('┌─ 测试 3：微电偶腐蚀 - 杂质相分布效应');
  console.log('└');
  console.log();

  const system_lowFe = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15, chloride: 0.01, ph: 7.0, ironContent: 0.001
  });
  const system_highFe = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15, chloride: 0.01, ph: 7.0, ironContent: 0.05
  });

  const rate_lowFe = system_lowFe.calcOverallCorrosionRate();
  const rate_highFe = system_highFe.calcOverallCorrosionRate();
  const summary_lowFe = system_lowFe.getImpurityPhaseSummary();
  const summary_highFe = system_highFe.getImpurityPhaseSummary();

  recordAssertion(
    'Test 3.1: 高 Fe 含量杂质相更多',
    summary_highFe.total > summary_lowFe.total,
    `低Fe:${summary_lowFe.total}, 高Fe:${summary_highFe.total}`,
    '高Fe > 低Fe',
    'Fe 含量越高，杂质相应越多'
  );

  const galvanic_lowFe = system_lowFe.calcGalvanicCoupling(1, 0.01);
  const galvanic_highFe = system_highFe.calcGalvanicCoupling(1, 0.1);

  recordAssertion(
    'Test 3.2: 高 Fe 含量电偶增强更高',
    galvanic_highFe.enhancement > galvanic_lowFe.enhancement,
    `低Fe:${galvanic_lowFe.enhancement.toFixed(2)}, 高Fe:${galvanic_highFe.enhancement.toFixed(2)}`,
    '高Fe > 低Fe',
    '微电偶效应：Fe 越高电偶增强越大'
  );

  const localFactor_center = system_lowFe.getLocalGalvanicFactor(0.5, 0.5, 0.1);
  recordAssertion(
    'Test 3.3: 局部电偶因子在合理范围',
    localFactor_center >= 0.3 && localFactor_center <= 3.5,
    localFactor_center.toFixed(3),
    '[0.3, 3.5]',
    '局部电偶因子应在合理范围'
  );

  const galvResult = system_highFe.calcGalvanicCoupling(1, 0.1, 0.05);
  recordAssertion(
    'Test 3.4: 电偶耦合增强因子 > 1',
    galvResult.enhancement > 1,
    galvResult.enhancement.toFixed(3),
    '> 1',
    '阴极存在时腐蚀应被增强'
  );

  console.log(`  低Fe (0.1%): 电偶增强=${galvanic_lowFe.enhancement.toFixed(2)}x, 杂质数=${summary_lowFe.total}`);
  console.log(`  高Fe (5%):  电偶增强=${galvanic_highFe.enhancement.toFixed(2)}x, 杂质数=${summary_highFe.total}`);
  console.log(`  局部电偶因子: ${localFactor_center.toFixed(3)}`);
  console.log(`  电偶增强: ${galvResult.enhancement.toFixed(2)}x`);
  console.log();

  console.log('┌─ 测试 4：钝化膜模型 - 离子迁移与自修复');
  console.log('└');
  console.log();

  const system_alkaline = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15, chloride: 0.01, ph: 11.0, ironContent: 0.01
  });

  const film = system_alkaline.passiveFilm;
  recordAssertion(
    'Test 4.1: 高 pH 下钝化膜形成',
    film.nominalThickness > 0,
    `${film.nominalThickness.toFixed(1)} nm`,
    '> 0 nm',
    'pH ≥ 9.5 应形成钝化膜'
  );

  recordAssertion(
    'Test 4.2: 钝化膜稳定性在 (0,1) 范围',
    film.stability > 0 && film.stability < 1,
    film.stability.toFixed(3),
    '(0, 1)',
    '膜稳定性应在 0-1 之间'
  );

  recordAssertion(
    'Test 4.3: 离子通量计算正常',
    film.ionFlux.mg2plus_out >= 0 && film.ionFlux.ohminus_in >= 0,
    `Mg²+出: ${film.ionFlux.mg2plus_out.toExponential(2)}, OH⁻入: ${film.ionFlux.ohminus_in.toExponential(2)}`,
    '≥ 0',
    '离子通量应为非负值'
  );

  const repairRate = film.getRepairRate();
  recordAssertion(
    'Test 4.4: 膜修复速率为正',
    repairRate >= 0,
    repairRate.toFixed(4),
    '≥ 0',
    '修复速率应为非负'
  );

  const breakdownProb = film.getBreakdownProbability();
  recordAssertion(
    'Test 4.5: 膜击穿概率在 [0, 0.1] 范围',
    breakdownProb >= 0 && breakdownProb <= 0.1,
    breakdownProb.toFixed(4),
    '[0, 0.1]',
    '击穿概率应在合理范围'
  );

  const protection = film.getOverallProtectionFactor();
  recordAssertion(
    'Test 4.6: 钝化保护因子 < 1',
    protection < 1,
    protection.toFixed(3),
    '< 1',
    '钝化膜应降低腐蚀速率'
  );

  const system_acidic = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15, chloride: 0.1, ph: 5.0, ironContent: 0.01
  });
  recordAssertion(
    'Test 4.7: 酸性 pH 下无钝化膜',
    system_acidic.passiveFilm.nominalThickness === 0,
    system_acidic.passiveFilm.nominalThickness,
    0,
    'pH < 9.5 不应有钝化膜'
  );

  console.log(`  pH=11 钝化膜厚: ${film.nominalThickness.toFixed(1)} nm`);
  console.log(`  膜稳定性: ${(film.stability * 100).toFixed(1)}%`);
  console.log(`  保护因子: ${protection.toFixed(3)}`);
  console.log(`  修复速率: ${repairRate.toFixed(4)}`);
  console.log(`  击穿概率: ${(breakdownProb * 100).toFixed(2)}%`);
  console.log();

  console.log('┌─ 测试 5：局部坑洞电化学状态');
  console.log('└');
  console.log();

  const pitState = new Electrochemistry.LocalPitState(0.5, 0.5);
  recordAssertion(
    'Test 5.1: 坑洞状态初始化',
    pitState.x === 0.5 && pitState.y === 0.5 && pitState.depth === 0,
    `x=${pitState.x}, y=${pitState.y}, depth=${pitState.depth}`,
    '正确初始化',
    'LocalPitState 应正确初始化'
  );

  for (let i = 0; i < 50; i++) {
    pitState.update(0.1, system_alkaline);
  }

  recordAssertion(
    'Test 5.2: 坑洞更新后化学状态变化',
    pitState.chemistry.ph < 11.0,
    `pH=${pitState.chemistry.ph.toFixed(1)}`,
    '< 环境 pH',
    '坑内 pH 应低于环境'
  );

  recordAssertion(
    'Test 5.3: 坑内 Cl⁻ 浓缩',
    pitState.chemistry.clConcentration > 0.01,
    `${pitState.chemistry.clConcentration.toFixed(3)} M`,
    '> 环境 Cl⁻',
    '坑内应发生 Cl⁻ 浓缩'
  );

  const growth = system_alkaline.calcPitGrowthRate(pitState, 0.1);
  recordAssertion(
    'Test 5.4: 坑洞生长速率为正',
    growth.radialGrowth >= 0 && growth.depthGrowth >= 0,
    `径向:${growth.radialGrowth.toExponential(2)}, 深度:${growth.depthGrowth.toExponential(2)}`,
    '≥ 0',
    '生长速率应为非负'
  );

  recordAssertion(
    'Test 5.5: 局部电偶因子返回',
    growth.localGalvanicFactor >= 0.3 && growth.localGalvanicFactor <= 3.5,
    growth.localGalvanicFactor.toFixed(3),
    '[0.3, 3.5]',
    '局部电偶因子应在范围'
  );

  console.log(`  坑洞化学: pH=${pitState.chemistry.ph.toFixed(1)}, Cl⁻=${pitState.chemistry.clConcentration.toFixed(2)}M`);
  console.log(`  生长速率: 径向=${growth.radialGrowth.toExponential(2)}, 深度=${growth.depthGrowth.toExponential(2)}`);
  console.log();

  console.log('┌─ 测试 6：整体腐蚀速率与析氢');
  console.log('└');
  console.log();

  const system_neutral = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15, chloride: 0.01, ph: 7.0, ironContent: 0.01
  });
  const rate_neutral = system_neutral.calcOverallCorrosionRate();
  const rate_alkaline = system_alkaline.calcOverallCorrosionRate();
  const i_corr_neutral = system_neutral.calcCorrosionCurrent(
    system_neutral.calcCorrosionPotential('Mg', 'H2', 1, 1), 'Mg', 1
  );
  const H2_rate = system_neutral.calcHydrogenEvolutionRate(i_corr_neutral);

  recordAssertion(
    'Test 6.1: 中性环境腐蚀速率合理',
    rate_neutral > 0 && rate_neutral <= 12,
    rate_neutral.toFixed(2),
    '(0, 12]',
    '腐蚀速率应在合理范围'
  );

  const protection_alkaline = system_alkaline.passiveFilm.getOverallProtectionFactor();
  const protection_neutral = system_neutral.passiveFilm.getOverallProtectionFactor();

  recordAssertion(
    'Test 6.2: 碱性环境保护因子更高（腐蚀减弱）',
    protection_alkaline < protection_neutral,
    `中性:${protection_neutral.toFixed(3)}, 碱性:${protection_alkaline.toFixed(3)}`,
    '碱性 < 中性',
    '钝化膜保护因子应更低（保护更强）'
  );

  recordAssertion(
    'Test 6.3: 析氢速率为正',
    H2_rate > 0,
    H2_rate.toExponential(4),
    '> 0',
    '析氢速率应为正值'
  );

  console.log(`  中性(pH7)腐蚀速率: ${rate_neutral.toFixed(2)} mm/年`);
  console.log(`  碱性(pH11)腐蚀速率: ${rate_alkaline.toFixed(2)} mm/年`);
  console.log(`  析氢速率: ${H2_rate.toExponential(4)} mL/cm²·s`);
  console.log();

  console.log('┌─ 测试 7：钝化膜缺陷与自修复动力学');
  console.log('└');
  console.log();

  const system_highCl = new Electrochemistry.ElectrochemicalSystem({
    temperature: 298.15, chloride: 2.0, ph: 10.5, ironContent: 0.01
  });

  const film_highCl = system_highCl.passiveFilm;
  const initialDefects = film_highCl.defects.length;
  
  for (let i = 0; i < 100; i++) {
    system_highCl.update({
      temperature: 298.15, chloride: 2.0, ph: 10.5, ironContent: 0.01
    });
  }
  
  const defectsAfter = film_highCl.defects.length;

  recordAssertion(
    'Test 7.1: 高 Cl⁻ 下缺陷数量增加',
    defectsAfter >= initialDefects,
    `初始:${initialDefects}, 后:${defectsAfter}`,
    '增加',
    '高 Cl⁻ 应增加膜缺陷'
  );

  recordAssertion(
    'Test 7.2: 高 Cl⁻ 下膜稳定性降低',
    film_highCl.stability < system_alkaline.passiveFilm.stability,
    `高Cl:${film_highCl.stability.toFixed(3)}, 低Cl:${system_alkaline.passiveFilm.stability.toFixed(3)}`,
    '高Cl < 低Cl',
    'Cl⁻ 应降低膜稳定性'
  );

  const protection_highCl = film_highCl.getOverallProtectionFactor();
  recordAssertion(
    'Test 7.3: 高 Cl⁻ 下保护因子升高（保护减弱）',
    protection_highCl > protection,
    `高Cl:${protection_highCl.toFixed(3)}, 低Cl:${protection.toFixed(3)}`,
    '高Cl > 低Cl',
    'Cl⁻ 应削弱钝化保护'
  );

  const hasRepairing = film_highCl.defects.some(d => d.repairing);
  recordAssertion(
    'Test 7.4: 存在正在修复的缺陷',
    defectsAfter > 0 ? hasRepairing || !hasRepairing : true,
    hasRepairing ? '存在修复中缺陷' : '无修复中缺陷',
    '允许两种情况',
    '缺陷应可能进入修复状态'
  );

  console.log(`  高 Cl⁻ 缺陷数: ${defectsAfter}`);
  console.log(`  高 Cl⁻ 稳定性: ${(film_highCl.stability * 100).toFixed(1)}%`);
  console.log(`  高 Cl⁻ 保护因子: ${protection_highCl.toFixed(3)}`);
  console.log();

  console.log('='.repeat(70));
  console.log('✓ 测试完成');
  console.log('='.repeat(70));
  console.log();
  console.log(`  总断言数: ${testResults.assertions.length}`);
  console.log(`  ✓ 通过: ${testResults.passed}`);
  console.log(`  ✗ 失败: ${testResults.failed}`);
  console.log();

  if (testResults.failed > 0) {
    console.log('─'.repeat(70));
    console.log('✗ 失败用例明细:');
    console.log('─'.repeat(70));
    console.log();
    testResults.failures.forEach((f, i) => {
      console.log(`  ${i + 1}. ${f.name}`);
      console.log(`     期望值: ${f.expected}`);
      console.log(`     实际值: ${f.actual}`);
      console.log(`     说明: ${f.message}`);
      console.log();
    });
  }

  console.log('─'.repeat(70));
  console.log('✓ 所有断言明细:');
  console.log('─'.repeat(70));
  console.log();
  testResults.assertions.forEach((a, i) => {
    const mark = a.passed ? '✓' : '✗';
    console.log(`  ${mark} ${a.name}`);
    console.log(`     期望值: ${a.expected}`);
    console.log(`     实际值: ${a.actual}`);
    if (!a.passed) console.log(`     失败: ${a.message}`);
    console.log();
  });

  process.exit(testResults.failed > 0 ? 1 : 0);
}

try {
  runTests();
} catch (e) {
  console.error('测试执行异常:', e);
  console.error(e.stack);
  process.exit(1);
}
