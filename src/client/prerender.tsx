import { renderToString } from 'preact-render-to-string';
import { Layout } from './components/layout.tsx';
import { Landing } from './pages/landing.tsx';

/**
 * The landing page as a signed-out visitor first sees it, as HTML. The build
 * writes it into dist/client/landing.html (see scripts/prerender.ts), so
 * crawlers that don't run JavaScript can read the page and visitors see it
 * before the app has loaded. It matches what App first renders on "/", so the
 * app takes the page over without drawing it again.
 */
export function renderLanding(): string {
  return renderToString(
    <Layout me={null} path="/" footer>
      <Landing me={null} />
    </Layout>,
  );
}
