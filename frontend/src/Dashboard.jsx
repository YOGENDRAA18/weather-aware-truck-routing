import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import Map, {
  Source,
  Layer,
  NavigationControl,
  FullscreenControl,
  ScaleControl,
} from "react-map-gl/mapbox";
import {
  Activity, AlertTriangle, Check, CheckCircle2, ChevronRight, Clock3,
  Cloud, CloudRain, Compass, Eye, Fuel, Info, Loader2, MapPin,
  Navigation, RefreshCw, Route, ShieldAlert, ShieldCheck, SlidersHorizontal,
  Snowflake, Sparkles, Target, Truck, Wind, Weight, Zap, CalendarDays,
  BarChart3,
} from "lucide-react";
import "mapbox-gl/dist/mapbox-gl.css";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

const COLORS = {
  Low: "#22c55e",
  Moderate: "#eab308",
  High: "#f97316",
  Severe: "#ef4444",
  "No Travel": "#991b1b",
  Unknown: "#64748b",
};

const RISK_ORDER = ["Low", "Moderate", "High", "Severe", "No Travel", "Unknown"];
const RISK_SCORE = { Low: 1, Moderate: 2, High: 3, Severe: 4, "No Travel": 5, Unknown: 6 };

const localDateTime = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const miles = (km) =>
  Number.isFinite(Number(km)) ? `${(Number(km) / 1.609344).toFixed(1)} mi` : "—";

const duration = (mins) => {
  if (!Number.isFinite(Number(mins))) return "—";
  const h = Math.floor(Number(mins) / 60);
  const m = Math.round(Number(mins) % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

const num = (v, digits = 1) =>
  Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : "—";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function classifyWind(wind, load) {
  if (wind == null || !Number.isFinite(Number(wind))) return "Unknown";
  if (wind >= 55) return "No Travel";
  if (wind >= 45) return load > 30000 ? "No Travel" : "Severe";
  if (wind >= 35) return load > 40000 ? "Severe" : "High";
  if (wind >= 25) return "Moderate";
  return "Low";
}

function classifyRain(rain) {
  if (rain == null || !Number.isFinite(Number(rain))) return "Unknown";
  if (rain > 1) return "No Travel";
  if (rain >= 0.5) return "Severe";
  if (rain >= 0.25) return "High";
  if (rain >= 0.1) return "Moderate";
  return "Low";
}

function classifySnow(snow) {
  if (snow == null || !Number.isFinite(Number(snow))) return "Unknown";
  if (snow > 3) return "No Travel";
  if (snow >= 2) return "Severe";
  if (snow >= 1) return "High";
  if (snow >= 0.5) return "Moderate";
  return "Low";
}

function evaluateCheckpoint(checkpoint, load, windFactor = 1, rainFactor = 1) {
  const weather = checkpoint.weather || {};

  if (!weather.weather_available) {
    return {
      overall: "Unknown",
      wind: "Unknown",
      rain: "Unknown",
      snow: "Unknown",
      primary: "—",
      explanation: "Forecast unavailable at this checkpoint.",
      values: { wind: null, rain: null, snow: null },
    };
  }

  const wind =
    weather.wind_speed_mph == null
      ? null
      : Number(weather.wind_speed_mph) * windFactor;
  const rain =
    weather.rain_inches_per_hour == null
      ? null
      : Number(weather.rain_inches_per_hour) * rainFactor;
  const snow =
    weather.snow_inches_per_hour == null
      ? null
      : Number(weather.snow_inches_per_hour);

  const hazards = {
    wind: classifyWind(wind, load),
    rain: classifyRain(rain),
    snow: classifySnow(snow),
  };

  const overall = Object.values(hazards).sort(
    (a, b) => (RISK_SCORE[b] || 6) - (RISK_SCORE[a] || 6)
  )[0];

  const primaryEntry = Object.entries(hazards).sort(
    (a, b) => (RISK_SCORE[b[1]] || 6) - (RISK_SCORE[a[1]] || 6)
  )[0];

  const explanations = [];
  if (hazards.wind !== "Low" && hazards.wind !== "Unknown") {
    explanations.push(`Wind ${num(wind)} mph (${hazards.wind.toLowerCase()})`);
  }
  if (hazards.rain !== "Low" && hazards.rain !== "Unknown") {
    explanations.push(`Rain ${num(rain, 2)} in/hr (${hazards.rain.toLowerCase()})`);
  }
  if (hazards.snow !== "Low" && hazards.snow !== "Unknown") {
    explanations.push(`Snow ${num(snow, 2)} in/hr (${hazards.snow.toLowerCase()})`);
  }

  return {
    overall,
    ...hazards,
    primary: primaryEntry?.[0] || "—",
    explanation:
      explanations.length > 0
        ? explanations.join(" · ")
        : "Available weather values are within low-risk thresholds.",
    values: { wind, rain, snow },
  };
}

function analyzeRoute(route, mode, scenario) {
  const checkpoints = route.checkpoints || [];
  const buckets = {
    Low: 0,
    Moderate: 0,
    High: 0,
    Severe: 0,
    "No Travel": 0,
    Unknown: 0,
  };

  let previous = 0;
  let weighted = 0;
  let knownMiles = 0;
  let total = 0;
  let worst = "Low";

  checkpoints.forEach((checkpoint) => {
    const distance = Number(checkpoint.distance_from_origin_miles || 0);
    const segment = Math.max(0, distance - previous);
    previous = distance;
    total += segment;

    const risk = scenario.enabled
      ? evaluateCheckpoint(
          checkpoint,
          scenario.load,
          scenario.windFactor,
          scenario.rainFactor
        ).overall
      : checkpoint.risk?.overall || "Unknown";

    buckets[risk] += segment;

    if (risk !== "Unknown") {
      knownMiles += segment;
      weighted += (RISK_SCORE[risk] || 6) * segment;
    }

    if ((RISK_SCORE[risk] || 6) > (RISK_SCORE[worst] || 6)) {
      worst = risk;
    }
  });

  const avg = knownMiles ? weighted / knownMiles : 0;
  const coverage = total ? (knownMiles / total) * 100 : 0;
  const distanceMiles = Number(route.distance_km || 0) / 1.609344;
  const fuelGallons = distanceMiles / 6.5;
  const fuelCost = fuelGallons * 3.75;

  let score;
  if (mode === "safest") {
    score =
      buckets["No Travel"] * 1000 +
      buckets.Severe * 12 +
      buckets.High * 5 +
      avg * 2 +
      buckets.Unknown * 0.1;
  } else if (mode === "fastest") {
    score =
      buckets["No Travel"] * 1000 +
      Number(route.duration_minutes || 0) +
      buckets.Severe * 2 +
      buckets.High;
  } else if (mode === "fuel") {
    score =
      buckets["No Travel"] * 1000 +
      fuelGallons * 10 +
      buckets.Severe * 5 +
      buckets.High * 2 +
      avg;
  } else {
    score =
      buckets["No Travel"] * 1000 +
      buckets.Severe * 8 +
      buckets.High * 3 +
      avg * 5 +
      Number(route.duration_minutes || 0) * 0.025 +
      buckets.Unknown * 0.1;
  }

  return {
    buckets,
    avg,
    coverage,
    worst,
    total,
    distanceMiles,
    fuelGallons,
    fuelCost,
    score,
    riskIndex: avg ? Math.round((avg / 5) * 100) : 0,
    safeToRecommend: buckets["No Travel"] === 0,
  };
}

function analyzeScenarioImpact(route, scenario) {
  const checkpoints = route.checkpoints || [];
  const impact = {
    total: checkpoints.length,
    increased: 0,
    decreased: 0,
    unchanged: 0,
    severe: 0,
    noTravel: 0,
    unknown: 0,
    baselineSevere: 0,
    baselineNoTravel: 0,
    baselineWorst: "Low",
    simulatedWorst: "Low",
  };

  checkpoints.forEach((checkpoint) => {
    const baseline = checkpoint.risk?.overall || "Unknown";
    const simulated = evaluateCheckpoint(
      checkpoint,
      scenario.load,
      scenario.windFactor,
      scenario.rainFactor
    ).overall;

    const baselineScore = RISK_SCORE[baseline] || 6;
    const simulatedScore = RISK_SCORE[simulated] || 6;

    if (simulatedScore > baselineScore) impact.increased += 1;
    else if (simulatedScore < baselineScore) impact.decreased += 1;
    else impact.unchanged += 1;

    if (simulated === "Severe") impact.severe += 1;
    if (simulated === "No Travel") impact.noTravel += 1;
    if (simulated === "Unknown") impact.unknown += 1;

    if (baseline === "Severe") impact.baselineSevere += 1;
    if (baseline === "No Travel") impact.baselineNoTravel += 1;

    if (baselineScore > (RISK_SCORE[impact.baselineWorst] || 6)) {
      impact.baselineWorst = baseline;
    }
    if (simulatedScore > (RISK_SCORE[impact.simulatedWorst] || 6)) {
      impact.simulatedWorst = simulated;
    }
  });

  impact.dispatchEligible = impact.noTravel === 0 && impact.unknown === 0;
  return impact;
}

function RiskPill({ risk }) {
  return (
    <span
      className="risk-pill"
      style={{ "--risk-color": COLORS[risk] || COLORS.Unknown }}
    >
      {risk || "Unknown"}
    </span>
  );
}

function Dashboard() {
  const mapRef = useRef(null);

  const [form, setForm] = useState({
    origin: "Coimbatore, India",
    destination: "Chennai, India",
    departure_datetime: localDateTime(),
    interval_miles: 25,
    load_weight_lbs: 35000,
  });

  const [result, setResult] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [selectedCheckpointIndex, setSelectedCheckpointIndex] = useState(0);
  const [forecastHours, setForecastHours] = useState(48);
  const [mode, setMode] = useState("balanced");
  const [apiStatus, setApiStatus] = useState("checking");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSimulator, setShowSimulator] = useState(false);
  const [mapFlash, setMapFlash] = useState(false);
  const [inspectedId, setInspectedId] = useState(null);

  // Select a route, bring the map into view and flash it so the change is obvious.
  const inspectRoute = (routeId) => {
    setSelectedRouteId(routeId);
    const el = document.getElementById("route-map");
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 84, behavior: "smooth" });
    setMapFlash(true);
    setTimeout(() => setMapFlash(false), 1600);
  };

  const [scenario, setScenario] = useState({
    enabled: false,
    load: 35000,
    windFactor: 1,
    rainFactor: 1,
  });

  const routes = result?.routes || [];

  const analyses = useMemo(
    () =>
      routes
        .map((route) => ({
          route,
          analysis: analyzeRoute(route, mode, scenario),
        }))
        .sort((a, b) => {
          const aBlocked = a.analysis.buckets["No Travel"] > 0 ? 1 : 0;
          const bBlocked = b.analysis.buckets["No Travel"] > 0 ? 1 : 0;
          return aBlocked - bBlocked || a.analysis.score - b.analysis.score;
        }),
    [routes, mode, scenario]
  );

  const scenarioImpacts = useMemo(() => {
    if (!scenario.enabled) return [];

    return routes.map((route) => ({
      route,
      impact: analyzeScenarioImpact(route, scenario),
      analysis: analyzeRoute(route, mode, scenario),
    }));
  }, [routes, scenario, mode]);

  const scenarioRanked = useMemo(
    () =>
      [...scenarioImpacts].sort((a, b) => {
        const aBlocked = a.analysis.buckets["No Travel"] > 0 ? 1 : 0;
        const bBlocked = b.analysis.buckets["No Travel"] > 0 ? 1 : 0;
        return aBlocked - bBlocked || a.analysis.score - b.analysis.score;
      }),
    [scenarioImpacts]
  );

  const rankedBest = analyses[0];
  const selectedRoute =
    routes.find((route) => route.route_id === selectedRouteId) || null;
  const selectedAnalysis = selectedRoute
    ? analyzeRoute(selectedRoute, mode, scenario)
    : null;

  const checkpoints = selectedRoute?.checkpoints || [];

  const visibleCheckpoints = checkpoints.filter((checkpoint) => {
    const stamp =
      checkpoint.weather?.forecast_time || checkpoint.estimated_arrival;
    if (!stamp || !result?.departure_datetime) return true;

    const hours =
      (new Date(stamp).getTime() -
        new Date(result.departure_datetime).getTime()) /
      3600000;

    return !Number.isFinite(hours) || (hours >= 0 && hours <= forecastHours);
  });

  const focusedCheckpoint =
    checkpoints[selectedCheckpointIndex] || checkpoints[0] || null;

  const focusedRisk = focusedCheckpoint
    ? scenario.enabled
      ? evaluateCheckpoint(
          focusedCheckpoint,
          scenario.load,
          scenario.windFactor,
          scenario.rainFactor
        )
      : {
          overall: focusedCheckpoint.risk?.overall || "Unknown",
          wind: focusedCheckpoint.risk?.wind || "Unknown",
          rain: focusedCheckpoint.risk?.rain || "Unknown",
          snow: focusedCheckpoint.risk?.snow || "Unknown",
          explanation:
            focusedCheckpoint.risk_details?.explanation ||
            "No explanation supplied by the risk engine.",
          primary:
            focusedCheckpoint.risk_details?.primary_risk_factor || "—",
        }
    : null;

  const checkApi = async () => {
    try {
      await axios.get(`${API_URL}/`, { timeout: 5000 });
      setApiStatus("online");
    } catch {
      setApiStatus("offline");
    }
  };

  useEffect(() => {
    checkApi();
    const timer = setInterval(checkApi, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedRoute?.geometry?.coordinates?.length) return;

    const coordinates = selectedRoute.geometry.coordinates;
    const lngs = coordinates.map((point) => point[0]);
    const lats = coordinates.map((point) => point[1]);

    mapRef.current?.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 65, duration: 900 }
    );
  }, [selectedRoute]);

  useEffect(() => {
    setSelectedCheckpointIndex(0);
  }, [selectedRouteId]);

  const updateForm = (event) => {
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  };

  const generateRoutes = async (event) => {
    event.preventDefault();
    setError("");

    if (
      form.origin.trim().toLowerCase() ===
      form.destination.trim().toLowerCase()
    ) {
      setError("Origin and destination must be different.");
      return;
    }

    if (
      new Date(form.departure_datetime).getTime() <
      Date.now() - 60000
    ) {
      setError("Departure time cannot be in the past.");
      return;
    }

    if (Number(form.load_weight_lbs) <= 0) {
      setError("Enter a valid truck load weight.");
      return;
    }

    if (apiStatus !== "online") {
      setError("Django API is offline. Start the backend and retry.");
      checkApi();
      return;
    }

    setLoading(true);
    setResult(null);
    setSelectedRouteId(null);
    setScenario({
      enabled: false,
      load: Number(form.load_weight_lbs),
      windFactor: 1,
      rainFactor: 1,
    });

    try {
      const payload = {
        origin: form.origin.trim(),
        destination: form.destination.trim(),
        departure_datetime: new Date(
          form.departure_datetime
        ).toISOString(),
        interval_miles: Number(form.interval_miles),
        load_weight_lbs: Number(form.load_weight_lbs),
      };

      const { data } = await axios.post(
        `${API_URL}/generate-routes/`,
        payload,
        { timeout: 180000 }
      );

      if (!data.routes?.length) {
        throw new Error("No route alternatives were returned.");
      }

      setResult(data);
      const recommended =
        data.routes.find((route) => route.recommended) || data.routes[0];
      setSelectedRouteId(recommended.route_id);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.message ||
          "Route generation failed."
      );
    } finally {
      setLoading(false);
      checkApi();
    }
  };

  const clearResults = () => {
    setResult(null);
    setSelectedRouteId(null);
    setError("");
    setShowSimulator(false);
    setScenario({
      enabled: false,
      load: Number(form.load_weight_lbs),
      windFactor: 1,
      rainFactor: 1,
    });
  };

  const routeGeoJSON = useMemo(
    () => ({
      type: "FeatureCollection",
      features: selectedRoute?.geometry
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: selectedRoute.geometry,
            },
          ]
        : [],
    }),
    [selectedRoute]
  );

  const checkpointGeoJSON = useMemo(
    () => ({
      type: "FeatureCollection",
      features: visibleCheckpoints
        .filter(
          (checkpoint) =>
            checkpoint.longitude != null &&
            checkpoint.latitude != null
        )
        .map((checkpoint) => {
          const risk = scenario.enabled
            ? evaluateCheckpoint(
                checkpoint,
                scenario.load,
                scenario.windFactor,
                scenario.rainFactor
              ).overall
            : checkpoint.risk?.overall || "Unknown";

          return {
            type: "Feature",
            properties: { risk, score: RISK_SCORE[risk] || 6 },
            geometry: {
              type: "Point",
              coordinates: [
                checkpoint.longitude,
                checkpoint.latitude,
              ],
            },
          };
        }),
    }),
    [visibleCheckpoints, scenario]
  );

  const changeScenario = (key, value) => {
    setScenario((previous) => ({
      ...previous,
      [key]: value,
      enabled: true,
    }));
  };

  const resetScenario = () => {
    setScenario({
      enabled: false,
      load: Number(result?.load_weight_lbs || form.load_weight_lbs),
      windFactor: 1,
      rainFactor: 1,
    });
  };

  const totalImpact = scenarioImpacts.reduce(
    (summary, item) => {
      summary.increased += item.impact.increased;
      summary.decreased += item.impact.decreased;
      summary.severe += item.impact.severe;
      summary.noTravel += item.impact.noTravel;
      summary.unknown += item.impact.unknown;
      return summary;
    },
    { increased: 0, decreased: 0, severe: 0, noTravel: 0, unknown: 0 }
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="#/" aria-label="Back to RouteWise home" style={{ textDecoration: "none", color: "inherit" }}>
          <div className="brand-mark">
            <Truck size={23} />
          </div>
          <div>
            <h1>
              Routewise <span>Intelligence</span>
            </h1>
            <p>Predictive weather-aware freight routing</p>
          </div>
        </a>

        <div className="topbar-right">
          <div className={`connection ${apiStatus}`}>
            <i />
            {apiStatus === "online"
              ? "Engine online"
              : apiStatus === "offline"
                ? "Engine offline"
                : "Connecting"}
          </div>
          <div className="topbar-tag">
            <Activity size={15} /> Live API status
          </div>
        </div>
      </header>

      <main className="workspace">
        <aside className="control-panel">
          <div className="eyebrow">
            <Compass size={14} /> Trip configuration
          </div>
          <h2>Plan a safer journey</h2>
          <p className="panel-intro">
            Configure your freight trip and evaluate weather exposure before
            dispatch.
          </p>

          <form onSubmit={generateRoutes}>
            <label className="field-label">Origin</label>
            <div className="input-wrap">
              <MapPin size={16} />
              <input
                name="origin"
                value={form.origin}
                onChange={updateForm}
                placeholder="Starting location"
                required
              />
            </div>

            <label className="field-label">Destination</label>
            <div className="input-wrap">
              <Navigation size={16} />
              <input
                name="destination"
                value={form.destination}
                onChange={updateForm}
                placeholder="Destination"
                required
              />
            </div>

            <label className="field-label">Departure</label>
            <div className="input-wrap">
              <CalendarDays size={16} />
              <input
                type="datetime-local"
                name="departure_datetime"
                value={form.departure_datetime}
                min={localDateTime()}
                onChange={updateForm}
                required
              />
            </div>

            <div className="field-row">
              <div>
                <label className="field-label">Load (lbs)</label>
                <div className="input-wrap">
                  <Weight size={16} />
                  <input
                    type="number"
                    min="1"
                    name="load_weight_lbs"
                    value={form.load_weight_lbs}
                    onChange={updateForm}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="field-label">Checkpoint spacing</label>
                <div className="input-wrap select-wrap">
                  <SlidersHorizontal size={16} />
                  <select
                    name="interval_miles"
                    value={form.interval_miles}
                    onChange={updateForm}
                  >
                    <option value="10">10 miles</option>
                    <option value="25">25 miles</option>
                    <option value="50">50 miles</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              className="primary-button"
              disabled={loading || apiStatus !== "online"}
            >
              {loading ? (
                <>
                  <Loader2 className="spin" size={18} /> Analyzing routes
                </>
              ) : (
                <>
                  <Sparkles size={17} /> Generate route analysis
                </>
              )}
            </button>

            {result && (
              <button
                type="button"
                className="secondary-button"
                onClick={clearResults}
              >
                <RefreshCw size={15} /> Reset analysis
              </button>
            )}
          </form>

          {error && (
            <div className="error-panel" role="alert">
              <AlertTriangle size={17} />
              {error}
            </div>
          )}

          <div className="threshold-card">
            <div className="threshold-heading">
              <ShieldCheck size={17} /> Safety thresholds
            </div>
            <div className="threshold-row">
              <span>Wind alert</span>
              <strong>≥ 35 mph</strong>
            </div>
            <div className="threshold-row">
              <span>Heavy rain</span>
              <strong>≥ 0.50 in/hr</strong>
            </div>
            <div className="threshold-row">
              <span>Heavy snow</span>
              <strong>≥ 2.00 in/hr</strong>
            </div>
            <p>Rule-based screening · load-sensitive wind thresholds</p>
          </div>
        </aside>

        <section className="main-panel">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <Sparkles size={14} /> Freight decision support
              </div>
              <h2>Route risk command center</h2>
              <p>
                Weather exposure, route alternatives and explainable safety
                intelligence.
              </p>
            </div>
            {result && (
              <div className="journey-chip">
                <MapPin size={14} />
                {result.origin} <ChevronRight size={14} /> {result.destination}
              </div>
            )}
          </div>

          {!result && !loading && (
            <div className="welcome-panel">
              <div className="welcome-orb">
                <Route size={42} />
              </div>
              <div>
                <span className="eyebrow">Ready for dispatch analysis</span>
                <h2>Your route intelligence starts here.</h2>
                <p>
                  Enter trip details to generate route alternatives, forecast
                  checkpoints, risk explanations and a scenario-based safety
                  comparison.
                </p>
              </div>
              <div className="welcome-features">
                <span>
                  <ShieldCheck size={16} /> Safety scoring
                </span>
                <span>
                  <BarChart3 size={16} /> Route comparison
                </span>
                <span>
                  <SlidersHorizontal size={16} /> What-if scenarios
                </span>
              </div>
            </div>
          )}

          {loading && (
            <div className="loading-panel">
              <Loader2 className="spin" size={34} />
              <h3>Building route intelligence</h3>
              <p>
                Requesting alternatives, sampling checkpoint forecasts and
                evaluating risk.
              </p>
            </div>
          )}

          {result && (
            <>
              <div className="metric-strip">
                <div className="metric-tile">
                  <span>Routes evaluated</span>
                  <strong>{routes.length.toString().padStart(2, "0")}</strong>
                  <small>
                    <Route size={13} /> candidate alternatives
                  </small>
                </div>
                <div className="metric-tile">
                  <span>Recommended route</span>
                  <strong>
                    {rankedBest ? `R-${rankedBest.route.route_id}` : "—"}
                  </strong>
                  <small>
                    <ShieldCheck size={13} /> {mode} strategy
                  </small>
                </div>
                <div className="metric-tile">
                  <span>Weather coverage</span>
                  <strong>{num(rankedBest?.analysis.coverage, 0)}%</strong>
                  <small>
                    <Cloud size={13} /> evaluated route miles
                  </small>
                </div>
                <div className="metric-tile">
                  <span>Selected ETA</span>
                  <strong>{duration(selectedRoute?.duration_minutes)}</strong>
                  <small>
                    <Clock3 size={13} /> estimated travel time
                  </small>
                </div>
              </div>

              <section className="section-card strategy-section">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Optimization engine</span>
                    <h3>Choose your dispatch priority</h3>
                    <p>
                      Ranking is recalculated from the returned route and
                      checkpoint data.
                    </p>
                  </div>
                  <Target size={22} />
                </div>

                <div className="strategy-grid">
                  {[
                    ["safest", "Safest", "Minimize severe and high-risk exposure", ShieldCheck],
                    ["balanced", "Balanced", "Balance weather risk and travel time", Activity],
                    ["fastest", "Fastest", "Prioritize shorter estimated journey time", Zap],
                    ["fuel", "Fuel efficient", "Compare estimated fuel demand", Fuel],
                  ].map(([key, title, description, Icon]) => (
                    <button
                      key={key}
                      className={`strategy-option ${mode === key ? "active" : ""}`}
                      aria-pressed={mode === key}
                      onClick={() => setMode(key)}
                    >
                      <Icon size={19} />
                      <strong>{title}</strong>
                      <span>{description}</span>
                      {mode === key && (
                        <Check size={15} className="strategy-check" />
                      )}
                    </button>
                  ))}
                </div>

                <div className="strategy-note">
                  <Info size={14} /> “Recommended” reflects this selected
                  ranking strategy. Routes with No Travel segments are excluded
                  from recommendation.
                </div>
              </section>

              {rankedBest && (
                <div
                  className={`decision-banner ${
                    rankedBest.analysis.buckets["No Travel"] > 0
                      ? "decision-danger"
                      : ""
                  }`}
                >
                  <div className="decision-icon">
                    {rankedBest.analysis.buckets["No Travel"] > 0 ? (
                      <ShieldAlert size={25} />
                    ) : (
                      <ShieldCheck size={25} />
                    )}
                  </div>
                  <div className="decision-copy">
                    <span>Dispatch recommendation ({mode})</span>
                    <h3>
                      {rankedBest.analysis.buckets["No Travel"] > 0
                        ? "No eligible route is safe to recommend"
                        : `Route ${rankedBest.route.route_id} ranks first`}
                    </h3>
                    <p>
                      {rankedBest.analysis.buckets["No Travel"] > 0
                        ? "All candidates contain a No Travel segment. Review conditions or choose another departure time."
                        : `Risk index ${rankedBest.analysis.riskIndex}/100 · ${num(
                            rankedBest.analysis.coverage,
                            0
                          )}% weather coverage · ${duration(
                            rankedBest.route.duration_minutes
                          )} estimated.`}
                    </p>
                  </div>
                  <button
                    onClick={() => inspectRoute(rankedBest.route.route_id)}
                  >
                    <Eye size={15} /> View top route
                  </button>
                </div>
              )}

              <section id="route-map" className={`section-card map-card ${mapFlash ? "flash" : ""}`}>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Geospatial weather layer</span>
                    <h3>Checkpoint risk map</h3>
                    <p>
                      Forecast checkpoint markers and sampled route risk
                      intensity.
                    </p>
                  </div>
                  <div className="map-badge">
                    <i /> Forecast based
                  </div>
                </div>

                <div className="map-layout">
                  <div className="map-frame">
                    {MAPBOX_TOKEN ? (
                      <Map
                        ref={mapRef}
                        initialViewState={{
                          longitude: 78.2,
                          latitude: 11.4,
                          zoom: 5,
                        }}
                        mapboxAccessToken={MAPBOX_TOKEN}
                        mapStyle="mapbox://styles/mapbox/dark-v11"
                      >
                        <NavigationControl position="top-right" />
                        <FullscreenControl position="top-right" />
                        <ScaleControl position="bottom-left" />

                        {selectedRoute && (
                          <Source
                            id="route-line-source"
                            type="geojson"
                            data={routeGeoJSON}
                          >
                            <Layer
                              id="route-glow"
                              type="line"
                              paint={{
                                "line-color": "#38bdf8",
                                "line-width": 10,
                                "line-opacity": 0.16,
                              }}
                            />
                            <Layer
                              id="route-line"
                              type="line"
                              paint={{
                                "line-color": "#38bdf8",
                                "line-width": 4,
                                "line-opacity": 0.95,
                              }}
                            />
                          </Source>
                        )}

                        {checkpointGeoJSON.features.length > 0 && (
                          <Source
                            id="checkpoint-source"
                            type="geojson"
                            data={checkpointGeoJSON}
                          >
                            <Layer
                              id="risk-heat"
                              type="heatmap"
                              paint={{
                                "heatmap-weight": [
                                  "interpolate",
                                  ["linear"],
                                  ["get", "score"],
                                  1,
                                  0.1,
                                  6,
                                  1,
                                ],
                                "heatmap-intensity": 1.2,
                                "heatmap-radius": 28,
                                "heatmap-opacity": 0.55,
                                "heatmap-color": [
                                  "interpolate",
                                  ["linear"],
                                  ["heatmap-density"],
                                  0,
                                  "rgba(34,197,94,0)",
                                  0.25,
                                  "#22c55e",
                                  0.5,
                                  "#eab308",
                                  0.7,
                                  "#f97316",
                                  0.9,
                                  "#ef4444",
                                  1,
                                  "#991b1b",
                                ],
                              }}
                            />
                            <Layer
                              id="risk-points"
                              type="circle"
                              paint={{
                                "circle-radius": 7,
                                "circle-color": [
                                  "match",
                                  ["get", "risk"],
                                  "Low",
                                  COLORS.Low,
                                  "Moderate",
                                  COLORS.Moderate,
                                  "High",
                                  COLORS.High,
                                  "Severe",
                                  COLORS.Severe,
                                  "No Travel",
                                  COLORS["No Travel"],
                                  COLORS.Unknown,
                                ],
                                "circle-stroke-color": "#f8fafc",
                                "circle-stroke-width": 1.5,
                              }}
                            />
                          </Source>
                        )}
                      </Map>
                    ) : (
                      <div className="map-missing">
                        <AlertTriangle size={26} />
                        <h3>Mapbox token missing</h3>
                        <p>
                          Set VITE_MAPBOX_ACCESS_TOKEN in frontend/.env and
                          restart Vite.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="map-side">
                    <div className="map-side-head">
                      <span>Selected route</span>
                      <strong>
                        {selectedRoute
                          ? `Route ${selectedRoute.route_id}`
                          : "—"}
                      </strong>
                    </div>
                    <div className="map-side-stat">
                      <span>Distance</span>
                      <strong>{miles(selectedRoute?.distance_km)}</strong>
                    </div>
                    <div className="map-side-stat">
                      <span>Travel time</span>
                      <strong>
                        {duration(selectedRoute?.duration_minutes)}
                      </strong>
                    </div>
                    <div className="map-side-stat">
                      <span>Highest risk</span>
                      <RiskPill risk={selectedAnalysis?.worst || "Unknown"} />
                    </div>
                    <div className="map-legend">
                      <span>Risk legend</span>
                      {RISK_ORDER.map((risk) => (
                        <div key={risk}>
                          <i style={{ background: COLORS[risk] }} />
                          {risk}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="timeline-row">
                  <div>
                    <Clock3 size={15} />
                    <strong>Forecast window</strong>
                    <span>{forecastHours} hours</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="48"
                    value={forecastHours}
                    onChange={(event) =>
                      setForecastHours(Number(event.target.value))
                    }
                  />
                  <div className="timeline-labels">
                    <span>Departure</span>
                    <span>12h</span>
                    <span>24h</span>
                    <span>36h</span>
                    <span>48h</span>
                  </div>
                </div>
              </section>

              <section className="section-card">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Alternative analysis</span>
                    <h3>Route comparison matrix</h3>
                    <p>
                      Compare safety exposure, journey time and estimated fuel
                      usage.
                    </p>
                  </div>
                  <BarChart3 size={22} />
                </div>

                <div className="comparison-grid">
                  {analyses.map(({ route, analysis }) => (
                    <article
                      key={route.route_id}
                      className={`comparison-card ${
                        selectedRouteId === route.route_id ? "chosen" : ""
                      } ${
                        rankedBest?.route.route_id === route.route_id
                          ? "top-ranked"
                          : ""
                      }`}
                    >
                      <div className="comparison-top">
                        <div>
                          <span>Option {route.route_id}</span>
                          <h4>{route.route_name}</h4>
                        </div>
                        {rankedBest?.route.route_id === route.route_id && (
                          <b>
                            <Sparkles size={12} /> Top rank
                          </b>
                        )}
                      </div>

                      <div className="comparison-score">
                        <div>
                          <small>Risk index</small>
                          <strong>
                            {analysis.riskIndex}
                            <em>/100</em>
                          </strong>
                        </div>
                        <div className="score-track">
                          <i
                            style={{
                              width: `${analysis.riskIndex}%`,
                              background:
                                analysis.riskIndex > 70
                                  ? COLORS.Severe
                                  : analysis.riskIndex > 40
                                    ? COLORS.High
                                    : COLORS.Low,
                            }}
                          />
                        </div>
                      </div>

                      <div className="comparison-stats">
                        <div>
                          <span>Distance</span>
                          <strong>{miles(route.distance_km)}</strong>
                        </div>
                        <div>
                          <span>ETA</span>
                          <strong>{duration(route.duration_minutes)}</strong>
                        </div>
                        <div>
                          <span>Est. fuel</span>
                          <strong>{num(analysis.fuelGallons, 1)} gal</strong>
                        </div>
                      </div>

                      <div className="risk-mini-grid">
                        <div>
                          <small>High</small>
                          <b>{num(analysis.buckets.High)} mi</b>
                        </div>
                        <div>
                          <small>Severe</small>
                          <b>{num(analysis.buckets.Severe)} mi</b>
                        </div>
                        <div>
                          <small>No travel</small>
                          <b>{num(analysis.buckets["No Travel"])} mi</b>
                        </div>
                      </div>

                      <button
                        className="outline-button"
                        onClick={() => inspectRoute(route.route_id)}
                      >
                        {selectedRouteId === route.route_id
                          ? "Currently viewing"
                          : "Inspect this route"}
                        <ChevronRight size={15} />
                      </button>
                    </article>
                  ))}
                </div>

                <p className="disclaimer">
                  <Info size={13} /> Fuel is an illustrative estimate using
                  6.5 miles per gallon. It is not measured vehicle consumption.
                  Mapbox driving routes are not verified truck-restricted
                  routes.
                </p>
              </section>

              <section className="section-card intelligence-section">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Explainable risk engine</span>
                    <h3>Checkpoint intelligence</h3>
                    <p>
                      Select a checkpoint to inspect the forecast and the main
                      risk driver.
                    </p>
                  </div>
                  <Activity size={22} />
                </div>

                <div className="checkpoint-layout">
                  <div className="checkpoint-list">
                    {visibleCheckpoints.map((checkpoint) => {
                      const index = checkpoints.indexOf(checkpoint);
                      const risk = scenario.enabled
                        ? evaluateCheckpoint(
                            checkpoint,
                            scenario.load,
                            scenario.windFactor,
                            scenario.rainFactor
                          ).overall
                        : checkpoint.risk?.overall || "Unknown";

                      return (
                        <button
                          key={`${checkpoint.distance_from_origin_miles}-${index}`}
                          className={
                            selectedCheckpointIndex === index ? "selected" : ""
                          }
                          onClick={() => setSelectedCheckpointIndex(index)}
                        >
                          <span className="checkpoint-number">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="checkpoint-distance">
                            {num(checkpoint.distance_from_origin_miles)} mi
                          </span>
                          <RiskPill risk={risk} />
                          <ChevronRight size={14} />
                        </button>
                      );
                    })}
                    {!visibleCheckpoints.length && (
                      <p className="empty-note">
                        No checkpoints in this forecast window.
                      </p>
                    )}
                  </div>

                  {focusedCheckpoint && focusedRisk && (
                    <div className="checkpoint-detail">
                      <div className="detail-top">
                        <div>
                          <span>
                            Checkpoint{" "}
                            {String(selectedCheckpointIndex + 1).padStart(
                              2,
                              "0"
                            )}
                          </span>
                          <h4>
                            {num(
                              focusedCheckpoint.distance_from_origin_miles
                            )}{" "}
                            miles from origin
                          </h4>
                        </div>
                        <RiskPill risk={focusedRisk.overall} />
                      </div>

                      <p className="detail-explanation">
                        {focusedRisk.explanation}
                      </p>

                      <div className="hazard-grid">
                        <div>
                          <Wind size={18} />
                          <span>Wind</span>
                          <strong>
                            {num(
                              focusedCheckpoint.weather?.wind_speed_mph
                            )}{" "}
                            mph
                          </strong>
                          <RiskPill risk={focusedRisk.wind} />
                        </div>
                        <div>
                          <CloudRain size={18} />
                          <span>Rain</span>
                          <strong>
                            {num(
                              focusedCheckpoint.weather
                                ?.rain_inches_per_hour,
                              2
                            )}{" "}
                            in/hr
                          </strong>
                          <RiskPill risk={focusedRisk.rain} />
                        </div>
                        <div>
                          <Snowflake size={18} />
                          <span>Snow</span>
                          <strong>
                            {num(
                              focusedCheckpoint.weather?.snow_inches_per_hour,
                              2
                            )}{" "}
                            in/hr
                          </strong>
                          <RiskPill risk={focusedRisk.snow} />
                        </div>
                      </div>

                      <div className="explain-row">
                        <span>Primary risk factor</span>
                        <strong>
                          {focusedRisk.primary ||
                            focusedCheckpoint.risk_details
                              ?.primary_risk_factor ||
                            "—"}
                        </strong>
                      </div>
                      <div className="explain-row">
                        <span>Load considered</span>
                        <strong>
                          {Number(
                            scenario.enabled
                              ? scenario.load
                              : result.load_weight_lbs
                          ).toLocaleString()}{" "}
                          lbs
                        </strong>
                      </div>
                      <div className="explain-row">
                        <span>Forecast timestamp</span>
                        <strong>
                          {focusedCheckpoint.weather?.forecast_time
                            ? new Date(
                                focusedCheckpoint.weather.forecast_time
                              ).toLocaleString()
                            : "Unavailable"}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="section-card simulator-section">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Scenario lab</span>
                    <h3>What-if risk simulator</h3>
                    <p>
                      Test hypothetical load and weather changes against the
                      current forecast checkpoints.
                    </p>
                  </div>
                  <SlidersHorizontal size={22} />
                </div>

                <button
                  className="simulator-toggle"
                  onClick={() => setShowSimulator((value) => !value)}
                >
                  {showSimulator
                    ? "Close scenario controls"
                    : "Open what-if simulator"}
                  <ChevronRight size={15} />
                </button>

                {showSimulator && (
                  <div className="simulator-body">
                    <div className="scenario-control">
                      <div>
                        <label>Hypothetical truck load</label>
                        <strong>
                          {Number(scenario.load).toLocaleString()} lbs
                        </strong>
                      </div>
                      <input
                        type="range"
                        min="5000"
                        max="80000"
                        step="1000"
                        value={scenario.load}
                        onChange={(event) =>
                          changeScenario("load", Number(event.target.value))
                        }
                      />
                      <div className="range-labels">
                        <span>5,000 lbs</span>
                        <span>80,000 lbs</span>
                      </div>
                    </div>

                    <div className="scenario-control">
                      <div>
                        <label>Wind intensity multiplier</label>
                        <strong>{scenario.windFactor.toFixed(1)}×</strong>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2"
                        step="0.1"
                        value={scenario.windFactor}
                        onChange={(event) =>
                          changeScenario(
                            "windFactor",
                            Number(event.target.value)
                          )
                        }
                      />
                      <div className="range-labels">
                        <span>50%</span>
                        <span>200%</span>
                      </div>
                    </div>

                    <div className="scenario-control">
                      <div>
                        <label>Rain intensity multiplier</label>
                        <strong>{scenario.rainFactor.toFixed(1)}×</strong>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2"
                        step="0.1"
                        value={scenario.rainFactor}
                        onChange={(event) =>
                          changeScenario(
                            "rainFactor",
                            Number(event.target.value)
                          )
                        }
                      />
                      <div className="range-labels">
                        <span>50%</span>
                        <span>200%</span>
                      </div>
                    </div>

                    <div className="scenario-result">
                      <Sparkles size={19} />
                      <div>
                        <strong>Scenario recalculated locally</strong>
                        <p>
                          Results update instantly from the original forecast
                          checkpoint values. No new weather API request is made.
                        </p>
                      </div>
                      <button onClick={resetScenario}>Reset</button>
                    </div>

                    {scenario.enabled && (
                      <div className="scenario-impact">
                        <div className="section-heading">
                          <div>
                            <span className="eyebrow">
                              Live scenario analysis
                            </span>
                            <h3>Scenario impact report</h3>
                            <p>
                              Checkpoint classifications compared with the
                              original backend risk labels.
                            </p>
                          </div>
                          <Activity size={22} />
                        </div>

                        <div className="scenario-impact-grid">
                          <div className="impact-metric">
                            <span>Risk increased</span>
                            <strong>{totalImpact.increased}</strong>
                          </div>
                          <div className="impact-metric">
                            <span>Risk decreased</span>
                            <strong>{totalImpact.decreased}</strong>
                          </div>
                          <div className="impact-metric">
                            <span>Severe checkpoints</span>
                            <strong>{totalImpact.severe}</strong>
                          </div>
                          <div className="impact-metric">
                            <span>No Travel checkpoints</span>
                            <strong>{totalImpact.noTravel}</strong>
                          </div>
                        </div>

                        <div className="scenario-route-results">
                          {scenarioRanked.map(
                            ({ route, impact, analysis }, index) => (
                              <article
                                className={`scenario-route-card ${selectedRouteId === route.route_id ? "selected" : ""}`}
                                key={route.route_id}
                              >
                                <div className="scenario-route-heading">
                                  <div>
                                    <span>Scenario rank #{index + 1}</span>
                                    <h4>Route {route.route_id}</h4>
                                  </div>
                                  <RiskPill risk={impact.simulatedWorst} />
                                </div>

                                <div className="scenario-risk-comparison">
                                  <div>
                                    <small>Original worst risk</small>
                                    <RiskPill risk={impact.baselineWorst} />
                                  </div>
                                  <div>
                                    <small>Simulated worst risk</small>
                                    <RiskPill risk={impact.simulatedWorst} />
                                  </div>
                                </div>

                                <div className="scenario-route-stats">
                                  <span>
                                    Increased <strong>{impact.increased}</strong>
                                  </span>
                                  <span>
                                    Decreased <strong>{impact.decreased}</strong>
                                  </span>
                                  <span>
                                    Severe <strong>{impact.severe}</strong>
                                  </span>
                                  <span>
                                    No Travel{" "}
                                    <strong>{impact.noTravel}</strong>
                                  </span>
                                  <span>
                                    Unknown <strong>{impact.unknown}</strong>
                                  </span>
                                </div>

                                <div className="scenario-route-footer">
                                  <span>
                                    Simulated risk index:{" "}
                                    <strong>{analysis.riskIndex}/100</strong>
                                  </span>
                                  <span>
                                    Weather coverage:{" "}
                                    <strong>{num(analysis.coverage, 0)}%</strong>
                                  </span>
                                </div>

                                <div
                                  className={`dispatch-status ${
                                    impact.dispatchEligible
                                      ? "eligible"
                                      : "blocked"
                                  }`}
                                >
                                  {impact.noTravel > 0
                                    ? "No-travel condition detected"
                                    : impact.unknown > 0
                                      ? "Incomplete weather: review required"
                                      : "No no-travel checkpoints detected"}
                                </div>

                                <button
                                  type="button"
                                  className="outline-button"
                                  aria-expanded={inspectedId === route.route_id}
                                  onClick={() =>
                                    setInspectedId((current) =>
                                      current === route.route_id ? null : route.route_id
                                    )
                                  }
                                >
                                  {inspectedId === route.route_id
                                    ? "Hide checkpoint details"
                                    : "Inspect route"}
                                  <ChevronRight
                                    size={14}
                                    className={inspectedId === route.route_id ? "chev-open" : ""}
                                  />
                                </button>

                                {inspectedId === route.route_id && (
                                  <div className="inspect-drawer">
                                    <div className="inspect-head">
                                      <strong>Original vs simulated risk</strong>
                                      <button type="button" onClick={() => inspectRoute(route.route_id)}>
                                        <MapPin size={13} /> View on map
                                      </button>
                                    </div>
                                    <div className="inspect-list">
                                      {(route.checkpoints || []).map((cp, i) => {
                                        const before = cp.risk?.overall || "Unknown";
                                        const after = evaluateCheckpoint(
                                          cp,
                                          scenario.load,
                                          scenario.windFactor,
                                          scenario.rainFactor
                                        ).overall;
                                        return (
                                          <div
                                            key={i}
                                            className={`inspect-row ${before !== after ? "changed" : ""}`}
                                          >
                                            <span>{String(i + 1).padStart(2, "0")}</span>
                                            <span>{num(cp.distance_from_origin_miles)} mi</span>
                                            <RiskPill risk={before} />
                                            <ChevronRight size={12} />
                                            <RiskPill risk={after} />
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </article>
                            )
                          )}
                        </div>

                        <p className="disclaimer">
                          Scenario ranking uses the selected optimization mode
                          and the same route scoring logic as the main
                          comparison. Dispatch status is a screening indicator,
                          not a guarantee of road or weather safety. Unknown
                          forecast checkpoints require review.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          <footer className="app-footer">
            <span>Routewise Intelligence</span>
            <span>React · Django REST · Mapbox · Open-Meteo</span>
            <span>
              Decision support only — verify conditions before dispatch.
            </span>
          </footer>
        </section>
      </main>
    </div>
  );
}

export default Dashboard;