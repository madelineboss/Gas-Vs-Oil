// Stacked area chart of what makes up a gallon of regular gasoline, by month.

const WIDTH = 1000;
const HEIGHT = 400;
const MARGIN = { top: 16, right: 24, bottom: 52, left: 68 };
const INNER_W = WIDTH - MARGIN.left - MARGIN.right;
const INNER_H = HEIGHT - MARGIN.top - MARGIN.bottom;

const PARTS = ["crude", "refining", "distribution", "taxes"];
const LABELS = {
  crude: "Crude oil",
  refining: "Refining costs & profits",
  distribution: "Distribution & marketing",
  taxes: "Taxes",
};

const formatMoney = d3.format("$.2f");
const formatPct = d3.format(".0%");
const formatMonth = d3.timeFormat("%B %Y");

export function createComponentsChart(selector) {
  const svg = d3.select(selector)
    .append("svg")
    .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
    .attr("role", "img")
    .attr("aria-label", "Stacked area chart of the monthly price of regular gasoline split into crude oil, refining, distribution and marketing, and taxes");

  svg.append("defs")
    .append("clipPath")
    .attr("id", "components-clip")
    .append("rect")
    .attr("width", INNER_W)
    .attr("height", INNER_H);

  const g = svg.append("g").attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const x = d3.scaleTime().range([0, INNER_W]);
  const y = d3.scaleLinear().range([INNER_H, 0]);

  const gridG = g.append("g").attr("class", "grid");
  const xAxisG = g.append("g").attr("class", "axis").attr("transform", `translate(0,${INNER_H})`);
  const yAxisG = g.append("g").attr("class", "axis");
  const layersG = g.append("g").attr("clip-path", "url(#components-clip)");

  g.append("text")
    .attr("class", "axis-label")
    .attr("x", INNER_W / 2)
    .attr("y", INNER_H + 44)
    .attr("text-anchor", "middle")
    .text("Month");

  const yLabel = g.append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -INNER_H / 2)
    .attr("y", -52)
    .attr("text-anchor", "middle");

  const hoverLine = g.append("line")
    .attr("class", "hover-line")
    .attr("y1", 0)
    .attr("y2", INNER_H)
    .style("display", "none");

  const overlay = g.append("rect")
    .attr("class", "overlay")
    .attr("width", INNER_W)
    .attr("height", INNER_H);

  const tooltip = d3.select("#tooltip");
  const bisect = d3.bisector(d => d.date).center;

  let rows = [];
  let fullDomain = null;
  let zoomDomain = null;
  let real = false;

  const keysFor = isReal => PARTS.map(p => (isReal ? `${p}Real` : p));

  function draw(animate) {
    if (!rows.length) return;
    const keys = keysFor(real);

    x.domain(zoomDomain ?? fullDomain);
    const [start, end] = x.domain();
    const visible = rows.filter(d => d.date >= start && d.date <= end);
    const maxValue = d3.max(visible, d => d3.sum(keys, k => d[k])) ?? 1;
    y.domain([0, maxValue]).nice();

    const t = animate ? svg.transition().duration(500) : null;
    const maybeAnimate = sel => (t ? sel.transition(t) : sel);

    maybeAnimate(xAxisG).call(d3.axisBottom(x).ticks(10));
    maybeAnimate(yAxisG).call(d3.axisLeft(y).ticks(6).tickFormat(formatMoney));
    maybeAnimate(gridG)
      .call(d3.axisLeft(y).ticks(6).tickSize(-INNER_W).tickFormat(""))
      .call(sel => sel.select(".domain").remove());

    yLabel.text(real ? "Dollars per gallon (June 2025 dollars)" : "Dollars per gallon (nominal)");

    // d3.stack turns the four parts into layers stacked on top of each other
    const stacked = d3.stack().keys(keys)(rows);
    const area = d3.area()
      .x(d => x(d.data.date))
      .y0(d => y(d[0]))
      .y1(d => y(d[1]));

    layersG.selectAll("path")
      .data(stacked, (d, i) => PARTS[i])
      .join("path")
      .attr("class", (d, i) => `layer layer-${PARTS[i]}`)
      .attr("d", area);
  }

  function hide() {
    hoverLine.style("display", "none");
    tooltip.style("display", "none");
  }

  overlay
    .on("mousemove", event => {
      const [mx] = d3.pointer(event);
      const d = rows[bisect(rows, x.invert(mx))];
      if (!d) { hide(); return; }

      const keys = keysFor(real);
      const total = d3.sum(keys, k => d[k]);
      const px = x(d.date);
      hoverLine.attr("x1", px).attr("x2", px).style("display", null);

      // List the parts top to bottom, matching the order of the layers
      const lines = PARTS.slice().reverse().map(part => {
        const value = d[real ? `${part}Real` : part];
        return `<div><span class="swatch layer-swatch-${part}"></span>${LABELS[part]}: ${formatMoney(value)} (${formatPct(value / total)})</div>`;
      }).join("");

      tooltip
        .style("display", "block")
        .html(`<strong>${formatMonth(d.date)}</strong><div>Retail price: ${formatMoney(total)}</div>${lines}`);

      const box = tooltip.node().getBoundingClientRect();
      const left = event.pageX + 16 + box.width > window.scrollX + window.innerWidth
        ? event.pageX - box.width - 16
        : event.pageX + 16;
      tooltip.style("left", `${left}px`).style("top", `${event.pageY - 20}px`);
    })
    .on("mouseleave", hide);

  function update(newRows, options) {
    rows = newRows;
    real = options.real;
    fullDomain = options.domain ?? d3.extent(rows, d => d.date);
    draw(true);
  }

  function zoomTo(domain) {
    zoomDomain = domain;
    hide();
    draw(false);
  }

  return { update, zoomTo };
}