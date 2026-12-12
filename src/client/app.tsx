import { useEffect, useState } from 'preact/hooks';
import type { Me } from '../shared/api.ts';
import { api } from './api.ts';
import { Logo, PageLoading, Toaster } from './components/ui.tsx';
import { AccountPage } from './pages/account.tsx';
import { CardsPage } from './pages/cards.tsx';
import { EditorPage } from './pages/editor.tsx';
import { Landing } from './pages/landing.tsx';
import { ImprintPage, PrivacyPage, TermsPage } from './pages/legal.tsx';
import { NewCardsPage } from './pages/new-cards.tsx';
import { ReposPage } from './pages/repos.tsx';
import { StatsPage } from './pages/stats.tsx';
import { Link, useLocation } from './router.tsx';

function TopBar({ me, path }: { me: Me | null; path: string }) {
  const active = (prefix: string) => (path === prefix || path.startsWith(`${prefix}/`) ? 'active' : '');
  return (
    <header class="topbar">
      <Link href="/" class="brand">
        <Logo />
        README.cards
      </Link>
      {me ? (
        <nav class="nav">
          <Link href="/cards" class={active('/cards')}>
            Cards
          </Link>
          <Link href="/repos" class={active('/repos')}>
            Repositories
          </Link>
        </nav>
      ) : null}
      <span class="spacer" />
      {me ? (
        <Link href="/account" class="user-chip" title="Account">
          {me.avatarUrl ? <img src={me.avatarUrl} alt="" /> : null}
          <span>{me.login}</span>
        </Link>
      ) : (
        <a href="/auth/login" class="btn small">
          Sign in with GitHub
        </a>
      )}
    </header>
  );
}

// On every page but the editor, so the imprint and privacy policy are always
// one click away.
function SiteFooter() {
  return (
    <footer class="footer">
      <span>README.cards: stats cards from your public GitHub data. Not affiliated with GitHub, Inc.</span>
      <nav class="footer-links">
        <Link href="/stats">Stats</Link>
        <Link href="/imprint">Imprint</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>
    </footer>
  );
}

export function App() {
  const { path, query } = useLocation();
  // undefined while loading, null when signed out.
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [fatal, setFatal] = useState<string | null>(null);

  useEffect(() => {
    api.me().then(setMe, () => setFatal('The server is not reachable right now. Please try again in a moment.'));
  }, []);

  if (fatal) return <div class="page"><div class="banner error">{fatal}</div></div>;
  if (me === undefined) return <PageLoading />;

  let page;
  const editor = path.match(/^\/cards\/([A-Za-z0-9_-]{6,32})$/);
  // The legal pages and the stats work signed in and signed out.
  if (path === '/imprint') page = <ImprintPage />;
  else if (path === '/privacy') page = <PrivacyPage />;
  else if (path === '/terms') page = <TermsPage />;
  else if (path === '/stats') page = <StatsPage />;
  else if (!me || path === '/') page = <Landing me={me} error={query.get('error')} />;
  else if (path === '/cards') page = <CardsPage me={me} highlight={query.get('new')?.split(',') ?? []} />;
  else if (path === '/cards/new') page = <NewCardsPage preselectedRepo={query.get('repo')} />;
  else if (editor) page = <EditorPage id={editor[1]!} me={me} key={editor[1]} />;
  else if (path === '/repos') page = <ReposPage />;
  else if (path === '/account') page = <AccountPage me={me} />;
  else page = <div class="page"><div class="empty"><h2>Page not found</h2><Link href="/cards">Go to your cards</Link></div></div>;

  return (
    <>
      <TopBar me={me} path={path} />
      {page}
      {editor && me ? null : <SiteFooter />}
      <Toaster />
    </>
  );
}
