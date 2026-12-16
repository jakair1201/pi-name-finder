import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, chance, fmt, previewName, typicalAt } from '../api.js';
import { useApi } from '../useApi.js';

// The first digits of each constant in base 10 and in base 26 (a=0 … z=25), for the banner.
// The base-26 strings come from scripts/to-base26.py and were checked against mpmath.
const FORMS = {
  pi:    { dec: '3.14159265358979323846', let: 'd.drsqlolyrtrodnlhnqtgku' },
  e:     { dec: '2.71828182845904523536', let: 'c.sronomlbjzwcuwzwhgrtwg' },
  sqrt2: { dec: '1.41421356237309504880', let: 'b.kuafrcbhymisheixyewqhv' },
};

// π in base 10 → π in base 26: shows that the letters are just π counted in 26ths
// active: which base the current search mode uses (names → 26, birthdays and numbers → 10)
function BaseBanner({ c, active }) {
  const f = FORMS[c.slug];
  if (!f) return null;
  return (
    <div className="bases" aria-label={`${c.name} in base 10 and in base 26`}>
      <div className={`base-row ${active === 10 ? 'on' : 'off'}`}>
        <span className={`base-tag ${active === 10 ? 'hot' : ''}`}>base 10</span>
        <code><span className="sym">{c.symbol}</span> = {f.dec}…</code>
      </div>
      <div className="base-arrow">↓ <span>same number, counted in 26ths: a = 0, b = 1 … z = 25</span></div>
      <div className={`base-row ${active === 26 ? 'on' : 'off'}`}>
        <span className={`base-tag ${active === 26 ? 'hot' : ''}`}>base 26</span>
        <code key={c.slug}><span className="sym">{c.symbol}</span> = {[...f.let].map((ch, i) => (
          <span className="pop" style={{ animationDelay: `${i * 45}ms` }} key={i}>{ch}</span>
        ))}…</code>
      </div>
    </div>
  );
}

const MODES = [
  { id: 'name', label: 'Name', hint: 'a=01, b=02 … z=26' },   // hint replaced when the letters version is loaded
  { id: 'birthday', label: 'Birthday', hint: 'MMDDYYYY' },
  { id: 'digits', label: 'Any number', hint: 'up to 64 digits' },
];

export default function Search() {
  const nav = useNavigate();
  const { data: constants } = useApi('/constants');
  const [mode, setMode] = useState('name');
  const [constant, setConstant] = useState('pi');
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const families = constants?.filter(x => x.radix === 10);
  const c = families?.find(x => x.slug === constant);
  // names are searched in π written in base 26 (letters), when it's loaded
  const letters = constants?.find(x => x.family === constant && x.radix === 26 && x.digitCount > 0);
  const target = mode === 'name' && letters ? letters : c;
  const radix = target?.radix ?? 10;

  const preview = useMemo(() => {
    if (mode === 'name') return previewName(text, radix);
    if (mode === 'birthday') {
      const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? [{ label: 'month', digits: m[2] }, { label: 'day', digits: m[3] }, { label: 'year', digits: m[1] }] : [];
    }
    return [...text.replace(/[\s,._-]/g, '')].filter(d => /\d/.test(d)).map(d => ({ label: '', digits: d }));
  }, [mode, text, date, radix]);
  const digits = preview.map(p => p.digits).join('');
  const odds = target && digits ? chance(digits.length, target.digitCount, radix) : null;
  const unit = radix === 26 ? 'letter' : 'digit';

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
        <p className="eyebrow">// is your name hiding in <span className="keep">π</span>?</p>
        <h1>Find yourself in <span className="grad">infinity.</span></h1>
        <p className="lead">π never ends and never repeats. If its digits are as random as they look, then somewhere in
          them is every birthday, every locker combination, every line Shakespeare ever wrote… and your name.
          {letters
            ? <> Write π in letters instead of numbers and you can go looking: {fmt(letters.digitCount)} of them are waiting below.</>
            : <> Turn your name into numbers and search {c ? fmt(c.digitCount) : ''} digits for it.</>}</p>
        {letters && c && <BaseBanner c={c} active={mode === 'name' ? 26 : 10} />}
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
            {(families || [{ slug: 'pi', symbol: 'π' }, { slug: 'e', symbol: 'e' }, { slug: 'sqrt2', symbol: '√2' }]).map(k => (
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
            <span className="unit" key={i}>{p.label && <b>{p.label}</b>}<span>{p.value ?? p.digits}</span></span>
          )) : <span className="muted">{mode === 'name' && letters
            ? 'base 26: a=0, b=1 … z=25, so every letter is one digit'
            : MODES.find(m => m.id === mode).hint}</span>}
        </div>

        {odds != null && (
          <p className={`odds ${odds > 0.9 ? 'good' : odds > 0.3 ? 'ok' : 'low'}`}>
            {digits.length} {unit}s · usually first appears around {unit} {typicalAt(digits.length, radix)}
            {' · '}chance it's in the loaded digits: <b>{odds > 0.999 ? '>99.9%' : odds < 0.00001 ? '<0.001%' : `${(odds * 100).toFixed(odds < 0.01 ? 3 : 1)}%`}</b>
            {odds < 0.3 && ' (you’ll still get the longest part that is found)'}
          </p>
        )}
        {error && <p className="error">{error}</p>}
      </form>

      <div className="tiles">
        {letters
          ? <div className="tile"><b>Name</b><span>“abby” → looked for as <code>abby</code>, letter for letter, in the base-26 digits</span></div>
          : <div className="tile"><b>Name</b><span>“abby” → 01 02 02 25 → <code>01020225</code></span></div>}
        <div className="tile"><b>Birthday</b><span>Dec 31, 1999 → <code>12311999</code></span></div>
        <div className="tile"><b>Any number</b><span>a phone number, a PIN, your lucky digits</span></div>
      </div>
    </>
  );
}
