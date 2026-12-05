/**
 * Records: what the app wrote down, who I am, and one bundle for an AI.
 *
 *   Activity   the activity log, newest day first: every line the app kept
 *              (tab id `log`, so old links still open it; "Log" was also the
 *              name of Hour logs, N4.11)
 *   Permafile  the slow-changing truth, versioned so every edit is reversible
 *   Ask        a question put to the AI in use over all of it (it asks first: lib/aiConsent.ts)
 *   AI bundle  permafile + tracker + log as one paste-able document
 *
 * These were the four tabs of the Logbook. They are plumbing: useful to an
 * AI, or when you want to check what happened and when, and not somewhere
 * anyone goes to write. So they live under Advanced, and `/chronicle` is now
 * the Journal (pages/Chronicle.tsx), which shows only what was written by
 * hand. Old links to `/chronicle?tab=…` are sent on to here.
 *
 * The log is written by the server as a side effect of real actions, so this
 * page only reads it.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  WEEKLY_REVIEW_QUESTION,
  aiFeatures,
  api,
  type ActivityEntry,
  type GuildAction,
  type GuildReply,
  type PermafileState,
} from '../lib/api';
import { isNativeApp } from '../native/platform';
import { PAGES } from '../lib/names';
import { isConsentDeclined } from '../lib/aiConsent';
import { useTrackerStore } from '../store/useTrackerStore';
import { sfxClick } from '../lib/sfx';
import { useToastStore } from '../components/toastStore';
import { fieldClass, fieldStyle } from '../components/tracker/sheetStyles';
import { Check, ChevronLeft, Clipboard, Download, History, RotateCcw, Save, Send, Sparkles, TriangleAlert } from 'lucide-react';

type Tab = 'log' | 'permafile' | 'ask' | 'bundle';

/** Each tab with one plain line under the tabs saying what it is (N4.11). */
const TABS: Array<{ id: Tab; label: string; sub: string }> = [
  { id: 'log', label: 'Activity', sub: 'Everything the app noted as you went, newest day first.' },
  { id: 'permafile', label: 'Permafile', sub: 'Notes about you that rarely change, for your AI to read. Every version is kept.' },
  { id: 'ask', label: 'Ask', sub: 'Ask your AI a question about your quests, notes and activity.' },
  { id: 'bundle', label: 'Bundle', sub: 'All of it as one document to copy into any AI chat.' },
];

const RANGES = [7, 30, 90] as const;

const muted = { color: 'var(--color-muted)' };
const card = { borderColor: 'var(--color-border)', background: 'var(--color-surface)' };

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayHeading(key: string): string {
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return 'Today';
  if (key === yesterday) return 'Yesterday';
  return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Records() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'log') as Tab;
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]!;

  return (
    <div className="page flex flex-col gap-5">
      <header>
        <Link to={PAGES.advanced.path} className="back-link mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-(--color-muted) hover:text-(--color-text)">
          <ChevronLeft size={14} aria-hidden /> {PAGES.advanced.label}
        </Link>
        <h1 className="page-title">{PAGES.records.label}</h1>
        <p className="mt-1 text-[13px]" style={muted}>
          What the app wrote down as you went, and the tools that hand it to an AI
        </p>
      </header>

      <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl border p-1" style={card}>
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls="records-panel"
            onClick={() => setParams(t.id === 'log' ? {} : { tab: t.id }, { replace: true })}
            className="rounded-lg py-2 text-sm font-bold transition-colors"
            style={
              tab === t.id
                ? { background: 'var(--color-primary)', color: 'var(--color-on-primary)' }
                : { color: 'var(--color-muted)' }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="records-panel" role="tabpanel" aria-label={current.label} aria-describedby="records-tab-sub" className="flex flex-col gap-5">
        <p id="records-tab-sub" className="-mt-2 text-[13px]" style={muted}>{current.sub}</p>
        {tab === 'log' && <LogTab />}
        {tab === 'permafile' && <PermafileTab />}
        {tab === 'ask' && <AskTab />}
        {tab === 'bundle' && <BundleTab />}
      </div>
    </div>
  );
}

// ─── Log ──────────────────────────────────────────────────────────────────────

function LogTab() {
  const [days, setDays] = useState<number>(7);
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A new range clears the last error (set while rendering, as the range changes).
  const [prevDays, setPrevDays] = useState(days);
  if (prevDays !== days) {
    setPrevDays(days);
    setError(null);
  }

  const load = useCallback(
    () =>
      api.chronicle.log(days).then(setEntries, (err) => {
        setError(String(err));
      }),
    [days],
  );

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const m = new Map<string, ActivityEntry[]>();
    for (const e of entries ?? []) {
      const k = dayKey(e.at);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [entries]);

  return (
    <section className="flex flex-col gap-4">
      <RangePicker value={days} onChange={setDays} />

      {error && (
        <p className="rounded-(--radius-card) border p-3 text-sm" style={card}>
          Couldn't load the log. {error}
        </p>
      )}

      {!entries && !error && (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-(--radius-card)" style={{ background: 'var(--color-surface)' }} />
          ))}
        </div>
      )}

      {entries && entries.length === 0 && (
        <p className="rounded-(--radius-card) border p-4 text-center text-sm" style={{ ...card, ...muted }}>
          Nothing logged in the last {days} days yet. Completing quests, moving tracker items, checking in and
          writing in the journal all land here.
        </p>
      )}

      {grouped.map(([key, list]) => (
        <div key={key} className="flex flex-col gap-1.5">
          <h2 className="text-xs font-bold uppercase tracking-wide" style={muted}>
            {dayHeading(key)}
          </h2>
          <ul className="flex flex-col divide-y rounded-(--radius-card) border" style={{ ...card, borderColor: 'var(--color-border)' }}>
            {list.map((e) => (
              <li key={e.id} className="flex gap-3 px-3 py-2.5 text-sm" style={{ borderColor: 'var(--color-border)' }}>
                <time className="shrink-0 pt-px font-mono text-xs tabular-nums" style={muted} dateTime={e.at}>
                  {new Date(e.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                </time>
                <span className="min-w-0 break-words leading-snug">{e.line}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

// ─── Permafile ────────────────────────────────────────────────────────────────

function PermafileTab() {
  const pushToast = useToastStore((s) => s.push);
  const [state, setState] = useState<PermafileState | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  const load = useCallback(
    () =>
      api.chronicle.permafile().then(
        (data) => {
          setState(data);
          setDraft(data.body);
        },
        (err) => {
          pushToast({ title: 'Could not load the permafile', sub: String(err), icon: TriangleAlert, variant: 'error' });
        },
      ),
    [pushToast],
  );

  useEffect(() => {
    load();
  }, [load]);

  if (!state) {
    return <div className="h-72 animate-pulse rounded-(--radius-card)" style={{ background: 'var(--color-surface)' }} />;
  }

  // A never-saved template is "dirty" so the first Save is always possible.
  const dirty = state.isTemplate || draft !== state.body;

  const save = async () => {
    setBusy(true);
    try {
      await api.chronicle.savePermafile(draft);
      await load();
      sfxClick();
      pushToast({ title: 'Permafile saved', sub: 'Earlier versions are kept', icon: Save, variant: 'xp' });
    } catch (err) {
      pushToast({ title: 'Could not save', sub: String(err), icon: TriangleAlert, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const restore = async (id: string) => {
    setBusy(true);
    try {
      await api.chronicle.restorePermafile(id);
      await load();
      pushToast({ title: 'Version restored', sub: 'Saved as the newest version', icon: RotateCcw, variant: 'xp' });
    } catch (err) {
      pushToast({ title: 'Could not restore', sub: String(err), icon: TriangleAlert, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <p className="text-xs leading-snug" style={muted}>
        The slow-changing truth about you: who you are, what this season is about, your rules, and how an AI should
        talk to you. It goes first in every AI bundle.
        {state.isTemplate && ' This is a starter template. Fill it in and save.'}
      </p>

      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        spellCheck
        maxLength={20_000}
        aria-label="Permafile"
        className={`${fieldClass} min-h-[55vh] font-mono text-[13px] leading-relaxed`}
        style={fieldStyle}
      />

      <div className="flex items-center gap-2">
        <span className="font-mono text-xs tabular-nums" style={muted}>
          {draft.length.toLocaleString()} / 20,000
        </span>
        <span className="flex-1" />
        {!state.isTemplate && draft !== state.body && (
          <button type="button" onClick={() => setDraft(state.body)} className="rounded-lg px-3 py-2 text-sm font-semibold" style={muted}>
            Discard
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={busy || !dirty}
          className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40"
          style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          <Save size={16} aria-hidden /> {busy ? 'Saving…' : 'Save'}
        </button>
      </div>

      {state.versions.length > 0 && (
        <div className="rounded-(--radius-card) border" style={card}>
          <button
            type="button"
            onClick={() => setShowVersions((v) => !v)}
            aria-expanded={showVersions}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold"
          >
            <History size={16} aria-hidden /> Versions ({state.versions.length})
          </button>
          {showVersions && (
            <ul className="flex flex-col border-t" style={{ borderColor: 'var(--color-border)' }}>
              {state.versions.map((v, i) => (
                <li key={v.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    {new Date(v.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    <span className="ml-2 text-xs" style={muted}>
                      {v.chars.toLocaleString()} chars{v.source === 'restore' ? ' · restored' : ''}
                    </span>
                  </span>
                  {i === 0 ? (
                    <span className="text-xs font-semibold" style={{ color: 'var(--color-primary)' }}>
                      Current
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => restore(v.id)}
                      disabled={busy}
                      className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold disabled:opacity-40"
                      style={{ background: 'rgba(255,255,255,0.06)' }}
                    >
                      <RotateCcw size={12} aria-hidden /> Restore
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// ─── Ask the Guild ────────────────────────────────────────────────────────────

const SUGGESTED = [
  'Why did I fall behind this week?',
  'What do I keep dropping, and what does that say?',
  'What should I do first tomorrow morning?',
];

function AskTab() {
  const pushToast = useToastStore((s) => s.push);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<GuildReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setReply(null);
    try {
      // Asks first, the first time for this AI (lib/aiConsent.ts).
      setReply(await aiFeatures.askGuild(text));
      sfxClick();
    } catch (err) {
      // Not now: nothing was sent, and nothing needs saying.
      if (isConsentDeclined(err)) return;
      setError(String(err).replace(/^ApiRequestError:\s*/, '').replace(/^Error:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <p className="text-xs leading-snug" style={muted}>
        Asks your AI about your own permafile, unfinished expeditions and the last 14 days of your log. It answers
        only from those, and anything it wants changed comes back as a button you tap.
      </p>

      <div className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ask(question)}
          placeholder="Ask about your week…"
          maxLength={1000}
          className={fieldClass}
          style={fieldStyle}
        />
        <button
          type="button"
          onClick={() => ask(question)}
          disabled={busy || !question.trim()}
          aria-label="Ask"
          className="grid w-12 shrink-0 place-items-center rounded-lg disabled:opacity-40"
          style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          <Send size={18} aria-hidden />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => ask(WEEKLY_REVIEW_QUESTION)}
          disabled={busy}
          className="rounded-full border px-3 py-1 text-xs font-bold disabled:opacity-40"
          style={{ borderColor: 'var(--color-primary)', color: 'var(--color-text)' }}
        >
          Weekly review
        </button>
        {SUGGESTED.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(q)}
            disabled={busy}
            className="rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-40"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-muted)' }}
          >
            {q}
          </button>
        ))}
      </div>

      {busy && (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-5 animate-pulse rounded" style={{ background: 'var(--color-surface)' }} />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-(--radius-card) border p-3 text-sm" style={card}>
          <p>{error}</p>
          {error.includes('AI_NOT_CONFIGURED') && (
            <p className="mt-1 text-xs" style={muted}>
              <Link to="/advanced/ai" className="underline underline-offset-2">Connect an AI</Link> with your own key, or
              use the Bundle tab: copy it and paste it into a chat yourself.
            </p>
          )}
        </div>
      )}

      {reply && (
        <div className="flex flex-col gap-3 rounded-(--radius-card) border p-3" style={card}>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{reply.answer}</p>
          {reply.actions.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
              <p className="text-xs font-bold uppercase tracking-wide" style={muted}>
                Suggested — nothing happens until you tap
              </p>
              {reply.actions.map((a, i) => (
                <ActionButton key={i} action={a} onDone={pushToast} />
              ))}
            </div>
          )}
          <p className="font-mono text-[11px]" style={muted}>
            {reply.days} days of context · ~{Math.ceil(reply.contextChars / 4).toLocaleString()} tokens
          </p>
        </div>
      )}
    </section>
  );
}

/** One suggested action. Applies through the same endpoints the UI uses. */
function ActionButton({ action, onDone }: { action: GuildAction; onDone: ReturnType<typeof useToastStore.getState>['push'] }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const { items, loaded, load, dropItem, scheduleItem, addParkingLot, addDecision } = useTrackerStore();

  useEffect(() => {
    if (!loaded && (action.kind === 'drop' || action.kind === 'schedule')) load();
  }, [loaded, load, action.kind]);

  const apply = async () => {
    setState('busy');
    try {
      const byCode = () => {
        const item = items.find((i) => i.code.toUpperCase() === (action.code ?? '').toUpperCase());
        if (!item) throw new Error(`No item ${action.code} — it may have been deleted.`);
        return item.id;
      };
      if (action.kind === 'park') await addParkingLot(action.text ?? '');
      else if (action.kind === 'decision') await addDecision(action.text ?? '');
      else if (action.kind === 'journal') await api.chronicle.journal(action.text ?? '');
      else if (action.kind === 'drop') await dropItem(byCode());
      else await scheduleItem(byCode());
      setState('done');
      sfxClick();
      onDone({ title: 'Done', sub: action.label, icon: Check, variant: 'xp' });
    } catch (err) {
      setState('idle');
      onDone({ title: 'Could not do that', sub: String(err), icon: TriangleAlert, variant: 'error' });
    }
  };

  return (
    <button
      type="button"
      onClick={apply}
      disabled={state !== 'idle'}
      className="flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-semibold disabled:opacity-60"
      style={{ borderColor: 'var(--color-border)', background: 'rgba(255,255,255,0.04)' }}
    >
      {state === 'done' ? <Check size={15} aria-hidden style={{ color: 'var(--color-green)' }} /> : <Sparkles size={15} aria-hidden />}
      <span className="min-w-0 flex-1">{action.label}</span>
      {action.text && (
        <span className="hidden shrink-0 truncate text-xs sm:block" style={muted}>
          {action.text.slice(0, 40)}
        </span>
      )}
    </button>
  );
}

// ─── AI bundle ────────────────────────────────────────────────────────────────

function BundleTab() {
  const pushToast = useToastStore((s) => s.push);
  const [days, setDays] = useState<number>(7);
  const [bundle, setBundle] = useState<{ markdown: string; chars: number; entries: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A new range starts blank (set while rendering, as the range changes).
  const [prevDays, setPrevDays] = useState(days);
  if (prevDays !== days) {
    setPrevDays(days);
    setBundle(null);
    setError(null);
  }

  useEffect(() => {
    let live = true;
    api.chronicle
      .bundle(days)
      .then((b) => live && setBundle(b))
      .catch((err) => live && setError(String(err)));
    return () => {
      live = false;
    };
  }, [days]);

  const copy = async () => {
    if (!bundle) return;
    try {
      await navigator.clipboard.writeText(bundle.markdown);
      sfxClick();
      pushToast({ title: 'Bundle copied', sub: 'Paste it into Claude and ask away', icon: Sparkles, variant: 'xp' });
    } catch {
      pushToast({ title: 'Clipboard blocked', sub: 'Select the text below and copy it manually', icon: TriangleAlert, variant: 'error' });
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <p className="text-xs leading-snug" style={muted}>
        Your permafile, your tracker, and the log for the chosen range, in one document. Copy it into Claude and ask
        things like "why did I fall behind this week?" or "draft my weekly review".
      </p>

      <RangePicker value={days} onChange={setDays} />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={copy}
          disabled={!bundle}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-40"
          style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          <Clipboard size={16} aria-hidden /> Copy bundle
        </button>
        {/* The app's WebView cannot save a file; Copy is the way out there. */}
        {!isNativeApp && (
          <button
            type="button"
            onClick={() => bundle && downloadText(bundle.markdown, `focus-guild-bundle-${dayKey(new Date().toISOString())}.md`)}
            disabled={!bundle}
            aria-label="Download bundle"
            className="grid w-12 place-items-center rounded-xl border disabled:opacity-40"
            style={card}
          >
            <Download size={18} aria-hidden />
          </button>
        )}
      </div>

      {bundle && (
        <p className="font-mono text-xs tabular-nums" style={muted}>
          {bundle.chars.toLocaleString()} chars · ~{Math.ceil(bundle.chars / 4).toLocaleString()} tokens · {bundle.entries} log entries
        </p>
      )}
      {error && (
        <p className="rounded-(--radius-card) border p-3 text-sm" style={card}>
          Couldn't build the bundle. {error}
        </p>
      )}
      {!bundle && !error && <div className="h-72 animate-pulse rounded-(--radius-card)" style={{ background: 'var(--color-surface)' }} />}
      {bundle && (
        <pre
          className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-words rounded-(--radius-card) border p-3 font-mono text-[12px] leading-relaxed"
          style={card}
        >
          {bundle.markdown}
        </pre>
      )}
    </section>
  );
}

function RangePicker({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Range">
      {RANGES.map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => onChange(d)}
          aria-pressed={value === d}
          className="rounded-full border px-3 py-1 text-xs font-semibold"
          style={{
            borderColor: value === d ? 'var(--color-primary)' : 'var(--color-border)',
            color: value === d ? 'var(--color-text)' : 'var(--color-muted)',
            background: value === d ? 'color-mix(in srgb, var(--color-primary) 16%, transparent)' : 'transparent',
          }}
        >
          {d} days
        </button>
      ))}
    </div>
  );
}
