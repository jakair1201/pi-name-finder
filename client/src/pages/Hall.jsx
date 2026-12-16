import { Link, useSearchParams } from 'react-router-dom';
import { fmt } from '../api.js';
import { useApi } from '../useApi.js';

export default function Hall() {
  const [params, setParams] = useSearchParams();
  const slug = params.get('constant') || 'pi';
  const { data: constants } = useApi('/constants');
  const { data, loading, error } = useApi(`/hall?constant=${slug}`);
  const c = constants?.find(k => k.slug === slug);
  const letters = data?.radix === 26;

  return (
    <>
      <section className="hero small">
        <p className="eyebrow">// hall of names</p>
        <h1>Everyone who’s been <span className="grad">found.</span></h1>
        <p className="lead">Every name found so far, luckiest first: longer names are rarer, so they rank higher. Ties go to whichever turned up earliest.</p>
      </section>
      <div className="seg standalone" role="tablist">
        {(constants || []).filter(k => k.radix === 10).map(k => (
          <button key={k.slug} className={`sym ${slug === k.slug ? 'on' : ''}`} aria-selected={slug === k.slug}
            onClick={() => setParams({ constant: k.slug })}>{k.symbol} <small>{k.name}</small></button>
        ))}
      </div>
      <section className="panel">
        {loading && <p className="muted">Loading…</p>}
        {error && <p className="error">{error.message}</p>}
        {data && !data.names.length && <p className="muted center">No names found in {c?.symbol} yet. <Link to="/">Be the first.</Link></p>}
        {data && data.names.length > 0 && (
          <table className="table">
            <thead><tr><th>#</th><th>Name</th><th>Letters</th>{!letters && <th>Digits</th>}<th className="num">First appears at {letters ? 'letter' : 'digit'}</th><th className="num">Searched</th></tr></thead>
            <tbody>
              {data.names.map((n, i) => (
                <tr key={n.id}>
                  <td className="muted">{i + 1}</td>
                  <td><Link to={`/find/${n.id}`}>{n.name}</Link></td>
                  <td>{n.letters}</td>
                  {!letters && <td><code>{n.digits}</code></td>}
                  <td className="num">{fmt(n.position)}</td>
                  <td className="num muted">{n.times_searched}×</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
