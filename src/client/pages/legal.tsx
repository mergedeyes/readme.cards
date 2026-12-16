import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { LegalInfo } from '../../shared/api.ts';
import { pageMeta, SITE_NAME } from '../../shared/pages.ts';
import { api } from '../api.ts';
import { PageLoading } from '../components/ui.tsx';
import { Link } from '../router.tsx';

// The imprint, privacy policy and terms. The texts describe what this app does;
// who runs the site comes from the server (OPERATOR_* settings), so the
// operator's address never has to be in the code.

const PRIVACY_UPDATED = '13 December 2026';
const TERMS_UPDATED = '12 December 2026';

let cached: Promise<LegalInfo> | null = null;

function useLegal(): LegalInfo | null | 'error' {
  const [info, setInfo] = useState<LegalInfo | null | 'error'>(null);
  useEffect(() => {
    cached ??= api.legal();
    cached.then(setInfo, () => {
      cached = null;
      setInfo('error');
    });
  }, []);
  return info;
}

function Missing() {
  return <p class="muted">The operator of this site has not filled in these details yet.</p>;
}

function Operator({ info }: { info: LegalInfo }) {
  if (!info.name) return <Missing />;
  return (
    <address>
      {info.name}
      {info.address ? (
        <>
          <br />
          {info.address}
        </>
      ) : null}
      {info.email ? (
        <>
          <br />
          Email: <a href={`mailto:${info.email}`}>{info.email}</a>
        </>
      ) : null}
    </address>
  );
}

function LegalPage(props: { title: string; children: (info: LegalInfo) => ComponentChildren }) {
  const info = useLegal();
  useEffect(() => {
    document.title = `${props.title} · ${SITE_NAME}`;
    return () => {
      document.title = pageMeta('/').title;
    };
  }, [props.title]);
  if (info === null) return <PageLoading />;
  return (
    <div class="page legal">
      <h1>{props.title}</h1>
      {info === 'error' ? <div class="banner error">These details could not be loaded. Please try again in a moment.</div> : props.children(info)}
    </div>
  );
}

export function ImprintPage() {
  return (
    <LegalPage title="Imprint">
      {(info) => (
        <>
          <p class="muted">Information according to § 5 DDG (Impressum).</p>
          <h2>Operator</h2>
          <Operator info={info} />
          <h2>Responsible for the content</h2>
          <p>{info.name ? `${info.name}, address as above (§ 18 (2) MStV).` : <Missing />}</p>
          <h2>Cards made by users</h2>
          <p>
            Every card shows data from GitHub and the texts its owner typed in. The owner of a card is responsible for what they write on it. If you think a card breaks
            the law, please write to the address above.
          </p>
          <h2>Not affiliated with GitHub</h2>
          <p>README.cards is not affiliated with, endorsed or sponsored by GitHub, Inc. GitHub is a trademark of GitHub, Inc.</p>
        </>
      )}
    </LegalPage>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      {(info) => (
        <>
          <p class="muted">Last updated: {PRIVACY_UPDATED}</p>
          <p>
            This page explains which personal data README.cards processes, why, and for how long. In short: only what is needed to sign you in and draw your cards,
            no tracking, no analytics and no advertising.
          </p>

          <h2>1. Who is responsible</h2>
          <p>The controller under the GDPR is:</p>
          <Operator info={info} />

          <h2>2. Visiting the site</h2>
          <p>
            When you open a page or a card, your browser sends its IP address and technical details such as the browser type to the server. The site runs at a hosting
            provider that delivers the pages and may keep short-lived access logs to keep the service secure and working
            {info.hosting ? `: ${info.hosting}` : ''}. README.cards itself does not write IP addresses to its logs. Legal basis: Art. 6 (1) (f) GDPR; the legitimate
            interest is delivering the site safely. We have a data processing agreement with the hosting provider.
          </p>

          <h2>3. Signing in with GitHub</h2>
          <p>
            You sign in with your GitHub account. GitHub, Inc. (88 Colin P Kelly Jr St, San Francisco, CA 94107, USA) handles the sign-in and then tells README.cards
            who you are. README.cards asks GitHub for no extra permissions, so it can only read what is public anyway.
          </p>
          <p>We store:</p>
          <ul>
            <li>your GitHub user id, login, display name and the address of your avatar;</li>
            <li>the access token GitHub gives us, encrypted, so your cards can stay up to date while you are away;</li>
            <li>the cards you make and the settings you choose for your repositories;</li>
            <li>a copy of public data fetched from GitHub for your cards (profile, repositories, contributions, languages, lines of code), refreshed regularly.</li>
          </ul>
          {info.backupAccess ? (
            <p>
              If GitHub stops accepting your token, README.cards keeps refreshing that copy with its own GitHub access, which also reads only public data. This goes on
              until you delete your cards or your account, even if you remove README.cards in your GitHub settings. To stop it, delete your account on the{' '}
              <Link href="/account">Account</Link> page.
            </p>
          ) : null}
          <p>
            Legal basis: Art. 6 (1) (b) GDPR, because this is needed to provide the service you sign up for. GitHub is based in the USA and certified under the EU-US Data
            Privacy Framework (Art. 45 GDPR). GitHub's own privacy statement applies to your GitHub account.
          </p>

          <h2>4. Cookies</h2>
          <p>README.cards sets only the cookies it needs to work, so it does not ask for consent (§ 25 (2) TDDDG):</p>
          <ul>
            <li>
              <code>gs_session</code> keeps you signed in, for up to 30 days or until you sign out. The server stores only a hash of it.
            </li>
            <li>
              <code>gs_oauth_state</code> protects the sign-in against forgery and expires after 10 minutes.
            </li>
          </ul>

          <h2>5. Public cards</h2>
          <p>
            A saved card has a public address. Anyone with the link can see it, and it shows public GitHub data such as your name, avatar and statistics, and for repository
            widgets the names and avatars of a repository's contributors. Sites like GitHub load cards through their own image proxy. The editor shows avatars straight
            from GitHub's servers, so your browser contacts GitHub when it loads them.
          </p>

          <h2>6. How long data is kept</h2>
          <p>
            Your account, cards and settings are kept until you delete your account on the <Link href="/account">Account</Link> page. Deleting it removes them at once,
            removes the cached GitHub data and withdraws README.cards' access on GitHub. Cached GitHub data is otherwise replaced when it is refreshed.
          </p>

          <h2>7. Your rights</h2>
          <p>
            You have the right to access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to
            object to processing based on legitimate interests (Art. 21). Write to the address in section 1. You can also lodge a complaint with a data protection
            supervisory authority, in particular the one where you live or where the operator is based (Art. 77 GDPR).
          </p>

          <h2>8. No automated decisions</h2>
          <p>README.cards makes no automated decisions about you and builds no profiles for advertising.</p>
        </>
      )}
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms of service">
      {(info) => (
        <>
          <p class="muted">Last updated: {TERMS_UPDATED}</p>

          <h2>1. The service</h2>
          <p>
            README.cards lets you make image cards from your public GitHub data and show them, for example, in a README. The service is free. It is run by{' '}
            {info.name || 'the operator named in the imprint'} (see the <Link href="/imprint">imprint</Link>).
          </p>

          <h2>2. Your account</h2>
          <p>
            You sign in with your GitHub account, and GitHub's terms apply to that account. Keep your access safe; anything done while signed in with it counts as done by
            you. You can delete your account at any time on the <Link href="/account">Account</Link> page.
          </p>

          <h2>3. Your cards</h2>
          <p>
            You are responsible for the texts you put on your cards, such as titles and text widgets. They must not break the law or the rights of others, for example
            through insults, impersonation or copyright infringement. Data shown from GitHub belongs to its owners.
          </p>

          <h2>4. Fair use</h2>
          <p>
            Do not try to disrupt the service, get around its limits, reach other people's data, or flood it with automated requests. Showing your cards in READMEs and on
            web pages is exactly what they are for.
          </p>

          <h2>5. Availability and changes</h2>
          <p>
            The service is provided as it is, without any promise that it will always be available or free of errors. Features may change, and the service may end;
            where possible this will be announced on the site in advance. Cards or accounts that break these terms may be removed.
          </p>

          <h2>6. Liability</h2>
          <p>
            The operator is fully liable for intent and gross negligence, for injury to life, body or health, and under the German Product Liability Act. For slight
            negligence, the operator is liable only for breaches of essential obligations, and limited to the damage that was typical and foreseeable. Otherwise
            liability is excluded. As the service is free, § 521 BGB also applies.
          </p>

          <h2>7. Changes to these terms</h2>
          <p>
            These terms may be updated, for example when features change. The date at the top shows the current version. If you keep using the service after a change,
            the new terms apply; if you disagree, you can delete your account.
          </p>

          <h2>8. Law</h2>
          <p>
            German law applies. If you use the service as a consumer, the mandatory consumer protection rules of the country where you live still apply. Questions? Write
            to {info.email ? <a href={`mailto:${info.email}`}>{info.email}</a> : 'the address in the imprint'}.
          </p>
        </>
      )}
    </LegalPage>
  );
}
