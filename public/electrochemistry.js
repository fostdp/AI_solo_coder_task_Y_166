const Electrochemistry = (function() {
  const R = 8.314;
  const F = 96485;
  const T_REF = 298.15;

  const MATERIALS = {
    Mg: {
      name: 'Magnesium',
      atomicWeight: 24.305,
      density: 1.738,
      valence: 2,
      E0: -2.37,
      i0: 1e-7,
      alpha_a: 0.5
    },
    Fe: {
      name: 'Iron',
      atomicWeight: 55.845,
      density: 7.874,
      valence: 2,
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
      const count = Math.floor(20 + this.ironContent * 500);
      this.impurityPhases = [];
      
      for (let i = 0; i < count; i++) {
        const phase = new ImpurityPhase({
          x: Math.random(),
          y: Math.random(),
          radius: 0.5 + Math.random() * 2.0,
          type: 'Fe',
          active: true
        });
        this.impurityPhases.push(phase);
      }
    }

    _initPassiveFilm() {
      this.passiveFilm = new PassiveFilm({
        temperature: this.temperature,
        chloride: this.chloride,
        ph: this.ph
      });
    }

    update(params = {}) {
      Object.assign(this, params);
      this.passiveFilm.update({
        temperature: this.temperature,
        chloride: this.chloride,
        ph: this.ph
      });
    }

    getEquilibriumPotential(reaction) {
      const T = this.temperature;
      switch (reaction) {
        case 'Mg':
          return MATERIALS.Mg.E0;
        case 'H2':
          return -0.0591 * this.ph;
        case 'Fe':
          return MATERIALS.Fe.E0;
        default:
          return 0;
      }
    }

    butlerVolmer(E, Eeq, alpha, i0, n = 2) {
      const T = this.temperature;
      const factor = (n * F) / (R * T);
      const eta = E - Eeq;
      
      const anodic = i0 * Math.exp(alpha * factor * eta);
      const cathodic = -i0 * Math.exp(-(1 - alpha) * factor * eta);
      
      return anodic + cathodic;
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
        currentDensity: i_corr / anodeArea,
        totalCurrent: i_corr,
        enhancement: enhancement
      };
    }

    getImpurityDensityInRegion(x, y, radius) {
      let count = 0;
      for (const phase of this.impurityPhases) {
        const dx = phase.x - x;
        const dy = phase.y - y;
        if (dx * dx + dy * dy < radius * radius) {
          count++;
        }
      }
      return count / (Math.PI * radius * radius);
    }

    getLocalGalvanicFactor(x, y, searchRadius = 0.1) {
      const localDensity = this.getImpurityDensityInRegion(x, y, searchRadius);
      const avgDensity = this.impurityPhases.length;
      
      const ratio = localDensity * Math.PI * searchRadius * searchRadius;
      
      const baseFactor = 1 + 2.5 * (this.ironContent / 0.01 - 1) / (this.ironContent / 0.01 + 1);
      const localFactor = baseFactor * (1 + ratio * 0.5);
      
      return Math.max(0.3, Math.min(3.5, localFactor));
    }

    calcPitGrowthRate(pitState, dt) {
      const localGalvFactor = this.getLocalGalvanicFactor(pitState.x, pitState.y, 0.15);
      
      const baseCorrosionRate = this.calcOverallCorrosionRate();
      
      const filmFactor = this.passiveFilm.getLocalProtectionFactor(pitState);
      
      const localRate = baseCorrosionRate * localGalvFactor * filmFactor;
      
      const pitArea = Math.PI * pitState.radius * pitState.radius;
      const volumeRate = localRate * pitArea * dt * 0.001;
      
      return {
        radialGrowth: Math.sqrt(volumeRate / (Math.PI * 0.5)) * 0.3,
        depthGrowth: volumeRate / pitArea * 0.5,
        localGalvanicFactor: localGalvFactor,
        filmProtection: filmFactor
      };
    }

    calcOverallCorrosionRate() {
      const E_corr = this.calcCorrosionPotential('Mg', 'H2', 1, 1);
      const i_corr = this.calcCorrosionCurrent(E_corr, 'Mg', 1);
      
      const Mg = MATERIALS.Mg;
      const equivWeight = Mg.atomicWeight / Mg.valence;
      const corrosionRate_mmpy = (3.27e-3 * Math.abs(i_corr) * equivWeight) / Mg.density;
      
      const clFactor = 0.1 + this.chloride * 0.8;
      const phAcidFactor = this.ph < 4 ? (4 - this.ph) * 0.5 + 1 : 1;
      
      let rate = corrosionRate_mmpy * 1000 * clFactor * phAcidFactor;
      
      const avgGalvFactor = 1 + 2.5 * (this.ironContent / 0.01 - 1) / (this.ironContent / 0.01 + 1);
      rate *= Math.max(0.3, Math.min(3.5, avgGalvFactor));
      
      const passivationFactor = this.passiveFilm.getOverallProtectionFactor();
      rate *= passivationFactor;
      
      return Math.min(rate, 12);
    }

    calcHydrogenEvolutionRate(i_corr) {
      const H2_mol_per_s = Math.abs(i_corr) / (2 * F);
      return H2_mol_per_s * MATERIALS.H2.molarVolume;
    }

    getImpurityPhaseSummary() {
      const active = this.impurityPhases.filter(p => p.active).length;
      return {
        total: this.impurityPhases.length,
        active,
        avgRadius: this.impurityPhases.reduce((s, p) => s + p.radius, 0) / this.impurityPhases.length
      };
    }
  }

  class ImpurityPhase {
    constructor(params) {
      this.x = params.x;
      this.y = params.y;
      this.radius = params.radius;
      this.type = params.type || 'Fe';
      this.active = params.active !== false;
      this.age = 0;
    }

    update(dt, environment) {
      this.age += dt;
      
      if (environment.ph > 12 && this.active) {
        const dissolutionRate = 0.01 * (environment.ph - 12);
        this.radius -= dissolutionRate * dt;
        if (this.radius < 0.1) {
          this.active = false;
        }
      }
    }

    getCathodicEfficiency(environment) {
      if (!this.active) return 0;
      
      const clFactor = 1 + environment.chloride * 0.5;
      const sizeFactor = Math.min(1, this.radius / 2);
      
      return clFactor * sizeFactor;
    }
  }

  class PassiveFilm {
    constructor(params) {
      this.temperature = params.temperature || 298.15;
      this.chloride = params.chloride || 0.5;
      this.ph = params.ph || 7.0;
      
      this.nominalThickness = 0;
      this.stability = 1;
      this.ionFlux = {
        mg2plus_out: 0,
        ohminus_in: 0,
        clminus_in: 0
      };
      
      this.defects = [];
      
      this._updateFilmState();
    }

    update(params) {
      Object.assign(this, params);
      this._updateFilmState();
      this._updateIonFlux();
      this._updateDefects();
    }

    _updateFilmState() {
      if (this.ph >= 9.5) {
        const maxThickness = Math.min(50, (this.ph - 9.5) * 8.0);
        const clDamage = Math.min(1, this.chloride * 0.35);
        const repairEfficiency = 0.85;
        
        this.stability = repairEfficiency * (1 - clDamage);
        this.nominalThickness = maxThickness * this.stability;
      } else {
        this.nominalThickness = 0;
        this.stability = 1;
      }
      
      if (this.ph >= 11.5) {
        const aluminateDissolution = (this.ph - 11.5) * 0.15;
        this.nominalThickness *= (1 - aluminateDissolution * 0.5);
        this.stability *= (1 - aluminateDissolution);
      }
    }

    _updateIonFlux() {
      if (this.nominalThickness <= 0) {
        this.ionFlux = { mg2plus_out: 0, ohminus_in: 0, clminus_in: 0 };
        return;
      }
      
      const T = this.temperature;
      const potentialGrad = 0.1;
      
      const D_Mg = 1e-12 * Math.exp(-0.3 / (R * T / F));
      const D_OH = 5e-12 * Math.exp(-0.2 / (R * T / F));
      const D_Cl = 2e-12 * Math.exp(-0.25 / (R * T / F));
      
      const thickness = Math.max(1e-9, this.nominalThickness * 1e-9);
      
      this.ionFlux.mg2plus_out = D_Mg * potentialGrad / thickness;
      this.ionFlux.ohminus_in = D_OH * (1e-7 * Math.pow(10, this.ph - 7)) / thickness;
      this.ionFlux.clminus_in = D_Cl * this.chloride / thickness;
    }

    _updateDefects() {
      const clDamageThreshold = 0.001 * this.chloride;
      
      if (Math.random() < clDamageThreshold && this.nominalThickness > 5) {
        this.defects.push({
          x: Math.random(),
          y: Math.random(),
          size: 0.5 + Math.random() * 1.5,
          severity: 0.3 + Math.random() * 0.7,
          age: 0,
          repairing: false
        });
      }
      
      for (let i = this.defects.length - 1; i >= 0; i--) {
        const d = this.defects[i];
        d.age += 0.01;
        
        if (!d.repairing && d.age > 0.5 && Math.random() < 0.1 * this.stability) {
          d.repairing = true;
        }
        
        if (d.repairing) {
          d.severity -= 0.02 * this.stability;
          if (d.severity <= 0) {
            this.defects.splice(i, 1);
          }
        }
      }
      
      if (this.defects.length > 50) {
        this.defects = this.defects.slice(-50);
      }
    }

    getLocalProtectionFactor(pitState) {
      if (this.nominalThickness <= 0) return 1;
      
      let defectInfluence = 0;
      for (const d of this.defects) {
        const dx = d.x - pitState.x;
        const dy = d.y - pitState.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.1) {
          defectInfluence += d.severity * (1 - dist / 0.1);
        }
      }
      
      const baseProtection = Math.exp(-this.nominalThickness / 18);
      const defectFactor = 1 + defectInfluence * 2;
      
      return Math.min(1, baseProtection * defectFactor);
    }

    getOverallProtectionFactor() {
      if (this.nominalThickness <= 0) return 1;
      
      const baseProtection = Math.exp(-this.nominalThickness / 18);
      const defectFactor = 1 + this.defects.length * 0.01;
      
      return Math.min(1, baseProtection * defectFactor);
    }

    getRepairRate() {
      if (this.nominalThickness <= 0) return 0;
      
      const repairFlux = this.ionFlux.mg2plus_out * 0.1 + this.ionFlux.ohminus_in * 0.05;
      return repairFlux * this.stability * 1e9;
    }

    getBreakdownProbability() {
      if (this.nominalThickness <= 0) return 0;
      
      const clEffect = this.chloride * 0.02;
      const thicknessEffect = Math.exp(-this.nominalThickness / 10);
      const defectEffect = this.defects.length * 0.005;
      
      return Math.min(0.1, clEffect * thicknessEffect * (1 + defectEffect));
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

  return {
    ElectrochemicalSystem,
    ImpurityPhase,
    PassiveFilm,
    LocalPitState,
    MATERIALS,
    constants: { R, F, T_REF }
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Electrochemistry;
}
