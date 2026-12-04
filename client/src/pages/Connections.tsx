/**
 * Connections: calendars the planner works around, the plan feed, and the inbox.
 *
 * Calendars are ICS subscriptions, no Google or Microsoft sign-in needed. Busy
 * events become fixed blocks on the Guild Feed, so nothing is planned over a
 * lesson or a Teams meeting.
 *
 * The plan feed is the other direction: a private link that shows the plan in
 * a calendar app. Its token can read the plan and nothing else, because the
 * link ends up inside other companies' calendars.
 *
 * The inbox is one URL plus the personal token. Anything that can make a web
 * request (Power Automate on a Teams mention, a phone shortcut, Zapier) can
 * drop a line into the Parking Lot. That token opens the whole account, so it
 * is made, shown and replaced apart from the feed link, and each section says
 * what its own secret can do. Both are shown once; the server keeps only
 * their hashes.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL, api, errorText, type CalendarSourceInfo, type IntegrationsState } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';
import { calendarProblem, planUpdatedText } from './connectionText';
import { isNativeApp } from '../native/platform';
import { planFeedUrl } from '../lib/planFeed';
import { sfxClick } from '../lib/sfx';
import { useArmed } from '../lib/useArmed';
import { OldFeedLinkNotice } from '../components/OldFeedLinkNotice';
import { useToastStore } from '../components/toastStore';
import { Label } from '../components/tracker/Sheet';
import { fieldClass, fieldStyle } from '../components/tracker/sheetStyles';
import { ArrowLeft, CalendarClock, CalendarDays, ChevronDown, ChevronRight, Clipboard, Inbox, Plug, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';

const muted = { color: 'var(--color-muted)' };
const card = { borderColor: 'var(--color-border)', background: 'var(--color-surface)' };
const primaryBtn = { background: 'var(--color-primary)', color: 'var(--color-on-primary)' };

function ago(iso: string | null): string {
  if (!iso) return 'never synced';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'synced just now';
  if (min < 60) return `synced ${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `synced ${h} h ago` : `synced ${Math.round(h / 24)} d ago`;
}

export default function Connections() {
  const pushToast = useToastStore((s) => s.push);
  const [state, setState] = useState<IntegrationsState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api.integrations.get().then(
        (next) => {
          setState(next);
          setError(null);
        },
        (err) => setError(errorText(err)),
      ),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const fail = (title: string) => (err: unknown) =>
    pushToast({ title, sub: errorText(err), icon: TriangleAlert, variant: 'error' });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-7 p-4 pb-32">
      <header className="flex items-center gap-3">
        <Link
          to="/advanced"
          aria-label="Back to Advanced"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-md border"
          style={{ borderColor: 'var(--color-border)', background: 'rgba(255,255,255,0.04)' }}
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold leading-tight">
            <Plug size={20} aria-hidden /> Connections
          </h1>
          <p className="text-xs" style={muted}>
            Bring your calendars and other apps into the Guild
          </p>
        </div>
      </header>

      {error && (
        <div className="flex items-center gap-3 rounded-(--radius-card) border p-3 text-sm" style={card}>
          <span className="min-w-0 flex-1">Couldn’t load your connections. {error}</span>
          <button type="button" onClick={() => { setError(null); load(); }} className="btn-quiet">Try again</button>
        </div>
      )}

      {!state && !error && (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-(--radius-card)" style={{ background: 'var(--color-surface)' }} />
          ))}
        </div>
      )}

      {state && (
        <>
          <CalendarsSection calendars={state.calendars} onChange={load} fail={fail} />
          <PlanFeedSection enabled={state.feedEnabled} oldLinkSeenAt={state.oldFeedLinkSeenAt} onChange={load} fail={fail} />
          <InboxSection enabled={state.tokenEnabled} onChange={load} fail={fail} />
        </>
      )}
    </div>
  );
}

type Fail = (title: string) => (err: unknown) => void;

// ─── Calendars ────────────────────────────────────────────────────────────────

function CalendarsSection({ calendars, onChange, fail }: { calendars: CalendarSourceInfo[]; onChange: () => void; fail: Fail }) {
  const pushToast = useToastStore((s) => s.push);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(calendars.length === 0);

  const add = async () => {
    setBusy('add');
    try {
      const res = await api.integrations.addCalendar(name.trim(), url.trim());
      setName('');
      setUrl('');
      sfxClick();
      if (res.error) {
        // An older server may still keep a calendar it could not read: it is not connected.
        pushToast({ title: 'That calendar is not connected yet', sub: calendarProblem(res.error), icon: TriangleAlert, variant: 'error' });
      } else {
        pushToast({ title: `${res.calendar.name} connected`, sub: planUpdatedText(res.count ?? 0), icon: CalendarDays, variant: 'xp' });
        planInputsChanged('calendar');
      }
      onChange();
    } catch (err) {
      pushToast({ title: 'That calendar is not connected', sub: calendarProblem(errorText(err)), icon: TriangleAlert, variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const sync = async (id: string) => {
    setBusy(id);
    try {
      const res = await api.integrations.syncCalendar(id);
      if (res.error) pushToast({ title: 'Could not read the calendar', sub: calendarProblem(res.error), icon: TriangleAlert, variant: 'error' });
      else {
        pushToast({ title: 'Calendar read', sub: planUpdatedText(res.count ?? 0), icon: RefreshCw, variant: 'xp' });
        planInputsChanged('calendar');
      }
      onChange();
    } catch (err) {
      pushToast({ title: 'Could not read the calendar', sub: calendarProblem(errorText(err)), icon: TriangleAlert, variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setBusy(id);
    try {
      await api.integrations.removeCalendar(id);
      setConfirmId(null);
      planInputsChanged('calendar');
      onChange();
    } catch (err) {
      fail('Could not remove it')(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide" style={muted}>
          <CalendarDays size={15} aria-hidden /> Calendars
        </h2>
        <p className="mt-1 text-xs leading-snug" style={muted}>
          The planner works around events that have a time. All-day events and ones marked free are left out. Each
          calendar is read again every 15 minutes. For Google Calendar, use{' '}
          <Link to="/advanced/quickstart" className="underline underline-offset-2">Quickstart</Link>.
        </p>
      </div>

      {calendars.length > 0 && (
        <ul className="flex flex-col gap-2">
          {calendars.map((cal) => (
            <li key={cal.id} className="flex flex-col gap-2 rounded-(--radius-card) border p-3" style={card}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{cal.name}</p>
                  <p className="truncate font-mono text-[11px]" style={muted}>
                    {cal.host}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => sync(cal.id)}
                  disabled={busy !== null}
                  aria-label={`Sync ${cal.name} now`}
                  className="grid h-9 w-9 place-items-center rounded-md disabled:opacity-40"
                  style={{ background: 'rgba(255,255,255,0.06)' }}
                >
                  <RefreshCw size={15} aria-hidden className={busy === cal.id ? 'animate-spin' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(cal.id)}
                  onBlur={() => setConfirmId(null)}
                  disabled={busy !== null}
                  aria-label={confirmId === cal.id ? `Confirm removing ${cal.name}` : `Remove ${cal.name}`}
                  className="flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-semibold disabled:opacity-40"
                  style={confirmId === cal.id ? { background: 'var(--color-red, #E66767)', color: '#fff' } : { background: 'rgba(255,255,255,0.06)' }}
                >
                  <Trash2 size={14} aria-hidden />
                  {confirmId === cal.id && 'Remove?'}
                </button>
              </div>
              <p className="text-xs" style={cal.lastError ? { color: 'var(--color-gold)' } : muted}>
                {cal.lastError
                  ? `Not working: ${calendarProblem(cal.lastError)}`
                  : `${cal.eventCount} busy ${cal.eventCount === 1 ? 'time' : 'times'} · ${ago(cal.lastSyncAt)}`}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2 rounded-(--radius-card) border p-3" style={card}>
        <div>
          <Label htmlFor="calendar-name">Name</Label>
          <input id="calendar-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="School timetable" maxLength={60} className={fieldClass} style={fieldStyle} />
        </div>
        <div>
          <Label htmlFor="calendar-url" hint="The secret calendar link (iCal or ICS). It starts with https:// or webcal://.">Calendar link</Label>
          <input
            id="calendar-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            className={`${fieldClass} font-mono text-xs`}
            style={fieldStyle}
          />
        </div>
        <button
          type="button"
          onClick={add}
          disabled={busy !== null || !name.trim() || url.trim().length < 8}
          className="mt-1 rounded-lg py-2.5 text-sm font-bold disabled:opacity-40"
          style={primaryBtn}
        >
          {busy === 'add' ? 'Connecting…' : 'Connect calendar'}
        </button>
      </div>

      <div className="rounded-(--radius-card) border" style={card}>
        <button
          type="button"
          onClick={() => setHelpOpen((v) => !v)}
          aria-expanded={helpOpen}
          className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold"
        >
          {helpOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
          Where do I find the link?
        </button>
        {helpOpen && (
          <div className="flex flex-col gap-3 border-t px-3 py-3 text-xs leading-relaxed" style={{ borderColor: 'var(--color-border)' }}>
            <HelpItem title="Google Calendar">
              On a computer: Settings → pick the calendar under "Settings for my calendars" → Integrate calendar →
              copy <b>Secret address in iCal format</b>.
            </HelpItem>
            <HelpItem title="Outlook and Teams meetings">
              Teams meetings live in your Outlook calendar. Outlook on the web: Settings → Calendar → Shared calendars →
              Publish a calendar → choose the calendar and "Can view all details" → Publish → copy the <b>ICS</b> link.
            </HelpItem>
            <HelpItem title="Apple iCloud">
              Calendar app → right-click the calendar → Share Calendar → Public Calendar → copy the webcal:// link.
            </HelpItem>
            <p style={muted}>
              School and work accounts sometimes switch these links off. If you cannot find it, ask whether publishing
              is allowed. Treat the link like a password: anyone who has it can read that calendar.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function HelpItem({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-bold">{title}</p>
      <p style={muted}>{children}</p>
    </div>
  );
}

/** Copy to the clipboard and say so; the page's two secrets share it. */
function useCopy() {
  const pushToast = useToastStore((s) => s.push);
  return async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      sfxClick();
      pushToast({ title: `${what} copied`, sub: 'Paste it into the other app', icon: Clipboard, variant: 'xp' });
    } catch {
      pushToast({ title: 'Clipboard blocked', sub: 'Select the text and copy it manually', icon: TriangleAlert, variant: 'error' });
    }
  };
}

// ─── Plan feed ────────────────────────────────────────────────────────────────

/**
 * The plan as a calendar in another app. The link has a token of its own that
 * can only read the plan; it is not the personal token below, and replacing
 * either leaves the other working.
 */
function PlanFeedSection({ enabled, oldLinkSeenAt, onChange, fail }: { enabled: boolean; oldLinkSeenAt: string | null; onChange: () => void; fail: Fail }) {
  const pushToast = useToastStore((s) => s.push);
  const copy = useCopy();
  const { armed, fire } = useArmed();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const link = token ? planFeedUrl(API_URL, token) : null;

  const make = async () => {
    setBusy(true);
    try {
      const res = await api.integrations.createFeedToken();
      setToken(res.token);
      onChange();
    } catch (err) {
      fail('Could not make the link')(err);
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      await api.integrations.revokeFeedToken();
      setToken(null);
      onChange();
      pushToast({ title: 'Plan feed turned off', sub: 'The link no longer shows your plan', icon: CalendarClock, variant: 'xp' });
    } catch (err) {
      fail('Could not turn it off')(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide" style={muted}>
          <CalendarClock size={15} aria-hidden /> Plan feed
        </h2>
        <p className="mt-1 text-xs leading-snug" style={muted}>
          A private link that shows your plan in Google Calendar, Outlook or your phone. Anyone who has the link can
          see your plan: when each block is, your quest titles and your calendar event names. They cannot change
          anything.
        </p>
      </div>

      <OldFeedLinkNotice seenAt={oldLinkSeenAt} onConnections />

      <div className="flex flex-col gap-3 rounded-(--radius-card) border p-3" style={card}>
        <p className="text-sm">
          Status:{' '}
          <b style={{ color: enabled ? 'var(--color-green)' : 'var(--color-muted)' }}>{enabled ? 'On' : 'Off'}</b>
        </p>

        {link && (
          <div className="flex flex-col gap-2 rounded-lg border p-2.5" style={{ borderColor: 'var(--color-gold)' }}>
            <p className="text-xs font-semibold" style={{ color: 'var(--color-gold)' }}>
              Copy the link now. It won't be shown again.
            </p>
            <CopyRow label="Plan feed" value={link} onCopy={() => copy(link, 'Plan feed link')} />
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => (enabled ? fire('new-link', make) : make())}
            disabled={busy}
            className="flex-1 rounded-lg py-2.5 text-sm font-bold disabled:opacity-40"
            style={primaryBtn}
          >
            {!enabled ? 'Make the link' : armed === 'new-link' ? 'Tap again to replace it' : 'Make a new link'}
          </button>
          {enabled && (
            <button
              type="button"
              onClick={() => fire('feed-off', turnOff)}
              disabled={busy}
              className="rounded-lg px-4 text-sm font-semibold disabled:opacity-40"
              style={{ background: 'rgba(255,255,255,0.06)' }}
            >
              {armed === 'feed-off' ? 'Tap again to turn off' : 'Turn off'}
            </button>
          )}
        </div>
        {enabled && !token && (
          <p className="text-xs" style={muted}>
            Lost the link? Make a new one, then subscribe your calendar again with it. The old link stops at once.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-(--radius-card) border p-3 text-xs leading-relaxed" style={card}>
        <HelpItem title="See your plan in your own calendar">
          Google Calendar: Other calendars, then From URL. Outlook: Add calendar, then Subscribe from web. iPhone:
          Settings, Calendar, Accounts, Add Subscribed Calendar. It is one-way: changing a block there changes
          nothing here. Google can take a few hours to show changes.
        </HelpItem>
        <HelpItem title="If the link gets out">
          Make a new link. The old one stops working straight away.
        </HelpItem>
      </div>
    </section>
  );
}

// ─── Inbox ────────────────────────────────────────────────────────────────────

function InboxSection({ enabled, onChange, fail }: { enabled: boolean; onChange: () => void; fail: Fail }) {
  const pushToast = useToastStore((s) => s.push);
  const copy = useCopy();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const endpoint = `${API_URL}/inbox`;

  const create = async () => {
    setBusy(true);
    try {
      const res = await api.integrations.createToken();
      setToken(res.token);
      onChange();
    } catch (err) {
      fail('Could not create a token')(err);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await api.integrations.revokeToken();
      setToken(null);
      onChange();
      pushToast({ title: 'Token revoked', sub: 'The inbox and the connector stop working', icon: Inbox, variant: 'xp' });
    } catch (err) {
      fail('Could not turn it off')(err);
    } finally {
      setBusy(false);
    }
  };

  const curl = token
    ? `curl -X POST "${endpoint}" \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"text":"Reply to Ms. Chen about the IA draft"}'`
    : '';

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide" style={muted}>
          <Inbox size={15} aria-hidden /> Inbox
        </h2>
        <p className="mt-1 text-xs leading-snug" style={muted}>
          A private address other apps can send items to, such as Teams or a phone shortcut. Items land in your Stash,
          not your quest list, so saving one never commits you to it. It works with your personal token, and so does
          the Claude Desktop connector.
        </p>
        <p className="mt-1.5 text-xs leading-snug" style={muted}>
          The personal token is a key to your whole Guild: whoever has it can read and change your quests. Give it
          only to tools you run yourself, and never put it in a link. It is not the plan feed link.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-(--radius-card) border p-3" style={card}>
        <p className="text-sm">
          Status:{' '}
          <b style={{ color: enabled ? 'var(--color-green)' : 'var(--color-muted)' }}>{enabled ? 'On' : 'Off'}</b>
        </p>

        {token && (
          <div className="flex flex-col gap-2 rounded-lg border p-2.5" style={{ borderColor: 'var(--color-gold)' }}>
            <p className="text-xs font-semibold" style={{ color: 'var(--color-gold)' }}>
              Copy your token now. It won't be shown again.
            </p>
            <CopyRow label="Address" value={endpoint} onCopy={() => copy(endpoint, 'Address')} />
            <CopyRow label="Token" value={token} onCopy={() => copy(token, 'Token')} />
            <details className="text-xs">
              <summary className="cursor-pointer font-semibold">Test it from a terminal</summary>
              <pre className="mt-2 overflow-x-auto whitespace-pre rounded-md p-2 font-mono text-[11px]" style={{ background: 'rgba(0,0,0,0.3)' }}>
                {curl}
              </pre>
            </details>
          </div>
        )}

        <div className="flex gap-2">
          <button type="button" onClick={create} disabled={busy} className="flex-1 rounded-lg py-2.5 text-sm font-bold disabled:opacity-40" style={primaryBtn}>
            {enabled ? 'Make a new token' : 'Turn on inbox'}
          </button>
          {enabled && (
            <button type="button" onClick={revoke} disabled={busy} className="rounded-lg px-4 text-sm font-semibold disabled:opacity-40" style={{ background: 'rgba(255,255,255,0.06)' }}>
              Turn off
            </button>
          )}
        </div>
        {enabled && !token && (
          <p className="text-xs" style={muted}>
            Lost the token? Make a new one. The old one stops working at once, in the inbox and the connector.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-(--radius-card) border p-3 text-xs leading-relaxed" style={card}>
        <HelpItem title="Teams mentions (Power Automate)">
          New flow → trigger "When I am mentioned in a channel message" (or "When a new chat message is added") → add
          action <b>HTTP</b>: method POST, URI = the address, header <code>Authorization</code> = <code>Bearer</code> +
          your token, body <code>{'{"title": "Teams", "body": <message preview>}'}</code>. Add <code>?source=teams</code>{' '}
          to the address to label it in the Logbook. The HTTP action may need a premium licence; a school licence often
          includes it.
        </HelpItem>
        {/* The app may not name other platforms (App Review); the website keeps both. */}
        <HelpItem title={isNativeApp ? 'iPhone Shortcuts' : 'iPhone Shortcuts / Android'}>
          Shortcut: Ask for Input → Get Contents of URL (POST, JSON body <code>text</code> = the input, header
          Authorization = Bearer + token). Add it to your home screen or share sheet.
        </HelpItem>
        <HelpItem title="Anything else">
          Zapier, Make, IFTTT or a script: POST <code>{'{"text": "…"}'}</code> or plain text to the address with the token.
        </HelpItem>
      </div>
    </section>
  );
}

function CopyRow({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-xs" style={muted}>
        {label}
      </span>
      <code className="min-w-0 flex-1 truncate rounded-md px-2 py-1.5 font-mono text-[11px]" style={{ background: 'rgba(0,0,0,0.3)' }}>
        {value}
      </code>
      <button type="button" onClick={onCopy} aria-label={`Copy ${label.toLowerCase()}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-md" style={{ background: 'rgba(255,255,255,0.06)' }}>
        <Clipboard size={14} aria-hidden />
      </button>
    </div>
  );
}
