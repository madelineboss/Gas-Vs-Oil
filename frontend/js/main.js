import { loadData, getSeries, summarize } from "./data.js";
import { createLineChart } from "./lineChart.js";
import { createBarChart } from "./barChart.js";
import { createOverview } from "./overview.js";
import { createComponentsChart } from "./componentsChart.js";

const FUEL_LABELS = {
  regular: "Regular Gasoline",
  midgrade: "Midgrade Gasoline",
  premium: "Premium Gasoline",
  diesel: "Diesel",
};

const REGION_LABELS = {
  NUS: "U.S. average",
  R10: "East Coast",
  R20: "Midwest",
  R30: "Gulf Coast",
  R40: "Rocky Mountain",
  R50: "West Coast",
  SCA: "California",
};

const formatMoney = d3.format("$.2f");
const formatPct = d3.format(".0%");
const formatCorr = d3.format(".2f");
const formatMonth = d3.timeFormat("%b %Y");

const show = (value, format) => (value == null || Number.isNaN(value) ? "–" : format(value));

// The current filter and zoom settings
const state = { fuel: "regular", real: false, region: "NUS", zoom: null };

function setupToggle(id, onChange) {
  const buttons = d3.selectAll(`#${id} button`);
  buttons.on("click", function () {
    buttons.attr("aria-pressed", "false");
    d3.select(this).attr("aria-pressed", "true");
    onChange(this.dataset.value);
  });
}

async function init() {
  const { weeks, components, results } = await loadData();

  const lineChart = createLineChart("#line-chart");
  const barChart = createBarChart("#bar-chart");
  const componentsChart = createComponentsChart("#components-chart");
  const overview = createOverview("#overview", range => {
    state.zoom = range;
    lineChart.zoomTo(range);
    componentsChart.zoomTo(range);
    updateSummary();
  });

  const fullDomain = d3.extent(weeks, d => d.date);
  let series = [];

  function updateSummary() {
    const s = summarize(series, state.zoom);
    const label = state.zoom ? "Selected period" : "Whole period";
    const units = state.real ? "June 2025 dollars" : "nominal dollars";

    d3.select("#summary-title").text(
      `${label}: ${formatMonth(s.start)} – ${formatMonth(s.end)} · ${s.weeks} weeks · ${units}`
    );
    d3.select("#stat-gas").text(show(s.gas, formatMoney));
    d3.select("#stat-crude").text(show(s.crude, formatMoney));
    d3.select("#stat-spread").text(show(s.spread, formatMoney));
    d3.select("#stat-share").text(show(s.crudeShare, formatPct));
    d3.select("#stat-corr").text(show(s.changeCorrelation, formatCorr));
    d3.select("#reset-zoom").property("disabled", state.zoom === null);
  }

  // Regional data only exists for regular gasoline
  function updateFuelButtons() {
    const regional = state.region !== "NUS";
    if (regional && state.fuel !== "regular") {
      state.fuel = "regular";
    }
    d3.selectAll("#fuel-toggle button")
      .attr("aria-pressed", function () { return String(this.dataset.value === state.fuel); })
      .property("disabled", function () { return regional && this.dataset.value !== "regular"; });
    d3.select("#region-note").property("hidden", !regional);
  }

  function render() {
    updateFuelButtons();

    const fuelLabel = FUEL_LABELS[state.fuel];
    const where = state.region === "NUS" ? "" : `, ${REGION_LABELS[state.region]}`;
    series = getSeries(weeks, state.fuel, state.real, state.region);

    // Chart 1: timeline, overview strip and summary
    lineChart.update(series, { real: state.real, fuelLabel: `${fuelLabel}${where}` });
    overview.update(series);
    updateSummary();
    d3.select("#line-title").text(
      `${fuelLabel}${where} vs. Crude Oil Cost per Gallon, 1990–2025 ` +
      `(${state.real ? "June 2025 dollars" : "nominal dollars"})`
    );
    d3.select("#gas-legend-label").text(`${fuelLabel}${where} (retail)`);

    // Chart 2: rockets and feathers (regional results when a region is picked)
    const barRows = state.region === "NUS"
      ? results.asymmetry[state.fuel]
      : results.asymmetry_regional?.[state.region];
    if (barRows) {
      barChart.update(barRows);
    }
    d3.select("#bar-title").text(
      `How Much of a Crude Oil Price Change Reaches the Pump: ${fuelLabel}${where}`
    );

    // Chart 3: price breakdown (national only)
    componentsChart.update(components, { real: state.real, domain: fullDomain });
    if (state.zoom) componentsChart.zoomTo(state.zoom);
  }

  setupToggle("fuel-toggle", value => { state.fuel = value; render(); });
  setupToggle("dollar-toggle", value => { state.real = value === "real"; render(); });
  d3.select("#region-select").on("change", function () {
    state.region = this.value;
    render();
  });

  d3.select("#reset-zoom").on("click", () => {
    overview.clear();
    state.zoom = null;
    lineChart.zoomTo(null);
    componentsChart.zoomTo(null);
    updateSummary();
  });

  render();
}

init().catch(error => {
  d3.select("main").append("p").text("Could not load the data. Check the browser console for details.");
  console.error(error);
});