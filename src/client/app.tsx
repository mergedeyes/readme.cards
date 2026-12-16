import { useEffect, useState } from 'preact/hooks';
import type { Me } from '../shared/api.ts';
import { api } from './api.ts';
import { Layout } from './components/layout.tsx';
import { PageLoading } from './components/ui.tsx';
import { AccountPage } from './pages/account.tsx';
import { CardsPage } from './pages/cards.tsx';
import { EditorPage } from './pages/editor.tsx';
import { Landing } from './pages/landing.tsx';
import { ImprintPage, PrivacyPage, TermsPage } from './pages/legal.tsx';
import { NewCardsPage } from './pages/new-cards.tsx';
import { ReposPage } from './pages/repos.tsx';
import { StatsPage } from './pages/stats.tsx';
import { Link, useLocation } from './router.tsx';

export function App() {
  const { path, query } = useLocation();
  // undefined while loading, null when signed out.
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [fatal, setFatal] = useState<string | null>(null);

  useEffect(() => {
    api.me().then(setMe, () => setFatal('The server is not reachable right now. Please try again in a moment.'));
  }, []);

  if (fatal) return <div class="page"><div class="banner error">{fatal}</div></div>;
  // The landing page arrives already drawn (see prerender.tsx). It stays as a
  // signed-out visitor sees it until the account is known, instead of giving
  // way to a loading spinner; the other pages wait.
  if (me === undefined && path !== '/') return <PageLoading />;
  const account = me ?? null;

  let page;
  const editor = path.match(/^\/cards\/([A-Za-z0-9_-]{6,32})$/);
  // The legal pages and the stats work signed in and signed out.
  if (path === '/imprint') page = <ImprintPage />;
  else if (path === '/privacy') page = <PrivacyPage />;
  else if (path === '/terms') page = <TermsPage />;
  else if (path === '/stats') page = <StatsPage />;
  else if (!account || path === '/') page = <Landing me={account} error={query.get('error')} />;
  else if (path === '/cards') page = <CardsPage me={account} highlight={query.get('new')?.split(',') ?? []} />;
  else if (path === '/cards/new') page = <NewCardsPage preselectedRepo={query.get('repo')} />;
  else if (editor) page = <EditorPage id={editor[1]!} me={account} key={editor[1]} />;
  else if (path === '/repos') page = <ReposPage />;
  else if (path === '/account') page = <AccountPage me={account} />;
  else page = <div class="page"><div class="empty"><h2>Page not found</h2><Link href="/cards">Go to your cards</Link></div></div>;

  return (
    <Layout me={account} path={path} footer={!(editor && account)}>
      {page}
    </Layout>
  );
}
