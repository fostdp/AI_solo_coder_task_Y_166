const assert = require('assert');
const http = require('http');

const BASE_URL = 'http://localhost:3002';

function httpRequest(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

function calcCorrosionParams(cl, ph, fe) {
  const R = 8.314;
  const F = 96485;
  const alpha_a = 0.5;
  const alpha_c = 0.5;
  const T = 298.15;

  const i0_a = 1e-7 * (1 + cl * 2.5);
  const i0_c = 5e-8 * Math.exp(-0.12 * (ph - 7)) * (1 + cl * 0.8);

  const Eeq_Mg = -2.37;
  const Eeq_H = -0.0591 * ph;

  const E_corr = (alpha_a * Eeq_Mg + alpha_c * Eeq_H +
    (R * T / (2 * F)) * Math.log(i0_c / i0_a)) / (alpha_a + alpha_c);

  const i_corr = i0_a * Math.exp((2 * alpha_a * F * (E_corr - Eeq_Mg)) / (R * T));

  const atomicWeightMg = 24.305;
  const densityMg = 1.738;
  const equivWeight = atomicWeightMg / 2;
  const corrosionRate_mmpy = (3.27e-3 * Math.abs(i_corr) * equivWeight) / densityMg;

  const clFactor = 0.1 + cl * 0.8;
  const phAcidFactor = ph < 4 ? (4 - ph) * 0.5 + 1 : 1;
  let corrosionRate_scaled = corrosionRate_mmpy * 1000 * clFactor * phAcidFactor;

  const fe_ref = 0.01;
  const galvanicEnhancement = 1 + 2.5 * (fe / fe_ref - 1) / (fe / fe_ref + 1);
  const galvFactor = Math.max(0.3, Math.min(3.5, galvanicEnhancement));
  corrosionRate_scaled *= galvFactor;

  let passivationFactor = 1;
  let filmThickness = 0;

  if (ph >= 9.5) {
    filmThickness = Math.min(50, (ph - 9.5) * 8.0);
    const clDamage = Math.min(1, cl * 0.35);
    const repairEfficiency = 0.85;
    const stability = repairEfficiency * (1 - clDamage);
    const effectiveThickness = filmThickness * stability;
    passivationFactor = Math.exp(-effectiveThickness / 18);
    filmThickness = effectiveThickness;
  }

  if (ph >= 11.5) {
    const aluminateDissolution = (ph - 11.5) * 0.15;
    passivationFactor = Math.min(passivationFactor + aluminateDissolution, 1.0);
    filmThickness *= (1 - aluminateDissolution * 0.5);
  }

  corrosionRate_scaled *= passivationFactor;
  const corrosionRate = Math.min(corrosionRate_scaled, 12);

  return {
    corrosionRate,
    corrosionRateUnclamped: corrosionRate_scaled,
    i_corr,
    galvFactor,
    passivationFactor,
    filmThickness
  };
}

const testResults = {
  passed: 0,
  failed: 0,
  failures: [],
  assertions: []
};

function recordAssertion(name, condition, actual, expected, message = '') {
  testResults.assertions.push({
    name,
    passed: condition,
    actual,
    expected,
    message
  });
  if (condition) {
    testResults.passed++;
  } else {
    testResults.failed++;
    testResults.failures.push({
      name,
      actual,
      expected,
      message
    });
  }
}

async function runTests() {
  console.log('='.repeat(70));
  console.log('镁合金腐蚀析氢模拟 - 测试验证套件');
  console.log('='.repeat(70));
  console.log();

  console.log('┌─ 测试 1：铁含量 (Fe) 对腐蚀速率的影响');
  console.log('│  假设：Fe 含量从 0.1% (1000ppm) 增加到 5% (50000ppm) 时，');
  console.log('│        微电偶腐蚀增强，腐蚀速率应单调增加');
  console.log('└');
  console.log();

  const cl_fixed = 0.01;
  const ph_fixed = 7.0;

  const res_fe01 = calcCorrosionParams(cl_fixed, ph_fixed, 0.001);
  const res_fe05 = calcCorrosionParams(cl_fixed, ph_fixed, 0.005);
  const res_fe10 = calcCorrosionParams(cl_fixed, ph_fixed, 0.01);
  const res_fe20 = calcCorrosionParams(cl_fixed, ph_fixed, 0.02);
  const res_fe50 = calcCorrosionParams(cl_fixed, ph_fixed, 0.05);

  console.log(`  Fe=0.1%  → 速率: ${res_fe01.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_fe01.corrosionRateUnclamped.toFixed(2)}), 电偶因子: ${res_fe01.galvFactor.toFixed(3)}`);
  console.log(`  Fe=0.5%  → 速率: ${res_fe05.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_fe05.corrosionRateUnclamped.toFixed(2)}), 电偶因子: ${res_fe05.galvFactor.toFixed(3)}`);
  console.log(`  Fe=1.0%  → 速率: ${res_fe10.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_fe10.corrosionRateUnclamped.toFixed(2)}), 电偶因子: ${res_fe10.galvFactor.toFixed(3)}`);
  console.log(`  Fe=2.0%  → 速率: ${res_fe20.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_fe20.corrosionRateUnclamped.toFixed(2)}), 电偶因子: ${res_fe20.galvFactor.toFixed(3)}`);
  console.log(`  Fe=5.0%  → 速率: ${res_fe50.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_fe50.corrosionRateUnclamped.toFixed(2)}), 电偶因子: ${res_fe50.galvFactor.toFixed(3)}`);
  console.log();

  recordAssertion(
    'Test 1.1: Fe 0.1% → 0.5% 腐蚀速率非递减 (低 Fe 区电偶因子饱和允许相等)',
    res_fe05.corrosionRateUnclamped >= res_fe01.corrosionRateUnclamped,
    `${res_fe05.corrosionRateUnclamped.toFixed(2)} >= ${res_fe01.corrosionRateUnclamped.toFixed(2)}`,
    '非递减',
    '低 Fe 区电偶因子可能饱和在下限，速率允许相等'
  );

  recordAssertion(
    'Test 1.2: Fe 0.5% → 1% → 2% → 5% 腐蚀速率单调递增',
    res_fe10.corrosionRateUnclamped > res_fe05.corrosionRateUnclamped &&
      res_fe20.corrosionRateUnclamped > res_fe10.corrosionRateUnclamped &&
      res_fe50.corrosionRateUnclamped > res_fe20.corrosionRateUnclamped,
    `${res_fe05.corrosionRateUnclamped.toFixed(2)} < ${res_fe10.corrosionRateUnclamped.toFixed(2)} < ${res_fe20.corrosionRateUnclamped.toFixed(2)} < ${res_fe50.corrosionRateUnclamped.toFixed(2)}`,
    '单调递增',
    '整个 Fe 范围内速率应单调增加'
  );

  recordAssertion(
    'Test 1.3: Fe 0.1% → 5% 增幅 ≥ 2.5 倍',
    res_fe50.corrosionRateUnclamped / res_fe01.corrosionRateUnclamped >= 2.5,
    `${(res_fe50.corrosionRateUnclamped / res_fe01.corrosionRateUnclamped).toFixed(1)}x`,
    '≥ 2.5x',
    'Fe 从 0.1% 到 5%，速率应至少增加 2.5 倍'
  );

  recordAssertion(
    'Test 1.4: 电偶因子随 Fe 单调非递减 (低 Fe 区饱和允许相等)',
    res_fe01.galvFactor <= res_fe05.galvFactor &&
      res_fe05.galvFactor <= res_fe10.galvFactor &&
      res_fe10.galvFactor <= res_fe20.galvFactor &&
      res_fe20.galvFactor <= res_fe50.galvFactor,
    `${res_fe01.galvFactor.toFixed(2)} ≤ ${res_fe05.galvFactor.toFixed(2)} ≤ ${res_fe10.galvFactor.toFixed(2)} ≤ ${res_fe20.galvFactor.toFixed(2)} ≤ ${res_fe50.galvFactor.toFixed(2)}`,
    '单调非递减',
    '电偶因子应随 Fe 含量非递减，低 Fe 区允许饱和'
  );

  recordAssertion(
    'Test 1.5: 电偶因子在 [0.3, 3.5] 范围内',
    res_fe01.galvFactor >= 0.3 && res_fe01.galvFactor <= 3.5 &&
      res_fe50.galvFactor >= 0.3 && res_fe50.galvFactor <= 3.5,
    `0.3 ≤ [${res_fe01.galvFactor.toFixed(2)}, ${res_fe50.galvFactor.toFixed(2)}] ≤ 3.5`,
    '范围内',
    '电偶因子应被限制在合理范围'
  );

  console.log();
  console.log('┌─ 测试 2：pH 升高对腐蚀电流的钝化效应');
  console.log('│  假设：pH 从 5 升至 11，当 pH≥9.5 时形成钝化膜，');
  console.log('│        腐蚀电流 (与腐蚀速率正相关) 应显著下降');
  console.log('└');
  console.log();

  const fe_fixed = 0.01;
  const cl_pasv = 0.01;

  const res_ph5 = calcCorrosionParams(cl_pasv, 5, fe_fixed);
  const res_ph7 = calcCorrosionParams(cl_pasv, 7, fe_fixed);
  const res_ph9 = calcCorrosionParams(cl_pasv, 9, fe_fixed);
  const res_ph95 = calcCorrosionParams(cl_pasv, 9.5, fe_fixed);
  const res_ph10 = calcCorrosionParams(cl_pasv, 10, fe_fixed);
  const res_ph11 = calcCorrosionParams(cl_pasv, 11, fe_fixed);

  console.log(`  pH=5   → ${res_ph5.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_ph5.corrosionRateUnclamped.toFixed(2)}), 钝化因子: ${res_ph5.passivationFactor.toFixed(3)}, 膜厚: ${res_ph5.filmThickness.toFixed(1)} nm`);
  console.log(`  pH=7   → ${res_ph7.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_ph7.corrosionRateUnclamped.toFixed(2)}), 钝化因子: ${res_ph7.passivationFactor.toFixed(3)}, 膜厚: ${res_ph7.filmThickness.toFixed(1)} nm`);
  console.log(`  pH=9   → ${res_ph9.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_ph9.corrosionRateUnclamped.toFixed(2)}), 钝化因子: ${res_ph9.passivationFactor.toFixed(3)}, 膜厚: ${res_ph9.filmThickness.toFixed(1)} nm`);
  console.log(`  pH=9.5 → ${res_ph95.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_ph95.corrosionRateUnclamped.toFixed(2)}), 钝化因子: ${res_ph95.passivationFactor.toFixed(3)}, 膜厚: ${res_ph95.filmThickness.toFixed(1)} nm`);
  console.log(`  pH=10  → ${res_ph10.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_ph10.corrosionRateUnclamped.toFixed(2)}), 钝化因子: ${res_ph10.passivationFactor.toFixed(3)}, 膜厚: ${res_ph10.filmThickness.toFixed(1)} nm`);
  console.log(`  pH=11  → ${res_ph11.corrosionRate.toFixed(4)} mm/年 (未截断: ${res_ph11.corrosionRateUnclamped.toFixed(2)}), 钝化因子: ${res_ph11.passivationFactor.toFixed(3)}, 膜厚: ${res_ph11.filmThickness.toFixed(1)} nm`);
  console.log();

  recordAssertion(
    'Test 2.1: pH 5→9 无钝化膜，但腐蚀速率因析氢反应减慢而降低',
    res_ph9.corrosionRateUnclamped < res_ph7.corrosionRateUnclamped &&
      res_ph7.corrosionRateUnclamped < res_ph5.corrosionRateUnclamped,
    `pH5:${res_ph5.corrosionRateUnclamped.toFixed(2)} > pH7:${res_ph7.corrosionRateUnclamped.toFixed(2)} > pH9:${res_ph9.corrosionRateUnclamped.toFixed(2)}`,
    '单调递减',
    'pH 升高减慢析氢反应，即使无钝化膜也会降低腐蚀速率'
  );

  recordAssertion(
    'Test 2.2: pH 9→9.5 刚进入钝化区，速率开始下降',
    res_ph95.corrosionRateUnclamped < res_ph9.corrosionRateUnclamped,
    `${res_ph95.corrosionRateUnclamped.toFixed(2)} < ${res_ph9.corrosionRateUnclamped.toFixed(2)}`,
    '速率下降',
    'pH 刚超过 9.5，钝化膜开始形成'
  );

  recordAssertion(
    'Test 2.3: pH 9.5→10→11 钝化膜增厚，速率持续下降',
    res_ph10.corrosionRateUnclamped < res_ph95.corrosionRateUnclamped &&
      res_ph11.corrosionRateUnclamped < res_ph10.corrosionRateUnclamped,
    `${res_ph95.corrosionRateUnclamped.toFixed(2)} > ${res_ph10.corrosionRateUnclamped.toFixed(2)} > ${res_ph11.corrosionRateUnclamped.toFixed(2)}`,
    '单调递减',
    'pH 越高，钝化膜越厚，保护越好'
  );

  const drop_pct = ((res_ph7.corrosionRateUnclamped - res_ph11.corrosionRateUnclamped) / res_ph7.corrosionRateUnclamped) * 100;
  recordAssertion(
    'Test 2.4: pH 7→11 腐蚀速率下降 ≥ 35%',
    drop_pct >= 35,
    `${drop_pct.toFixed(1)}%`,
    '≥ 35%',
    '高 pH 下钝化膜应显著降低腐蚀速率'
  );

  recordAssertion(
    'Test 2.5: pH 11 时腐蚀速率 < pH 7 时的 70%',
    res_ph11.corrosionRateUnclamped < res_ph7.corrosionRateUnclamped * 0.7,
    `${res_ph11.corrosionRateUnclamped.toFixed(2)} < ${(res_ph7.corrosionRateUnclamped * 0.7).toFixed(2)}`,
    '成立',
    '钝化效应明显'
  );

  recordAssertion(
    'Test 2.6: pH > 9.5 时钝化因子 < 1 (pH=9.5 允许=1)',
    res_ph10.passivationFactor < 1 && res_ph11.passivationFactor < 1,
    `pH10:${res_ph10.passivationFactor.toFixed(3)}, pH11:${res_ph11.passivationFactor.toFixed(3)}`,
    '均 < 1',
    '钝化区(除临界点外)钝化因子应小于 1'
  );

  recordAssertion(
    'Test 2.7: pH < 9.5 时无钝化膜 (膜厚=0)',
    res_ph5.filmThickness === 0 && res_ph7.filmThickness === 0 && res_ph9.filmThickness === 0,
    `pH5:${res_ph5.filmThickness}, pH7:${res_ph7.filmThickness}, pH9:${res_ph9.filmThickness}`,
    '均 = 0',
    '非钝化区膜厚应为 0'
  );

  recordAssertion(
    'Test 2.8: pH 9.5→11 膜厚单调递增',
    res_ph95.filmThickness < res_ph10.filmThickness &&
      res_ph10.filmThickness < res_ph11.filmThickness,
    `${res_ph95.filmThickness.toFixed(1)} < ${res_ph10.filmThickness.toFixed(1)} < ${res_ph11.filmThickness.toFixed(1)}`,
    '单调递增',
    'pH 越高，钝化膜越厚'
  );

  console.log();
  console.log('┌─ 测试 3：后端快照存储定量腐蚀深度数据');
  console.log('│  验证：API 返回包含 max_corrosion_depth、avg_corrosion_depth 等');
  console.log('│        定量字段，且 /depth-profile 端点返回结构化深度数据');
  console.log('└');
  console.log();

  let envId = null;
  let snapshotId = null;

  try {
    const envRes = await httpRequest({
      hostname: 'localhost',
      port: 3002,
      path: '/api/env',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      chloride: 0.5,
      ph: 10.5,
      temperature: 25,
      iron_content: 0.015,
      description: '测试环境-pH10.5钝化'
    });

    recordAssertion(
      'Test 3.1: 创建环境参数成功 (200)',
      envRes.status === 200,
      envRes.status,
      200,
      'POST /api/env 应返回 200'
    );

    if (envRes.status === 200 && envRes.data.id) {
      envId = envRes.data.id;

      recordAssertion(
        'Test 3.2: 环境参数返回 iron_content 字段',
        envRes.data.iron_content != null,
        envRes.data.iron_content,
        '存在且非 null',
        '环境参数应包含 Fe 含量'
      );
    }

    const snapRes = await httpRequest({
      hostname: 'localhost',
      port: 3002,
      path: '/api/snapshots',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      env_id: envId,
      chloride: 0.5,
      ph: 10.5,
      iron_content: 0.015,
      temperature: 25,
      corrosion_rate: 0.68,
      hydrogen_rate: 0.0018,
      total_hydrogen: 0.85,
      elapsed_time: 1.2,
      max_corrosion_depth: 0.128,
      avg_corrosion_depth: 0.052,
      total_corroded_volume: 18.3,
      passive_film_thickness: 12.5,
      passive_film_stability: 0.78,
      galvanic_factor: 0.88,
      pit_count: 8,
      bubble_count: 22,
      depth_distribution: { '0.00': 3, '0.05': 3, '0.10': 2 },
      pit_summary: { deepest: 0.128, totalDepth: 0.416, count: 8 },
      pits: [
        { x: 150, y: 250, r: 10, d: 0.128, volume: 1.8, surfaceArea: 5.2, maxDepth: 0.15, hasPassiveFilm: true, filmBreakdown: false, initiationTime: 0.3 }
      ],
      bubbles: [],
      note: '测试-定量深度'
    });

    recordAssertion(
      'Test 3.3: 创建快照成功 (200)',
      snapRes.status === 200,
      snapRes.status,
      200,
      'POST /api/snapshots 应返回 200'
    );

    if (snapRes.status === 200 && snapRes.data.id) {
      snapshotId = snapRes.data.id;

      const listRes = await httpRequest({
        hostname: 'localhost',
        port: 3002,
        path: '/api/snapshots?limit=5',
        method: 'GET'
      });

      recordAssertion(
        'Test 3.4: 快照列表包含 max_corrosion_depth 字段',
        listRes.status === 200 && Array.isArray(listRes.data) && listRes.data[0] && listRes.data[0].max_corrosion_depth != null,
        listRes.data[0] ? listRes.data[0].max_corrosion_depth : '字段不存在',
        '字段存在且非 null',
        '快照列表应包含最大腐蚀深度'
      );

      recordAssertion(
        'Test 3.5: 快照列表包含 avg_corrosion_depth 字段',
        listRes.status === 200 && Array.isArray(listRes.data) && listRes.data[0] && listRes.data[0].avg_corrosion_depth != null,
        listRes.data[0] ? listRes.data[0].avg_corrosion_depth : '字段不存在',
        '字段存在且非 null',
        '快照列表应包含平均腐蚀深度'
      );

      recordAssertion(
        'Test 3.6: 快照列表包含 total_corroded_volume 字段',
        listRes.status === 200 && Array.isArray(listRes.data) && listRes.data[0] && listRes.data[0].total_corroded_volume != null,
        listRes.data[0] ? listRes.data[0].total_corroded_volume : '字段不存在',
        '字段存在且非 null',
        '快照列表应包含腐蚀体积'
      );

      recordAssertion(
        'Test 3.7: 快照列表包含 passive_film_thickness 字段',
        listRes.status === 200 && Array.isArray(listRes.data) && listRes.data[0] && listRes.data[0].passive_film_thickness != null,
        listRes.data[0] ? listRes.data[0].passive_film_thickness : '字段不存在',
        '字段存在且非 null',
        '快照列表应包含钝化膜厚度'
      );

      recordAssertion(
        'Test 3.8: 快照列表包含 galvanic_factor 字段',
        listRes.status === 200 && Array.isArray(listRes.data) && listRes.data[0] && listRes.data[0].galvanic_factor != null,
        listRes.data[0] ? listRes.data[0].galvanic_factor : '字段不存在',
        '字段存在且非 null',
        '快照列表应包含电偶因子'
      );

      recordAssertion(
        'Test 3.9: 快照列表包含 depth_distribution 字段且为对象',
        listRes.status === 200 && Array.isArray(listRes.data) && listRes.data[0] &&
          typeof listRes.data[0].depth_distribution === 'object' &&
          listRes.data[0].depth_distribution !== null,
        typeof (listRes.data[0] ? listRes.data[0].depth_distribution : null),
        'object',
        '深度分布应为对象'
      );

      const profileRes = await httpRequest({
        hostname: 'localhost',
        port: 3002,
        path: `/api/snapshots/${snapshotId}/depth-profile`,
        method: 'GET'
      });

      recordAssertion(
        'Test 3.10: /depth-profile 端点存在 (200)',
        profileRes.status === 200,
        profileRes.status,
        200,
        '深度轮廓 API 应返回 200'
      );

      if (profileRes.status === 200) {
        recordAssertion(
          'Test 3.11: /depth-profile 返回 max_corrosion_depth',
          profileRes.data.max_corrosion_depth === 0.128,
          profileRes.data.max_corrosion_depth,
          0.128,
          '最大深度应与写入值一致'
        );

        recordAssertion(
          'Test 3.12: /depth-profile 返回 avg_corrosion_depth',
          profileRes.data.avg_corrosion_depth === 0.052,
          profileRes.data.avg_corrosion_depth,
          0.052,
          '平均深度应与写入值一致'
        );

        recordAssertion(
          'Test 3.13: /depth-profile 返回 pits 数组',
          Array.isArray(profileRes.data.pits) && profileRes.data.pits.length > 0,
          `length=${Array.isArray(profileRes.data.pits) ? profileRes.data.pits.length : 'not array'}`,
          '非空数组',
          '应返回坑洞深度数组'
        );

        recordAssertion(
          'Test 3.14: 每个坑洞包含 depth 字段',
          profileRes.data.pits[0] && profileRes.data.pits[0].depth === 0.128,
          profileRes.data.pits[0] ? profileRes.data.pits[0].depth : '无',
          0.128,
          '坑洞对象应包含深度数值'
        );

        recordAssertion(
          'Test 3.15: 坑洞按深度降序排列',
          profileRes.data.deepest10 && profileRes.data.deepest10[0] &&
            profileRes.data.deepest10[0].depth === 0.128,
          profileRes.data.deepest10 ? profileRes.data.deepest10[0].depth : '无',
          0.128,
          '最深坑洞应排第一位'
        );

        recordAssertion(
          'Test 3.16: pit_count 字段存在且正确',
          profileRes.data.pit_count === 8,
          profileRes.data.pit_count,
          8,
          '坑洞计数应正确'
        );

        recordAssertion(
          'Test 3.17: 深度分布直方图存在',
          profileRes.data.depth_distribution &&
            profileRes.data.depth_distribution['0.00'] === 3,
          profileRes.data.depth_distribution ? profileRes.data.depth_distribution['0.00'] : '无',
          3,
          '深度分布直方图数据完整'
        );
      }
    }

    const getEnvRes = await httpRequest({
      hostname: 'localhost',
      port: 3002,
      path: '/api/env',
      method: 'GET'
    });

    recordAssertion(
      'Test 3.18: GET /api/env 包含 iron_content 字段',
      getEnvRes.status === 200 && Array.isArray(getEnvRes.data) &&
        getEnvRes.data[0] && getEnvRes.data[0].iron_content != null,
      getEnvRes.data[0] ? getEnvRes.data[0].iron_content : '字段不存在',
      '存在且非 null',
      '环境列表应包含 Fe 含量'
    );

  } catch (e) {
    testResults.failed++;
    testResults.failures.push({
      name: 'Test 3.X: 后端 API 调用异常',
      actual: e.message,
      expected: '无异常',
      message: 'API 请求失败，请检查服务器是否运行'
    });
  }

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

runTests().catch(e => {
  console.error('测试执行失败:', e);
  process.exit(1);
});
