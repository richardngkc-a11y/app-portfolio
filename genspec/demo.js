(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const number = new Intl.NumberFormat('en-SG', { maximumFractionDigits: 1 });
  const sourceBase = 'https://www.mtu-solutions.com/content/dam/mtu/products/power-generation/powergeneration-product-list-latest/';
  const ratings = [
    { model: '12V1600 DS650', kw: 472, kva: 590, sheet: '23567_PG_Spec_12V1600DS650_590kVA_3B_FC_50Hz.pdf' },
    { model: '12V1600 DS715', kw: 520, kva: 650, sheet: '23564_PG_Spec_12V1600DS715_650kVA_3B_FC_50Hz.pdf' },
    { model: '12V1600 DS825', kw: 600, kva: 750, sheet: '16120987_PG_spec_12V1600DS825_750kVA_3B_50Hz.pdf' },
    { model: '12V1600 DS880', kw: 640, kva: 800, sheet: '16120990_PG_spec_12V1600DS880_800kVA_3B_50Hz.pdf' },
    { model: '12V1600 DS1000', kw: 720, kva: 900, sheet: '16120994_PG_spec_12V1600DS1000_900kVA_3B_50Hz.pdf' },
    { model: '16V2000 DS1100', kw: 800, kva: 1000, sheet: '3239551_PG_spec_16V2000DS1100_1000kVA_3B_FC_NOx_50Hz.pdf' }
  ];
  const initialLoads = [
    ['Refrigeration compressors', 2, 135, 0.89],
    ['Loading bay equipment', 3, 42, 0.86],
    ['Building services', 1, 65, 0.94]
  ];
  const fields = [
    { label: 'Equipment', type: 'text' },
    { label: 'Quantity', type: 'number', min: '1', step: '1' },
    { label: 'kW / unit', type: 'number', min: '0', step: 'any' },
    { label: 'Power factor', type: 'number', min: '0', max: '1', step: 'any' }
  ];
  let selectedModel = '';
  let matchedSizing = null;
  let applyOnRoute = false;
  let economicsOpened = false;
  let viewerMounted = false;
  let firstRoute = true;

  function refreshLabels() {
    const rows = Array.from(byId('loads').children);
    rows.forEach((row, index) => {
      row.querySelectorAll('input').forEach((input, field) => {
        input.setAttribute('aria-label', fields[field].label + ', equipment row ' + (index + 1));
      });
      row.lastChild.setAttribute('aria-label', 'Remove equipment row ' + (index + 1));
    });
  }

  function addEquipment(values) {
    const row = document.createElement('div');
    row.className = 'gs-load-row';
    fields.forEach((settings, index) => {
      const label = document.createElement('label');
      const text = document.createElement('span');
      const input = document.createElement('input');
      text.textContent = settings.label;
      Object.entries(settings).forEach(([key, value]) => {
        if (key !== 'label') input.setAttribute(key, value);
      });
      if (input.type === 'number') input.inputMode = index === 1 ? 'numeric' : 'decimal';
      input.value = values[index];
      label.append(text, input);
      row.append(label);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'gs-remove';
    remove.textContent = '×';
    remove.addEventListener('click', () => {
      const nextFocus = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      refreshLabels();
      calculate();
      (nextFocus ? nextFocus.querySelector('input') : byId('add-load')).focus();
    });
    row.append(remove);
    byId('loads').append(row);
    refreshLabels();
    return row;
  }

  function validInput(input, test) {
    const value = input.valueAsNumber;
    const valid = Number.isFinite(value) && test(value);
    if (valid) input.removeAttribute('aria-invalid');
    else input.setAttribute('aria-invalid', 'true');
    return valid ? value : NaN;
  }

  function calculate() {
    const rows = Array.from(byId('loads').children);
    let active = 0;
    let apparent = 0;
    rows.forEach((row) => {
      const [, qty, kw, pf] = row.querySelectorAll('input');
      const units = validInput(qty, (v) => Number.isSafeInteger(v) && v > 0);
      const power = validInput(kw, (v) => v > 0);
      const factor = validInput(pf, (v) => v > 0 && v <= 1);
      active += units * power;
      apparent += units * power / factor;
    });
    const reserve = validInput(byId('reserve'), (v) => v >= 0 && v <= 100);
    const hours = validInput(byId('hours'), (v) => v > 0 && v <= 8760);
    const average = validInput(byId('average'), (v) => v > 0 && (!Number.isFinite(active) || !rows.length || v <= active));
    const requiredKw = active * (1 + reserve / 100);
    const requiredKva = apparent * (1 + reserve / 100);
    const loadOk = rows.length > 0 && Number.isFinite(requiredKw) && Number.isFinite(requiredKva);
    const profileOk = Number.isFinite(average) && Number.isFinite(hours);
    const candidates = loadOk && profileOk ? ratings.filter((r) =>
      r.kw >= requiredKw - 1e-8 && r.kva >= requiredKva - 1e-8 && average < 0.75 * r.kw
    ) : [];
    const current = candidates.find((r) => r.model === selectedModel) || candidates[0];
    if (!current || selectedModel !== current.model) selectedModel = '';

    const display = (value, unit) => Number.isFinite(value) ? number.format(value) + ' ' + unit : '—';
    byId('overview-demand').textContent = rows.length ? display(active, 'kW') : '—';
    byId('overview-hours').textContent = display(hours, 'h');
    byId('overview-rating').textContent = current ? display(current.kva, 'kVA') : '—';
    byId('need-kw').textContent = loadOk ? display(requiredKw, 'kW') : '—';
    byId('need-kva').textContent = loadOk ? display(requiredKva, 'kVA') : '—';
    byId('energy-forecast').textContent = profileOk ? 'Annual net generation in this example: ' + display(average * hours / 1000, 'MWh') + '.' : 'Enter a valid operating profile to calculate annual energy.';
    const select = byId('rating');
    select.replaceChildren();
    if (current) {
      candidates.forEach((r) => select.add(new Option('MTU ' + r.model + ' · ' + number.format(r.kva) + ' kVA', r.model)));
      select.value = current.model;
    } else select.add(new Option('No selection', ''));
    select.disabled = !current;
    const status = byId('sizing-status');
    const statusMessage = !rows.length ? 'Add equipment to calculate the requirement.'
      : !Number.isFinite(active) || !Number.isFinite(apparent) ? 'Use whole quantities above zero, positive kW, and a power factor above 0 and up to 1.'
      : !Number.isFinite(reserve) ? 'Enter a design reserve from 0 to 100%.'
      : !Number.isFinite(hours) ? 'Enter annual operating hours above zero and up to 8,760.'
      : !Number.isFinite(average) ? 'Average load must be positive and within the connected running load.'
      : !current ? 'No set in this selection meets demand, reserve and the average-load limit.'
      : candidates.length + (candidates.length === 1 ? ' package meets' : ' packages meet') + ' the running-load and duty checks.';
    if (status.textContent !== statusMessage) status.textContent = statusMessage;
    status.classList.toggle('error', !current);
    byId('rating-detail').textContent = current ? display(current.kw, 'kW') + ' prime at 0.8 PF. Average operating load is ' + display(100 * average / current.kw, '%') + ' of rated kW.' : '';
    const spec = byId('spec-source');
    spec.hidden = !current;
    if (current) spec.href = sourceBase + current.sheet;
    else spec.removeAttribute('href');
    byId('use-in-lcoe').disabled = !current;
    matchedSizing = current ? { capacityKw: current.kw, averageKw: average, hours, label: 'MTU ' + current.model } : null;
  }

  function resetCase() {
    byId('loads').replaceChildren();
    initialLoads.forEach(addEquipment);
    byId('reserve').value = 15;
    byId('hours').value = 4200;
    byId('average').value = 300;
    selectedModel = '';
    calculate();
  }

  function showScreen() {
    const name = location.hash.slice(1);
    if (name === 'main') { byId('main').focus(); return; }
    const target = ['overview', 'sizing', 'lcoe'].includes(name) ? name : 'overview';
    document.querySelectorAll('.gs-screen').forEach((screen) => {
      screen.hidden = screen.id !== 'screen-' + target;
    });
    document.querySelectorAll('.gs-nav a').forEach((link) => {
      if (link.hash === '#' + target) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (target === 'overview' && !viewerMounted) {
      if (typeof window.mountGenViewer === 'function') {
        window.mountGenViewer({ canvas: byId('model-canvas'), stage: byId('model-stage'), playButton: byId('viewer-play'), resetButton: byId('viewer-reset'), fallback: byId('viewer-fallback') });
        viewerMounted = true;
      } else {
        byId('viewer-fallback').hidden = false;
        byId('model-canvas').hidden = true;
        byId('viewer-play').disabled = byId('viewer-reset').disabled = true;
      }
    }
    if (target === 'lcoe') {
      const root = byId('lcoe-root');
      const options = { publicDemo: true };
      if (matchedSizing) options.sizing = matchedSizing;
      if ((!economicsOpened || applyOnRoute) && matchedSizing) options.applySizing = true;
      byId('lcoe-project-context').textContent = matchedSizing ? 'Sizing project · ' + matchedSizing.label + ' · ' + number.format(matchedSizing.capacityKw) + ' kW prime' : 'Independent cost scenario';
      if (typeof window.mountLcoe === 'function') {
        window.mountLcoe(root, options);
        economicsOpened = true;
      }
      else root.textContent = 'The energy cost calculator could not load. Please reload the page.';
      applyOnRoute = false;
    }
    if (!firstRoute) {
      const heading = byId('screen-' + target).querySelector('h1, h2') || byId('main');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    firstRoute = false;
  }

  byId('add-load').addEventListener('click', () => {
    const row = addEquipment(['Additional equipment', 1, 10, 0.85]);
    calculate();
    const field = row.querySelector('input');
    field.focus();
    field.select();
  });
  byId('screen-sizing').addEventListener('input', (event) => {
    if (event.target.tagName === 'INPUT') calculate();
  });
  byId('rating').addEventListener('change', () => { selectedModel = byId('rating').value; calculate(); });
  byId('reset-case').addEventListener('click', resetCase);
  byId('use-in-lcoe').addEventListener('click', () => { applyOnRoute = true; location.hash = 'lcoe'; });
  window.addEventListener('hashchange', showScreen);
  resetCase();
  showScreen();
})();

