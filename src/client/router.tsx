import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

// A small history-API router: the app has only a handful of pages.

const listeners = new Set<() => void>();
let leaveGuard: (() => boolean) | null = null;

/** Lets a page with unsaved changes ask before the user navigates away. */
export function setLeaveGuard(guard: (() => boolean) | null) {
  leaveGuard = guard;
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (leaveGuard && !leaveGuard()) return;
  leaveGuard = null;
  if (opts.replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  listeners.forEach((l) => l());
  window.scrollTo(0, 0);
}

// The build renders the landing page in Node (see prerender.tsx), where there
// is no window.
if (typeof window !== 'undefined') window.addEventListener('popstate', () => listeners.forEach((l) => l()));

export function useLocation(): { path: string; query: URLSearchParams } {
  const [href, setHref] = useState(() => location.pathname + location.search);
  useEffect(() => {
    const update = () => setHref(location.pathname + location.search);
    listeners.add(update);
    return () => void listeners.delete(update);
  }, []);
  const url = new URL(href, location.origin);
  return { path: url.pathname, query: url.searchParams };
}

export function Link(props: { href: string; class?: string; children: ComponentChildren; title?: string }) {
  return (
    <a
      href={props.href}
      class={props.class}
      title={props.title}
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(props.href);
      }}
    >
      {props.children}
    </a>
  );
}
