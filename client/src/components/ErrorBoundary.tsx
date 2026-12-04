import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isChunkLoadError } from '../lib/chunkReload';

/**
 * A page that throws while drawing (most often: a page's code from a build
 * that has since been replaced, so it cannot be fetched) leaves the rest of
 * the app standing and says what to do, instead of a blank screen.
 *
 * `resetKey` (the path) clears the error on a move to another page.
 */

interface Props {
  children: ReactNode;
  resetKey?: string;
}

interface State {
  error: Error | null;
  key: string | undefined;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Page failed to draw', error, info.componentStack);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    const update = isChunkLoadError(error);
    return (
      <div className="page">
        <div className="panel mx-auto mt-8 w-full max-w-sm p-6 text-center">
          <div role="alert">
            <h1 className="text-xl font-bold">{update ? 'A new version is ready' : 'This page hit a problem'}</h1>
            <p className="mt-2 text-sm text-(--color-muted)">
              {update
                ? 'Reload to get it. Your quests are safe.'
                : 'Your quests are safe. Reload the page to try again.'}
            </p>
          </div>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary mt-5 w-full">
            Reload
          </button>
        </div>
      </div>
    );
  }
}
