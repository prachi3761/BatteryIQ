import { useState, useEffect } from 'react'
import './App.css'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const round1 = (x) => Math.round(x * 10) / 10
const inr = (x) => '₹' + Math.round(x).toLocaleString('en-IN')
const fmtDelta = (n, unit = '') => `${n > 0 ? '+' : ''}${round1(n)}${unit}`
const day = (d) => new Date(d).toLocaleDateString('en-IN')

const ui = {
  card: { background: '#fff', borderRadius: 14, padding: 22, marginBottom: 20, boxShadow: '0 1px 4px rgba(0,0,0,.08)' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))', gap: 14 },
  label: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#475569' },
  input: { padding: '9px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 },
  row: { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' },
  ghost: { background: '#e2e8f0', color: '#0f172a' },
  muted: { color: '#64748b', fontSize: 13 },
  err: { color: '#dc2626', fontSize: 14 },
  th: { padding: 8 },
}

/* ---------- Validation (mirrors the server) ---------- */
const RANGE = {
  odometerKm: [0, 1e6], lifetimeKwh: [0, 5e5], avgSoc: [0, 100], avgTemp: [-30, 60],
  dcFastPct: [0, 100], heatPct: [0, 100], deepPerMonth: [0, 60], measuredSoH: [30, 100],
  resistanceMohm: [0.1, 1000], baselineMohm: [0.1, 1000],
}
const REQUIRED_DIAG = ['odometerKm', 'avgSoc', 'avgTemp', 'dcFastPct', 'heatPct', 'deepPerMonth']

function checkDiag(d, base) {
  const e = {}
  for (const [k, [lo, hi]] of Object.entries(RANGE)) {
    const raw = d[k]
    if (raw === undefined || raw === null || raw === '') { if (REQUIRED_DIAG.includes(k)) e[k] = 'Required'; continue }
    const n = Number(raw)
    if (!Number.isFinite(n) || n < lo || n > hi) e[k] = `Enter ${lo.toLocaleString()} to ${hi.toLocaleString()}`
  }
  const hasResistance = d.resistanceMohm !== undefined && d.resistanceMohm !== null && d.resistanceMohm !== ''
  const hasBaseline = d.baselineMohm !== undefined && d.baselineMohm !== null && d.baselineMohm !== ''
  if (hasResistance !== hasBaseline) {
    e.resistanceMohm = 'Enter both resistance values, or leave both blank'
    e.baselineMohm = 'Enter both resistance values, or leave both blank'
  }
  if (!(Number(base) > 0)) e.base = 'Enter a value above 0'
  return e
}

function checkVehicle(f) {
  const e = {}, y = Number(f.year), yr = new Date().getFullYear()
  if (!String(f.make).trim()) e.make = 'Required'
  if (!String(f.model).trim()) e.model = 'Required'
  if (!(y >= 2008 && y <= yr + 1)) e.year = `Enter 2008 to ${yr + 1}`
  if (!(Number(f.packKwh) >= 10 && Number(f.packKwh) <= 250)) e.packKwh = 'Enter 10 to 250'
  if (f.odometerKm !== '' && !(Number(f.odometerKm) >= 0 && Number(f.odometerKm) <= 1e6)) e.odometerKm = 'Enter 0 to 1,000,000'
  if (f.vin && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(f.vin)) e.vin = '17 characters, no I, O or Q'
  return e
}

/* ---------- Risk rules ---------- */
const RISK = { High: '#dc2626', Watch: '#d97706', OK: '#059669' }
const ORDER = { OK: 0, Watch: 1, High: 2 }

function riskOf(r) {
  let level = 'OK'
  const reasons = []
  const bump = (l, t) => { if (ORDER[l] > ORDER[level]) level = l; reasons.push(t) }
  if (r.soh < 75) bump('High', `Battery health ${r.soh}% is below the 75% threshold`)
  else if (r.soh < 80) bump('Watch', `Battery health ${r.soh}% is below 80%`)
  if (r.remainingYears < 2) bump('High', `Only about ${r.remainingYears} years of useful life left`)
  else if (r.remainingYears < 4) bump('Watch', `About ${r.remainingYears} years of useful life left`)
  if (r.confidence.label === 'Low') bump('Watch', 'Low confidence. Run a physical capacity test before pricing')
  return { level, reasons }
}

function RiskBadge({ level }) {
  const text = level === 'High' ? 'High risk' : level === 'Watch' ? 'Watch' : 'Healthy'
  return <span style={{ background: RISK[level], color: '#fff', borderRadius: 99, padding: '2px 10px', fontSize: 12, fontWeight: 600 }}>{text}</span>
}

/* ---------- API helper ---------- */
async function api(path, { method = 'GET', body, token, blob } = {}) {
  const res = await fetch('https://battery-iq-1x57.vercel.app/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
    const err = new Error(e.error || 'Request failed')
    err.status = res.status
    throw err
  }
  return blob ? res.blob() : res.json()
}

async function downloadPdf(call, id, name) {
  const b = await call(`/appraisals/${id}/pdf`, { blob: true })
  const url = URL.createObjectURL(b)
  const a = document.createElement('a')
  a.href = url
  a.download = `BatteryIQ-${name.replace(/\s+/g, '-')}.pdf`
  a.click()
  URL.revokeObjectURL(url)
}

/* ---------- Small components ---------- */
function Field({ label, error, ...p }) {
  return (
    <label style={ui.label}>{label}
      <input style={{ ...ui.input, ...(error ? { borderColor: '#dc2626' } : {}) }} {...p} />
      {error && <span style={{ color: '#dc2626', fontSize: 12 }}>{error}</span>}
    </label>
  )
}

function BatteryGauge({ soh }) {
  const color = soh >= 80 ? '#2bb6a3' : soh >= 70 ? '#f59e0b' : '#ef4444'
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <div style={{ width: 260, height: 100, border: '4px solid #2bb6a3', borderRadius: 14, padding: 6, background: '#0f172a' }}>
        <div style={{ width: `${soh}%`, height: '100%', background: color, borderRadius: 8, display: 'grid', placeItems: 'center', fontSize: 34, fontWeight: 700, color: '#0f172a' }}>{soh}%</div>
      </div>
      <div style={{ width: 10, height: 36, background: '#2bb6a3', borderRadius: '0 4px 4px 0' }} />
    </div>
  )
}

function Bars({ data, unit = '', max }) {
  const m = max ?? Math.max(...data.map((d) => d.value), 1)
  return data.map((d) => (
    <div key={d.label} style={{ marginBottom: 10 }}>
      <div style={{ ...ui.row, justifyContent: 'space-between', fontSize: 13 }}><span>{d.label}</span><b>{d.value}{unit}</b></div>
      <div style={{ background: '#e2e8f0', borderRadius: 6, height: 10 }}>
        <div style={{ width: `${(d.value / m) * 100}%`, height: '100%', background: d.color || '#2bb6a3', borderRadius: 6 }} />
      </div>
    </div>
  ))
}

function Grid({ W, H, P, y, ticks }) {
  return ticks.map((s) => (
    <g key={s}>
      <line x1={P} x2={W - P} y1={y(s)} y2={y(s)} stroke={s === 70 ? '#ef4444' : '#e2e8f0'} strokeDasharray={s === 70 ? '4' : '0'} />
      <text x={4} y={y(s) + 4} fontSize="11" fill="#64748b">{s}</text>
    </g>
  ))
}

function SoHChart({ curve, age }) {
  const W = 520, H = 240, P = 36
  const maxT = curve[curve.length - 1].t
  const x = (t) => P + (t / maxT) * (W - P * 2)
  const y = (s) => H - P - ((clamp(s, 60, 100) - 60) / 40) * (H - P * 2)
  const line = (k) => curve.map((c) => `${x(c.t)},${y(c[k])}`).join(' ')
  const now = curve[Math.min(Math.round(age), maxT)]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 560 }}>
      <Grid W={W} H={H} P={P} y={y} ticks={[60, 70, 80, 90, 100]} />
      {curve.map((c) => <text key={c.t} x={x(c.t) - 3} y={H - 14} fontSize="11" fill="#64748b">{c.t}</text>)}
      <polyline points={line('gentle')} fill="none" stroke="#2bb6a3" strokeWidth="2" strokeDasharray="5" />
      <polyline points={line('heavy')} fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="5" />
      <polyline points={line('me')} fill="none" stroke="#0f172a" strokeWidth="3" />
      <circle cx={x(now.t)} cy={y(now.me)} r="5" fill="#0f172a" />
      <text x={W / 2 - 40} y={H - 1} fontSize="11" fill="#64748b">Years in service</text>
    </svg>
  )
}

function Scatter({ points, curve }) {
  const W = 520, H = 260, P = 38
  const maxX = curve[curve.length - 1].t
  const x = (t) => P + (clamp(t, 0, maxX) / maxX) * (W - P * 2)
  const y = (s) => H - P - ((clamp(s, 50, 100) - 50) / 50) * (H - P * 2)
  const line = (k) => curve.map((c) => `${x(c.t)},${y(c[k])}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 560 }}>
      <Grid W={W} H={H} P={P} y={y} ticks={[50, 60, 70, 80, 90, 100]} />
      {curve.map((c) => <text key={c.t} x={x(c.t) - 3} y={H - 18} fontSize="11" fill="#64748b">{c.t}</text>)}
      <polyline points={line('gentle')} fill="none" stroke="#2bb6a3" strokeWidth="2" strokeDasharray="5" />
      <polyline points={line('heavy')} fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="5" />
      {points.map((p, i) => (
        <circle key={i} cx={x(p.x)} cy={y(p.y)} r="6" fill={p.color} stroke="#fff"><title>{p.label}</title></circle>
      ))}
      <text x={W / 2 - 30} y={H - 3} fontSize="11" fill="#64748b">Age (years)</text>
    </svg>
  )
}

function Trend({ values, labels }) {
  const W = 520, H = 200, P = 36, n = values.length
  const x = (i) => (n === 1 ? W / 2 : P + (i / (n - 1)) * (W - P * 2))
  const y = (s) => H - P - ((clamp(s, 50, 100) - 50) / 50) * (H - P * 2)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 560 }}>
      <Grid W={W} H={H} P={P} y={y} ticks={[50, 60, 70, 80, 90, 100]} />
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="#0f172a" strokeWidth="2.5" />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="4" fill="#2bb6a3"><title>{`${labels[i]}: ${v}%`}</title></circle>)}
      <text x={P} y={H - 8} fontSize="11" fill="#64748b">{labels[0]}</text>
      {n > 1 && <text x={W - P - 60} y={H - 8} fontSize="11" fill="#64748b">{labels[n - 1]}</text>}
    </svg>
  )
}
// login component

function Login({ onAuth }) {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)

  const update = (key) => (e) =>
    setF((old) => ({ ...old, [key]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    setLoading(true)

    try {
      const result = await api(`/auth/${mode}`, {
        method: 'POST',
        body: f
      })
      onAuth(result)
    } catch (error) {
      setErr(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="biq-page">
      <style>{`
        .biq-page, .biq-page * {
          box-sizing: border-box !important;
        }
        .biq-page {
          min-height:100vh !important;
          width:100% !important;
          display:grid !important;
          grid-template-columns:minmax(0,1.35fr) minmax(380px,.75fr) !important;
          background:#061522 !important;
          color:#f8fafc !important;
          font-family:Inter,Arial,sans-serif !important;
          overflow:hidden !important;
        }
        .biq-page button, .biq-page input {
          font-family:inherit !important;
        }
        .biq-left {
          min-width:0;
          min-height:100vh;
          padding:35px 5%;
          position:relative;
          display:flex;
          flex-direction:column;
          justify-content:space-between;
          overflow:hidden;
          background:
            radial-gradient(ellipse at 70% 55%,#087c8050,transparent 45%),
            radial-gradient(ellipse at 20% 15%,#17476b,transparent 50%),
            linear-gradient(145deg,#071b2b,#092b40 55%,#041522);
        }
        .biq-left:before {
          content:"";
          position:absolute;
          width:500px;height:500px;
          right:-160px;top:100px;
          border-radius:50%;
          border:1px solid #29d9d522;
          box-shadow:0 0 0 35px #29d9d508,0 0 0 75px #29d9d505;
          pointer-events:none;
        }
        .biq-brand {
          position:relative;z-index:2;
          display:flex;align-items:center;gap:12px;
          font-size:29px;font-weight:850;letter-spacing:-1px;
        }
        .biq-brand span span { color:#2ce5d2; }
        .biq-mark {
          width:46px;height:46px;border-radius:14px;
          display:grid;place-items:center;
          background:linear-gradient(145deg,#16b9b5,#064052);
          color:#fff;font-size:28px;
          box-shadow:0 0 25px #13d9d455,inset 0 1px 5px #ffffff55;
        }
        .biq-hero {
          position:relative;z-index:2;
          margin:45px 0 25px;
          max-width:790px;
        }
        .biq-tag {
          display:inline-block;
          border:1px solid #24daca;
          border-radius:30px;
          color:#5cf4e1;
          background:#063b4b80;
          padding:9px 15px;
          font-size:11px;font-weight:800;letter-spacing:1.3px;
        }
        .biq-hero h1 {
          color:#fff !important;
          font-size:clamp(40px,4.6vw,66px);
          line-height:1.05;
          letter-spacing:-2.5px;
          margin:24px 0 17px;
          font-weight:850;
        }
        .biq-hero h1 span { color:#27e3d2; }
        .biq-desc {
          color:#c3d8e3;
          max-width:510px;
          font-size:15px;
          line-height:1.75;
        }
        .biq-visual {
          position:relative;
          height:300px;
          max-width:690px;
          margin:22px 0 15px;
          perspective:1000px;
        }
        .biq-platform {
          position:absolute;
          left:8%;right:8%;bottom:22px;
          height:75px;
          border-radius:50%;
          background:#0bc9b522;
          filter:blur(16px);
        }
        .biq-battery {
          position:absolute;
          left:3%;bottom:38px;
          width:62%;height:105px;
          transform:rotateX(55deg) rotateZ(-9deg);
          transform-style:preserve-3d;
          border:2px solid #48e9db;
          border-radius:14px;
          background:linear-gradient(145deg,#426171,#102c3e 65%);
          box-shadow:0 25px 30px #0009,0 0 25px #13e2d544;
          display:grid;
          grid-template-columns:repeat(6,1fr);
          gap:7px;padding:12px;
        }
        .biq-battery:after {
          content:"";
          position:absolute;
          left:8px;right:8px;bottom:-16px;
          height:15px;border-radius:0 0 10px 10px;
          background:linear-gradient(90deg,#102b3c,#28717c,#102b3c);
          transform:translateZ(-12px);
        }
        .biq-cell {
          border-radius:7px;
          background:linear-gradient(90deg,#0a8d83,#58ffe1 45%,#087d86);
          border:1px solid #a6fff2;
          box-shadow:inset 0 0 9px #fff9,0 0 13px #16e8cf77;
        }
        .biq-car {
          position:absolute;
          right:5%;top:24px;
          width:53%;height:115px;
          filter:drop-shadow(0 17px 15px #0009);
        }
        .biq-car svg {
          width:100%;height:100%;
          overflow:visible;
        }
        .biq-glow {
          position:absolute;
          right:14%;top:128px;
          width:120px;height:5px;
          border-radius:50%;
          background:#30f3dd;
          filter:blur(13px);
        }
        .biq-analytics {
          position:absolute;
          right:0;bottom:0;
          width:53%;
          min-width:270px;
          padding:17px;
          display:grid;
          grid-template-columns:105px 1fr;
          gap:15px;
          align-items:center;
          border:1px solid #37e8d7;
          border-radius:18px;
          background:linear-gradient(145deg,#0d3949ed,#061d2bed);
          box-shadow:0 15px 45px #0008,0 0 25px #16d9c833;
          backdrop-filter:blur(15px);
        }
        .biq-ring {
          width:96px;height:96px;
          display:grid;place-items:center;
          border-radius:50%;
          border:9px solid #24dfc7;
          border-left-color:#7cf2a3;
          box-shadow:0 0 20px #18dfc544,inset 0 0 14px #18dfc522;
          text-align:center;
          color:white;font-size:23px;font-weight:850;
        }
        .biq-ring small {
          display:block;font-size:11px;color:#a8c9d4;
        }
        .biq-metrics {
          display:grid;gap:12px;
          color:#a9c8d5;font-size:11px;
        }
        .biq-metrics strong {
          display:block;color:#4cebd9;
          font-size:13px;margin-top:3px;
        }
        .biq-features {
          position:relative;z-index:2;
          display:grid;
          grid-template-columns:repeat(3,minmax(0,1fr));
          gap:12px;
        }
        .biq-feature {
          display:flex;align-items:center;gap:12px;
          padding:15px 12px;
          border:1px solid #227f8a;
          border-radius:14px;
          background:linear-gradient(145deg,#123b4de8,#092638e8);
          color:#edfafa;font-size:12px;font-weight:700;
          box-shadow:0 8px 25px #0003;
        }
        .biq-feature b {
          color:#35ead9;font-size:25px;
        }
        .biq-footer {
          position:relative;z-index:2;
          color:#91adbd;font-size:11px;margin-top:25px;
        }
        .biq-right {
          min-width:0;min-height:100vh;
          padding:35px;
          display:grid;place-items:center;
          background:linear-gradient(145deg,#0a2638,#041522);
          border-left:1px solid #1c5664;
        }
        .biq-form {
          width:100%;max-width:440px;
          padding:38px;
          border:1px solid #1e9a99;
          border-radius:22px;
          background:linear-gradient(145deg,#103246,#081c2b);
          box-shadow:0 0 35px #14d9cc18,0 25px 65px #0008;
        }
        .biq-eyebrow {
          color:#44ebda;font-size:12px;
          font-weight:850;letter-spacing:2px;
          margin-bottom:14px;
        }
        .biq-form h2 {
          color:#fff !important;
          font-size:27px;margin:0;
          line-height:1.25;
        }
        .biq-form p {
          color:#a9c0ce;
          font-size:13px;line-height:1.6;
        }
        .biq-form .biq-sub { margin:12px 0 27px; }
        .biq-form label {
          display:block !important;
          width:100% !important;
          color:#d9e9ef !important;
          font-size:13px !important;
          font-weight:650;
          margin:17px 0 !important;
        }
        .biq-form input {
          display:block !important;
          width:100% !important;
          height:48px;
          padding:0 14px !important;
          margin-top:9px !important;
          border:1px solid #416276 !important;
          border-radius:10px !important;
          background:#061b2a !important;
          color:#fff !important;
          font-size:14px !important;
          outline:none !important;
        }
        .biq-form input:focus {
          border-color:#35e7d7 !important;
          box-shadow:0 0 0 3px #25d9ca22 !important;
        }
        .biq-form input::placeholder { color:#8199a9; }
        .biq-submit {
          display:block;width:100%;
          min-height:51px;
          margin-top:9px;
          border:0;border-radius:11px;
          background:linear-gradient(90deg,#1ed8c5,#46f2c9);
          color:#03272b;font-size:15px;font-weight:850;
          cursor:pointer;
          box-shadow:0 8px 25px #1bd9c333;
          transition:transform .2s;
        }
        .biq-submit:hover { transform:translateY(-2px); }
        .biq-submit:disabled { opacity:.6;cursor:wait; }
        .biq-switch {
          text-align:center;
          color:#b8cbd5 !important;
          margin-top:23px;
        }
        .biq-switch button {
          border:0;background:none;
          color:#42e9d8;font-weight:800;
          cursor:pointer;font-size:13px;
        }
        .biq-error {
          padding:10px 12px;
          background:#51252e;
          border:1px solid #8b4650;
          border-radius:8px;
          color:#ffd9de !important;
        }
        .biq-divider {
          border:0;border-top:1px solid #294b5c;
          margin:25px 0 18px;
        }
        .biq-trust {
          display:grid;grid-template-columns:repeat(3,1fr);
          text-align:center;color:#a9c3d0;font-size:12px;
        }
        .biq-trust strong {
          display:block;color:#36e8d6;
          font-size:20px;margin-bottom:5px;
        }
        @media(max-width:1050px) {
          .biq-page { grid-template-columns:1fr !important; }
          .biq-left { min-height:auto; }
          .biq-right { min-height:auto;border-left:0;border-top:1px solid #1c5664; }
          .biq-hero { max-width:850px; }
        }
        @media(max-width:600px) {
          .biq-left { padding:25px 20px; }
          .biq-hero h1 { font-size:42px; }
          .biq-visual { height:260px; }
          .biq-analytics { width:75%;min-width:0;padding:12px;grid-template-columns:75px 1fr; }
          .biq-ring { width:72px;height:72px;font-size:18px;border-width:7px; }
          .biq-features { grid-template-columns:1fr; }
          .biq-right { padding:25px 16px; }
          .biq-form { padding:27px 21px; }
        }
      `}</style>

      <section className="biq-left">
        <div className="biq-brand">
          <div className="biq-mark">ϟ</div>
          <span>Battery<span>IQ</span></span>
        </div>

        <div className="biq-hero">
          <div className="biq-tag">EV BATTERY INTELLIGENCE PLATFORM</div>

          <h1>
            Know Your<br />
            Battery.<br />
            <span>Drive Better</span><br />
            Decisions.
          </h1>

          <p className="biq-desc">
            Smarter electric vehicle battery health estimation.
            Understand degradation, predict battery life and make
            confident EV trade-in decisions.
          </p>

          <div className="biq-visual">
            <div className="biq-platform"></div>

            <div className="biq-car">
              <svg viewBox="0 0 440 150" role="img" aria-label="Electric car illustration">
                <defs>
                  <linearGradient id="carPaint" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#b8f8ff"/>
                    <stop offset=".35" stopColor="#277e9b"/>
                    <stop offset=".7" stopColor="#12394f"/>
                    <stop offset="1" stopColor="#071b2c"/>
                  </linearGradient>
                  <linearGradient id="carGlass" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#a7efff"/>
                    <stop offset=".5" stopColor="#17455f"/>
                    <stop offset="1" stopColor="#071a2c"/>
                  </linearGradient>
                </defs>
                <path d="M28 103 L43 75 Q52 65 92 58 L139 22 Q151 13 177 13 L282 13 Q302 13 318 33 L355 67 L403 79 Q418 83 421 98 L416 119 L20 119 L18 111 Q18 104 28 103Z"
                  fill="url(#carPaint)" stroke="#68f2e8" strokeWidth="2"/>
                <path d="M151 26 L178 24 L274 24 Q291 25 305 44 L327 66 L111 66Z"
                  fill="url(#carGlass)" stroke="#8cecff" strokeWidth="2"/>
                <path d="M174 26 L169 65 M270 26 L286 65" stroke="#7ddbe9" strokeWidth="2"/>
                <path d="M42 84 Q90 71 110 72 L333 72" fill="none" stroke="#d5ffff" strokeWidth="2" opacity=".65"/>
                <path d="M357 83 L402 91 L410 99 L371 100Z" fill="#ff566c"/>
                <path d="M21 98 L60 92 L57 102 L21 106Z" fill="#58fff0"/>
                <circle cx="105" cy="116" r="25" fill="#06131f" stroke="#7898a9" strokeWidth="7"/>
                <circle cx="105" cy="116" r="10" fill="#30d8d1"/>
                <circle cx="338" cy="116" r="25" fill="#06131f" stroke="#7898a9" strokeWidth="7"/>
                <circle cx="338" cy="116" r="10" fill="#30d8d1"/>
                <path d="M65 76 L100 70" stroke="#eaffff" strokeWidth="3" opacity=".8"/>
              </svg>
            </div>

            <div className="biq-glow"></div>

            <div className="biq-battery">
              {Array.from({ length: 6 }, (_, i) => (
                <div className="biq-cell" key={i}></div>
              ))}
            </div>

            <div className="biq-analytics">
              <div className="biq-ring">
                <div>88%<small>SoH</small></div>
              </div>
              <div className="biq-metrics">
                <div>▣ Estimated battery life<strong>Illustrative</strong></div>
                <div>▥ Degradation insights<strong>Battery analysis</strong></div>
                <div>◇ Trade-in valuation<strong>Smart pricing</strong></div>
              </div>
            </div>
          </div>

          <div className="biq-features">
            <div className="biq-feature"><b>⌁</b><span>Battery SoH<br/>Analysis</span></div>
            <div className="biq-feature"><b>▱</b><span>Degradation<br/>Insights</span></div>
            <div className="biq-feature"><b>◇</b><span>EV Trade-in<br/>Valuation</span></div>
          </div>
        </div>

        <div className="biq-footer">
          © 2026 BatteryIQ · EV Sustainability · Smart Valuation
        </div>
      </section>

      <section className="biq-right">
        <form className="biq-form" onSubmit={submit}>
          <div className="biq-eyebrow">
            {mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}
          </div>

          <h2>
            {mode === 'login' ? 'Sign in to BatteryIQ' : 'Create your account'}
          </h2>

          <p className="biq-sub">
            {mode === 'login'
              ? 'Access your EV battery intelligence workspace.'
              : 'Create an account to start assessing EV batteries.'}
          </p>

          {mode === 'register' && (
            <label>
              Full name
              <input
                placeholder="Enter your name"
                value={f.name}
                onChange={update('name')}
                required
              />
            </label>
          )}

          <label>
            Email address
            <input
              type="email"
              placeholder="Enter your email"
              value={f.email}
              onChange={update('email')}
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              placeholder="Enter your password"
              value={f.password}
              onChange={update('password')}
              minLength={6}
              required
            />
          </label>

          {err && <p className="biq-error">{err}</p>}

          <button className="biq-submit" type="submit" disabled={loading}>
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in →'
                : 'Create account →'}
          </button>

          <div className="biq-switch">
            {mode === 'login'
              ? "Don't have an account?"
              : 'Already have an account?'}
            {' '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setErr('')
              }}
            >
              {mode === 'login' ? 'Create account' : 'Sign in'}
            </button>
          </div>

          <hr className="biq-divider"/>

          <div className="biq-trust">
            <span><strong>✓</strong>Secure</span>
            <span><strong>ϟ</strong>Fast</span>
            <span><strong>▥</strong>Reliable</span>
          </div>
        </form>
      </section>
    </div>
  )
}

/* ---------- Dashboard ---------- */
 
function Dashboard({ call, go }) {
  const [vehicles, setVehicles] = useState([])
  const [all, setAll] = useState([])
  const [ai, setAi] = useState(null)
  const [testing, setTesting] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.allSettled([
      call('/vehicles'),
      call('/appraisals')
    ]).then(([v, a]) => {
      if (v.status === 'fulfilled') setVehicles(v.value || [])
      if (a.status === 'fulfilled') setAll(a.value || [])
    }).finally(() => setLoading(false))
  }, [])

  const testAi = async () => {
    setTesting(true)
    try {
      setAi(await call('/ai/status'))
    } catch (e) {
      setAi({ ok: false, error: e.message })
    } finally {
      setTesting(false)
    }
  }

  const latest = {}
  for (const a of all) {
    if (!latest[a.vehicle]) latest[a.vehicle] = a
  }

  const latestRows = Object.values(latest)
  const avg = (key) => latestRows.length
    ? round1(latestRows.reduce((sum, a) => sum + Number(a.result?.[key] || 0), 0) / latestRows.length)
    : null

  const avgSoH = avg('soh')
  const avgLife = avg('remainingYears')

  const alerts = latestRows
    .map((a) => ({ a, risk: riskOf(a.result) }))
    .filter((x) => x.risk.level !== 'OK')
    .sort((a, b) => ORDER[b.risk.level] - ORDER[a.risk.level])
    .slice(0, 4)

  const stats = [
    { icon: '🚘', label: 'Registered EVs', value: vehicles.length, note: 'Vehicles in your account' },
    { icon: '🔋', label: 'Average Battery Health', value: avgSoH == null ? '—' : `${avgSoH}%`, note: 'Latest appraisal per vehicle' },
    { icon: '⏳', label: 'Average Remaining Life', value: avgLife == null ? '—' : `${avgLife} yrs`, note: 'Estimated until 70% SoH' },
    { icon: '📊', label: 'Appraisals Completed', value: all.length, note: 'Saved appraisal records' },
  ]

  return (
    <div className="dbx">
      <style>{`
        .dbx {
          color:#e6f2f7;
          min-height:100%;
          padding-bottom:30px;
          background:#071724;
          font-family:Inter,Arial,sans-serif;
        }
        .dbx * { box-sizing:border-box; }
        .dbx-head {
          display:flex;justify-content:space-between;
          align-items:center;gap:15px;flex-wrap:wrap;
          margin-bottom:22px;
        }
        .dbx-head h1 {
          color:#f5fbff;font-size:30px;
          margin:0 0 5px;font-weight:800;
        }
        .dbx-head p { color:#91adbd;margin:0;font-size:13px; }
        .dbx-btn {
          border:1px solid #25d9c9;
          background:linear-gradient(110deg,#17bcae,#38e8cf);
          color:#03272d;border-radius:10px;
          padding:12px 18px;font-weight:800;
          cursor:pointer;font-size:13px;
          box-shadow:0 5px 20px #16d8c533;
        }
        .dbx-hero {
          position:relative;overflow:hidden;
          min-height:245px;
          padding:28px 30px;
          border-radius:20px;
          border:1px solid #1c7c89;
          background:
            radial-gradient(ellipse at 78% 50%,#0d827d66,transparent 37%),
            linear-gradient(115deg,#102f45,#092638 60%,#071b2b);
          box-shadow:0 14px 35px #0004,inset 0 1px #ffffff0c;
          display:flex;align-items:center;
          justify-content:space-between;gap:20px;
        }
        .dbx-hero-copy { position:relative;z-index:2;max-width:510px; }
        .dbx-kicker {
          color:#47e9d8;font-size:11px;
          font-weight:850;letter-spacing:2px;
        }
        .dbx-hero h2 {
          color:#fff;font-size:clamp(23px,3vw,34px);
          margin:13px 0 9px;line-height:1.2;
        }
        .dbx-hero p {
          color:#b6ccd8;font-size:14px;
          line-height:1.65;margin:0;
        }
        .dbx-hero-art {
          position:relative;width:290px;height:180px;
          flex-shrink:0;perspective:700px;
        }
        .dbx-orbit {
          position:absolute;width:170px;height:170px;
          border:1px solid #30e5d533;border-radius:50%;
          right:42px;top:0;
          box-shadow:0 0 35px #12d7c522,inset 0 0 25px #12d7c511;
        }
        .dbx-pack {
          position:absolute;right:22px;top:54px;
          width:225px;height:92px;
          display:grid;grid-template-columns:repeat(6,1fr);
          gap:6px;padding:10px;
          border-radius:12px;
          border:2px solid #5ceee0;
          background:linear-gradient(145deg,#466574,#102c3e 65%);
          transform:rotateX(48deg) rotateZ(-12deg);
          box-shadow:0 25px 25px #0009,0 0 24px #18e4d244;
        }
        .dbx-pack-cell {
          border-radius:5px;
          background:linear-gradient(90deg,#078c83,#5bffe1,#0a8c8a);
          border:1px solid #b5fff4;
          box-shadow:inset 0 0 8px #fff8,0 0 9px #20ebd455;
        }
        .dbx-pack-label {
          position:absolute;right:10px;bottom:0;
          color:#6af3e4;font-size:10px;
          font-weight:800;letter-spacing:1.4px;
        }
        .dbx-stats {
          display:grid;
          grid-template-columns:repeat(4,minmax(0,1fr));
          gap:14px;margin:18px 0;
        }
        .dbx-stat {
          position:relative;overflow:hidden;
          padding:19px;
          border:1px solid #24485b;
          border-radius:15px;
          background:linear-gradient(145deg,#102b3e,#0a2030);
          box-shadow:0 8px 20px #0003;
        }
        .dbx-stat:after {
          content:"";position:absolute;
          width:90px;height:90px;right:-38px;top:-38px;
          border-radius:50%;background:#22d9c711;
        }
        .dbx-stat-top {
          display:flex;justify-content:space-between;
          align-items:center;gap:8px;
          color:#a9c1ce;font-size:12px;
        }
        .dbx-stat-icon {
          width:34px;height:34px;
          display:grid;place-items:center;
          border:1px solid #267d84;
          border-radius:10px;background:#0c3b48;
          font-size:17px;
        }
        .dbx-stat h3 {
          color:#f5fbff;font-size:27px;
          margin:14px 0 5px;font-weight:850;
        }
        .dbx-stat small { color:#829eae;font-size:11px; }
        .dbx-section {
          padding:21px;
          border:1px solid #24485b;
          border-radius:16px;
          background:linear-gradient(145deg,#102b3e,#0a2030);
          box-shadow:0 8px 20px #0003;
          margin-bottom:17px;
        }
        .dbx-section-head {
          display:flex;justify-content:space-between;
          align-items:center;gap:12px;flex-wrap:wrap;
          margin-bottom:15px;
        }
        .dbx-section h3 {
          color:#f0f9fc;font-size:17px;margin:0;
        }
        .dbx-muted { color:#91aebe;font-size:12px;line-height:1.6; }
        .dbx-alert {
          display:flex;justify-content:space-between;
          align-items:center;gap:15px;flex-wrap:wrap;
          padding:14px 0;
          border-bottom:1px solid #244455;
        }
        .dbx-alert:last-child { border-bottom:0; }
        .dbx-alert-name { color:#edf8fb;font-size:14px;font-weight:750; }
        .dbx-alert-detail { color:#94adbd;font-size:12px;margin-top:5px; }
        .dbx-risk {
          border-radius:30px;padding:6px 11px;
          font-size:11px;font-weight:800;
          white-space:nowrap;
        }
        .dbx-risk.High { color:#ffb3a9;background:#672c2d; }
        .dbx-risk.Watch { color:#ffda91;background:#60471e; }
        .dbx-risk.OK { color:#8ef0c1;background:#164b3d; }
        .dbx-empty {
          border:1px dashed #326273;
          border-radius:12px;padding:22px;
          color:#9db5c3;text-align:center;font-size:13px;
        }
        .dbx-workflow {
          display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
          gap:12px;
        }
        .dbx-step {
          padding:16px;
          border:1px solid #285469;
          border-radius:13px;
          background:linear-gradient(145deg,#12374a,#0b2536);
        }
        .dbx-step-icon {
          width:38px;height:38px;
          display:grid;place-items:center;
          background:#0b4b51;border:1px solid #27b9ae;
          color:#54f0dd;border-radius:11px;
          font-size:19px;margin-bottom:12px;
        }
        .dbx-step strong { color:#f1fbff;font-size:13px; }
        .dbx-step p { color:#92adbd;font-size:11px;line-height:1.5;margin:7px 0 0; }
        .dbx-ai {
          display:flex;align-items:center;
          justify-content:space-between;
          flex-wrap:wrap;gap:15px;
        }
        .dbx-ai-state {
          color:#9eb8c6;font-size:12px;
          margin-top:7px;overflow-wrap:anywhere;
        }
        .dbx-ai-state.ok { color:#65e5b2; }
        .dbx-ai-state.bad { color:#ffb0a7; }
        .dbx-ai-btn {
          padding:10px 15px;border-radius:9px;
          background:#123d4d;border:1px solid #2a8d94;
          color:#bffbf1;font-weight:750;cursor:pointer;
        }
        .dbx-ai-btn:disabled { opacity:.6;cursor:wait; }
        @media(max-width:1000px) {
          .dbx-stats { grid-template-columns:repeat(2,minmax(0,1fr)); }
        }
        @media(max-width:650px) {
          .dbx { padding:0 0 20px; }
          .dbx-hero { padding:22px; }
          .dbx-hero-art { display:none; }
          .dbx-stats { grid-template-columns:repeat(2,minmax(0,1fr));gap:9px; }
          .dbx-stat { padding:13px; }
          .dbx-stat h3 { font-size:22px; }
          .dbx-workflow { grid-template-columns:repeat(2,minmax(0,1fr)); }
        }
        @media(max-width:390px) {
          .dbx-stats,.dbx-workflow { grid-template-columns:1fr; }
        }
      `}</style>

      <header className="dbx-head">
        <div>
          <h1>BatteryIQ Dashboard</h1>
          <p>EV Battery Intelligence &amp; Trade-in Management</p>
        </div>
        <button className="dbx-btn" onClick={() => go('vehicles')}>
          + Register EV
        </button>
      </header>

      <section className="dbx-hero">
        <div className="dbx-hero-copy">
          <div className="dbx-kicker">BATTERY INTELLIGENCE CENTER</div>
          <h2>Know your battery.<br/>Make smarter decisions.</h2>
          <p>
            Monitor electric vehicle battery health, understand degradation
            and make more informed trade-in valuations.
          </p>
          <button
            className="dbx-btn"
            style={{ marginTop:18 }}
            onClick={() => go('assess')}
          >
            Start new assessment →
          </button>
        </div>

        <div className="dbx-hero-art" aria-label="Decorative 3D battery illustration">
          <div className="dbx-orbit"></div>
          <div className="dbx-pack">
            {Array.from({ length: 6 }, (_, i) => (
              <div className="dbx-pack-cell" key={i}></div>
            ))}
          </div>
          <div className="dbx-pack-label">EV POWER SYSTEM · BATTERYIQ</div>
        </div>
      </section>

      <section className="dbx-stats">
        {stats.map((x) => (
          <div className="dbx-stat" key={x.label}>
            <div className="dbx-stat-top">
              <span>{x.label}</span>
              <span className="dbx-stat-icon">{x.icon}</span>
            </div>
            <h3>{loading ? '...' : x.value}</h3>
            <small>{x.note}</small>
          </div>
        ))}
      </section>

      <section className="dbx-section">
        <div className="dbx-section-head">
          <h3>Battery Risk Monitor</h3>
          <span className="dbx-muted">Latest appraisal per vehicle</span>
        </div>

        {loading ? (
          <div className="dbx-empty">Loading battery records...</div>
        ) : alerts.length === 0 ? (
          <div className="dbx-empty">
            No batteries currently need attention based on available appraisals.
          </div>
        ) : alerts.map(({ a, risk }) => (
          <div className="dbx-alert" key={a._id}>
            <div>
              <div className="dbx-alert-name">{a.vehicleLabel}</div>
              <div className="dbx-alert-detail">
                SoH {a.result.soh}% · {day(a.createdAt)}
                <br/>
                {risk.reasons.join('. ')}
              </div>
            </div>
            <span className={`dbx-risk ${risk.level}`}>
              {risk.level === 'High' ? 'HIGH RISK' : 'WATCH'}
            </span>
          </div>
        ))}
      </section>

      <section className="dbx-section">
        <div className="dbx-section-head">
          <h3>Battery Intelligence Workflow</h3>
          <span className="dbx-muted">From vehicle data to trade-in decision</span>
        </div>
        <div className="dbx-workflow">
          {[
            ['🚘', 'Vehicle data', 'Register the EV and add its details.'],
            ['🔌', 'Diagnostics', 'Import OBD or telematics information.'],
            ['🔋', 'Health estimation', 'Estimate SoH, battery fade and useful life.'],
            ['₹', 'Smart valuation', 'Review battery-adjusted trade-in pricing.'],
          ].map(([icon, title, desc], i) => (
            <div className="dbx-step" key={title}>
              <div className="dbx-step-icon">{icon}</div>
              <strong>{String(i + 1).padStart(2, '0')} · {title}</strong>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="dbx-section">
        <div className="dbx-ai">
          <div>
            <h3>AI Report Connection</h3>
            <div className="dbx-muted">
              Test whether the server can reach Gemini. Template reports remain available if AI is unavailable.
            </div>
            {ai && (
              <div className={`dbx-ai-state ${ai.ok ? 'ok' : 'bad'}`}>
                {ai.ok ? `Connected · ${ai.model}` : `Connection unavailable: ${ai.error}`}
              </div>
            )}
          </div>
          <button
            className="dbx-ai-btn"
            onClick={testAi}
            disabled={testing}
          >
            {testing ? 'Testing connection...' : 'Test AI connection'}
          </button>
        </div>
      </section>
    </div>
  )
}


/* ---------- Vehicles + service history ---------- */
const SERVICE_TYPES = ['Battery capacity test', 'Battery coolant service', 'Software / BMS update', 'Cell or module repair', 'General service', 'Accident repair']
const EMPTY_V = { vin: '', make: '', model: '', year: '', packKwh: '', odometerKm: '' }
const EMPTY_S = { date: '', type: SERVICE_TYPES[0], description: '', odometerKm: '', measuredSoH: '' }

function Vehicles({ call }) {
  const [list, setList] = useState([])
  const [form, setForm] = useState(EMPTY_V)
  const [vErr, setVErr] = useState({})
  const [q, setQ] = useState('')
  const [sel, setSel] = useState('')
  const [svc, setSvc] = useState(EMPTY_S)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const load = () => call('/vehicles').then(setList).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const setS = (k) => (e) => setSvc({ ...svc, [k]: e.target.value })
  const v = list.find((x) => x._id === sel)
  const shown = list.filter((x) => [x.vin, x.make, x.model, x.year].join(' ').toLowerCase().includes(q.trim().toLowerCase()))

  const decode = async () => {
    try {
      setErr(''); setMsg('')
      const d = await call(`/vin/${form.vin}`)
      setForm({ ...form, vin: d.vin, make: d.make, model: d.model, year: d.year || '' })
      setMsg('VIN decoded. Add the pack size and odometer.')
    } catch (e) { setErr(e.message) }
  }
  const add = async () => {
    setErr(''); setMsg('')
    const e = checkVehicle(form)
    setVErr(e)
    if (Object.keys(e).length) return setErr('Fix the highlighted fields')
    try {
      const nv = await call('/vehicles', { method: 'POST', body: form })
      setForm(EMPTY_V); setSel(nv._id); await load(); setMsg('Vehicle registered.')
    } catch (e2) { setErr(e2.message) }
  }
  const remove = async (id) => { await call(`/vehicles/${id}`, { method: 'DELETE' }); if (sel === id) setSel(''); load() }
  const addSvc = async () => {
    setErr('')
    if (!svc.date) return setErr('Service date is required')
    if (new Date(svc.date) > new Date()) return setErr('Service date cannot be in the future')
    if (svc.measuredSoH !== '' && !(Number(svc.measuredSoH) >= 30 && Number(svc.measuredSoH) <= 100)) return setErr('Measured SoH must be between 30 and 100')
    try { await call(`/vehicles/${sel}/service`, { method: 'POST', body: svc }); setSvc(EMPTY_S); load() }
    catch (e) { setErr(e.message) }
  }
  const delSvc = async (rid) => { await call(`/vehicles/${sel}/service/${rid}`, { method: 'DELETE' }); load() }

  return (
    <>
      <header><div><h1>Vehicle Registration</h1><p>Register EVs and manage battery service history</p></div></header>

      <section style={ui.card}>
        <h2>Register an EV</h2>
        <div style={{ ...ui.row, margin: '12px 0', alignItems: 'flex-start' }}>
          <div>
            <input style={{ ...ui.input, width: 260, ...(vErr.vin ? { borderColor: '#dc2626' } : {}) }} placeholder="17-character VIN (optional)" value={form.vin} onChange={set('vin')} maxLength={17} />
            {vErr.vin && <div style={{ color: '#dc2626', fontSize: 12 }}>{vErr.vin}</div>}
          </div>
          <button style={ui.ghost} onClick={decode}>Decode VIN</button>
          <span style={ui.muted}>Uses the free NHTSA database. Some non-US VINs may not decode.</span>
        </div>
        <div style={ui.grid}>
          <Field label="Make" value={form.make} onChange={set('make')} error={vErr.make} />
          <Field label="Model" value={form.model} onChange={set('model')} error={vErr.model} />
          <Field label="Model year" type="number" value={form.year} onChange={set('year')} error={vErr.year} />
          <Field label="Pack size (kWh)" type="number" value={form.packKwh} onChange={set('packKwh')} error={vErr.packKwh} />
          <Field label="Odometer (km)" type="number" value={form.odometerKm} onChange={set('odometerKm')} error={vErr.odometerKm} />
        </div>
        {err && <p style={ui.err}>{err}</p>}
        {msg && <p style={{ color: '#059669', fontSize: 14 }}>{msg}</p>}
        <div style={{ marginTop: 14 }}><button onClick={add}>Register vehicle</button></div>
      </section>

      <section style={ui.card}>
        <div style={{ ...ui.row, justifyContent: 'space-between' }}>
          <h2>Your vehicles ({shown.length})</h2>
          <input style={{ ...ui.input, width: 260 }} placeholder="Search by VIN, make, model or year" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {shown.length === 0 ? <p style={ui.muted}>{list.length === 0 ? 'No vehicles yet. Register one above.' : 'No vehicles match your search.'}</p> : shown.map((x) => (
          <div key={x._id} style={{ ...ui.row, justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #e2e8f0' }}>
            <div>
              <b>{x.year} {x.make} {x.model}</b>
              <div style={ui.muted}>{x.vin || 'No VIN'} · {x.packKwh} kWh · {x.serviceHistory.length} service records</div>
            </div>
            <div style={ui.row}>
              <button style={sel === x._id ? {} : ui.ghost} onClick={() => setSel(x._id)}>Service history</button>
              <button style={ui.ghost} onClick={() => remove(x._id)}>Delete</button>
            </div>
          </div>
        ))}
      </section>

      {v && (
        <section style={ui.card}>
          <h2>Service history: {v.year} {v.make} {v.model}</h2>
          <p style={ui.muted}>The latest "Battery capacity test" with a measured SoH is used automatically as the cross-check in the estimate.</p>
          <div style={{ ...ui.grid, margin: '14px 0' }}>
            <Field label="Date" type="date" value={svc.date} onChange={setS('date')} />
            <label style={ui.label}>Type
              <select style={ui.input} value={svc.type} onChange={setS('type')}>{SERVICE_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
            <Field label="Odometer (km)" type="number" value={svc.odometerKm} onChange={setS('odometerKm')} />
            <Field label="Measured SoH % (30 to 100)" type="number" value={svc.measuredSoH} onChange={setS('measuredSoH')} />
            <Field label="Notes" value={svc.description} onChange={setS('description')} />
          </div>
          <button onClick={addSvc}>Add record</button>
          {v.serviceHistory.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, marginTop: 16 }}>
              <thead><tr style={{ textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
                {['Date', 'Type', 'Odometer', 'Measured SoH', 'Notes', ''].map((h) => <th key={h} style={ui.th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {v.serviceHistory.map((s) => (
                  <tr key={s._id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={ui.th}>{s.date}</td><td>{s.type}</td><td>{s.odometerKm ?? '—'}</td>
                    <td>{s.measuredSoH != null ? s.measuredSoH + '%' : '—'}</td><td>{s.description || '—'}</td>
                    <td><button style={ui.ghost} onClick={() => delSvc(s._id)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  )
}

/* ---------- Assessment ---------- */
const DIAG = [
  ['odometerKm', 'Odometer (km)'], ['lifetimeKwh', 'Lifetime kWh (blank = estimate)'],
  ['avgSoc', 'Avg state of charge (%)'], ['avgTemp', 'Avg temperature (°C)'],
  ['dcFastPct', 'DC fast-charge share (%)'], ['heatPct', 'Time above 35°C (%)'],
  ['deepPerMonth', 'Deep discharges / month'], ['measuredSoH', 'Measured SoH % (optional)'],
  ['resistanceMohm', 'Measured resistance (mΩ, optional)'],
  ['baselineMohm', 'Baseline resistance (mΩ, optional)'],
]

function Assessment({ call, go }) {
  const [vehicles, setVehicles] = useState([])
  const [vid, setVid] = useState('')
  const [diag, setDiag] = useState({})
  const [base, setBase] = useState(1200000)
  const [errs, setErrs] = useState({})
  const [a, setA] = useState(null)
  const [prev, setPrev] = useState(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState('appraiser')
  const [ov, setOv] = useState({ offer: '', note: '' })

  useEffect(() => { call('/vehicles').then(setVehicles).catch((e) => setErr(e.message)) }, [])
  const v = vehicles.find((x) => x._id === vid)

  const pick = (id) => {
    setVid(id); setA(null); setPrev(null); setErr(''); setMsg(''); setErrs({})
    const x = vehicles.find((y) => y._id === id)
    setDiag(x?.odometerKm ? { odometerKm: x.odometerKm } : {})
  }
  const fetchTele = async () => {
    try {
      setErr('')
      const t = await call(`/telematics/${vid}`)
      setDiag({ ...diag, ...t.data })
      setMsg(`Loaded ${t.source} data (${t.profile} driving profile). This feed is simulated.`)
    } catch (e) { setErr(e.message) }
  }
  const importFile = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const rd = new FileReader()
    rd.onload = () => {
      try {
        const j = JSON.parse(rd.result)
        const got = {}
        Object.keys(RANGE).forEach((k) => { if (j[k] !== undefined) got[k] = j[k] })
        if (!Object.keys(got).length) throw new Error('no known fields')
        setDiag({ ...diag, ...got }); setErr('')
        setMsg(`Imported ${Object.keys(got).length} fields from ${file.name}. Values are checked before estimating.`)
      } catch { setErr('Could not read that file. Use JSON with keys such as avgSoc, avgTemp, dcFastPct, heatPct.') }
    }
    rd.readAsText(file)
    e.target.value = ''
  }
  const run = async () => {
    setMsg('')
    const e = checkDiag(diag, base)
    setErrs(e)
    if (Object.keys(e).length) {
      setErr('Fix the highlighted fields')
      return
    }

    setBusy('Estimating battery health…')
    setErr('')

    try {
      // The backend saves the assessment immediately with a template report.
      const created = await call('/appraisals', {
        method: 'POST',
        body: { vehicleId: vid, diagnostics: diag, baseValue: base }
      })

      setA(created)
      setOv({ offer: '', note: '' })

      // Gemini runs in the backend after the assessment is saved.
      // Poll the appraisal endpoint so the report updates automatically.
      let latest = created
      if (created.report?.status === 'pending') {
        setBusy('Assessment saved. Waiting for AI explanation…')

        for (let attempt = 0; attempt < 30; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000))
          latest = await call(`/appraisals/${created._id}`)
          setA(latest)

          if (latest.report?.status === 'ready' || latest.report?.status === 'failed') {
            break
          }
        }

        if (latest.report?.status === 'ready' && latest.report?.source === 'gemini') {
          setMsg('Gemini AI explanation generated successfully!')
        } else if (latest.report?.status === 'failed') {
          setMsg('AI report could not be generated. The template explanation is available.')
        } else if (latest.report?.status === 'pending') {
          setMsg('Assessment saved. AI is still processing; you can refresh this assessment later.')
        }
      } else if (created.report?.source === 'gemini') {
        setMsg('Gemini AI explanation generated successfully!')
      } else {
        setMsg('Assessment saved. Showing the available explanation report.')
      }

      const all = await call('/appraisals')
      setPrev(
        all.find((x) =>
          x.vehicle === vid &&
          x._id !== created._id &&
          new Date(x.createdAt) < new Date(created.createdAt)
        ) || null
      )
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy('')
    }
  }
  const save = async () => {
    try { setA(await call(`/appraisals/${a._id}`, { method: 'PATCH', body: { finalOffer: ov.offer, note: ov.note } })); setMsg('Saved ✓') }
    catch (e) { setErr(e.message) }
  }

  const r = a?.result, val = r?.valuation, risk = r && riskOf(r)
  return (
    <>
      <header><div><h1>New Assessment</h1><p>Ingest → Estimate → Explain → Price</p></div></header>

      <section style={ui.card}>
        <label style={ui.label}>Vehicle
          <select style={{ ...ui.input, maxWidth: 360 }} value={vid} onChange={(e) => pick(e.target.value)}>
            <option value="">Select a registered EV…</option>
            {vehicles.map((x) => <option key={x._id} value={x._id}>{x.year} {x.make} {x.model} {x.vin ? `(${x.vin})` : ''}</option>)}
          </select>
        </label>
        {vehicles.length === 0 && <p style={ui.muted}>No vehicles yet. <a href="#" onClick={(e) => { e.preventDefault(); go('vehicles') }}>Register one first</a>.</p>}
        {v && (
          <>
            <p style={ui.muted}>{v.serviceHistory.length} service records on file. {v.serviceHistory.length < 3 && 'Fewer than 3 records lowers the confidence score.'}</p>
            <div style={{
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 14,
  margin: '16px 0 20px'
}}>
  <button
    style={{
      ...ui.ghost,
      width: 240,
      height: 50,
      padding: '0 14px',
      borderRadius: 12,
      fontSize: 14,
      fontWeight: 800,
      whiteSpace: 'nowrap',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}
    onClick={fetchTele}
  >
    Fetch telematics (mock)
  </button>
    <label style={{
  width: 240,
  height: 50,
  boxSizing: 'border-box',
  background: 'linear-gradient(145deg, #101f3d, #172f55)',
  color: '#55e5d6',
  border: '1.5px solid #35d9cb',
  borderRadius: 12,
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: 800,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 9,
  whiteSpace: 'nowrap',
  boxShadow: '0 6px 18px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.12)',
  transition: 'all .2s ease'
}}>
  <span style={{ fontSize: 19 }}>↑</span>
  Import OBD JSON
  <input
    type="file"
    accept=".json,application/json"
    onChange={importFile}
    style={{ display: 'none' }}
  />
</label>
  

  <span style={ui.muted}>Or enter values manually</span>
</div>
            <div style={ui.grid}>
              {DIAG.map(([k, l]) => (
                <Field key={k} label={l} type="number" min={RANGE[k][0]} max={RANGE[k][1]}
                  value={diag[k] ?? ''} error={errs[k]} onChange={(e) => setDiag({ ...diag, [k]: e.target.value })} />
              ))}
              <Field label="Base trade-in value (₹)" type="number" min={1} value={base} error={errs.base} onChange={(e) => setBase(e.target.value)} />
            </div>
            <div style={{ marginTop: 16 }}><button onClick={run} disabled={!!busy}>{busy || 'Estimate battery health'}</button></div>
          </>
        )}
        {err && <p style={ui.err}>{err}</p>}
        {msg && <p style={{ color: '#059669', fontSize: 14 }}>{msg}</p>}
      </section>

      {a && (
        <>
          {risk.level !== 'OK' && (
            <section style={{ ...ui.card, borderLeft: `6px solid ${RISK[risk.level]}` }}>
              <h2 style={{ color: RISK[risk.level] }}>{risk.level === 'High' ? '⚠ High-risk battery' : 'Watch this battery'}</h2>
              <ul style={{ margin: '8px 0 0 18px' }}>{risk.reasons.map((t) => <li key={t}>{t}</li>)}</ul>
            </section>
          )}

          <section style={ui.card}>
            <div style={ui.row}><h2>{a.vehicleLabel}</h2><RiskBadge level={risk.level} /></div>
            <div style={{ ...ui.row, gap: 40, marginTop: 14 }}>
              <BatteryGauge soh={r.soh} />
              <div style={ui.row}>
                {[[`~${r.remainingYears} yrs`, 'Remaining life'], [r.confidence.label, `Confidence (${r.confidence.score}/100)`], [`${val.adjPct > 0 ? '+' : ''}${val.adjPct}%`, 'Trade-in adj.']].map(([x, l]) => (
                  <div key={l} style={{ minWidth: 120 }}><div style={{ fontSize: 24, fontWeight: 700 }}>{x}</div><div style={ui.muted}>{l}</div></div>
                ))}
              </div>
            </div>
            <p style={ui.muted}>
              About {r.remainingKm.toLocaleString('en-IN')} km until 70% health.
              {r.measured != null ? ` Cross-checked with measured SoH ${r.measured}% (${r.measuredSource}).` : ' No measured capacity on file, so confidence is lower.'}
            </p>
            {r.warnings?.length > 0 && <p style={{ color: '#b45309', fontSize: 14 }}>⚠ {r.warnings.join(' ')}</p>}
            {prev && (
              <p style={{ fontSize: 14 }}>
                <b>Since the last appraisal ({day(prev.createdAt)}):</b> SoH {prev.result.soh}% → {r.soh}% ({fmtDelta(r.soh - prev.result.soh, ' pts')}),
                {' '}remaining life {fmtDelta(r.remainingYears - prev.result.remainingYears, ' yrs')},
                {' '}trade-in {fmtDelta(val.tradeIn - prev.result.valuation.tradeIn)} ₹.
              </p>
            )}
          </section>

          <section style={ui.card}>
            <h2>Why this score</h2>
            <p style={ui.muted}>SoH = 100 − (Calendar + Cycle + Stress)</p>
            <Bars unit="%" data={Object.entries(r.factors).map(([k, x]) => ({ label: `${k[0].toUpperCase() + k.slice(1)} fade`, value: x }))} />
            {r.resistance && (
              <div style={{ marginTop: 18, padding: 14, background: '#f8fafc', borderRadius: 10 }}>
                <h3>Resistance-rise cross-check</h3>
                <p style={ui.muted}>
                  Resistance rise: <b>{r.resistance.rise}%</b> · Resistance-based SoH estimate: <b>{r.resistance.soh}%</b>
                </p>
              </div>
            )}
            {r.sources?.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <h3>Estimation sources</h3>
                <p style={ui.muted}>The final SoH blends the available independent estimates according to their assigned weights.</p>
                {r.sources.map((source) => (
                  <div key={source.key} style={{ ...ui.row, justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #e2e8f0' }}>
                    <span>{source.label}</span>
                    <b>{source.soh}% · {source.share}% weight</b>
                  </div>
                ))}
              </div>
            )}
            {r.model && (
              <p style={{ ...ui.muted, marginTop: 12 }}>
                Model status: <b>{r.model.calibrated ? 'Calibrated' : 'Not calibrated'}</b>. {r.model.note}
              </p>
            )}
            <h3 style={{ marginTop: 20 }}>Battery health over time</h3>
            <SoHChart curve={r.curve} age={r.inputs.ageYears} />
            <p style={ui.muted}>Black: this car. Green dashed: gentle use. Orange dashed: heavy use. Red line: 70% end-of-life.</p>
          </section>

          <section style={ui.card}>
            <h2>Valuation</h2>
            <div style={ui.grid}>
              {[['Base value', inr(val.base)], [`Battery adjustment (SoH ${r.soh}% vs expected ${val.expectedSoH}%)`, `${val.adjPct}%`], ['Recommended trade-in', inr(val.tradeIn)], ['Recommended resale', `${inr(val.resaleLow)} – ${inr(val.resaleHigh)}`]].map(([l, x]) => (
                <div key={l}><div style={ui.muted}>{l}</div><div style={{ fontSize: 20, fontWeight: 700 }}>{x}</div></div>
              ))}
            </div>
          </section>

          <section style={ui.card}>
            <h2>Explanation report</h2>
            <p style={ui.muted}>
              {a.report?.status === 'pending'
                ? 'AI explanation is being generated…'
                : a.report?.source === 'gemini'
                  ? 'Written by Gemini AI using the computed assessment data.'
                  : a.report?.status === 'failed'
                    ? 'AI generation failed. Showing the built-in template explanation.'
                    : 'Showing the built-in explanation report.'}
            </p>
            <div style={{ ...ui.row, margin: '10px 0' }}>
              <button style={tab === 'appraiser' ? {} : ui.ghost} onClick={() => setTab('appraiser')}>Appraiser</button>
              <button style={tab === 'customer' ? {} : ui.ghost} onClick={() => setTab('customer')}>Customer</button>
              <button style={ui.ghost} onClick={() => downloadPdf(call, a._id, a.vehicleLabel).catch((e) => setErr(e.message))}>Download PDF</button>
            </div>
            <p style={{ lineHeight: 1.6 }}>{a.report?.[tab] || 'No explanation is available yet.'}</p>
          </section>

          <section style={ui.card}>
            <h2>Appraiser final call</h2>
            <p style={ui.muted}>The score supports the decision. The human appraiser sets the final offer. Current offer: <b>{inr(a.finalOffer)}</b>{a.overridden && ' (overridden)'}</p>
            <div style={{ ...ui.grid, marginTop: 10 }}>
              <Field label="Override offer (₹, optional)" type="number" min={0} value={ov.offer} onChange={(e) => setOv({ ...ov, offer: e.target.value })} />
              <Field label="Note" value={ov.note} onChange={(e) => setOv({ ...ov, note: e.target.value })} />
            </div>
            <div style={{ marginTop: 14 }}><button onClick={save}>Save final offer</button></div>
          </section>
        </>
      )}
    </>
  )
}

/* ---------- History (search, filter, compare) ---------- */
function Compare({ a, b }) {
  const ra = a.result, rb = b.result
  const rows = [
    ['Appraisal date', day(a.createdAt), day(b.createdAt), ''],
    ['State of Health', ra.soh + '%', rb.soh + '%', fmtDelta(rb.soh - ra.soh, ' pts')],
    ['Remaining life', ra.remainingYears + ' yrs', rb.remainingYears + ' yrs', fmtDelta(rb.remainingYears - ra.remainingYears, ' yrs')],
    ['Confidence', `${ra.confidence.label} (${ra.confidence.score})`, `${rb.confidence.label} (${rb.confidence.score})`, fmtDelta(rb.confidence.score - ra.confidence.score)],
    ['Trade-in adjustment', ra.valuation.adjPct + '%', rb.valuation.adjPct + '%', fmtDelta(rb.valuation.adjPct - ra.valuation.adjPct, ' pts')],
    ['Final offer', inr(a.finalOffer), inr(b.finalOffer), fmtDelta(b.finalOffer - a.finalOffer)],
    ['Risk', riskOf(ra).level, riskOf(rb).level, ''],
  ]
  return (
    <section style={ui.card}>
      <h2>Comparison</h2>
      <p style={ui.muted}>{a.vehicleLabel === b.vehicleLabel ? `Same vehicle: ${a.vehicleLabel}` : `Different vehicles: ${a.vehicleLabel} and ${b.vehicleLabel}`}</p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, marginTop: 10 }}>
        <thead><tr style={{ textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
          {['', 'Earlier', 'Later', 'Change'].map((h) => <th key={h} style={ui.th}>{h}</th>)}
        </tr></thead>
        <tbody>
          {rows.map(([l, x, y, d]) => (
            <tr key={l} style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={ui.th}><b>{l}</b></td><td>{x}</td><td>{y}</td><td>{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function History({ call }) {
  const [list, setList] = useState([])
  const [q, setQ] = useState('')
  const [level, setLevel] = useState('All')
  const [picked, setPicked] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => { call('/appraisals').then(setList).catch((e) => setErr(e.message)) }, [])

  const shown = list.filter((x) =>
    x.vehicleLabel.toLowerCase().includes(q.trim().toLowerCase()) &&
    (level === 'All' || riskOf(x.result).level === level))
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((i) => i !== id) : [...p, id].slice(-2)))
  const pair = picked.length === 2
    ? picked.map((id) => list.find((x) => x._id === id)).sort((m, n) => new Date(m.createdAt) - new Date(n.createdAt))
    : null

  return (
    <>
      <header><div><h1>Appraisal History</h1><p>Search, filter and compare saved appraisals</p></div></header>
      <section style={ui.card}>
        <div style={{ ...ui.row, marginBottom: 12 }}>
          <input style={{ ...ui.input, width: 260 }} placeholder="Search by vehicle" value={q} onChange={(e) => setQ(e.target.value)} />
          <select style={ui.input} value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="All">All risk levels</option><option value="High">High risk</option><option value="Watch">Watch</option><option value="OK">Healthy</option>
          </select>
          <span style={ui.muted}>Tick two rows to compare them.</span>
        </div>
        {err && <p style={ui.err}>{err}</p>}
        {shown.length === 0 ? <p>{list.length === 0 ? 'No appraisals yet. Run an assessment first.' : 'No appraisals match your filters.'}</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead><tr style={{ textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
                {['', 'Date', 'Vehicle', 'SoH', 'Remaining', 'Risk', 'Adj.', 'Final offer', 'Note', ''].map((h, i) => <th key={i} style={ui.th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x._id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={ui.th}><input type="checkbox" checked={picked.includes(x._id)} onChange={() => toggle(x._id)} /></td>
                    <td>{day(x.createdAt)}</td><td>{x.vehicleLabel}</td><td>{x.result.soh}%</td><td>{x.result.remainingYears} yrs</td>
                    <td><RiskBadge level={riskOf(x.result).level} /></td><td>{x.result.valuation.adjPct}%</td>
                    <td>{inr(x.finalOffer)}{x.overridden ? ' (override)' : ''}</td><td>{x.note || '—'}</td>
                    <td><button style={ui.ghost} onClick={() => downloadPdf(call, x._id, x.vehicleLabel).catch((e) => setErr(e.message))}>PDF</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {pair && <Compare a={pair[0]} b={pair[1]} />}
    </>
  )
}

/* ---------- Analytics ---------- */
function Analytics({ call }) {
  const [list, setList] = useState(null)
  useEffect(() => { call('/appraisals').then(setList).catch(() => setList([])) }, [])
  if (!list) return <p>Loading…</p>
  if (list.length === 0) return (
    <>
      <header><div><h1>Analytics</h1></div></header>
      <section style={ui.card}><p>No data yet. Save a few appraisals and charts will appear here.</p></section>
    </>
  )

  const rows = list.map((a) => ({ a, risk: riskOf(a.result) }))
  const high = rows.filter((x) => x.risk.level === 'High').length
  const watch = rows.filter((x) => x.risk.level === 'Watch').length
  const avgSoH = round1(rows.reduce((s, x) => s + x.a.result.soh, 0) / rows.length)
 const net = rows.reduce(
  (sum, x) => sum + (
    Number(x.a.result.valuation.tradeIn || 0) -
    Number(x.a.result.valuation.base || 0)
  ),
  0
)

  const bucket = (lo, hi) => rows.filter((x) => x.a.result.soh >= lo && x.a.result.soh < hi).length
  const dist = [
    { label: 'Below 70%', value: bucket(0, 70), color: RISK.High },
    { label: '70 to 80%', value: bucket(70, 80), color: RISK.Watch },
    { label: '80 to 90%', value: bucket(80, 90) },
    { label: '90% and above', value: bucket(90, 101) },
  ]

  const makes = {}
  rows.forEach((x) => { const m = x.a.vehicleLabel.split(' ')[1] || 'Unknown'; (makes[m] = makes[m] || []).push(x.a.result.soh) })
  const byMake = Object.entries(makes).map(([label, v]) => ({ label: `${label} (${v.length})`, value: round1(v.reduce((s, n) => s + n, 0) / v.length) }))

  const chrono = [...rows].reverse()
  const curve = rows.reduce((best, x) => (x.a.result.curve.length > best.length ? x.a.result.curve : best), rows[0].a.result.curve)

  const kpis = [
    ['Appraisals', rows.length], ['Average SoH', avgSoH + '%'], ['High-risk', high], ['On watch', watch],
    ['Net battery adjustment', (net >= 0 ? '+' : '−') + inr(Math.abs(net))],
  ]
  return (
    <>
      <header><div><h1>Analytics</h1><p>Trends across all saved appraisals</p></div></header>
      <section className="stats">
        {kpis.map(([l, v]) => <div className="stat-card" key={l}><span>{l}</span><h2>{v}</h2></div>)}
      </section>
      <section style={ui.card}>
        <h2>Battery health distribution</h2>
        <Bars data={dist} max={Math.max(...dist.map((d) => d.value), 1)} />
      </section>
      <section style={ui.card}>
        <h2>Age vs health</h2>
        <Scatter curve={curve} points={rows.map((x) => ({ x: x.a.result.inputs.ageYears, y: x.a.result.soh, color: RISK[x.risk.level], label: `${x.a.vehicleLabel}: ${x.a.result.soh}%` }))} />
        <p style={ui.muted}>Each dot is an appraisal (red: high risk, amber: watch, green: healthy). Dots below the orange line are degrading faster than heavy use.</p>
      </section>
      <section style={ui.card}>
        <h2>SoH over time</h2>
        <Trend values={chrono.map((x) => x.a.result.soh)} labels={chrono.map((x) => day(x.a.createdAt))} />
        <p style={ui.muted}>Each point is one appraisal in date order.</p>
      </section>
      <section style={ui.card}>
        <h2>Average SoH by make</h2>
        <Bars data={byMake} unit="%" max={100} />
      </section>
    </>
  )
}

/* ---------- Battery Model Calibration ---------- */
function Calibration({ call }) {
  const [form, setForm] = useState({
    year: 2024,
    packKwh: 40.5,
    actualSoH: 95,
    odometerKm: 12000,
    lifetimeKwh: 18000,
    avgSoc: 75,
    avgTemp: 30,
    dcFastPct: 20,
    heatPct: 10,
    deepPerMonth: 2,
  });

  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const update = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const runCalibration = async () => {
    setErr('');
    setReport(null);
    setBusy(true);

    try {
      const records = [{
        actualSoH: Number(form.actualSoH),
        vehicle: {
          year: Number(form.year),
          packKwh: Number(form.packKwh),
        },
        diagnostics: {
          odometerKm: Number(form.odometerKm),
          lifetimeKwh: Number(form.lifetimeKwh),
          avgSoc: Number(form.avgSoc),
          avgTemp: Number(form.avgTemp),
          dcFastPct: Number(form.dcFastPct),
          heatPct: Number(form.heatPct),
          deepPerMonth: Number(form.deepPerMonth),
        },
      }];

      const response = await call('/calibration/evaluate', {
        method: 'POST',
        body: { records },
      });

      setReport(response.report);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const fields = [
    ['year', 'Vehicle year'],
    ['packKwh', 'Battery pack size (kWh)'],
    ['actualSoH', 'Actual measured SoH (%)'],
    ['odometerKm', 'Odometer (km)'],
    ['lifetimeKwh', 'Lifetime energy (kWh)'],
    ['avgSoc', 'Average state of charge (%)'],
    ['avgTemp', 'Average temperature (°C)'],
    ['dcFastPct', 'DC fast charging (%)'],
    ['heatPct', 'Heat exposure (%)'],
    ['deepPerMonth', 'Deep discharge per month'],
  ];

  return (
    <>
      <header>
        <div>
          <h1>Battery Model Calibration</h1>
          <p>Compare predicted battery health with actual test results</p>
        </div>
      </header>

      <section style={ui.card}>
        <h2>Battery Test Dataset</h2>
        <p style={ui.muted}>
          Enter vehicle details and measured battery health
          to evaluate the estimator.
        </p>

        <div style={ui.grid}>
          {fields.map(([key, label]) => (
            <Field
              key={key}
              label={label}
              type="number"
              value={form[key]}
              onChange={(e) => update(key, e.target.value)}
            />
          ))}
        </div>

        {err && <p style={ui.err}>{err}</p>}

        <div style={{ marginTop: 18 }}>
          <button onClick={runCalibration} disabled={busy}>
            {busy ? 'Evaluating...' : 'Run Calibration Evaluation'}
          </button>
        </div>
      </section>

      {report && (
        <>
          <section className="stats">
            {[
              ['MAE', report.mae],
              ['RMSE', report.rmse],
              ['Bias', report.bias],
              ['Test Samples', report.sampleCount],
            ].map(([label, value]) => (
              <div className="stat-card" key={label}>
                <span>{label}</span>
                <h2>{value}</h2>
              </div>
            ))}
          </section>

          <section style={ui.card}>
            <h2>Actual vs Predicted SoH</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 14,
              }}>
                <thead>
                  <tr style={{
                    textAlign: 'left',
                    borderBottom: '2px solid #e2e8f0',
                  }}>
                    <th style={ui.th}>Actual SoH</th>
                    <th style={ui.th}>Predicted SoH</th>
                    <th style={ui.th}>Error</th>
                    <th style={ui.th}>Absolute Error</th>
                  </tr>
                </thead>
                <tbody>
                  {report.results.map((item, index) => (
                    <tr key={index}>
                      <td style={ui.th}>{item.actualSoH}%</td>
                      <td style={ui.th}>{item.predictedSoH}%</td>
                      <td style={ui.th}>{item.error}</td>
                      <td style={ui.th}>{item.absoluteError}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p style={ui.muted}>{report.note}</p>
            <p style={{ color: '#b45309', fontSize: 13 }}>
              Prototype evaluation using entered test data.
              This does not automatically retrain or calibrate the model.
            </p>
          </section>
        </>
      )}
    </>
  );
}


/* ---------- App shell ---------- */
const NAV = [
  ['dashboard', 'Dashboard'],
  ['vehicles', 'Vehicle Registration'],
  ['assess', 'New Assessment'],
  ['history', 'Appraisal History'],
  ['analytics', 'Analytics'],
  ['calibration', 'Battery Calibration'],
]

export default function App() {
  const [auth, setAuth] = useState(() => { try { return JSON.parse(localStorage.getItem('biq')) } catch { return null } })
  const [page, setPage] = useState('dashboard')

  if (!auth) return <Login onAuth={(a) => { localStorage.setItem('biq', JSON.stringify(a)); setAuth(a) }} />

  const logout = () => { localStorage.removeItem('biq'); setAuth(null) }
  const call = (path, opts) => api(path, { ...opts, token: auth.token }).catch((e) => { if (e.status === 401) logout(); throw e })

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>🔋 BatteryIQ</h2>
        <p className="menu-title">MAIN MENU</p>
        <nav>
          {NAV.map(([k, l]) => (
            <a key={k} href="#" className={page === k ? 'active' : ''} onClick={(e) => { e.preventDefault(); setPage(k) }}>{l}</a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {auth.user.name}<br />
          <a href="#" onClick={(e) => { e.preventDefault(); logout() }}>Log out</a>
        </div>
      </aside>
      <main className="main">
        {page === 'dashboard' && <Dashboard call={call} go={setPage} />}
        {page === 'vehicles' && <Vehicles call={call} />}
        {page === 'assess' && <Assessment call={call} go={setPage} />}
        {page === 'history' && <History call={call} />}
        {page === 'analytics' && <Analytics call={call} />}
        {page === 'calibration' && <Calibration call={call} />}
      </main>
    </div>
  )
}

