import { fmt } from '../api.js';
import { useApi } from '../useApi.js';

const chance = (n, N) => 1 - Math.exp(-N / 10 ** n);
const pct = p => p > 0.999 ? '>99.9%' : p < 0.0001 ? '<0.01%' : `${(p * 100).toFixed(p < 0.1 ? 2 : 1)}%`;

export default function TheMath() {
  const { data: constants } = useApi('/constants');
  const N = constants ? Math.max(...constants.map(c => c.digitCount)) : 1e8;
  return (
    <>
      <section className="hero small">
        <p className="eyebrow">// the math</p>
        <h1>Why short names win.</h1>
      </section>
      <article className="panel prose">
        <h2>1. Letters become digits</h2>
        <p>Each letter becomes its position in the alphabet, always written with two digits: a = 01, b = 02 … z = 26.
          So <b>james</b> → 10 01 13 05 19 → <code>1001130519</code>. A birthday becomes MMDDYYYY, so Dec 31, 1999 → <code>12311999</code>.</p>

        <h2>2. Every extra digit makes it 10× harder</h2>
        <p>The digits of π look random: each of the 10 digits shows up about equally often, with no pattern.
          A specific string of <i>n</i> digits has a 1-in-10<sup>n</sup> chance of starting at any given spot, so on average it first
          appears around digit <b>10<sup>n</sup></b>. Each letter adds two digits, which makes a name <b>100× rarer</b> per letter.</p>
        <p>With <b>{fmt(N)}</b> digits loaded, the chance a string is in there somewhere is about 1 − e<sup>−N / 10<sup>n</sup></sup>:</p>
        <table className="table">
          <thead><tr><th>Letters</th><th>Digits</th><th className="num">Typical first position</th><th className="num">Chance it’s loaded</th></tr></thead>
          <tbody>
            {[1, 2, 3, 4, 5, 6, 7].map(l => (
              <tr key={l}><td>{l}</td><td>{2 * l}</td><td className="num">~{fmt(10 ** (2 * l))}</td><td className="num">{pct(chance(2 * l, N))}</td></tr>
            ))}
          </tbody>
        </table>
        <p>That’s why the app shows the longest piece of your name it <i>can</i> find. A typical 7-letter name would need
          around 100 trillion digits, the scale of world-record π computations.</p>

        <h2>3. Is every name in there somewhere?</h2>
        <p>If π is a <b>normal number</b>, every finite digit string appears in it, infinitely many times, including
          your name, your birthday and this whole page. Every statistical test so far agrees with that… but nobody has
          proved it. It’s one of the famous open problems in mathematics. The same goes for e and √2.</p>

        <h2>4. How the search works</h2>
        <ul>
          <li>The digits are computed with <b>y-cruncher</b> (the program behind the world-record π calculations) on a mini PC in my homelab, then loaded into <b>PostgreSQL</b> in 1,000-digit rows that overlap by 63 digits, so a match never gets cut in half.</li>
          <li>Up to 6 digits (3 letters) is a single index lookup: the first position of all 1,000,000 six-digit strings is precomputed.</li>
          <li>Longer strings scan the rows in order and stop at the first row that contains them. Names are searched letter by letter (“j”, “ja”, “jam”…), and each step starts where the last one was found, so the whole search costs about one scan.</li>
          <li>Every search is saved, which powers the Hall of Names and Stats, and repeat searches are answered instantly.</li>
        </ul>
      </article>
    </>
  );
}
