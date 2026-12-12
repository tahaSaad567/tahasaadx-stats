/* TahaSaadx stats dashboard — static, no dependencies. Data lives in data.json. */

const METRICS = {
  videos:    { label: "فيديوهات / ريلز", unit: "فيديو" },
  photos:    { label: "صور وبوستات",     unit: "بوست" },
  comments:  { label: "تعليقات",         unit: "تعليق" },
  followers: { label: "متابعين",         unit: "متابع" }
};

const state = { period: 7, metric: "videos", data: null };

function fmt(n) {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US");
}

function dateRange(days) {
  const out = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function seriesFor(platform, days, metric) {
  const dates = dateRange(days);
  return dates.map(d => {
    const row = platform.daily[d];
    if (!row) return { date: d, value: null };
    if (metric === "photos") {
      const p = row.photos != null ? row.photos : 0;
      const t = row.texts != null ? row.texts : 0;
      return { date: d, value: (row.photos != null || row.texts != null) ? p + t : null };
    }
    return { date: d, value: row[metric] != null ? row[metric] : null };
  });
}

function latestValue(platform, metric) {
  const dates = Object.keys(platform.daily).sort();
  for (let i = dates.length - 1; i >= 0; i--) {
    const v = platform.daily[dates[i]][metric];
    if (v != null) return { value: v, date: dates[i] };
  }
  return null;
}

function sumInPeriod(platform, days, metric) {
  return seriesFor(platform, days, metric)
    .reduce((acc, p) => acc + (p.value || 0), 0);
}

function deltaInPeriod(platform, days, metric) {
  const s = seriesFor(platform, days, metric).filter(p => p.value !== null);
  if (s.length < 2) return null;
  return s[s.length - 1].value - s[0].value;
}

function sparkline(platform, days, metric) {
  const s = seriesFor(platform, days, metric).filter(p => p.value !== null);
  if (s.length < 2) return "";
  const w = 200, h = 36, pad = 3;
  const vals = s.map(p => p.value);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const step = (w - pad * 2) / (s.length - 1);
  const pts = s.map((p, i) =>
    `${pad + i * step},${h - pad - ((p.value - min) / span) * (h - pad * 2)}`
  ).join(" ");
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <polyline points="${pts}" fill="none" stroke="${platform.color}" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function renderCards() {
  const root = document.getElementById("cards");
  root.innerHTML = "";
  state.data.platforms.forEach(pl => {
    const f = latestValue(pl, "followers");
    const d = deltaInPeriod(pl, state.period, "followers");
    const vids = sumInPeriod(pl, state.period, "videos");
    const photos = sumInPeriod(pl, state.period, "photos");
    const comments = sumInPeriod(pl, state.period, "comments");
    const snaps = pl.snapshots || [];

    let deltaHtml = "";
    if (d !== null) {
      if (d > 0) deltaHtml = `<span class="delta up">▲ +${fmt(d)}</span>`;
      else if (d < 0) deltaHtml = `<span class="delta down">▼ ${fmt(d)}</span>`;
      else deltaHtml = `<span class="delta flat">— 0</span>`;
    }

    const chips = [];
    if (vids > 0) chips.push(`<span class="chip"><b>${fmt(vids)}</b> فيديو / ريل</span>`);
    if (photos > 0) chips.push(`<span class="chip"><b>${fmt(photos)}</b> بوست</span>`);
    if (comments > 0) chips.push(`<span class="chip"><b>${fmt(comments)}</b> تعليق</span>`);
    snaps.forEach(sn => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(sn.date) ? sn.date : null;
      const dateLabel = / إلى /.test(sn.label) ? "نهاية الفترة" : "تاريخ الرصد";
      const asOf = date ? ` <small>· ${dateLabel} <time datetime="${date}" style="white-space:nowrap"><bdi>${date}</bdi></time></small>` : "";
      chips.push(`<span class="chip">${sn.label}: <b>${fmt(sn.value)}</b> ${sn.unit || ""}${asOf}</span>`);
    });

    const main = f ? f.value : null;
    const label = f ? "متابع / مشترك" : "المتابعين لسه مش متسجلين";

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="head">
        <span class="dot" style="background:${pl.color}"></span>
        <span class="name"><a href="${pl.url}" target="_blank" rel="noopener">${pl.name}</a></span>
      </div>
      <div><span class="big">${fmt(main)}</span>${deltaHtml}</div>
      <div class="metric-label">${label}</div>
      ${sparkline(pl, state.period, "followers")}
      <div class="chips">${chips.join("") || '<span class="chip">لسه مفيش نشاط في الفترة دي</span>'}</div>
    `;
    root.appendChild(card);
  });
}

function renderChart() {
  const box = document.getElementById("chart-box");
  const legend = document.getElementById("legend");
  const title = document.getElementById("chart-title");
  const m = METRICS[state.metric];
  const periodLabel = state.period === 7 ? "آخر ٧ أيام" : state.period === 30 ? "آخر ٣٠ يوم" : "آخر سنة";
  title.textContent = `${m.label} يومياً — ${periodLabel}`;

  const series = state.data.platforms.map(pl => ({
    name: pl.name, color: pl.color,
    points: seriesFor(pl, state.period, state.metric)
  }));

  const hasAny = series.some(s => s.points.some(p => p.value !== null && p.value > 0));
  if (!hasAny) {
    box.innerHTML = `<div class="empty-note">مفيش ${m.label} مسجلة في الفترة دي لسه.</div>`;
    legend.innerHTML = "";
    return;
  }

  const W = 1000, H = 320, padL = 46, padR = 16, padT = 14, padB = 30;
  const n = state.period;
  const allVals = [];
  series.forEach(s => s.points.forEach(p => { if (p.value !== null) allVals.push(p.value); }));
  const maxV = Math.max(...allVals, 1);
  const gridLines = maxV < 5 ? maxV : 4;

  const x = i => padL + (i / Math.max(n - 1, 1)) * (W - padL - padR);
  const y = v => H - padB - (v / maxV) * (H - padT - padB);

  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;

  for (let g = 0; g <= gridLines; g++) {
    const gv = (maxV / gridLines) * g;
    svg += `<line class="grid-line" x1="${padL}" y1="${y(gv)}" x2="${W - padR}" y2="${y(gv)}"/>`;
    svg += `<text class="axis-label" x="${padL - 8}" y="${y(gv) + 4}" text-anchor="end">${fmt(Math.round(gv))}</text>`;
  }

  const dates = dateRange(n);
  const tickEvery = Math.ceil(n / 7);
  dates.forEach((d, i) => {
    if (i % tickEvery === 0 || i === n - 1) {
      const label = d.slice(5);
      svg += `<text class="axis-label" x="${x(i)}" y="${H - 8}" text-anchor="middle">${label}</text>`;
    }
  });

  series.forEach(s => {
    let path = "", pen = false;
    s.points.forEach((p, i) => {
      if (p.value === null) { pen = false; return; }
      path += (pen ? " L" : "M") + `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
      pen = true;
    });
    if (path) {
      svg += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      s.points.forEach((p, i) => {
        if (p.value !== null) {
          svg += `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3" fill="${s.color}"><title>${s.name} — ${p.date}: ${fmt(p.value)}</title></circle>`;
        }
      });
    }
  });

  svg += "</svg>";
  box.innerHTML = svg;

  legend.innerHTML = series
    .filter(s => s.points.some(p => p.value !== null && p.value > 0))
    .map(s => `<span class="item"><span class="swatch" style="background:${s.color}"></span>${s.name}</span>`)
    .join("");
}

function render() {
  document.getElementById("updated").textContent = "آخر تحديث: " + state.data.updated_at;
  document.getElementById("updated-foot").textContent = state.data.updated_at;
  renderCards();
  renderChart();
}

function bindControls() {
  document.querySelectorAll("#period-seg button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#period-seg button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.period = parseInt(btn.dataset.period, 10);
      renderCards();
      renderChart();
    });
  });
  document.querySelectorAll("#metric-seg button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#metric-seg button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.metric = btn.dataset.metric;
      renderChart();
    });
  });
}

fetch("data.json")
  .then(r => r.json())
  .then(data => {
    state.data = data;
    bindControls();
    render();
  })
  .catch(err => {
    document.getElementById("cards").innerHTML =
      `<div class="empty-note">مش قادر أقرا data.json (${err.message})</div>`;
  });
