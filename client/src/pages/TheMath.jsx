import { chance, fmt } from '../api.js';
import { useApi } from '../useApi.js';

const pct = p => p > 0.999 ? '>99.9%' : p < 0.0001 ? '<0.01%' : `${(p * 100).toFixed(p < 0.1 ? 2 : 1)}%`;

export default function TheMath() {
  const { data: constants } = useApi('/constants');
  const dec = constants?.find(c => c.slug === 'pi');
  const let26 = constants?.find(c => c.slug === 'pi-letters');
  const N = dec?.digitCount || 1e9;
  const M = let26?.digitCount || Math.floor(N * Math.log(10) / Math.log(26));
  return (
    <>
      <section className="hero small">
        <p className="eyebrow">// the math</p>
        <h1>Why short names win.</h1>
      </section>
      <article className="panel prose">
        <h2>1. π doesn’t have to be written in base 10</h2>
        <p>“3.14159…” is π in base 10: each digit after the point counts tenths, hundredths, thousandths and so on.
          Nothing about π prefers ten. Count in 26ths instead and each digit can be one of 26 values, so we can use the
          letters as digits: a = 0, b = 1 … z = 25. π is 3 = <b>d</b>, then:</p>
        <p className="center"><code>π = d.drsqlolyrtrodnlhnq…</code> (base 26)</p>
        <p>Written this way, a name doesn’t need to be turned into numbers at all. <b>james</b> is just the five
          base-26 digits j, a, m, e, s, and the app looks for them in a row.</p>
        <p>The letters come from the same digits: y-cruncher computes {fmt(N)} decimal digits of π, and a big-number
          conversion (GMP) rewrites them as {fmt(M)} base-26 digits. Fewer letters than digits, because each letter
          carries more information: log<sub>10</sub>26 ≈ 1.41 decimal digits’ worth.</p>
        <p>Birthdays and numbers are still searched in the decimal digits: Dec 31, 1999 → <code>12311999</code>.</p>

        <h2>2. Every extra letter makes it 26× harder</h2>
        <p>The digits of π look random, in any base: each value shows up about equally often, with no pattern.
          A specific string of <i>n</i> letters has a 1-in-26<sup>n</sup> chance of starting at any given spot, so on
          average it first appears around letter <b>26<sup>n</sup></b>.</p>
        <p>With <b>{fmt(M)}</b> letters loaded, the chance a name is in there somewhere is about 1 − e<sup>−N / 26<sup>n</sup></sup>.
          For comparison, the old way (a = 01 … z = 26, two decimal digits per letter, so 100× harder per letter) in the same {fmt(N)} digits:</p>
        <table className="table">
          <thead><tr><th>Letters</th><th className="num">Typical first position</th><th className="num">Chance (base 26)</th><th className="num">Chance (a=01 encoding)</th></tr></thead>
          <tbody>
            {[3, 4, 5, 6, 7, 8].map(l => (
              <tr key={l}><td>{l}</td><td className="num">~{fmt(26 ** l)}</td>
                <td className="num"><b>{pct(chance(l, M, 26))}</b></td><td className="num muted">{pct(chance(2 * l, N))}</td></tr>
            ))}
          </tbody>
        </table>
        <p>Base 26 is the most efficient way to spell with these digits: every possible digit is a letter, so no digit is
          wasted. It’s worth about two extra letters, the same gain as going from a billion decimal digits to around
          ten trillion. That’s why the app also shows the longest piece of your name it <i>can</i> find.</p>

        <h2>3. Is every name in there somewhere?</h2>
        <p>If π is a <b>normal number</b>, every finite digit string appears in it, infinitely many times, including
          your name, your birthday and this whole page. Every statistical test so far agrees with that… but nobody has
          proved it. It’s one of the famous open problems in mathematics. The same goes for e and √2.</p>

        <h2>4. How the search works</h2>
        <ul>
          <li>The digits are computed with <b>y-cruncher</b> (the program behind the world-record π calculations) on a mini PC in my homelab, converted to base 26 with GMP, then loaded into <b>PostgreSQL</b> in 1,000-digit rows that overlap by 63, so a match never gets cut in half.</li>
          <li>Up to 4 letters (or 6 decimal digits) is a single index lookup: the first position of all 456,976 four-letter strings and all 1,000,000 six-digit strings is precomputed.</li>
          <li>Longer strings scan the rows in order and stop at the first row that contains them. Names are searched letter by letter (“j”, “ja”, “jam”…), and each step starts where the last one was found, so the whole search costs about one scan.</li>
          <li>Every search is saved, which powers the Hall of Names and Stats, and repeat searches are answered instantly.</li>
        </ul>
      </article>
    </>
  );
}
