import { useState } from 'preact/hooks';
import type { Me } from '../../shared/api.ts';
import { api } from '../api.ts';

export function AccountPage({ me }: { me: Me }) {
  const [busy, setBusy] = useState(false);

  async function logout() {
    await api.logout();
    location.href = '/';
  }

  async function deleteAccount() {
    const answer = prompt(`This deletes all your cards and settings and removes the app from your GitHub account. READMEs that show your cards will show "card not found".\n\nType your username (${me.login}) to confirm.`);
    if (answer?.trim().toLowerCase() !== me.login.toLowerCase()) return;
    setBusy(true);
    await api.deleteAccount();
    location.href = '/';
  }

  return (
    <div class="page" style={{ maxWidth: '720px' }}>
      <div class="page-head">
        <h1>Account</h1>
      </div>
      <section class="panel" style={{ padding: '20px', display: 'flex', gap: '16px', alignItems: 'center' }}>
        {me.avatarUrl ? <img src={me.avatarUrl} alt="" width={56} height={56} style={{ borderRadius: '50%' }} /> : null}
        <div style={{ flex: 1 }}>
          <strong style={{ fontSize: '18px' }}>{me.name || me.login}</strong>
          <div class="muted">@{me.login}</div>
        </div>
        <button class="btn" onClick={logout}>
          Sign out
        </button>
      </section>

      <section class="panel" style={{ padding: '20px', marginTop: '16px' }}>
        <h2 style={{ fontSize: '16px', marginBottom: '8px' }}>What the app can see</h2>
        <p class="muted small" style={{ margin: 0 }}>
          The app signs in through a GitHub OAuth App that asks for no permissions. Its token can read public data only: your public profile, public repositories and
          public contributions. The token is stored encrypted and is only used to draw your cards.
          {me.backupAccess
            ? ' If GitHub stops accepting the token, the site reads the same public data with its own GitHub App, so your cards keep updating without you signing in again.'
            : ''}
        </p>
      </section>

      <section class="panel" style={{ padding: '20px', marginTop: '16px', borderColor: 'color-mix(in srgb, var(--danger) 40%, transparent)' }}>
        <h2 style={{ fontSize: '16px', marginBottom: '8px' }}>Delete account</h2>
        <p class="muted small" style={{ marginTop: 0 }}>
          Removes your cards, repository settings and stored token, and revokes the app's access on GitHub.
        </p>
        <button class="btn danger" disabled={busy} onClick={deleteAccount}>
          {busy ? 'Deleting…' : 'Delete my account'}
        </button>
      </section>
    </div>
  );
}
