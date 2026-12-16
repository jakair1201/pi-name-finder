import { Link } from 'react-router-dom';
import { fmt, fmtShort } from '../api.js';
import { useApi } from '../useApi.js';

// Bars show how far each digit's count is from a perfectly even share (10% in decimal, 1/26 in base 26)
const digitLabel = (c, i) => (c.radix === 26 ? String.fromCharCode(97 + i) : String(i));
function DigitChart({ c }) {
  if (!c.digitFreq) return null;
  const even = 1 / c.radix;
  const total = c.digitFreq.reduce((a, b) => a + Number(b), 0);
  const devs = c.digitFreq.map(n => Number(n) / total - even);
  const max = Math.max(...devs.map(Math.abs), 1e-9);
  return (
    <div className="chart">
      <h3>{c.symbol} <small>{c.radix === 26 ? `base 26 · ${fmt(total)} letters` : `${fmt(total)} digits`}</small></h3>
      <div className={`bars ${c.radix === 26 ? 'wide' : ''}`}>
        {devs.map((d, i) => (
          <div className="bar" key={i} title={`${digitLabel(c, i)}: ${fmt(c.digitFreq[i])} (${(100 * (even + d)).toFixed(4)}%)`}>
            <div className="track"><i className={d >= 0 ? 'up' : 'down'} style={{ height: `${(Math.abs(d) / max) * 50}%` }} /></div>
            <span>{digitLabel(c, i)}</span>
          </div>
        ))}
      </div>
      <p className="muted small">Distance from an even {c.radix === 26 ? '1/26 (3.85%)' : '10%'} each. Biggest gap: {(max * 100).toFixed(4)} percentage points.</p>
    </div>
  );
}

const when = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const label = r => r.mode === 'name' ? r.input : r.mode === 'birthday' ? `🎂 ${r.input}` : `# ${r.input}`;

export default function Stats() {
  const { data, loading, error } = useApi('/stats');
  if (loading) return <div className="panel center muted">Loading…</div>;
  if (error) return <div className="panel center error">{error.message}</div>;
  const { totals } = data;
  return (
    <>
      <section className="hero small">
        <p className="eyebrow">// stats</p>
        <h1>What people are <span className="grad">looking for.</span></h1>
      </section>
      <div className="cards">
        <div className="card"><span>{fmt(totals.searches)}</span>searches</div>
        <div className="card"><span>{fmt(totals.names)}</span>different names</div>
        <div className="card"><span>{totals.searches ? Math.round(100 * totals.found / totals.searches) : 0}%</span>found in full</div>
        <div className="card"><span>{fmtShort(data.constants.reduce((a, c) => a + c.digitCount, 0))}</span>digits stored</div>
      </div>
      <div className="grid2">
        <section className="panel">
          <h2>Most searched names</h2>
          <ol className="list">{data.popular.map(p => <li key={p.name}><span>{p.name}</span><b>{p.times}×</b></li>)}</ol>
          {!data.popular.length && <p className="muted">No names yet.</p>}
        </section>
        <section className="panel">
          <h2>Longest names found</h2>
          <ol className="list">{data.longest.map(p => <li key={p.id}><Link to={`/find/${p.id}`}>{p.name}</Link><b>{p.letters} letters · {p.symbol} {fmt(p.position)}</b></li>)}</ol>
          {!data.longest.length && <p className="muted">None yet.</p>}
        </section>
        <section className="panel">
          <h2>Recent searches</h2>
          <ul className="list">{data.recent.map(r => (
            <li key={r.id}><Link to={`/find/${r.id}`}>{label(r)}</Link>
              <b className={r.position ? 'ok' : 'miss'}>{r.position ? `${r.symbol} ${fmt(r.position)}` : `not in ${r.symbol}`}</b></li>))}</ul>
        </section>
        <section className="panel">
          <h2>Recent misses</h2>
          <ul className="list">{data.recentMisses.map(r => (
            <li key={r.id}><Link to={`/find/${r.id}`}>{label(r)}</Link><b className="muted">{r.partial_match ? `got “${r.partial_match}”` : '—'} · {when(r.created_at)}</b></li>))}</ul>
          {!data.recentMisses.length && <p className="muted">Nobody has missed yet.</p>}
        </section>
      </div>
      <section className="panel">
        <h2>Are the digits evenly spread?</h2>
        <p className="muted">If π, e and √2 are “normal” numbers, every digit appears equally often in the long run, in any base:
          10% each in decimal, 1/26 each when written in letters. Here’s how close the loaded digits get.</p>
        <div className="charts">{data.constants.filter(c => c.radix === 10).map(c => <DigitChart key={c.slug} c={c} />)}</div>
        <div className="charts">{data.constants.filter(c => c.radix === 26).map(c => <DigitChart key={c.slug} c={c} />)}</div>
      </section>
    </>
  );
}
