/**
 * Clerk's provider, dressed in the current look: its widgets take the line's
 * accent and follow a change of look (the line's CSS variables, read after it
 * is applied). It was a fixed '#F2B33D' in main.tsx.
 */

import { useSyncExternalStore, type ReactNode } from 'react';
import { ClerkProvider } from '@clerk/clerk-react';
import { subscribeLine } from './lines/current';
import { clerkColoursKey } from './clerkLook';

export function ClerkWithLook({ publishableKey, children }: { publishableKey: string; children: ReactNode }) {
  const key = useSyncExternalStore(subscribeLine, clerkColoursKey, clerkColoursKey);
  const [colorPrimary, colorTextOnPrimaryBackground] = key.split('|');
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      afterSignOutUrl="/"
      appearance={{ variables: { colorPrimary, colorTextOnPrimaryBackground } }}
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
      {children}
    </ClerkProvider>
  );
}
