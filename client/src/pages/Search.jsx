import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, fmt, previewName } from '../api.js';
import { useApi } from '../useApi.js';

const MODES = [
  { id: 'name', label: 'Name', hint: 'a=01, b=02 … z=26' },
  { id: 'birthday', label: 'Birthday', hint: 'MMDDYYYY' },
  { id: 'digits', label: 'Any number', hint: 'up to 64 digits' },
];

// Chance a string of n digits shows up somewhere in the first N digits
const chance = (n, N) => 1 - Math.exp(-N / 10 ** n);

export default function Search() {
  const nav = useNavigate();
  const { data: constants } = useApi('/constants');
  const [mode, setMode] = useState('name');
  const [constant, setConstant] = useState('pi');
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const c = constants?.find(x => x.slug === constant);

  const preview = useMemo(() => {
    if (mode === 'name') return previewName(text);
    if (mode === 'birthday') {
      const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? [{ label: 'month', digits: m[2] }, { label: 'day', digits: m[3] }, { label: 'year', digits: m[1] }] : [];
    }
    return [...text.replace(/[\s,._-]/g, '')].filter(d => /\d/.test(d)).map(d => ({ label: '', digits: d }));
  }, [mode, text, date]);
  const digits = preview.map(p => p.digits).join('');
  const odds = c && digits ? chance(digits.length, c.digitCount) : null;

  async function submit(e) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      const r = await api('/search', { method: 'POST', body: { mode, constant, input: mode === 'birthday' ? date : text } });
      nav(`/find/${r.id}`);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <>
      <section className="hero">
        <p className="eyebrow">// is your name hiding in π?</p>
        <h1>Find yourself in <span className="grad">infinity.</span></h1>
        <p className="lead">π, e and √2 never end and never repeat. Turn your name into numbers and search
          {c ? ` ${fmt(c.digitCount)}` : ''} digits for the first place it appears.</p>
      </section>

      <form className="panel search" onSubmit={submit}>
        <div className="row">
          <div className="seg" role="tablist" aria-label="What to search for">
            {MODES.map(m => (
              <button type="button" key={m.id} role="tab" aria-selected={mode === m.id}
                className={mode === m.id ? 'on' : ''} onClick={() => { setMode(m.id); setError(null); }}>{m.label}</button>
            ))}
          </div>
          <div className="seg" role="tablist" aria-label="Which constant">
            {(constants || [{ slug: 'pi', symbol: 'π' }, { slug: 'e', symbol: 'e' }, { slug: 'sqrt2', symbol: '√2' }]).map(k => (
              <button type="button" key={k.slug} role="tab" aria-selected={constant === k.slug} title={k.name}
                className={`sym ${constant === k.slug ? 'on' : ''}`} onClick={() => setConstant(k.slug)}>{k.symbol}</button>
            ))}
          </div>
        </div>

        <div className="input-row">
          {mode === 'birthday'
            ? <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Birthday" required />
            : <input value={text} onChange={e => setText(e.target.value)} autoFocus maxLength={mode === 'name' ? 60 : 80}
                placeholder={mode === 'name' ? 'Type a name…' : 'Type some digits…'} aria-label={mode === 'name' ? 'Name' : 'Digits'}
                inputMode={mode === 'digits' ? 'numeric' : 'text'} />}
          <button className="go" disabled={busy || !digits}>{busy ? 'Searching…' : 'Search'}</button>
        </div>

        <div className="encoding" aria-live="polite">
          {preview.length ? preview.map((p, i) => (
            <span className="unit" key={i}>{p.label && <b>{p.label}</b>}<span>{p.digits}</span></span>
          )) : <span className="muted">{MODES.find(m => m.id === mode).hint}</span>}
        </div>

        {odds != null && (
          <p className={`odds ${odds > 0.9 ? 'good' : odds > 0.3 ? 'ok' : 'low'}`}>
            {digits.length} digits · usually first appears around digit {fmt(10 ** Math.min(digits.length, 15))}
            {' · '}chance it's in the loaded digits: <b>{odds > 0.999 ? '>99.9%' : odds < 0.00001 ? '<0.001%' : `${(odds * 100).toFixed(odds < 0.01 ? 3 : 1)}%`}</b>
            {odds < 0.3 && ' (you’ll still get the longest part that is found)'}
          </p>
        )}
        {error && <p className="error">{error}</p>}
      </form>

      <div className="tiles">
        <div className="tile"><b>Name</b><span>“abby” → 01 02 02 25 → <code>01020225</code></span></div>
        <div className="tile"><b>Birthday</b><span>Dec 31, 1999 → <code>12311999</code></span></div>
        <div className="tile"><b>Any number</b><span>a phone number, a PIN, your lucky digits</span></div>
      </div>
    </>
  );
}
