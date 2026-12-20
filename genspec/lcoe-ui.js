(function () {
  'use strict';

  const projectSessions = new WeakMap();
  const moneyLabels = { SGD: 'Singapore dollars', USD: 'US dollars', EUR: 'euros' };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, token => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[token]));
  const number = (value, digits = 0) => Number.isFinite(value)
    ? value.toLocaleString('en-SG', {minimumFractionDigits: digits, maximumFractionDigits: digits}) : '—';
  const asNumber = value => String(value ?? '').trim() === '' ? NaN : Number(value);
  const copy = data => JSON.parse(JSON.stringify(data));
  const fields = [
    ['capacityKw', 'Installed electrical capacity', 'kW'],
    ['capacityFactorPct', 'Annual capacity factor', '%'],
    ['years', 'Economic life', 'years'],
    ['heatRate', 'Electrical heat rate', 'MJ/kWh'],
    ['efficiencyPct', 'Net electrical efficiency', '%'],
    ['heatingValue', 'Fuel heating value', 'MJ/unit'],
    ['fuelPrice', 'Delivered fuel price', 'currency/unit'],
    ['capitalPerKw', 'Installed capital cost', 'currency/kW'],
    ['fixedPerKwYear', 'Fixed operating cost', 'currency/kW/yr'],
    ['variablePerKwh', 'Variable operating cost', 'currency/kWh'],
    ['inflationPct', 'Annual inflation', '%'],
    ['taxPct', 'Income tax rate', '%'],
    ['equityReturnPct', 'Return on equity', '%'],
    ['debtPct', 'Debt share', '%'],
    ['interestPct', 'Debt interest rate', '%'],
    ['constructionRatePct', 'Construction financing rate', '%'],
    ['ccaPct', 'Declining balance rate', '%'],
    ['capexOverride', 'Installed capital override', 'currency'],
    ['opexOverride', 'Annual operating cost override', 'currency/yr'],
    ['fuelOverride', 'Annual fuel cost override', 'currency/yr'],
    ['fcrOverridePct', 'Fixed charge rate override', '%'],
  ];
  const fieldMap = new Map(fields.map(([key, label, unit]) => [key, {label, unit}]));
  const overrideKeys = new Set(['capexOverride', 'opexOverride', 'fuelOverride', 'fcrOverridePct']);

  function selectOptions(entries, selected) {
    return entries.map(([key, label]) => '<option value="' + esc(key) + '"' +
      (String(key) === String(selected) ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
  }

  function saveCsv(lines, name) {
    const csvField = value => {
      const plain = typeof value === 'number' ? String(value) : String(value ?? '').replace(/^[=+@\-]/, "'$&");
      return '"' + plain.replace(/"/g, '""') + '"';
    };
    const objectUrl = URL.createObjectURL(new Blob(['\ufeff' + lines.map(row => row.map(csvField).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  }

  function mountLcoe(root, options = {}) {
    if (!root) return;
    const engine = window.GenSpecLCOE;
    if (!engine) { root.textContent = 'The cost calculator could not load. Reload this page to try again.'; return; }
    const cases = [{label: 'Illustrative diesel project', currency: 'SGD', input: engine.example()}];
    if (!options.publicDemo && Array.isArray(options.workbookCases)) {
      for (const saved of options.workbookCases) if (saved && saved.input) cases.push(saved);
    }
    let session = projectSessions.get(root);
    if (!session || session.profileCount !== cases.length) {
      session = {caseIndex: 0, profileCount: cases.length, input: copy(cases[0].input), modified: false, imported: '', overridesDraft: {}};
      projectSessions.set(root, session);
    }
    const frame = document.createElement('div');
    frame.className = 'lcoe';
    root.replaceChildren(frame);
    let summary;
    const caseInfo = () => cases[session.caseIndex] || cases[0];
    const currency = () => caseInfo().currency || 'SGD';
    const unit = key => {
      const original = fieldMap.get(key).unit;
      return original.replace('currency', currency()).replace('unit', String(session.input.fuelUnit || 'unit'));
    };
    const setText = (node, value) => { const target = frame.querySelector(node); if (target) target.textContent = value; };

    function textInput(key, label, value, help) {
      return '<label class="lc-field"><span>' + esc(label) + '</span><input type="text" data-input="' + key +
        '" value="' + esc(value ?? '') + '">' + (help ? '<small>' + esc(help) + '</small>' : '') + '</label>';
    }
    function numericInput(key) {
      const meta = fieldMap.get(key);
      return '<label class="lc-field"><span>' + esc(meta.label) + '</span><span class="lc-input-box"><input type="number" step="any" inputmode="decimal" data-input="' +
        key + '" value="' + esc(session.input[key] ?? '') + '"><span data-unit="' + key + '">' + esc(unit(key)) + '</span></span></label>';
    }
    function selectInput(key, label, entries) {
      return '<label class="lc-field"><span>' + label + '</span><select data-input="' + key + '">' +
        selectOptions(entries, session.input[key]) + '</select></label>';
    }
    function inputGrid(keys) { return '<div class="lc-fields">' + keys.map(numericInput).join('') + '</div>'; }
    function part(title, body, opened = false) {
      return '<details class="lc-input-section"' + (opened ? ' open' : '') + '><summary>' + title + '</summary><div class="lc-input-body">' + body + '</div></details>';
    }
    function recordsHtml() {
      return Object.entries(session.input.yearlyOverrides || {}).sort(([a], [b]) => Number(a) - Number(b)).map(([year, row]) =>
        '<li><span>Year ' + esc(year) + ' · ' + esc(row.generation == null ? 'Default output' : number(Number(row.generation)) + ' kWh') +
        ' · ' + esc(row.expense == null ? 'Default expense' : currency() + ' ' + number(Number(row.expense))) + '</span>' +
        '<button class="lc-inline" type="button" data-remove="' + esc(year) + '" aria-label="Remove annual adjustment for year ' + esc(year) + '">Remove</button></li>').join('');
    }
    function inputsHtml() {
      const p = session.input;
      const fuel = '<div class="lc-fields">' + textInput('fuelUnit', 'Fuel unit', p.fuelUnit) +
        selectInput('fuelMode', 'Fuel conversion basis', [['heatRate','Heat rate'],['efficiency','Electrical efficiency']]) +
        '<div data-if="heatRate">' + numericInput('heatRate') + '</div><div data-if="efficiency">' + numericInput('efficiencyPct') + '</div>' +
        numericInput('heatingValue') + numericInput('fuelPrice') + '</div>';
      const schedule = selectInput('depreciation','Tax depreciation schedule', [
        ['none','No depreciation'],['macrs5','US MACRS · 5-year class'],['macrs15','US MACRS · 15-year class'],
        ['cca','Declining balance (CCA)'],['custom','Custom annual percentages']
      ]) + '<div data-if="cca">' + numericInput('ccaPct') + '</div><div data-if="custom">' +
        textInput('depreciationPct','Depreciation by year (%)',(p.depreciationPct || []).join(', '),'Enter annual percentages in order from year 1, separated by commas.') + '</div>' +
        textInput('constructionDrawPct','Construction expenditure schedule (%)',(p.constructionDrawPct || []).join(', '),'Enter percentages from year 0 backwards. For example, 60, 40 assigns 60% to year 0 and 40% to the preceding year.') +
        '<p class="lc-note">Select the tax treatment that applies to your case.</p>';
      const adjustments = '<p class="lc-note">Blank cells use the calculated amount. An annual fuel or operating override replaces that cost for each operating year.</p>' +
        inputGrid([...overrideKeys]) +
        '<h4>Annual adjustments</h4><p class="lc-note">Enter output or total expense for a specific year. Year 0 is commissioning. A later override can extend the schedule to year 100. Annual expense takes precedence over calculated costs for that year.</p>' +
        '<div class="lc-fields lc-adjustment">' +
        [['year','Year (0–100)'],['generation','Output (kWh)'],['expense','Total expense (' + currency() + ')']].map(([key, label]) =>
          '<label class="lc-field"><span>' + esc(label) + '</span><input type="number" inputmode="decimal" step="any" data-draft="' + key +
          '" value="' + esc(session.overridesDraft[key] ?? '') + '"></label>').join('') +
        '</div><div class="lc-actions"><button type="button" class="lc-secondary" data-action="apply-year">Apply annual adjustment</button></div>' +
        '<p class="lc-inline-status" data-draft-error role="status"></p><ul class="lc-adjusted-years">' + recordsHtml() + '</ul>';
      const fromProject = options.sizing && asNumber(options.sizing.capacityKw) > 0
        ? '<div class="lc-import"><button type="button" class="lc-inline" data-action="use-sizing">Use current sizing project</button>' +
          '<p class="lc-note">' + esc(options.sizing.label || 'Project') + ' · ' + number(Number(options.sizing.capacityKw)) + ' kW installed</p></div>' : '';
      return '<div class="lc-card-title"><h2>Project assumptions</h2><button class="lc-inline" type="button" data-action="reset">Reset case</button></div>' +
        '<div class="lc-scenario"><label class="lc-field"><span>Starting case</span><select data-action="case">' +
        selectOptions(cases.map((c,i) => [i,c.label]), session.caseIndex) + '</select></label><p class="lc-note">' +
        esc(session.caseIndex === 0 ? 'Fictional example in ' + (moneyLabels[currency()] || currency()) + '. Use your own equipment and fuel quotations.' : 'Workbook reference inputs. Use the detailed assumptions to inspect the case.') +
        '</p></div>' +
        part('Plant output',inputGrid(['capacityKw','capacityFactorPct','years']) +
          '<p class="lc-note">Capacity factor is average delivered kW across the full year divided by installed kW.</p>' + fromProject +
          '<p class="lc-inline-status" data-import-status>' + esc(session.imported) + '</p>', true) +
        part('Fuel and conversion',fuel, true) +
        part('Capital and maintenance',inputGrid(['capitalPerKw','fixedPerKwYear','variablePerKwh']), true) +
        part('Financing',inputGrid(['inflationPct','debtPct','interestPct','equityReturnPct','taxPct','constructionRatePct'])) +
        part('Construction and depreciation','<div class="lc-schedule-fields">' + schedule + '</div>') +
        part('Cost and annual overrides',adjustments);
    }
    function build() {
      frame.innerHTML =
        '<div class="lc-heading"><div><p class="lc-eyebrow">Project economics</p><h1>Levelized cost of energy</h1>' +
        '<p>Estimate the lifetime cost per kilowatt-hour and see how fuel price, utilisation and financing affect the result.</p></div>' +
        '<button type="button" class="lc-secondary" data-action="csv">Download analysis CSV</button></div>' +
        '<section class="lc-summary" aria-label="Cost and generation results">' +
          '<div class="lc-primary-metric"><span>Discounted lifetime cost</span><div><strong data-lcoe-value>—</strong> <span data-kwh-unit></span></div><small data-cost-mwh></small></div>' +
          '<div class="lc-secondary-metric"><span>Annual generation</span><strong data-annual>—</strong><small data-project-years></small></div>' +
          '<div class="lc-secondary-metric"><span>Fixed charge estimate</span><strong data-fcr-price>—</strong><small data-fcr-rate></small></div>' +
        '</section><p class="lc-live" role="status" data-state-announcement></p>' +
        '<div class="lc-layout"><section class="lc-card lc-assumptions" aria-label="Inputs">' + inputsHtml() + '</section>' +
          '<div class="lc-analysis"><div class="lc-errors" data-errors hidden></div><div data-analysis-content></div></div></div>';
      updateMode();
      recalculate();
    }
    function updateMode() {
      const p = session.input;
      for (const section of frame.querySelectorAll('[data-if]')) {
        const value = section.dataset.if;
        section.hidden = value !== p.fuelMode && value !== p.depreciation;
      }
      for (const suffix of frame.querySelectorAll('[data-unit]')) suffix.textContent = unit(suffix.dataset.unit);
    }
    function sensitivityRows() {
      const p = session.input;
      const controls = [
        ['fuelPrice','Fuel price', 'fuelOverride'],
        ['capacityFactorPct','Capacity factor'],
        ['capitalPerKw','Capital per kW', 'capexOverride']
      ];
      return controls.map(([key, label, override]) => {
        const points = [.9, 1, 1.1].map(factor => {
          const adjusted = {...p, [key]:Number(p[key]) * factor};
          const result = factor === 1 ? summary : engine.calculate(adjusted);
          if (!result.ok || !Number.isFinite(result.tabularLcoe)) return '<td><span title="Assumption falls outside the model range">—</span></td>';
          return '<td>' + number(result.tabularLcoe, 4) + '</td>';
        });
        return '<tr><th scope="row">' + esc(label) + (override && p[override] != null && p[override] !== '' ? '<small>Override active</small>' : '') +
          '</th>' + points.join('') + '</tr>';
      }).join('');
    }
    const comparisonTable = (headers, body, name) => '<div class="lc-table-wrap" role="region" aria-label="' + name +
      '" tabindex="0"><table><thead><tr>' + headers.map(t => '<th scope="col">' + esc(t) + '</th>').join('') + '</tr></thead><tbody>' + body + '</tbody></table></div>';
    function drawAnalysis() {
      const r = summary;
      const cur = currency();
      const breakdown = [['capital','Capital recovery'],['operations','Operations & maintenance'],['fuel','Fuel']];
      const total = breakdown.reduce((sum,[key]) => sum + r.breakdown[key], 0);
      const parts = breakdown.map(([key,label],idx) => {
        const price = r.breakdown[key];
        const pct = total > 0 ? (price / total) * 100 : 0;
        return {key,label,idx,price,pct};
      });
      const bars = parts.map(x => '<span class="lc-tone-' + x.idx + '" style="width:' + Math.max(0,x.pct) + '%"></span>').join('');
      const partRows = parts.map(x => '<li><span><i class="lc-tone-' + x.idx + '"></i>' + x.label +
        '</span><b>' + number(x.price,4) + '</b><small>' + number(x.pct,1) + '%</small></li>').join('');
      const annual = r.rows.map(row => '<tr><th scope="row">' + row.year + '</th>' + [row.generation,row.expense,row.pvGeneration,row.pvExpense].map(x => '<td>' + number(x) + '</td>').join('') + '</tr>').join('');
      const previousOpen = new Set([...frame.querySelectorAll('.lc-analysis details[open]')].map(item => item.dataset.section));
      const operating = '<dl class="lc-ledger">' + [
          ['Installed capital', cur + ' ' + number(r.capex)],
          ['Annual O&M', cur + ' ' + number(r.opex)],
          ['Annual fuel cost', cur + ' ' + number(r.fuelCost)],
          ['Annual fuel consumption', number(r.annualFuelUnits) + ' ' + String(session.input.fuelUnit || 'unit')],
          ['Conversion efficiency', number(r.effectiveEfficiency * 100, 1) + '%'],
          ['Fuel per kWh', number(r.unitConsumptionPerKwh, 3) + ' ' + String(session.input.fuelUnit || 'unit') + '/kWh'],
        ].map(([term,value]) => '<div><dt>' + esc(term) + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>';
      const basis = '<div class="lc-formula"><strong>Discounted lifetime cost</strong><span>Present value of expenses ÷ present value of generation</span>' +
        '<p>' + esc(cur) + ' ' + number(r.pvCost) + ' ÷ ' + number(r.pvEnergy) + ' kWh</p></div>' +
        '<div class="lc-formula"><strong>Fixed charge estimate</strong><span>(Capital × effective fixed charge rate + annual O&amp;M + annual fuel) ÷ annual generation</span></div>' +
        '<div class="lc-financial-facts"><div><span>Real discount rate</span><b>' + number(r.realWacc * 100,2) + '%</b></div><div><span>Nominal WACC</span><b>' +
          number(r.nominalWacc * 100,2) + '%</b></div><div><span>Capital recovery factor</span><b>' + number(r.crf * 100,2) + '%</b></div></div>' +
        '<p class="lc-note">Annual energy uses 8,760 hours. Adjusted capital enters the discounted schedule at year 0. Later years use end-of-year discounting at the real weighted average cost of capital (WACC). Fixed charges include the selected financing, construction and tax assumptions. The two methods can diverge with year-specific adjustments or an overridden fixed charge rate.</p>';
      frame.querySelector('[data-analysis-content]').innerHTML =
        '<section class="lc-card lc-breakdown"><div class="lc-card-title"><h2>What drives the cost?</h2><span class="lc-unit">' + esc(cur) + '/kWh</span></div>' +
        '<p class="lc-note">Each component contributes to the fixed charge estimate.</p><div class="lc-stack" aria-hidden="true">' + bars + '</div>' +
        '<ul class="lc-components">' + partRows + '</ul><details class="lc-operating-details" data-section="operating"' +
        (previousOpen.has('operating') ? ' open' : '') + '><summary>Operating figures</summary>' + operating + '</details></section>' +
        '<section class="lc-card lc-sensitivity"><h2>Sensitivity to project assumptions</h2><p class="lc-note">Discounted ' + esc(cur) + '/kWh for a 10% relative change in one input while the others stay fixed.</p>' +
        comparisonTable(['Input','−10%','Base','+10%'],sensitivityRows(),'Cost sensitivity') + '</section>' +
        '<details class="lc-card lc-result-details" data-section="method"' + (previousOpen.has('method') ? ' open' : '') + '><summary>Calculation method</summary>' + basis + '</details>' +
        '<details class="lc-card lc-result-details" data-section="schedule"' + (previousOpen.has('schedule') ? ' open' : '') + '><summary>Annual cost and generation schedule</summary>' +
        '<p class="lc-note">Year 0 is commissioning. Amounts are shown in ' + esc(cur) + ' and rounded here for display. The CSV contains the calculated values.</p>' +
        comparisonTable(['Year','Output (kWh)','Expense (' + cur + ')','Discounted kWh','Discounted ' + cur],annual,'Annual cost and generation') + '</details>';
    }
    function recalculate() {
      summary = engine.calculate(session.input);
      frame.querySelector('[data-action="csv"]').disabled = !summary.ok;
      const errorBox = frame.querySelector('[data-errors]');
      errorBox.hidden = summary.ok;
      setText('[data-kwh-unit]', currency() + '/kWh');
      if (!summary.ok) {
        errorBox.innerHTML = '<h2>Check the assumptions</h2><ul>' + (summary.errors || []).map(msg => '<li>' + esc(msg) + '</li>').join('') + '</ul>';
        frame.querySelector('[data-analysis-content]').replaceChildren();
        for (const key of ['[data-lcoe-value]','[data-fcr-price]','[data-annual]']) setText(key,'—');
        for (const key of ['[data-cost-mwh]','[data-fcr-rate]','[data-project-years]']) setText(key,'');
        setText('[data-state-announcement]', 'Check project assumptions. ' + (summary.errors || []).join(' '));
        return;
      }
      errorBox.replaceChildren();
      setText('[data-lcoe-value]', number(summary.tabularLcoe,4));
      setText('[data-cost-mwh]', number(summary.tabularLcoe * 100,2) + ' cents/kWh · ' + currency() + ' ' + number(summary.tabularLcoe * 1000,2) + ' per MWh');
      setText('[data-fcr-price]', number(summary.fcrLcoe,4) + ' ' + currency() + '/kWh');
      setText('[data-fcr-rate]', number(summary.effectiveFcr * 100,2) + '% effective fixed charge rate');
      setText('[data-annual]', number(summary.annualKWh / 1000,1) + ' MWh');
      setText('[data-project-years]', number(Number(session.input.capacityFactorPct),1) + '% capacity factor · ' + session.input.years + ' years');
      setText('[data-state-announcement]', 'Discounted lifetime cost ' + number(summary.tabularLcoe,4) + ' ' + currency() + ' per kilowatt-hour.');
      drawAnalysis();
    }
    function loadCase(index) {
      session.caseIndex = index;
      session.input = copy(caseInfo().input);
      session.modified = false;
      session.imported = '';
      session.overridesDraft = {};
      build();
    }
    function importSizing() {
      const s = options.sizing;
      if (!s || !(asNumber(s.capacityKw) > 0)) return;
      const p = session.input;
      p.capacityKw = Number(s.capacityKw);
      const hours = asNumber(s.hours), avg = asNumber(s.averageKw);
      const factor = hours > 0 && hours <= 8760 && avg > 0 && avg <= p.capacityKw ? hours * avg / (8760 * p.capacityKw) * 100 : NaN;
      p.capacityFactorPct = Number.isFinite(factor) ? Number(factor.toPrecision(12)) : '';
      session.imported = 'Applied ' + (s.label || 'sizing project') + ' installed kW. ' + (Number.isFinite(factor)
        ? 'Capacity factor uses ' + number(hours) + ' hours × ' + number(avg,1) + ' average kW.' : 'Enter annual capacity factor for the site.');
      session.modified = true;
      build();
    }
    function applyYear() {
      const d = session.overridesDraft;
      const y = asNumber(d.year);
      const output = String(d.generation ?? '').trim();
      const cost = String(d.expense ?? '').trim();
      let message = '';
      if (!Number.isInteger(y) || y < 0 || y > 100) message = 'Select a whole year from 0 to 100.';
      else if (!output && !cost) message = 'Enter annual generation, total expense or both.';
      else if (output && (!Number.isFinite(Number(output)) || Number(output) < 0)) message = 'Enter valid nonnegative annual generation.';
      else if (cost && !Number.isFinite(Number(cost))) message = 'Enter a valid annual expense.';
      if (message) {setText('[data-draft-error]',message); return;}
      const row = {};
      if (output) row.generation = Number(output);
      if (cost) row.expense = Number(cost);
      session.input.yearlyOverrides ??= {};
      session.input.yearlyOverrides[y] = row;
      session.modified = true;
      setText('[data-draft-error]','Applied adjustment to year ' + y + '.');
      frame.querySelector('.lc-adjusted-years').innerHTML = recordsHtml();
      recalculate();
    }
    function download() {
      if (!summary.ok) return;
      const r = summary, p = session.input, cur = currency();
      const rows = [
        ['GenSpec LCOE analysis'], ['Starting case',caseInfo().label], ['Case inputs',session.modified ? 'Edited' : 'Starting assumptions'],
        ['Currency',cur],['Sizing import',session.imported],[],
        ['Metric','Value','Unit'],['Discounted lifetime cost',r.tabularLcoe,cur+'/kWh'], ['Fixed charge estimate',r.fcrLcoe,cur+'/kWh'],
        ['Present value of expenses',r.pvCost,cur],['Present value of generation',r.pvEnergy,'kWh'],['Annual generation',r.annualKWh,'kWh'],
        ['Real discount rate',r.realWacc*100,'%'],['Effective fixed charge rate',r.effectiveFcr*100,'%'],
        ...Object.entries(r.breakdown).map(([key,v])=>['Fixed charge component · '+key,v,cur+'/kWh']),[],
        ['Assumption','Value','Unit'],...fields.map(([key,label])=>[label,p[key] ?? '',unit(key)]),
        ['Fuel unit',p.fuelUnit],['Fuel conversion basis',p.fuelMode],['Depreciation schedule',p.depreciation],
        ['Custom depreciation % by year',(p.depreciationPct || []).join(', ')],['Construction draws % from year 0 backwards',(p.constructionDrawPct || []).join(', ')],[],
        ['Year','Output kWh','Expense '+cur,'Discounted output kWh','Discounted expense '+cur,'Output override','Expense override'],
        ...r.rows.map(row=>[row.year,row.generation,row.expense,row.pvGeneration,row.pvExpense,p.yearlyOverrides?.[row.year]?.generation,p.yearlyOverrides?.[row.year]?.expense])
      ];
      saveCsv(rows,'GenSpec-LCOE-analysis.csv');
    }
    function applyInput(element) {
      const key = element.dataset.input;
      if (!key) return;
      let value = element.value;
      if (key === 'depreciationPct' || key === 'constructionDrawPct') {
        value = value.trim() === '' ? [] : value.split(',').map(asNumber);
      } else if (fieldMap.has(key)) {
        value = value === '' ? (overrideKeys.has(key) ? null : '') : Number(value);
      }
      session.input[key] = value;
      session.modified = true;
      updateMode();
      recalculate();
    }
    frame.addEventListener('input', event => {
      const field = event.target;
      if (field.dataset.draft) {session.overridesDraft[field.dataset.draft] = field.value;return;}
      if (field.tagName !== 'SELECT') applyInput(field);
    });
    frame.addEventListener('change', event => {
      const field = event.target;
      if (field.dataset.action === 'case') loadCase(Number(field.value));
      else if (field.tagName === 'SELECT') applyInput(field);
    });
    frame.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-remove')) {
        delete session.input.yearlyOverrides[button.dataset.remove];
        session.modified = true;
        frame.querySelector('.lc-adjusted-years').innerHTML = recordsHtml();
        setText('[data-draft-error]','Annual adjustment removed.');
        recalculate();
        return;
      }
      switch (button.dataset.action) {
        case 'csv': download(); break;
        case 'reset': loadCase(session.caseIndex); break;
        case 'use-sizing': importSizing(); break;
        case 'apply-year': applyYear(); break;
      }
    });
    if ((options.applySizing || options.autoApplySizing) && asNumber(options.sizing?.capacityKw) > 0) importSizing();
    else build();
  }
  window.mountLcoe = mountLcoe;
})();
