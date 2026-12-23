/** The film's sound track, and the clock the picture follows. */
export class Track {
  private readonly audio: HTMLAudioElement;
  private held = true;

  constructor(url: string) {
    this.audio = new Audio(url);
    this.audio.preload = 'auto';
  }

  /**
   * A phone only lets sound start inside the tap itself. So it is started
   * there, and held at the first moment until the picture is ready.
   */
  unlock() {
    void this.audio.play().then(() => {
      if (!this.held) return;
      this.audio.pause();
      this.audio.currentTime = 0;
    }).catch(() => {});
  }

  /** From the top. */
  async start() {
    this.held = false;
    this.audio.currentTime = 0;
    // A stalled download must not hold the picture back: the sound catches up when it comes.
    await Promise.race([this.play(), new Promise((ok) => setTimeout(ok, 4000))]);
  }

  /** The film goes on in silence if the sound will not play. */
  async play() {
    await this.audio.play().catch(() => {});
  }

  pause() {
    this.audio.pause();
  }

  /** Seconds in, or null when it is not running and so cannot be followed. */
  get time(): number | null {
    const a = this.audio;
    return a.paused || a.ended || a.readyState < 3 ? null : a.currentTime;
  }

  /** Returns whether it is now silent. */
  toggleMute(): boolean {
    this.audio.muted = !this.audio.muted;
    return this.audio.muted;
  }
}
