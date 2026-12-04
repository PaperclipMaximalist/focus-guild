// First, before any other module runs: the demo build's clock and sample data (a no-op elsewhere).
import './demo/boot'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClerkProvider } from '@clerk/clerk-react'
import './index.css'
import App from './App.tsx'
import { initLine } from './lines/current'
import { isNativeApp } from './native/platform'
import { forgetSessionOnFirstLaunch, startNativeAuth } from './native/auth'
import { startShell } from './native/shell'
import { applyDevInsets } from './native/insets'
import { startDemoAuth, startDemoDriver } from './demo'
import { setCurrentClerkId } from './lib/api'
import { reloadOnStaleChunks } from './lib/chunkReload'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined

// Conditional ClerkProvider: when the publishable key is set we wrap in the
// real provider (production / real-auth dev). When it's missing we render App
// directly so the dev-fallback X-Dev-Clerk-Id flow keeps working — handy
// during local development before keys are wired.
// The iOS app never mounts Clerk, key or no key: it cannot work in the
// WebView, and the app signs in with a device token instead (native/auth.ts).
const Root = PUBLISHABLE_KEY && !isNativeApp ? (
  <ClerkProvider
    publishableKey={PUBLISHABLE_KEY}
    afterSignOutUrl="/"
    appearance={{ variables: { colorPrimary: '#F2B33D' } }}
    // Clerk's default greets everyone with "Welcome back!", which tells a first-time visitor they are in the wrong place.
    localization={{
      signIn: {
        start: {
          subtitle: 'First time here? Choose Sign up at the bottom.',
          subtitleCombined: 'First time here? Enter your email to join.',
        },
      },
    }}
  >
    <App />
  </ClerkProvider>
) : (
  <App />
)

// After a deploy, an open tab whose page code has been replaced reloads onto
// the new version instead of going blank (lib/chunkReload.ts). The app ships
// its code inside itself, so it never meets a replaced file.
if (!isNativeApp) reloadOnStaleChunks()

// Development only: ?inset=47,34 draws the page as a notched iPhone would.
if (import.meta.env.DEV) applyDevInsets()

// Development only, and only without Clerk: ?member=<id> runs the app as another
// dev member, a brand-new one if the server has not met that id. Kept for the
// tab, so the pages that follow are the same member. For trying the first-run
// experience against a throwaway server (ci/throwaway).
if (import.meta.env.DEV && !PUBLISHABLE_KEY) {
  try {
    const asked = new URLSearchParams(window.location.search).get('member')
    if (asked) sessionStorage.setItem('fg:dev-member', asked)
    const member = sessionStorage.getItem('fg:dev-member')
    if (member && /^[\w-]{1,64}$/.test(member)) setCurrentClerkId(member)
  } catch {
    // No session storage: the usual dev member.
  }
}

if (isNativeApp) {
  // The app's shell first (html.native, status bar, launch screen, keyboard,
  // links), so the first paint is already the app's.
  startShell()
  // Then sign-in, in this order: a fresh install forgets any session the
  // Keychain kept from a deleted one, and only then is the Keychain read.
  // App shows "Opening the guild…" until it has answered.
  // The demo build is signed in as the sample member instead, Keychain untouched.
  if (import.meta.env.VITE_DEMO === '1') startDemoAuth()
  else void forgetSessionOnFirstLaunch().then(startNativeAuth)
}

// The chosen line's colours are in place before anything is painted.
initLine().finally(() => {
  createRoot(document.getElementById('root')!).render(<StrictMode>{Root}</StrictMode>)
  // The demo build listens for the next screen to show (/demo-route.json).
  if (import.meta.env.VITE_DEMO === '1') void startDemoDriver()
})

// Service worker: offline shell + cached build assets (public/sw.js).
// Production only — in dev it would serve stale modules and confuse HMR.
// Never in the app: a service worker cannot run on capacitor://.
if (import.meta.env.PROD && !isNativeApp && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // No offline support then; the app works exactly as before.
    })
  })
}

