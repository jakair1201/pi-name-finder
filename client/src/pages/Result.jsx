import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmt, typicalAt, unitName } from '../api.js';
import { useApi } from '../useApi.js';

const CONTEXT = 40;   // digits shown on each side of the match

function DigitWindow({ constant, position, length }) {
  const start = Math.max(1, position - CONTEXT);
  const { data, loading } = useApi(`/digits?constant=${constant.slug}&start=${start}&len=${length + CONTEXT * 2}`);
  if (loading || !data) return <div className="window muted">loading digits…</div>;
  const s = data.digits, at = position - data.start;
  const lead = data.start === 1 ? <span className="intpart">{constant.integerPart}.</span> : <span className="muted">…</span>;
  return (
    <div className="window">
      {lead}{s.slice(0, at)}<mark>{s.slice(at, at + length)}</mark>{s.slice(at + length)}<span className="muted">…</span>
      <div className="ruler">{unitName(constant)} {fmt(position)} → {fmt(position + length - 1)}</div>
    </div>
  );
}

export default function Result() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: r, error, loading } = useApi(`/searches/${id}`);
  const { data: constants } = useApi('/constants');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(null);
  useEffect(() => setCopied(false), [id]);

  if (loading) return <div className="panel center muted">Loading…</div>;
  if (error) return <div className="panel center"><h2>{error.message}</h2><p><Link to="/">New search</Link></p></div>;

  const what = r.mode === 'name' ? `“${r.input}”` : r.mode === 'birthday' ? `the birthday ${r.input}` : r.input;
  const sym = r.constant.symbol;
  const unit = unitName(r.constant);
  const letters = r.constant.radix === 26;

  async function tryIn(slug) {
    setBusy(slug);
    const input = r.mode === 'birthday' ? r.input.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2') : r.input;
    try { const n = await api('/search', { method: 'POST', body: { mode: r.mode, input, constant: slug } }); nav(`/find/${n.id}`); }
    catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }
  function share() {
    navigator.clipboard?.writeText(location.href).then(() => setCopied(true));
  }

  return (
    <>
      <section className="panel result">
        <p className="eyebrow">// {r.constant.name} · {fmt(r.constant.digitCount)} {unit}s searched</p>
        {r.found ? (
          <h1>Found {what} in <span className="grad">{sym}</span><br />at {unit} <span className="pos">{fmt(r.position)}</span></h1>
        ) : (
          <h1>{what} isn’t in the first {fmt(r.constant.digitCount)} {unit}s of <span className="grad">{sym}</span>.</h1>
        )}

        {r.units && letters && (
          <>
            <div className="encoding big">
              {r.units.map((u, i) => <span className="unit" key={i}><b>{u.label}</b><span>{u.label.charCodeAt(0) - 97}</span></span>)}
            </div>
            <p className="muted small">{sym} written in base 26, where the digits are a=0, b=1 … z=25. No encoding: the letters are the digits.
              {' '}<Link to="/math">How?</Link></p>
          </>
        )}
        {r.units && !letters && (
          <div className="encoding big">
            {r.units.map((u, i) => <span className="unit" key={i}>{r.mode !== 'digits' && <b>{u.label}</b>}<span>{u.digits}</span></span>)}
            <span className="arrow">=</span><code>{r.digits}</code>
          </div>
        )}

        {r.found && <DigitWindow constant={r.constant} position={r.position} length={r.digits.length} />}

        {!r.found && r.partial && (
          <>
            <p className="lead">But the longest part that <i>is</i> there, <b>{r.mode === 'name' ? `“${r.partial.label}”` : r.partial.label}</b>,
              first shows up at {unit} <b>{fmt(r.partial.position)}</b>.</p>
            <DigitWindow constant={r.constant} position={r.partial.position} length={r.partial.digits.length} />
          </>
        )}
        {!r.found && (
          <p className="muted small">A {r.digits.length}-{unit} string typically first appears around {unit} {typicalAt(r.digits.length, r.constant.radix)}.
            {' '}<Link to="/math">Why?</Link></p>
        )}

        <div className="actions">
          <button className="btn" onClick={share}>{copied ? 'Link copied ✓' : 'Copy share link'}</button>
          {constants?.filter(k => k.radix === 10 && k.family !== r.constant.family).map(k => (
            <button className="btn" key={k.slug} onClick={() => tryIn(k.slug)} disabled={!!busy}>
              {busy === k.slug ? 'Searching…' : `Try in ${k.symbol}`}
            </button>
          ))}
          <Link className="btn primary" to="/">New search</Link>
          {r.found && r.mode === 'name' && <Link className="btn" to={`/hall?constant=${r.constant.family}`}>See the Hall of Names</Link>}
        </div>
      </section>
    </>
  );
}
