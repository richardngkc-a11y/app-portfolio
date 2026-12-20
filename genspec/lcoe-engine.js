/* GenSpec energy economics. Money is expressed in a single user-selected currency.
 * Input rate fields ending in Pct use percentage points. Output rates are fractions.
 */
(function (root) {
  'use strict';

  const HOURS_PER_YEAR = 8760;
  const MJ_PER_KWH = 3.6;
  const MJ_PER_MMBTU = 1055.06;
  const depreciationTables = {
    macrs5: [20, 32, 19.2, 11.52, 11.52, 5.76],
    macrs15: [5, 9.5, 8.55, 7.7, 6.93, 6.23, 5.9, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 2.95],
  };

  function example() {
    // Fictional Singapore diesel project. Fuel price and equipment costs are assumptions.
    return {
      years: 20, capacityKw: 1200, capacityFactorPct: 36, fuelMode: 'heatRate',
      heatRate: 9, efficiencyPct: 40, fuelUnit: 'L', heatingValue: 36, fuelPrice: 1.50,
      capitalPerKw: 850, fixedPerKwYear: 24, variablePerKwh: 0.024,
      inflationPct: 2, taxPct: 0, equityReturnPct: 9, debtPct: 40, interestPct: 5,
      constructionRatePct: 4, depreciation: 'none', ccaPct: 20, depreciationPct: [],
      constructionDrawPct: [100], capexOverride: null, opexOverride: null,
      fuelOverride: null, fcrOverridePct: null, yearlyOverrides: {},
    };
  }

  function number(value) {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value.trim() !== '') return Number(value);
    return NaN;
  }

  function present(value) {
    return value !== null && value !== undefined && value !== '';
  }

  function validate(input) {
    const errors = [];
    if (!input || typeof input !== 'object') return ['Enter project assumptions to calculate LCOE.'];

    function field(key, label, valid, requirement) {
      const value = number(input[key]);
      if (!Number.isFinite(value) || !valid(value)) errors.push(label + ' ' + requirement + '.');
    }
    function positive(key, label) {
      field(key, label, n => n > 0, 'must be greater than zero');
    }
    function nonnegative(key, label) {
      field(key, label, n => n >= 0, 'must be zero or greater');
    }
    const percent = n => n >= 0 && n <= 100;
    field('years', 'Project life', n => Number.isInteger(n) && n >= 1 && n <= 100,
      'must be a whole number between 1 and 100 years');
    positive('capacityKw', 'Rated electrical power');
    field('capacityFactorPct', 'Capacity factor', n => n > 0 && n <= 100, 'must be above 0% and at most 100%');
    if (input.fuelMode === 'heatRate') {
      field('heatRate', 'Heat rate', n => n >= MJ_PER_KWH, 'must be at least 3.6 MJ per kWh for a thermal generator');
    } else if (input.fuelMode === 'efficiency') {
      field('efficiencyPct', 'Electrical efficiency', n => n > 0 && n <= 100, 'must be above 0% and at most 100%');
    } else {
      errors.push('Choose heat rate or conversion efficiency as the fuel method.');
    }
    if (typeof input.fuelUnit !== 'string' || !input.fuelUnit.trim()) errors.push('Specify the fuel commodity unit.');
    positive('heatingValue', 'Fuel heating value');
    nonnegative('fuelPrice', 'Fuel price');
    nonnegative('capitalPerKw', 'Installed capital cost per kW');
    nonnegative('fixedPerKwYear', 'Fixed operating cost per kW per year');
    nonnegative('variablePerKwh', 'Variable operating cost per kWh');
    for (const [key, label] of [['inflationPct', 'Inflation'], ['equityReturnPct', 'Nominal equity return'],
      ['interestPct', 'Nominal debt interest'], ['constructionRatePct', 'Construction interest']]) {
      field(key, label, n => n > -100, 'must exceed −100%');
    }
    field('taxPct', 'Effective tax rate', n => n >= 0 && n < 100, 'must be at least 0% and below 100%');
    field('debtPct', 'Debt share', percent, 'must be from 0% to 100%');
    if (!['none','macrs5','macrs15','cca','custom'].includes(input.depreciation)) errors.push('Choose a depreciation schedule.');
    if (input.depreciation === 'cca') field('ccaPct', 'CCA rate', percent, 'must be from 0% to 100%');

    function schedule(values, maxYears, label, fullAllocation) {
      if (!Array.isArray(values) || !values.length || values.length > maxYears) {
        errors.push(label + ' requires between 1 and ' + maxYears + ' entries.');
        return;
      }
      const shares = Array.from(values, number);
      if (shares.some(n => !Number.isFinite(n) || !percent(n))) {
        errors.push(label + ' must contain percentages from 0 to 100.');
        return;
      }
      const total = shares.reduce((sum, n) => sum + n, 0);
      if (fullAllocation && Math.abs(total - 100) > 0.00001) errors.push(label + ' must add up to 100%.');
      if (!fullAllocation && total > 100.00001) errors.push(label + ' must add up to at most 100%.');
    }
    if (input.depreciation === 'custom') schedule(input.depreciationPct, 20, 'Custom depreciation', false);
    schedule(input.constructionDrawPct, 11, 'Construction draw schedule', true);

    for (const [key,label] of [['capexOverride','Total capital cost override'], ['opexOverride','Annual operating cost override'],
      ['fuelOverride','Annual fuel cost override'], ['fcrOverridePct','Fixed charge rate override']]) {
      if (present(input[key])) nonnegative(key, label);
    }
    const overrides = input.yearlyOverrides ?? {};
    if (typeof overrides !== 'object' || Array.isArray(overrides)) return errors.concat('Use year-by-year expense or generation overrides.');
    for (const [key, row] of Object.entries(overrides)) {
      const year = Number(key);
      if (!Number.isInteger(year) || String(year) !== key || year < 0 || year > 100) {
        errors.push('Year ' + key.slice(0,12) + ' is outside the supported range of years 0 to 100.');
        continue;
      }
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        errors.push('Check the override for year ' + key + '.');
        continue;
      }
      if (present(row.generation) && (!Number.isFinite(number(row.generation)) || number(row.generation) < 0)) {
        errors.push('Year ' + key + ' generation must be zero or greater.');
      }
      if (present(row.expense) && !Number.isFinite(number(row.expense))) errors.push('Enter a valid expense for year ' + key + '.');
    }
    return errors;
  }

  function depreciationClaims(input) {
    if (input.depreciation === 'none') return [];
    if (input.depreciation === 'custom') return input.depreciationPct.map(n => number(n) / 100);
    if (input.depreciation === 'cca') {
      const rate = number(input.ccaPct) / 100;
      let balance = 1;
      return Array.from({length:20}, (_, index) => {
        const claim = balance * rate * (index === 0 ? 0.5 : 1);
        balance -= claim;
        return claim;
      });
    }
    return depreciationTables[input.depreciation].map(n => n / 100);
  }

  function calculate(input) {
    const errors = validate(input);
    if (errors.length) return {ok: false, errors};
    const value = key => number(input[key]);
    const rate = key => value(key) / 100;
    const selected = (override, baseline) => present(input[override]) ? value(override) : baseline;

    const years = value('years');
    const annualKWh = HOURS_PER_YEAR * value('capacityKw') * rate('capacityFactorPct');
    const effectiveHeatRate = input.fuelMode === 'efficiency' ? MJ_PER_KWH / rate('efficiencyPct') : value('heatRate');
    const annualFuelMJ = annualKWh * effectiveHeatRate;
    const annualFuelUnits = annualFuelMJ / value('heatingValue');
    const capex = selected('capexOverride', value('capacityKw') * value('capitalPerKw'));
    const fixedCost = value('capacityKw') * value('fixedPerKwYear');
    const variableCost = annualKWh * value('variablePerKwh');
    const opex = selected('opexOverride', fixedCost + variableCost);
    const fuelCost = selected('fuelOverride', annualFuelUnits * value('fuelPrice'));

    const taxRate = rate('taxPct');
    const debtShare = rate('debtPct');
    const nominalWacc = debtShare * rate('interestPct') * (1 - taxRate) + (1 - debtShare) * rate('equityReturnPct');
    const realWacc = (nominalWacc - rate('inflationPct')) / (1 + rate('inflationPct'));
    const crf = realWacc === 0 ? 1 / years : realWacc / -Math.expm1(-years * Math.log1p(realWacc));
    // The workbook discounts the full depreciation schedule even when the project life is shorter.
    const claims = depreciationClaims(input);
    const pvDepreciation = claims.reduce((sum, fraction, i) => sum + fraction / (1 + nominalWacc) ** (i + 1), 0);
    const depreciationShield = 1 - taxRate * pvDepreciation;
    const taxGrossUp = 1 / (1 - taxRate);
    const constructionFactor = input.constructionDrawPct.reduce((sum, drawPct, yearsBeforeStart) => {
      const interestDuringConstruction = Math.expm1((yearsBeforeStart + 0.5) * Math.log1p(rate('constructionRatePct')));
      return sum + number(drawPct) / 100 * (1 + (1 - taxRate) * interestDuringConstruction);
    }, 0);
    const capitalFactor = depreciationShield * taxGrossUp * constructionFactor;
    const fcr = crf * capitalFactor;
    const effectiveFcr = present(input.fcrOverridePct) ? rate('fcrOverridePct') : fcr;
    const effectiveCapex = capex * capitalFactor;
    const breakdown = {capital: capex * effectiveFcr / annualKWh, operations: opex / annualKWh, fuel: fuelCost / annualKWh};
    const fcrLcoe = breakdown.capital + breakdown.operations + breakdown.fuel;

    // Explicit late expenses or energy can extend the tabular schedule beyond the operating life.
    const overrides = input.yearlyOverrides ?? {};
    const horizon = Object.entries(overrides).reduce((end, [year, row]) =>
      present(row.generation) || present(row.expense) ? Math.max(end, Number(year)) : end, years);
    const rows = [];
    let pvCost = 0, pvEnergy = 0;
    for (let year = 0; year <= horizon; year++) {
      const override = overrides[year];
      const inService = year > 0 && year <= years;
      const baseGeneration = inService ? annualKWh : 0;
      const generation = present(override?.generation) ? number(override.generation) : baseGeneration;
      let baseExpense = year === 0 ? effectiveCapex : 0;
      if (inService) {
        const yearOpex = selected('opexOverride', fixedCost + generation * value('variablePerKwh'));
        const yearFuel = selected('fuelOverride', generation * effectiveHeatRate / value('heatingValue') * value('fuelPrice'));
        baseExpense = yearOpex + yearFuel;
      }
      const expense = present(override?.expense) ? number(override.expense) : baseExpense;
      const discountFactor = 1 / (1 + realWacc) ** year;
      const pvExpense = expense * discountFactor;
      const pvGeneration = generation * discountFactor;
      rows.push({year, generation, expense, baseGeneration, baseExpense, discountFactor, pvGeneration, pvExpense});
      pvCost += pvExpense;
      pvEnergy += pvGeneration;
    }
    if (pvEnergy <= 0) return {ok:false, errors:['Discounted lifetime generation must be above zero. Review the annual overrides.']};
    const tabularLcoe = pvCost / pvEnergy;
    const result = {
      ok:true, errors:[], annualKWh, annualElectricalMJ:annualKWh*MJ_PER_KWH, annualFuelMJ, annualFuelUnits,
      annualFuelMMBtu:annualFuelMJ/MJ_PER_MMBTU, effectiveHeatRate, heatRateMMBtuPerMWh:effectiveHeatRate*1000/MJ_PER_MMBTU,
      effectiveEfficiency:MJ_PER_KWH/effectiveHeatRate, unitConsumptionPerKwh:effectiveHeatRate/value('heatingValue'),
      costPerFuelMJ:value('fuelPrice')/value('heatingValue'), projectFinancingFactor:depreciationShield*taxGrossUp,
      capex, fixedCost, variableCost, opex, fuelCost, nominalWacc, realWacc, crf, pvDepreciation, depreciationShield,
      taxGrossUp, constructionFactor, fcr, effectiveFcr, effectiveCapex, breakdown, fcrLcoe, tabularLcoe, pvCost, pvEnergy,
      tabularInitialCost:rows[0].expense, equivalentAnnualOperatingCost:(pvCost-rows[0].expense)*crf, rows
    };
    if (Object.values(result).some(n => typeof n === 'number' && !Number.isFinite(n))) {
      return {ok:false, errors:['The assumptions exceed the numeric range of the model. Review the rates, project life and costs.']};
    }
    for (const row of rows) {
      row.benefit = row.generation * tabularLcoe;
      row.pvBenefit = row.pvGeneration * tabularLcoe;
    }
    return result;
  }
  const api = Object.freeze({calculate, example});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GenSpecLCOE = api;
})(typeof globalThis === 'object' ? globalThis : this);
