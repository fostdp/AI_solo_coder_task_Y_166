const MATERIALS = {
  Mg: {
    name: 'Magnesium',
    molarMass: 24.305,
    density: 1.738,
    E0: -2.37,
    i0: 1e-6,
    alpha_a: 0.4,
    alpha_c: 0.5
  },
  Fe: {
    name: 'Iron',
    molarMass: 55.845,
    density: 7.87,
    E0: -0.44,
    i0: 1e-6,
    alpha_c: 0.5
  },
  H2: {
    name: 'Hydrogen',
    molarVolume: 22400,
    E0: 0.0,
    i0_ref: 5e-8,
    alpha_c: 0.5
  }
};

const R = 8.314;
const F = 96485;

class ImpurityPhase {
  constructor(x, y, radius, type = 'Fe') {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.type = type;
    this.active = Math.random() > 0.1;
    this.cathodicArea = Math.PI * radius * radius;
  }

  getCathodicActivity() {
    return this.active ? this.cathodicArea * 0.8 : 0;
  }
}

class PassiveFilm {
  constructor(params = {}) {
    this.ph = params.ph || 7.0;
    this.chloride = params.chloride || 0.5;
    this.temperature = params.temperature || 298.15;
    this.nominalThickness = 0;
    this.stability = 1;
    this.defects = [];
    this.ionFlux = { mg2plus_out: 0, ohminus_in: 0, clminus_in: 0 };

    this._calcFilmProperties();
  }

  _calcFilmProperties() {
    if (this.ph >= 9.5) {
      const excessOH = Math.pow(10, this.ph - 9.5);
      this.nominalThickness = Math.min(30, 2 + excessOH * 8);
    } else if (this.ph >= 8.5) {
      this.nominalThickness = (this.ph - 8.5) * 2;
    } else {
      this.nominalThickness = 0;
    }

    let stability = 1.0;
    if (this.ph < 4) {
      stability *= Math.exp(-(4 - this.ph) * 0.8);
    }
    if (this.ph > 10.5) {
      stability *= 0.8;
    }
    stability *= Math.exp(-this.chloride * 0.5);
    this.stability = Math.max(0.05, Math.min(1, stability));

    this._updateIonFlux();
  }

  _updateIonFlux() {
    const baseFlux = 1e-10 * Math.exp(this.chloride * 2);
    this.ionFlux.mg2plus_out = baseFlux * (1 - this.stability * 0.9);
    this.ionFlux.ohminus_in = baseFlux * 0.5 * Math.pow(10, this.ph - 7);
    this.ionFlux.clminus_in = baseFlux * this.chloride * 0.8;
  }

  update(params = {}) {
    if (params.ph != null) this.ph = params.ph;
    if (params.chloride != null) this.chloride = params.chloride;
    if (params.temperature != null) this.temperature = params.temperature;

    this._calcFilmProperties();

    if (this.nominalThickness > 0 && this.chloride > 0.1) {
      const defectProb = this.chloride * 0.01 * (1 - this.stability);
      if (Math.random() < defectProb && this.defects.length < 50) {
        this.defects.push({
          x: Math.random(), y: Math.random(),
          size: 0.01 + Math.random() * 0.05,
          severity: 0.3 + Math.random() * 0.7,
          active: true,
          repairing: false,
          age: 0
        });
      }
    }

    this.defects.forEach(defect => {
      defect.age += 0.05;
      if (!defect.repairing && this.stability > 0.3) {
        if (Math.random() < 0.01 * this.stability) {
          defect.repairing = true;
        }
      }
      if (defect.repairing) {
        defect.severity = Math.max(0, defect.severity - 0.02);
        if (defect.severity < 0.1) {
          defect.active = false;
        }
      }
    });

    this.defects = this.defects.filter(d => d.active);
  }

  getEffectiveThickness() {
    if (this.nominalThickness === 0) return 0;
    const activeDefects = this.defects.filter(d => d.active && !d.repairing);
    const defectArea = activeDefects.reduce((sum, d) => sum + d.size * d.severity, 0);
    return Math.max(0, this.nominalThickness * (1 - defectArea * 0.5));
  }

  getRepairRate() {
    const repairing = this.defects.filter(d => d.repairing);
    if (repairing.length === 0) return 0;
    const avgSeverity = repairing.reduce((sum, d) => sum + d.severity, 0) / repairing.length;
    return avgSeverity * this.stability * 0.1;
  }

  getBreakdownProbability() {
    if (this.nominalThickness === 0) return 0;
    const activeDefects = this.defects.filter(d => d.active && !d.repairing);
    return Math.min(0.1, activeDefects.length * 0.01 * (1 - this.stability));
  }

  getOverallProtectionFactor() {
    if (this.nominalThickness === 0) return 1;
    const effective = this.getEffectiveThickness();
    const protection = Math.exp(-effective / 18);
    const breakdown = this.getBreakdownProbability() * 5;
    return Math.max(0.1, Math.min(1, protection + breakdown));
  }
}

class LocalPitState {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 2;
    this.depth = 0;
    this.localPotential = 0;
    this.localCurrent = 0;
    this.passiveFilmStatus = 'intact';
    this.chemistry = {
      ph: 7.0,
      clConcentration: 0.5,
      mg2plus: 0
    };
  }

  update(dt, electrochemSystem) {
    const growth = electrochemSystem.calcPitGrowthRate(this, dt);

    this.radius += growth.radialGrowth;
    this.depth += growth.depthGrowth;

    if (growth.filmProtection < 0.8) {
      this.passiveFilmStatus = 'damaged';
    } else if (growth.filmProtection < 0.5) {
      this.passiveFilmStatus = 'broken';
    } else {
      this.passiveFilmStatus = 'intact';
    }

    this.chemistry.ph = Math.max(3, electrochemSystem.ph - this.depth * 2);
    this.chemistry.clConcentration = electrochemSystem.chloride * (1 + this.depth * 0.5);
    this.chemistry.mg2plus = Math.min(5, this.depth * 2);
  }
}

class ElectrochemicalSystem {
  constructor(params = {}) {
    this.temperature = params.temperature || 298.15;
    this.chloride = params.chloride || 0.5;
    this.ph = params.ph || 7.0;
    this.ironContent = params.ironContent || 0.01;

    this.impurityPhases = [];
    this.passiveFilm = null;
    this.localStates = new Map();

    this._initImpurityPhases();
    this._initPassiveFilm();
  }

  _initImpurityPhases() {
    this.impurityPhases = [];
    const count = Math.floor(15 + this.ironContent * 600);

    for (let i = 0; i < count; i++) {
      const x = Math.random();
      const y = Math.random();
      const r = 0.005 + Math.random() * 0.02 * (0.5 + this.ironContent * 10);
      this.impurityPhases.push(new ImpurityPhase(x, y, r, 'Fe'));
    }
  }

  _initPassiveFilm() {
    this.passiveFilm = new PassiveFilm({
      ph: this.ph,
      chloride: this.chloride,
      temperature: this.temperature
    });
  }

  update(params = {}) {
    if (params.temperature != null) this.temperature = params.temperature;
    if (params.chloride != null) this.chloride = params.chloride;
    if (params.ph != null) this.ph = params.ph;
    if (params.ironContent != null) {
      if (Math.abs(this.ironContent - params.ironContent) > 0.005) {
        this.ironContent = params.ironContent;
        this._initImpurityPhases();
      } else {
        this.ironContent = params.ironContent;
      }
    }
    this.passiveFilm.update({
      ph: this.ph,
      chloride: this.chloride,
      temperature: this.temperature
    });
  }

  getImpurityPhaseSummary() {
    const total = this.impurityPhases.length;
    const active = this.impurityPhases.filter(p => p.active).length;
    const avgRadius = total > 0
      ? this.impurityPhases.reduce((sum, p) => sum + p.radius, 0) / total
      : 0;

    return { total, active, avgRadius, inactive: total - active };
  }

  getLocalGalvanicFactor(x, y, distance = 0.1) {
    let totalActivity = 0;
    let weightedSum = 0;

    this.impurityPhases.forEach(phase => {
      const dx = x - phase.x;
      const dy = y - phase.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < distance + phase.radius * 2) {
        const influence = 1 - dist / (distance + phase.radius * 2);
        totalActivity += phase.getCathodicActivity() * influence;
        weightedSum += influence;
      }
    });

    if (weightedSum === 0) return 1;
    const enhancement = 1 + (totalActivity / weightedSum) * 2.5;
    return Math.max(0.3, Math.min(3.5, enhancement));
  }

  getEquilibriumPotential(reaction) {
    switch (reaction) {
      case 'Mg':
      case 'Mg_dissolution':
        return MATERIALS.Mg.E0;
      case 'H2':
      case 'H2_evolution':
        return MATERIALS.H2.E0 - 0.0591 * this.ph;
      case 'Fe':
        return MATERIALS.Fe.E0;
      default:
        return 0;
    }
  }

  calcExchangeCurrentDensity(reaction, area = 1) {
    const cl = this.chloride;
    const ph = this.ph;

    switch (reaction) {
      case 'Mg_dissolution':
        return MATERIALS.Mg.i0 * (1 + cl * 2.5) * area;
      case 'H2_evolution':
        return MATERIALS.H2.i0_ref * Math.exp(-0.12 * (ph - 7)) * (1 + cl * 0.8) * area;
      default:
        return 1e-7 * area;
    }
  }

  calcCorrosionPotential(anodicRxn, cathodicRxn, anodicArea, cathodicArea) {
    const Eeq_a = this.getEquilibriumPotential(anodicRxn);
    const Eeq_c = this.getEquilibriumPotential(cathodicRxn);
    const i0_a = this.calcExchangeCurrentDensity('Mg_dissolution', anodicArea);
    const i0_c = this.calcExchangeCurrentDensity('H2_evolution', cathodicArea);

    const alpha_a = MATERIALS.Mg.alpha_a;
    const alpha_c = MATERIALS.H2.alpha_c;
    const n = 2;
    const T = this.temperature;

    const E_corr = (alpha_a * Eeq_a + alpha_c * Eeq_c +
      (R * T / (n * F)) * Math.log(i0_c / i0_a)) / (alpha_a + alpha_c);

    return E_corr;
  }

  calcCorrosionCurrent(E_corr, anodicRxn, anodicArea) {
    const Eeq_a = this.getEquilibriumPotential(anodicRxn);
    const i0_a = this.calcExchangeCurrentDensity('Mg_dissolution', anodicArea);
    const alpha_a = MATERIALS.Mg.alpha_a;
    const n = 2;
    const T = this.temperature;

    const i_corr = i0_a * Math.exp((n * alpha_a * F * (E_corr - Eeq_a)) / (R * T));
    return Math.abs(i_corr);
  }

  calcGalvanicCoupling(anodeArea, cathodeArea, distance = 1) {
    const E_corr = this.calcCorrosionPotential('Mg', 'H2', anodeArea, cathodeArea);
    const i_corr = this.calcCorrosionCurrent(E_corr, 'Mg', anodeArea);

    const areaRatio = cathodeArea / anodeArea;
    const distanceFactor = Math.exp(-distance / 10);

    const enhancement = 1 + (areaRatio * 0.8) * distanceFactor;

    return {
      potential: E_corr,
      corrosionCurrent: i_corr,
      enhancement,
      areaRatio
    };
  }

  calcOverallCorrosionRate() {
    const E_corr = this.calcCorrosionPotential('Mg', 'H2', 1, 1);
    const i_corr = this.calcCorrosionCurrent(E_corr, 'Mg', 1);

    let totalCathodicActivity = 0;
    this.impurityPhases.forEach(p => {
      totalCathodicActivity += p.getCathodicActivity();
    });
    const galvanicFactor = 1 + totalCathodicActivity * 1.5;

    const filmProtection = this.passiveFilm.getOverallProtectionFactor();

    const i_overall = i_corr * galvanicFactor * filmProtection;

    const rate = (i_overall * MATERIALS.Mg.molarMass / (2 * F * MATERIALS.Mg.density)) * 3.154e7 * 10;

    return Math.min(12, Math.max(0.001, rate));
  }

  calcPitGrowthRate(pitState, dt = 0.1) {
    const localFactor = this.getLocalGalvanicFactor(pitState.x, pitState.y, 0.15);
    const filmProtection = this.passiveFilm.getOverallProtectionFactor();

    const localClFactor = 1 + (pitState.chemistry.clConcentration - this.chloride) * 2;

    const effectiveRate = this.calcOverallCorrosionRate() * localFactor * localClFactor * (1 - filmProtection * 0.7);

    const depthGrowth = effectiveRate * 0.0001 * dt;
    const radialGrowth = depthGrowth * 0.3;

    return {
      radialGrowth,
      depthGrowth,
      localGalvanicFactor: localFactor,
      filmProtection
    };
  }

  calcHydrogenEvolutionRate(i_corr) {
    const H2_per_A = 1.16e-4;
    return Math.abs(i_corr) * H2_per_A;
  }
}

export {
  ElectrochemicalSystem, ImpurityPhase, PassiveFilm, LocalPitState, MATERIALS, R, F };
