import { useEffect, useRef, useState } from "react";
import {
  Activity, ArrowRight, Check, Cloud, CloudRain, Fuel, Gauge, Layers, Map as MapIcon,
  MapPin, Menu, Radar, Route, Scale, ShieldCheck, SlidersHorizontal, Sparkles,
  Target, Truck, Wind, X, Zap, Eye,
} from "lucide-react";
import "./Landing.css";

const NAV = [
  ["Home", "top"], ["Features", "features"], ["How it works", "how"],
  ["Technology", "technology"], ["About", "about"],
];

const FEATURES = [
  [CloudRain, "Weather-aware route planning", "Forecasts are sampled every 10, 25 or 50 miles along each route, timed to when your truck will actually be there."],
  [Layers, "Multi-route optimization", "Up to three alternatives are generated and re-ranked instantly for your chosen priority."],
  [Radar, "Explainable risk engine", "Every Low to No Travel rating shows the wind, rain or snow value and threshold behind it."],
  [MapIcon, "Interactive weather map", "See the route, checkpoint markers and a risk heat layer on one Mapbox view."],
  [SlidersHorizontal, "What-if scenario simulator", "Change load, wind and rainfall and watch every checkpoint and route ranking update locally."],
  [Gauge, "Checkpoint-level intelligence", "Open any checkpoint for its forecast time, hazard values, primary risk factor and load considered."],
];

const STEPS = [
  [MapPin, "Enter trip details", "Origin, destination, departure time and truck load."],
  [Route, "Generate alternative routes", "Up to three driving routes are requested and compared."],
  [Activity, "Analyze weather at checkpoints", "Wind, rain and snow are classified along the way."],
  [Target, "Select the best-ranked route", "Pick the route that fits your priority and risk limits."],
];

const MODES = [
  [ShieldCheck, "Safest route", "Heavily penalizes severe and high-risk miles. Any No Travel segment removes a route from the recommendation.", "#34d399"],
  [Scale, "Balanced route", "Weighs weather exposure first, with a small allowance for travel time. The default for most dispatches.", "#22d3ee"],
  [Zap, "Fastest route", "Ranks mainly on estimated journey time while still penalizing severe and high-risk weather.", "#a78bfa"],
  [Fuel, "Fuel-efficient route", "Ranks on estimated fuel demand (illustrative 6.5 mpg), with weather penalties applied on top.", "#fbbf24"],
];

const STACK = [
  ["Rx", "React.js", "Interface"], ["Dj", "Django REST Framework", "API"], ["Py", "Python", "Risk engine"],
  ["Mb", "Mapbox", "Maps and routing"], ["Om", "Open-Meteo", "Forecast data"],
];

const WHY = [
  "Weather-aware freight decisions, made before dispatch",
  "Transparent risk classification you can audit",
  "Load-sensitive wind thresholds for heavy trucks",
  "Side-by-side comparison of multiple routes",
  "Scenario-based risk evaluation with no extra API calls",
];

const DEMO = [
  { id: "A", name: "Inland corridor", score: 18, time: "6h 52m", dist: "318 mi", cov: 96, worst: "Moderate", best: true, mix: [78, 16, 6, 0] },
  { id: "B", name: "Coastal bypass", score: 34, time: "6h 21m", dist: "329 mi", cov: 92, worst: "High", mix: [52, 30, 18, 0] },
  { id: "C", name: "Highway express", score: 61, time: "5h 58m", dist: "311 mi", cov: 88, worst: "Severe", mix: [31, 28, 22, 19] },
];
const RISK = ["#34d399", "#fbbf24", "#fb923c", "#f87171"];
const RISK_NAME = ["Low", "Moderate", "High", "Severe"];

function Reveal({ as: Tag = "div", delay = 0, className = "", children, ...rest }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) { setSeen(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.15 });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`lp-reveal ${seen ? "in" : ""} ${className}`} style={{ "--d": `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
}

const goTo = (id) => (event) => {
  event.preventDefault();
  const el = id === "top" ? document.body : document.getElementById(id);
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
};

function Logo() {
  return (
    <span className="lp-logo">
      <span className="lp-logo-mark"><Truck size={20} /></span>
      <span>RouteWise <em>Intelligence</em></span>
    </span>
  );
}

function Navbar({ onLaunch }) {
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={`lp-nav ${solid || open ? "solid" : ""}`}>
      <div className="lp-wrap lp-nav-inner">
        <a href="#top" onClick={goTo("top")} aria-label="RouteWise home"><Logo /></a>
        <nav className={`lp-links ${open ? "open" : ""}`} aria-label="Primary">
          {NAV.map(([label, id]) => (
            <a key={id} href={`#${id}`} onClick={(e) => { goTo(id)(e); setOpen(false); }}>{label}</a>
          ))}
          <button className="lp-btn lp-btn-primary lp-nav-cta-mobile" onClick={onLaunch}>Get started</button>
        </nav>
        <button className="lp-btn lp-btn-primary lp-nav-cta" onClick={onLaunch}>Get started</button>
        <button className="lp-burger" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
}

function HeroArt() {
  const route = "M110 420 C 190 340, 130 250, 270 205 C 410 160, 410 130, 500 60";
  const grid = [-260, -140, -20, 100, 200, 280, 360, 460, 580, 700, 820];
  return (
    <div className="lp-art" aria-hidden="true">
      <div className="lp-rain" />
      <svg viewBox="0 0 560 450">
        <defs>
          <linearGradient id="glow" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#22d3ee" /><stop offset=".55" stopColor="#3b82f6" /><stop offset="1" stopColor="#a78bfa" />
          </linearGradient>
          <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" />
          </linearGradient>
          <mask id="floor"><rect width="560" height="450" fill="url(#fade)" /></mask>
          <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#67e8f9" stopOpacity=".7" /><stop offset="1" stopColor="#67e8f9" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="horizon" cx=".5" cy="0" r=".7">
            <stop offset="0" stopColor="#6d4cff" stopOpacity=".45" /><stop offset="1" stopColor="#6d4cff" stopOpacity="0" />
          </radialGradient>
          <filter id="blur"><feGaussianBlur stdDeviation="7" /></filter>
        </defs>
        <ellipse cx="280" cy="40" rx="300" ry="120" fill="url(#horizon)" />
        <g mask="url(#floor)" stroke="#60a5fa" strokeWidth="1" opacity=".5">
          {grid.map((x) => <line key={x} x1="280" y1="40" x2={x} y2="450" strokeOpacity=".28" />)}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const y = 40 + Math.pow(i / 7, 2) * 410 + 10;
            return <line key={i} x1="0" x2="560" y1={y} y2={y} strokeOpacity=".3" />;
          })}
        </g>
        <path d="M150 432 C 240 350, 220 290, 340 245 C 460 200, 450 190, 530 110" fill="none" stroke="#a78bfa" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" opacity=".7" />
        <path d="M70 425 C 130 350, 90 270, 220 222 C 350 174, 330 140, 420 76" fill="none" stroke="#3b82f6" strokeWidth="2" opacity=".5" />
        <path d={route} fill="none" stroke="url(#glow)" strokeWidth="16" opacity=".45" filter="url(#blur)" />
        <path d={route} fill="none" stroke="url(#glow)" strokeWidth="5" strokeLinecap="round" />
        <path d={route} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" strokeDasharray="2 14" strokeLinecap="round" className="lp-dash" />
        {[[151, 354, "#34d399"], [208, 236, "#fbbf24"], [340, 179, "#fb923c"], [458, 95, "#34d399"]].map(([x, y, c]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="15" fill={c} opacity=".2" className="lp-pulse" />
            <circle cx={x} cy={y} r="6.5" fill={c} stroke="#fff" strokeWidth="2" />
          </g>
        ))}
        <g>
          <animateMotion dur="11s" repeatCount="indefinite" rotate="auto" path={route} />
          <g transform="scale(1.35)">
            <polygon points="18,-3 62,-16 62,12 18,3" fill="url(#beam)" />
            <ellipse cx="-4" cy="10" rx="26" ry="4" fill="#22d3ee" opacity=".35" filter="url(#blur)" />
            <rect x="-26" y="-9" width="30" height="17" rx="3" fill="#e2e8f0" />
            <rect x="-26" y="-9" width="30" height="5" rx="2" fill="#cbd5e1" />
            <path d="M6 -6 h8 q4 0 5 4 l2 6 v5 h-15 z" fill="#22d3ee" />
            <path d="M14 -4 h3 q2 0 3 3 l1 3 h-7 z" fill="#0b1226" opacity=".8" />
            <circle cx="-17" cy="9" r="3.4" fill="#0b1226" stroke="#94a3b8" /><circle cx="-6" cy="9" r="3.4" fill="#0b1226" stroke="#94a3b8" />
            <circle cx="12" cy="9" r="3.4" fill="#0b1226" stroke="#94a3b8" />
            <circle cx="21" cy="0" r="1.8" fill="#fff" />
          </g>
        </g>
      </svg>
      <div className="lp-chip lp-chip-a"><Wind size={16} /><div><b>38 mph</b><small>Gusts at checkpoint 7</small></div><span className="lp-tag" style={{ "--c": "#fb923c" }}>High</span></div>
      <div className="lp-chip lp-chip-c"><ShieldCheck size={16} /><div><b>Risk index 18/100</b><small>Recommended route</small></div></div>
      <div className="lp-chip lp-chip-b"><CloudRain size={16} /><div><b>0.12 in/hr</b><small>Rain near Salem</small></div><span className="lp-tag" style={{ "--c": "#fbbf24" }}>Moderate</span></div>
      <div className="lp-chip lp-chip-d"><Cloud size={16} /><div><b>96% coverage</b><small>Forecast checkpoints</small></div></div>
    </div>
  );
}

function Hero({ onLaunch }) {
  return (
    <section className="lp-hero" id="top">
      <div className="lp-wrap lp-hero-grid">
        <div className="lp-hero-copy">
          <p className="lp-pill"><Sparkles size={14} /> Predictive weather-aware freight routing</p>
          <h1>The future of freight routing is weather intelligent.</h1>
          <p className="lp-lead">
            Navigate beyond the fastest route. Make smarter freight decisions with predictive weather intelligence,
            real-time risk assessment and multi-route optimization.
          </p>
          <div className="lp-actions">
            <button className="lp-btn lp-btn-primary lp-btn-lg" onClick={onLaunch}>Launch RouteWise <ArrowRight size={18} /></button>
            <button className="lp-btn lp-btn-ghost lp-btn-lg" onClick={goTo("features")}>Explore features</button>
          </div>
          <ul className="lp-proof">
            <li><b>3</b> route alternatives</li><li><b>48h</b> forecast window</li><li><b>3</b> hazard types</li>
          </ul>
        </div>
        <HeroArt />
      </div>
    </section>
  );
}

function Heading({ title, text, id }) {
  return (
    <Reveal className="lp-heading">
      <h2 id={id}>{title}</h2>
      {text && <p>{text}</p>}
    </Reveal>
  );
}

function Preview() {
  return (
    <section className="lp-section" aria-labelledby="preview-title">
      <div className="lp-wrap">
        <Heading id="preview-title" title="See the decision before you dispatch" text="Three routes, ranked by weather exposure, time and coverage." />
        <Reveal className="lp-window">
          <div className="lp-window-bar">
            <i /><i /><i />
            <span>Route risk command center</span>
            <em className="lp-demo">Demonstration data</em>
          </div>
          <div className="lp-window-body">
            {DEMO.map((r, idx) => (
              <article key={r.id} className={`lp-route ${r.best ? "best" : ""}`} style={{ "--d": `${idx * 90}ms` }}>
                <div className="lp-route-top">
                  <div><small>Option {r.id}</small><h3>{r.name}</h3></div>
                  {r.best && <span className="lp-badge"><Check size={12} /> Recommended</span>}
                </div>
                <div className="lp-score">
                  <div><small>Safety risk index</small><strong>{r.score}<em>/100</em></strong></div>
                  <div className="lp-meter"><i style={{ width: `${r.score}%`, background: r.score > 50 ? RISK[3] : r.score > 25 ? RISK[2] : RISK[0] }} /></div>
                </div>
                <div className="lp-mix" role="img" aria-label={`Risk mix: ${r.mix.map((v, i) => `${RISK_NAME[i]} ${v}%`).join(", ")}`}>
                  {r.mix.map((v, i) => <i key={i} style={{ width: `${v}%`, background: RISK[i] }} />)}
                </div>
                <dl className="lp-stats">
                  <div><dt>Travel time</dt><dd>{r.time}</dd></div>
                  <div><dt>Distance</dt><dd>{r.dist}</dd></div>
                  <div><dt>Coverage</dt><dd>{r.cov}%</dd></div>
                </dl>
                <p className="lp-worst">Highest risk <span className="lp-tag" style={{ "--c": RISK[RISK_NAME.indexOf(r.worst)] }}>{r.worst}</span></p>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className="lp-section" id="features" aria-labelledby="features-title">
      <div className="lp-wrap">
        <Heading id="features-title" title="Everything a dispatcher needs to read the road ahead" text="Built around the real route, the real forecast and the real load." />
        <div className="lp-grid-3">
          {FEATURES.map(([Icon, title, text], i) => (
            <Reveal as="article" key={title} delay={i * 70} className="lp-card">
              <span className="lp-icon"><Icon size={22} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="lp-section" id="how" aria-labelledby="how-title">
      <div className="lp-wrap">
        <Heading id="how-title" title="From trip details to a ranked route in four steps" />
        <ol className="lp-steps">
          {STEPS.map(([Icon, title, text], i) => (
            <Reveal as="li" key={title} delay={i * 130} className="lp-step">
              <span className="lp-step-dot"><Icon size={20} /></span>
              <small>Step {i + 1}</small>
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Modes() {
  return (
    <section className="lp-section" aria-labelledby="modes-title">
      <div className="lp-wrap">
        <Heading id="modes-title" title="One forecast, four ways to rank it" text="Switch priority and the same routes are re-scored on the spot." />
        <div className="lp-grid-4">
          {MODES.map(([Icon, title, text, color], i) => (
            <Reveal as="article" key={title} delay={i * 70} className="lp-card lp-mode" style={{ "--c": color }}>
              <span className="lp-icon"><Icon size={22} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Stack() {
  return (
    <section className="lp-section" id="technology" aria-labelledby="tech-title">
      <div className="lp-wrap">
        <Heading id="tech-title" title="Built on a modern, open stack" text="A React interface on a Django REST API, with Mapbox and Open-Meteo supplying routes and forecasts." />
        <ul className="lp-stack">
          {STACK.map(([mono, name, role], i) => (
            <Reveal as="li" key={name} delay={i * 60} className="lp-tech">
              <span>{mono}</span>
              <div><b>{name}</b><small>{role}</small></div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Why() {
  return (
    <section className="lp-section" id="about" aria-labelledby="why-title">
      <div className="lp-wrap lp-why">
        <Reveal>
          <h2 id="why-title">Why RouteWise?</h2>
          <p className="lp-lead">
            The fastest route is not always the safest one for a loaded truck. RouteWise shows where weather will
            matter on your journey, and explains why.
          </p>
        </Reveal>
        <ul>
          {WHY.map((item, i) => (
            <Reveal as="li" key={item} delay={i * 70}>
              <span><Check size={16} /></span>{item}
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CTA({ onLaunch }) {
  return (
    <section className="lp-section">
      <Reveal className="lp-wrap lp-cta">
        <h2>Every journey deserves a smarter route.</h2>
        <p>Start making informed freight routing decisions with RouteWise Intelligence.</p>
        <button className="lp-btn lp-btn-light lp-btn-lg" onClick={onLaunch}>Launch application <ArrowRight size={18} /></button>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-grid">
        <div>
          <Logo />
          <p>Predictive weather-aware freight routing. Decision support for safer truck journeys.</p>
        </div>
        <nav aria-label="Footer">
          <h4>Explore</h4>
          {NAV.map(([label, id]) => <a key={id} href={`#${id}`} onClick={goTo(id)}>{label}</a>)}
        </nav>
        <div>
          <h4>Technology</h4>
          {STACK.map(([, name]) => <span key={name}>{name}</span>)}
        </div>
      </div>
      <div className="lp-wrap lp-copy">
        <span>© {new Date().getFullYear()} RouteWise Intelligence. All rights reserved.</span>
        <span><Eye size={13} /> Decision support only. Verify conditions before dispatch.</span>
      </div>
    </footer>
  );
}

export default function Landing({ onLaunch }) {
  useEffect(() => {
    const previous = document.body.style.background;
    document.body.style.background = "#060b1a";
    return () => { document.body.style.background = previous; };
  }, []);
  return (
    <div className="lp">
      <Navbar onLaunch={onLaunch} />
      <main>
        <Hero onLaunch={onLaunch} />
        <Preview />
        <Features />
        <HowItWorks />
        <Modes />
        <Stack />
        <Why />
        <CTA onLaunch={onLaunch} />
      </main>
      <Footer />
    </div>
  );
}