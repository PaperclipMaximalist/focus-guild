import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { SignedIn, SignedOut, SignIn, useAuth, useClerk, useUser } from '@clerk/clerk-react';
import { PenLine, Play, Route as RouteIcon, Trophy } from 'lucide-react';
import { useUserStore } from './store/useUserStore';
import { onSessionEnded, setAuthTokenGetter, setCurrentClerkId } from './lib/api';
import { startPageLifecycle } from './lib/webResume';
import { ErrorBoundary } from './components/ErrorBoundary';
import { clearDeletedNotice, readDeletedNotice } from './lib/accountDeletion';
import { isNativeApp } from './native/platform';
import { useNativeAuth } from './native/auth';
import { NativeSignIn } from './native/NativeSignIn';
import {
  linkRequestFromLocation,
  loadLinkRequest,
  saveLinkRequest,
  appLinkUrl,
  wantsAppLinkPage,
  APP_LINK_PATH,
  type LinkRequest,
} from './native/linkRequest';
import { Intro } from './intro/Intro';
import { introSeen, markIntroSeen, wantsIntro } from './intro/seen';
import AppLink from './pages/AppLink';
import Today from './pages/Today';
import CheckIn from './pages/CheckIn';
import Quests from './pages/Quests';
import Stats from './pages/Stats';
import GuildFeed from './pages/GuildFeed';
import Rescue from './pages/Rescue';
import Settings from './pages/Settings';
import Trophies from './pages/Trophies';
import More from './pages/More';
// The tracker is its own world with its own screens; load it on first visit
// rather than making every Today-page load pay for it.
const Tracker = lazy(() => import('./pages/Tracker'));
const TrackerPresets = lazy(() => import('./pages/TrackerPresets'));
const TrackerMarkdown = lazy(() => import('./pages/TrackerMarkdown'));
const Chronicle = lazy(() => import('./pages/Chronicle'));
const Records = lazy(() => import('./pages/Records'));
const Connections = lazy(() => import('./pages/Connections'));
const Share = lazy(() => import('./pages/Share'));
const QuestImport = lazy(() => import('./pages/QuestImport'));
const Advanced = lazy(() => import('./pages/Advanced'));
const Quickstart = lazy(() => import('./pages/Quickstart'));
const AiConnections = lazy(() => import('./pages/AiConnections'));
// Any address the app does not know (R3.15).
const NotFound = lazy(() => import('./pages/NotFound'));
import { ToastContainer } from './components/Toasts';
import { AiConsentHost } from './components/AiConsentHost';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { LevelUpSplash } from './components/LevelUpSplash';
import { FocusTimerHost } from './components/FocusTimerHost';
import { useLevelUpStore } from './store/useLevelUpStore';
import { KeyboardShortcuts } from './components/KeyboardShortcuts';
import { CommandPalette } from './components/CommandPalette';
import { QuestOpenHost } from './components/QuestOpenHost';
import { FAB } from './components/FAB';
import { pageNameFor, showsAddButton } from './components/navModel';
import { PAGES } from './lib/names';
import { RankThemeController } from './components/RankThemeController';
import { MascotDock } from './components/mascot/MascotDock';
import { TourHost } from './tour/TourHost';
import { Backdrop } from './lines/Dressing';

const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

export default function App() {
  // The iOS app never loads Clerk (it cannot work in the WebView): it signs
  // in through the website and a device token (native/auth.ts).
  if (isNativeApp) return <NativeGate />;
  // The website's half of that: /app-link, outside the normal shell.
  if (wantsAppLinkPage()) return <AppLinkGate />;
  // When Clerk is configured, gate the entire app on sign-in state.
  if (CLERK_ENABLED) {
    return (
      <>
        <SignedIn>
          <AuthBridge>
            <AuthenticatedApp />
          </AuthBridge>
        </SignedIn>
        <SignedOut>
          <SignInLanding />
        </SignedOut>
      </>
    );
  }
  // Dev fallback: no Clerk key configured, run with the dev member id.
  return <AuthenticatedApp />;
}

/**
 * Connects Clerk's auth state to api.ts so subsequent fetches send
 * Authorization: Bearer <jwt> and the URL/body clerkIds match the signed-in user.
 */
function AuthBridge({ children }: { children: React.ReactNode }) {
  const { getToken, isLoaded: authLoaded } = useAuth();
  const { user: clerkUser, isLoaded: userLoaded } = useUser();
  // The server refused even a fresh token (lib/api.ts): the sign-in is over.
  // Starts false: a new sign-in mounts this afresh, and its token getter clears the old end.
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    // `fresh`: after a 401, ask Clerk for a new token instead of its cached one.
    setAuthTokenGetter((opts) => getToken(opts?.fresh ? { skipCache: true } : undefined));
    return () => setAuthTokenGetter(null);
  }, [getToken]);

  useEffect(() => onSessionEnded(() => setEnded(true)), []);

  useEffect(() => {
    if (clerkUser?.id) setCurrentClerkId(clerkUser.id);
  }, [clerkUser?.id]);

  if (!authLoaded || !userLoaded) return <OpeningGuild />;
  if (ended) return <SessionEnded />;
  return <>{children}</>;
}

/** The sign-in ended (expired, or signed out elsewhere): say so, and offer the way back in. */
function SessionEnded() {
  const { signOut } = useClerk();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = 'Sign in again · Focus Guild';
  }, []);
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="panel w-full max-w-sm p-6 text-center">
        <div role="alert">
          <h1 className="text-xl font-bold">Your sign-in ended</h1>
          <p className="mt-2 text-sm text-(--color-muted)">Your quests are safe. Sign in again to carry on.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            // Signing out clears the dead session; the sign-in page follows.
            void signOut().catch(() => window.location.reload());
          }}
          className="btn-primary mt-5 w-full"
        >
          Sign in again
        </button>
      </div>
    </main>
  );
}

function OpeningGuild() {
  return (
    <div className="flex min-h-screen items-center justify-center" role="status">
      <div className="text-(--color-muted)">Opening the guild…</div>
    </div>
  );
}

/** In the iOS app: the Keychain is being read, the sign-in screen, or the app. */
function NativeGate() {
  const status = useNativeAuth((s) => s.status);
  if (status === 'loading') return <OpeningGuild />;
  if (status === 'signedIn') return <AuthenticatedApp />;
  return <NativeSignIn pitch={<Pitch />} />;
}

/**
 * /app-link on the website. Signed out (with Clerk on), the usual sign-in,
 * sent back here afterwards with the request intact, whether the member
 * signed in or signed up. The request is also kept for the tab
 * (native/linkRequest.ts), so landing on `/` instead still comes back here.
 */
function AppLinkGate() {
  // Read once: the address may be rewritten below.
  const [request] = useState<LinkRequest | null>(() =>
    window.location.pathname === APP_LINK_PATH ? linkRequestFromLocation() : loadLinkRequest(),
  );
  useEffect(() => {
    if (!request) return;
    saveLinkRequest(request);
    // Landed on `/` by Clerk: show the real address, so a reload stays here.
    if (window.location.pathname !== APP_LINK_PATH) window.history.replaceState(null, '', appLinkUrl(request));
  }, [request]);

  if (!request || !CLERK_ENABLED) return <AppLink request={request} who={null} />;
  const back = appLinkUrl(request);
  return (
    <>
      <SignedIn>
        <AuthBridge>
          <AppLinkSignedIn request={request} />
        </AuthBridge>
      </SignedIn>
      <SignedOut>
        <SignInLanding redirectUrl={back} />
      </SignedOut>
    </>
  );
}

function AppLinkSignedIn({ request }: { request: LinkRequest }) {
  const { user } = useUser();
  return <AppLink request={request} who={user?.primaryEmailAddress?.emailAddress ?? null} />;
}

/** What a stranger needs before signing in: what this is, in three lines. */
const PITCH = [
  { Icon: PenLine, text: 'Jot a quest down in one line. No forms, no folders.' },
  { Icon: RouteIcon, text: 'The guild puts your day in order by deadline, effort and how much energy you have.' },
  { Icon: Trophy, text: 'Every finished quest earns XP, streaks and trophies.' },
];

/** The name, the line under it and the three-line pitch: the website's sign-in page and the app's say the same. */
function Pitch() {
  return (
    <div className="mx-auto max-w-md lg:mx-0">
      <h1 className="font-display text-4xl font-bold" style={{ color: 'var(--color-primary)' }}>
        Focus Guild
      </h1>
      <p className="mt-2 text-lg">A to-do list that plays like a quest board, for brains that wander.</p>
      <ul className="mt-5 space-y-3">
        {PITCH.map(({ Icon, text }) => (
          <li key={text} className="flex gap-3 text-sm text-(--color-muted)">
            <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-(--color-primary)" />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `redirectUrl`: where Clerk sends the member after signing in or signing up (the /app-link page); its default otherwise. */
function SignInLanding({ redirectUrl }: { redirectUrl?: string }) {
  // Said once, when Delete account is what brought the member back here.
  const [notice] = useState(readDeletedNotice);
  // The film, once, for a stranger at the front door; never on the app's own sign-in.
  const [intro, setIntro] = useState(
    () => !redirectUrl && !notice && wantsIntro(window.location, introSeen(), document.documentElement.classList.contains('standalone')),
  );
  const closeIntro = () => {
    markIntroSeen();
    setIntro(false);
  };
  useEffect(() => {
    document.title = 'Sign in · Focus Guild';
    clearDeletedNotice();
  }, []);
  return (
    <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-12">
      <div>
        {notice && (
          <p role="status" className="mx-auto mb-5 max-w-md text-sm lg:mx-0">
            {notice}
          </p>
        )}
        <Pitch />
        {!redirectUrl && (
          <p className="mx-auto mt-5 max-w-md lg:mx-0">
            <button type="button" onClick={() => setIntro(true)} className="btn-quiet">
              <Play size={16} aria-hidden /> Watch the intro
            </button>
          </p>
        )}
      </div>
      {intro && <Intro onClose={closeIntro} />}
      <SignIn
        routing="hash"
        {...(redirectUrl ? { forceRedirectUrl: redirectUrl, signUpForceRedirectUrl: redirectUrl } : {})}
        appearance={{
          elements: {
            rootBox: 'mx-auto',
            card: 'shadow-2xl',
          },
        }}
      />
    </main>
  );
}

function AuthenticatedApp() {
  const init = useUserStore((s) => s.init);
  const error = useUserStore((s) => s.error);
  // A boolean, so an XP write does not redraw the whole app (R5.1).
  const signedIn = useUserStore((s) => s.user !== null);
  // The first load's automatic tries so far (CannotReach); kept here because
  // each try takes that screen away until it fails again.
  const [bootTries, setBootTries] = useState(0);

  useEffect(() => {
    init();
  }, [init]);

  // Back on the tab, back online, a new day: lists refetch by themselves. And
  // deletes waiting on Undo are sent if the page is hidden or closed.
  useEffect(() => {
    if (!signedIn) return;
    return startPageLifecycle({ refresh: !isNativeApp });
  }, [signedIn]);

  if (error) {
    return (
      <CannotReach
        autoTries={bootTries}
        onAutoRetry={() => {
          setBootTries((n) => n + 1);
          void init();
        }}
        onRetry={() => {
          setBootTries(0);
          void init();
        }}
      />
    );
  }

  if (!signedIn) return <FirstLoad />;

  return (
    // reducedMotion="user": with the system's reduce-motion setting on, framer-motion skips movement and keeps fades.
    <MotionConfig reducedMotion="user">
    <BrowserRouter>
      <RankThemeController />
      <Shell>
        <main id="main" tabIndex={-1} className="outline-none">
        <RouteBoundary>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/feed" element={<GuildFeed />} />
          <Route path="/rescue" element={<Rescue />} />
          <Route path="/checkin" element={<CheckIn />} />
          <Route path="/quests" element={<Quests />} />
          <Route path="/stats" element={<Stats />} />
          <Route path={PAGES.more.path} element={<More />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/trophies" element={<Trophies />} />
          <Route path="/tracker" element={<TrackerRoute><Tracker /></TrackerRoute>} />
          <Route path="/tracker/presets" element={<TrackerRoute><TrackerPresets /></TrackerRoute>} />
          <Route path="/tracker/markdown" element={<TrackerRoute><TrackerMarkdown /></TrackerRoute>} />
          <Route path="/chronicle" element={<TrackerRoute><Chronicle /></TrackerRoute>} />
          {/* The Logbook's old tabs: activity log, permafile, Ask, AI bundle. */}
          <Route path="/advanced/records" element={<TrackerRoute><Records /></TrackerRoute>} />
          <Route path="/connections" element={<TrackerRoute><Connections /></TrackerRoute>} />
          {/* The installed web app's share target (share_target in the manifest); the iOS app has no use for it. */}
          {!isNativeApp && <Route path="/share" element={<TrackerRoute><Share /></TrackerRoute>} />}
          <Route path="/quests/import" element={<TrackerRoute><QuestImport /></TrackerRoute>} />
          <Route path="/advanced" element={<TrackerRoute><Advanced /></TrackerRoute>} />
          <Route path="/advanced/quickstart" element={<TrackerRoute><Quickstart /></TrackerRoute>} />
          <Route path="/advanced/ai" element={<TrackerRoute><AiConnections /></TrackerRoute>} />
          <Route path="*" element={<TrackerRoute><NotFound /></TrackerRoute>} />
        </Routes>
        </RouteBoundary>
        </main>
        {/* Asks before the member's text goes to an AI provider (lib/aiConsent.ts). After main, so it sits above a quest's sheet. */}
        <AiConsentHost />
        {/* A quest's sheet opened from the command palette, on whatever page is showing. */}
        <QuestOpenHost />
        {/* The phone's one floating add button, on every main page (navModel.showsAddButton). After main, so a page's own takes precedence (fabOwner.ts). */}
        <MainPageFAB />
        <ToastContainer />
        {/* A phone has no keyboard to take shortcuts from: no ? button, no help sheet. */}
        {!isNativeApp && <KeyboardShortcuts />}
        <CommandPalette />
        <Backdrop />
        <MascotDock />
        <BottomNav />
        {/* A new member's first visit: the tour, over everything but notices (tour/). */}
        <TourHost />
      </Shell>
    </BrowserRouter>
    </MotionConfig>
  );
}

/** After this long on the first load, say the server may be waking up. */
const SLOW_FIRST_LOAD_MS = 4000;

/** The shape of the page that is about to appear, so nothing jumps when it does; and a word if it is slow. */
function FirstLoad() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_FIRST_LOAD_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    // No top bar yet, so in the app it keeps clear of the status bar itself.
    <div className="page edge:pt-[calc(1.25rem+var(--safe-top))]" aria-busy="true" aria-label="Loading">
      <p role="status" className="min-h-5 text-sm text-(--color-muted)">
        {slow ? 'Waking the server. This can take a few seconds.' : ''}
      </p>
      <div className="skeleton mt-2 h-4 w-32" />
      <div className="skeleton mt-2 h-9 w-48" />
      <div className="skeleton mt-6 h-24" />
      <div className="skeleton mt-3 h-12" />
      <div className="skeleton mt-8 h-64" />
    </div>
  );
}

/** The first load's own tries after a failure: seconds before each. Then it waits for Try again. */
const BOOT_RETRY_S = [2, 4, 8];

/**
 * The whole-app stop when the first load fails: says so, is announced, tries
 * again by itself a few times (a cold server wakes in seconds), and offers
 * Try again. A sign-in that ended has its own screen (SessionEnded).
 */
function CannotReach({ autoTries, onAutoRetry, onRetry }: { autoTries: number; onAutoRetry: () => void; onRetry: () => void }) {
  const wait = BOOT_RETRY_S[autoTries];
  const [left, setLeft] = useState<number | null>(wait ?? null);
  const autoRetry = useRef(onAutoRetry);
  useEffect(() => {
    autoRetry.current = onAutoRetry;
  });
  useEffect(() => {
    document.title = 'Can’t reach the Guild · Focus Guild';
  }, []);
  // Count down to the next automatic try while there are tries left.
  useEffect(() => {
    if (wait == null) return;
    const tick = setInterval(() => setLeft((s) => (s == null ? s : Math.max(0, s - 1))), 1000);
    const fire = setTimeout(() => autoRetry.current(), wait * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(fire);
    };
  }, [wait]);
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="panel w-full max-w-sm p-6 text-center">
        <div role="alert">
          <h1 className="text-xl font-bold">Can’t reach the Guild</h1>
          <p className="mt-2 text-sm text-(--color-muted)">
            Your quests are safe. This is usually a dropped connection, or the server waking up.
          </p>
        </div>
        <p role="status" className="mt-3 min-h-5 text-sm text-(--color-muted)">
          {left != null ? `Trying again in ${left} s.` : ''}
        </p>
        <button type="button" onClick={onRetry} className="btn-primary mt-4 w-full">
          Try again
        </button>
      </div>
    </main>
  );
}

/** A page that throws leaves the shell standing and offers Reload; moving to another page clears it. */
function RouteBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

/** The app-wide "+" on a phone, only on the main pages; a page that mounts its own (Today) keeps it. */
function MainPageFAB() {
  const { pathname } = useLocation();
  return showsAddButton(pathname) ? <FAB /> : null;
}

/** Leaves room for whichever navigation is showing: top bar and bottom bar on a phone, sidebar on a wide screen. */
function Shell({ children }: { children: React.ReactNode }) {
  const levelUp = useLevelUpStore((s) => s.level);
  const dismissLevelUp = useLevelUpStore((s) => s.dismiss);
  // /checkin is a focused full-screen flow: no navigation, so no room left for it.
  const { pathname } = useLocation();
  const nav = pathname !== PAGES.energy.path;
  // The tab says where you are, so a second tab or the history list is usable.
  useEffect(() => {
    // Every name comes from lib/names.ts (PAGES), the same as the tab and the page's title.
    const name = pageNameFor(pathname);
    document.title = name ? `${name} · Focus Guild` : 'Focus Guild';
  }, [pathname]);
  // After a move to another page, start the keyboard and the screen reader at
  // the top of the new page rather than on a link that is no longer there.
  // Not on the first load, and not when something (a dialog) already took focus.
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body && active.closest('[role="dialog"]')) return;
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    // On a phone the room at the foot is the tab bar (4rem) and 3.5rem more, so
    // with a page's own padding the last row of a list clears the floating "+"
    // and two notices stacked above the bar. In the app the tab bar is taller
    // by the home indicator, and /checkin (no bars at all) keeps clear of the
    // status bar and the home indicator itself.
    <div
      className={
        nav
          ? 'min-h-screen pb-[7.5rem] lg:pb-0 lg:pl-60 edge:max-lg:pb-[calc(7.5rem+var(--safe-bottom))]'
          : 'min-h-screen edge:pt-(--safe-top) edge:pb-(--safe-bottom)'
      }
    >
      <a
        href="#main"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      {nav && <Header />}
      <LevelUpSplash newLevel={levelUp} onDismiss={dismissLevelUp} />
      <FocusTimerHost />
      {children}
    </div>
  );
}

function TrackerRoute({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-2xl flex-col gap-3 p-4" aria-busy="true">
          <div className="h-8 w-32 animate-pulse rounded-lg bg-(--color-surface)" />
          <div className="h-32 animate-pulse rounded-(--radius-card) bg-(--color-surface)" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
