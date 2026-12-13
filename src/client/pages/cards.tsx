import { useEffect, useState } from 'preact/hooks';
import type { CardRecord, Me } from '../../shared/api.ts';
import { api, cardUrl } from '../api.ts';
import { copyText, PageLoading, timeAgo, toast } from '../components/ui.tsx';
import { Link, navigate } from '../router.tsx';

export function markdownFor(me: Me, card: CardRecord): string {
  const alt = card.config.name.replace(/[[\]]/g, '');
  return `![${alt}](${cardUrl(me.baseUrl, card.id)})`;
}

export function CardsPage({ me, highlight }: { me: Me; highlight: string[] }) {
  const [cards, setCards] = useState<CardRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api.cards().then(
      (list) => {
        setCards(list);
        setError(null);
      },
      (err: Error) => setError(err.message),
    );
  useEffect(() => void load(), []);

  async function duplicate(card: CardRecord) {
    const [copy] = await api.createCards([{ ...card.config, name: `${card.config.name} (copy)` }]);
    toast('Card duplicated');
    if (copy) navigate(`/cards/${copy.id}`);
  }

  async function remove(card: CardRecord) {
    if (!confirm(`Delete "${card.config.name}"? READMEs that show it will show "card not found" instead.`)) return;
    await api.deleteCard(card.id);
    setCards((list) => list?.filter((c) => c.id !== card.id) ?? null);
    toast('Card deleted');
  }

  if (error) return <div class="page"><div class="banner error">{error}</div></div>;
  if (!cards) return <PageLoading />;

  const fresh = new Set(highlight);
  return (
    <div class="page">
      {!me.tokenValid ? (
        <div class="banner">
          <span>
            {me.backupAccess
              ? "GitHub no longer accepts your sign-in. Your cards keep updating with the site's own GitHub access, which also reads only public data. Sign in again to use your own access."
              : 'GitHub no longer accepts your sign-in, so your cards show their last saved data. Sign in again to refresh them.'}
          </span>
          <a class="btn small" href="/auth/login">
            Sign in again
          </a>
        </div>
      ) : null}
      <div class="page-head">
        <div>
          <h1>Your cards</h1>
          <p>
            {cards.length ? `${cards.length} card${cards.length === 1 ? '' : 's'}. ` : ''}Every card has a live link you can put in any README.
          </p>
        </div>
        <div class="actions">
          {cards.length > 1 ? (
            <button class="btn" onClick={() => copyText(cards.map((c) => markdownFor(me, c)).join('\n'), 'Markdown for all cards copied')}>
              Copy all as Markdown
            </button>
          ) : null}
          <Link class="btn primary" href="/cards/new">
            New cards
          </Link>
        </div>
      </div>

      {cards.length === 0 ? (
        <div class="empty">
          <h2>No cards yet</h2>
          <p>Pick a few widgets and repositories and the app makes the cards for you.</p>
          <Link class="btn primary" href="/cards/new">
            Make your first cards
          </Link>
        </div>
      ) : (
        <div class="card-grid">
          {cards.map((card) => (
            <article class="panel card-tile" key={card.id} style={fresh.has(card.id) ? { borderColor: 'var(--accent)' } : undefined}>
              <Link class="thumb" href={`/cards/${card.id}`} title="Edit card">
                <img src={`${cardUrl('', card.id)}?v=${card.updatedAt}`} alt={card.config.name} loading="lazy" />
              </Link>
              <div class="meta">
                <div style={{ minWidth: 0 }}>
                  <div class="name">{card.config.name}</div>
                  <div class="sub">
                    {card.config.widgets.length} widget{card.config.widgets.length === 1 ? '' : 's'} · changed {timeAgo(card.updatedAt)}
                  </div>
                </div>
                <div class="actions">
                  <button class="btn small" onClick={() => copyText(markdownFor(me, card), 'Markdown copied')} title="Copy Markdown">
                    Copy
                  </button>
                  <Link class="btn small" href={`/cards/${card.id}`}>
                    Edit
                  </Link>
                  <button class="btn ghost small" onClick={() => duplicate(card)} title="Duplicate">
                    Duplicate
                  </button>
                  <button class="btn ghost small" onClick={() => remove(card)} title="Delete" aria-label={`Delete ${card.config.name}`}>
                    ✕
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
