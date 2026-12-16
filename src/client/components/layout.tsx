import type { ComponentChildren } from 'preact';
import type { Me } from '../../shared/api.ts';
import { Link } from '../router.tsx';
import { Logo, Toaster } from './ui.tsx';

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

/**
 * The frame around every page. The build also renders it, around the landing
 * page (see prerender.tsx), so it must not depend on anything only a browser
 * has.
 */
export function Layout({ me, path, footer, children }: { me: Me | null; path: string; footer: boolean; children: ComponentChildren }) {
  return (
    <>
      <TopBar me={me} path={path} />
      {children}
      {footer ? <SiteFooter /> : null}
      <Toaster />
    </>
  );
}
