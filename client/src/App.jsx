import { NavLink, Route, Routes, Link } from 'react-router-dom';
import Search from './pages/Search.jsx';
import Result from './pages/Result.jsx';
import Hall from './pages/Hall.jsx';
import Stats from './pages/Stats.jsx';
import TheMath from './pages/TheMath.jsx';

export default function App() {
  return (
    <>
      <header className="top">
        <nav>
          <Link to="/" className="brand"><span className="glyph">π</span> Name Finder</Link>
          <div className="links">
            <NavLink to="/" end>Search</NavLink>
            <NavLink to="/hall">Hall of Names</NavLink>
            <NavLink to="/stats">Stats</NavLink>
            <NavLink to="/math">The Math</NavLink>
            <a href="/" className="home" title="Back to James's main site">← James.</a>
          </div>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Search />} />
          <Route path="/find/:id" element={<Result />} />
          <Route path="/hall" element={<Hall />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/math" element={<TheMath />} />
          <Route path="*" element={<div className="panel center"><h2>Page not found</h2><p><Link to="/">Back to search</Link></p></div>} />
        </Routes>
      </main>
      <footer>
        <a href="/">← back to James.</a>
        <span>Digits computed with y-cruncher · stored in PostgreSQL · served from a homelab</span>
      </footer>
    </>
  );
}
