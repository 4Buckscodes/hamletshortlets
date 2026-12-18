/* ==========================================================================
   HAMLET · Partner Desk — local SVG charts (line, sparkline, donut)
   ========================================================================== */
'use strict';

const CHART_REGISTRY = {};

function smoothLine(points, tension = 0.17) {
  if (!points.length) return '';
  if (points.length === 1) return `M${points[0].x} ${points[0].y}`;
  let d = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = p1.y + (p2.y - p0.y) * tension;
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function chartIndices(n) {
  if (n <= 8) return Array.from({ length: n }, (_, i) => i);
  if (n <= 31) {
    const set = [0];
    for (let i = 5; i < n - 1; i += 5) set.push(i);
    set.push(n - 1);
    return set;
  }
  const set = [];
  for (let i = 0; i < n - 1; i += 15) set.push(i);
  set.push(n - 1);
  return set;
}

/**
 * Build an interactive area-line chart and register its coordinates.
 * @param {object} opts {id, values, dates, width, height, unit, format, ariaLabel}
 */
function chartHtml(opts) {
  const { id, values, dates, width = 560, height = 208, unit = 'views', ariaLabel = '' } = opts;
  const n = values.length;
  const padL = 34, padR = 14, padT = 16, padB = 28;
  const maxVal = Math.max(1, ...values);
  const step = Math.max(1, Math.ceil(maxVal / 4));
  const yMax = step * 4;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const xAt = i => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yAt = v => padT + (1 - v / yMax) * innerH;
  const points = values.map((v, i) => ({ x: xAt(i), y: yAt(v), v }));
  const line = smoothLine(points);
  const baseY = height - padB;
  const area = `${line} L${points[points.length - 1].x.toFixed(2)} ${baseY} L${points[0].x.toFixed(2)} ${baseY} Z`;
  const labelSet = new Set(chartIndices(n));

  let grid = '';
  for (let t = 0; t <= 4; t++) {
    const val = step * (4 - t);
    const y = yAt(val);
    grid += `<line class="${t === 4 ? 'chart-base' : 'chart-grid'}" x1="${padL}" x2="${width - padR}" y1="${y.toFixed(2)}" y2="${y.toFixed(2)}"/>`;
    grid += `<text x="${padL - 8}" y="${(y + 3.5).toFixed(2)}" text-anchor="end" fill="#738198" font-family="Hanken Grotesk Variable, sans-serif" font-size="9.5" font-weight="600">${val}</text>`;
  }

  let xlabels = '';
  for (let i = 0; i < n; i++) {
    if (!labelSet.has(i)) continue;
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    let x = xAt(i);
    if (i === 0) x = padL - 2;
    if (i === n - 1) x = width - padR + 2;
    xlabels += `<text class="chart-xlabel" x="${x.toFixed(2)}" y="${height - 8}" text-anchor="${anchor}">${esc(fmtDayMonth(dates[i]))}</text>`;
  }

  const last = points[points.length - 1];
  const dots = n <= 8
    ? points.map(p => `<circle class="chart-dot" cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="2.8"/>`).join('')
    : `<circle class="chart-dot" cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="3.6"/>`;

  const svg = `<div class="chart-wrap" data-chart-id="${id}">
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(ariaLabel || 'Views over time')}">
      <defs>
        <linearGradient id="area-${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d4b268" stop-opacity="0.32"/>
          <stop offset="72%" stop-color="#d4b268" stop-opacity="0.05"/>
          <stop offset="100%" stop-color="#d4b268" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid}
      <path d="${area}" fill="url(#area-${id})"/>
      <path class="chart-line" d="${line}"/>
      ${dots}
      ${xlabels}
      <line class="chart-cursor" x1="${padL}" x2="${padL}" y1="${padT}" y2="${baseY}" opacity="0"/>
      <g class="chart-focus" opacity="0">
        <circle class="chart-dot-halo" cx="0" cy="0" r="11"/>
        <circle class="chart-dot" cx="0" cy="0" r="4.4" stroke-width="2.4"/>
      </g>
    </svg>
    <div class="chart-tip" role="status"></div>
  </div>`;

  CHART_REGISTRY[id] = {
    width, height, values, xs: points.map(p => p.x), ys: points.map(p => p.y),
    dates, unit, tips: dates.map(d => fmtLong(d, false)),
    format: opts.format || (v => `${v} ${unit}`)
  };
  return svg;
}

function bindCharts(root = document) {
  $$('.chart-wrap[data-chart-id]', root).forEach(wrap => {
    const cfg = CHART_REGISTRY[wrap.dataset.chartId];
    if (!cfg) return;
    const svg = $('svg', wrap);
    const tip = $('.chart-tip', wrap);
    const cursor = $('.chart-cursor', wrap);
    const focus = $('.chart-focus', wrap);
    const dots = focus ? $$('circle', focus) : [];
    if (!svg || !tip || !cursor || !focus) return;

    const show = ev => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const relX = clamp((ev.clientX - rect.left) / rect.width, 0, 1) * cfg.width;
      let best = 0, bestDist = Infinity;
      for (let i = 0; i < cfg.xs.length; i++) {
        const dist = Math.abs(cfg.xs[i] - relX);
        if (dist < bestDist) { bestDist = dist; best = i; }
      }
      const x = cfg.xs[best], y = cfg.ys[best];
      cursor.setAttribute('x1', x);
      cursor.setAttribute('x2', x);
      cursor.setAttribute('opacity', '1');
      focus.setAttribute('opacity', '1');
      dots.forEach(d => { d.setAttribute('cx', x); d.setAttribute('cy', y); });
      tip.innerHTML = `<strong>${esc(cfg.format(cfg.values[best]))}</strong>${esc(cfg.tips[best])}`;
      const px = (x / cfg.width) * rect.width;
      const py = (y / cfg.height) * rect.height;
      const tw = tip.offsetWidth || 110;
      tip.style.left = `${clamp(px, tw / 2 + 2, rect.width - tw / 2 - 2)}px`;
      tip.style.top = `${clamp(py, 40, rect.height)}px`;
      tip.classList.add('is-on');
    };
    const hide = () => {
      tip.classList.remove('is-on');
      cursor.setAttribute('opacity', '0');
      focus.setAttribute('opacity', '0');
    };
    wrap.addEventListener('pointermove', show);
    wrap.addEventListener('pointerdown', show);
    wrap.addEventListener('pointerleave', hide);
    wrap.addEventListener('pointercancel', hide);
  });
}

function sparkSvg(values, cls = '') {
  const w = 64, h = 22, pad = 2;
  const min = Math.min(...values), max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => ({
    x: pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2),
    y: pad + (1 - (v - min) / span) * (h - pad * 2)
  }));
  const d = smoothLine(pts, 0.18);
  return `<svg class="spark ${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}"/></svg>`;
}

function donutGradient(parts) {
  let acc = 0;
  const stops = parts.map(p => {
    const from = acc;
    acc += p.pct;
    return `${p.color} ${from.toFixed(2)}% ${acc.toFixed(2)}%`;
  });
  return `conic-gradient(${stops.join(', ')})`;
}
