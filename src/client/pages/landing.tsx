import type { Me } from '../../shared/api.ts';
import { WIDGETS } from '../../shared/widgets.ts';
import { Link } from '../router.tsx';

// Sample images follow the visitor's light or dark mode, the same way the
// <picture> snippet does in a README.
function SampleImage({ src, alt, width }: { src: string; alt: string; width?: number }) {
  return (
    <picture>
      <source media="(prefers-color-scheme: light)" srcset={`${src}?theme=github-light`} />
      <img src={`${src}?theme=github-dark`} alt={alt} width={width} loading="lazy" />
    </picture>
  );
}

export function Landing({ me, error }: { me: Me | null; error?: string | null }) {
  return (
    <div class="landing">
      <section class="hero">
        <div>
          {error === 'signin' ? <div class="banner error">Signing in with GitHub did not work. Please try again.</div> : null}
          <div class="eyebrow">
            <span class="num">01</span> The stats card workshop
          </div>
          <h1>
            Stats cards for your profile and <span class="accent-word">every repo</span>.
          </h1>
          <p class="lead">
            Sign in with GitHub, pick what you want to show, and get live SVG cards for your README: languages, lines of code, contributors, GitHub Actions runners,
            streaks and more.
          </p>
          {me ? (
            <Link class="btn primary big" href="/cards">
              Open your cards →
            </Link>
          ) : (
            <a class="btn primary big" href="/auth/login">
              Sign in with GitHub →
            </a>
          )}
          <div class="fineprint">Read-only: the app asks GitHub for no permissions, so it can only ever see public data.</div>
        </div>
        <div class="hero-card">
          <span class="sample-badge">Sample data</span>
          <SampleImage src="/api/samples/showcase.svg" alt="A sample card with profile details, stats, top languages and a contribution heatmap" width={900} />
        </div>
      </section>

      <section class="section">
        <div class="eyebrow">
          <span class="num">02</span> Widgets
        </div>
        <h2>{WIDGETS.length} widgets for your profile and your repos.</h2>
        <p>Mix profile widgets with widgets for any of your public repositories. Each widget has its own options, and each repo has its own settings, such as a display name, hidden languages or paths to leave out of the line count.</p>
        <div class="gallery">
          {WIDGETS.map((w) => (
            <figure class="panel" key={w.type}>
              <SampleImage src={`/api/samples/${w.type}.svg`} alt={`Sample ${w.label} widget`} />
              <figcaption>
                <strong>{w.label}</strong>
                {w.description}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section class="section">
        <div class="eyebrow">
          <span class="num">03</span> Your layout
        </div>
        <h2>One big card, or many small ones.</h2>
        <p>Pick widgets and repositories once, and the app makes the cards for you. You can change everything afterwards in the editor.</p>
        <div class="modes">
          <div class="panel">
            <div class="eyebrow">A</div>
            <h3>One big card</h3>
            <p>All widgets on one dashboard card, laid out in columns. Good as the centrepiece of your profile README.</p>
          </div>
          <div class="panel">
            <div class="eyebrow">B</div>
            <h3>One card per repo</h3>
            <p>A card for each project with its languages, lines of code, contributors and CI. Good for the README of each repo.</p>
          </div>
          <div class="panel">
            <div class="eyebrow">C</div>
            <h3>One card per widget</h3>
            <p>Small, separate cards you can arrange side by side however you like.</p>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="eyebrow">
          <span class="num">04</span> Embed
        </div>
        <h2>One line in your README.</h2>
        <p>Every card has its own address. It stays up to date by itself, and you can also download it as SVG or PNG.</p>
        <div class="panel snippet">
          <span class="muted"># Hi, I'm Sam 👋</span>
          {'\n\n'}
          <span class="diff-add">+ ![My GitHub stats](https://your-site.example/c/Ab3dE5fG7hJ.svg)</span>
        </div>
      </section>

      <footer class="footer">
        <span>README.cards: stats cards from your public GitHub data.</span>
        <span>Not affiliated with GitHub, Inc.</span>
      </footer>
    </div>
  );
}
