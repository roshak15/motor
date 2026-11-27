import type * as THREE from 'three';

export interface XrSessionHooks {
  onStatus(text: string | null): void;
  onSessionStart(): void;
  onSessionEnd(): void;
}

/**
 * Manages WebXR immersive-vr session lifecycle for Meta Quest 3 with silent,
 * console-error-free fallback on standard desktop browsers.
 */
export class XrSessionManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly button: HTMLButtonElement;
  private readonly hooks: XrSessionHooks;

  private supported = false;
  private isStarting = false;
  private activeSession: XRSession | null = null;
  private unsupportedMessage =
    'Prohlížeč nepodporuje WebXR – desktopová simulace funguje plně bez VR.';

  constructor(
    renderer: THREE.WebGLRenderer,
    button: HTMLButtonElement,
    hooks: XrSessionHooks,
  ) {
    this.renderer = renderer;
    this.button = button;
    this.hooks = hooks;
    this.button.addEventListener('click', this.handleButtonClick);
  }

  async init(): Promise<void> {
    if (typeof window === 'undefined' || !window.isSecureContext) {
      this.supported = false;
      this.unsupportedMessage =
        'WebXR vyžaduje zabezpečené HTTPS připojení (spusťte npm run dev a otevřete https://…).';
      this.button.textContent = 'VR nedostupné (HTTPS)';
      return;
    }

    if (typeof navigator === 'undefined' || !('xr' in navigator) || !navigator.xr) {
      this.supported = false;
      this.unsupportedMessage =
        'Prohlížeč nepodporuje WebXR – desktopová simulace funguje plně bez VR brýlí.';
      this.button.textContent = 'VR nedostupné (Desktop)';
      return;
    }

    try {
      this.supported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      this.supported = false;
    }

    if (this.supported) {
      this.button.textContent = 'Vstoupit do VR (Quest 3)';
      this.hooks.onStatus(null);
    } else {
      this.unsupportedMessage =
        'Zařízení nemá aktivní WebXR runtime – desktopová simulace funguje plně bez VR brýlí.';
      this.button.textContent = 'VR nedostupné (Desktop)';
    }
  }

  isPresenting(): boolean {
    return this.activeSession !== null;
  }

  dispose(): void {
    this.button.removeEventListener('click', this.handleButtonClick);
    if (this.activeSession) {
      this.activeSession.removeEventListener('end', this.handleSessionEnded);
      void this.activeSession.end().catch(() => undefined);
      this.activeSession = null;
    }
  }

  private readonly handleButtonClick = (): void => {
    if (this.activeSession) {
      void this.activeSession.end().catch(() => undefined);
      return;
    }
    if (this.isStarting) {
      return;
    }
    if (!this.supported || !navigator.xr) {
      this.hooks.onStatus(this.unsupportedMessage);
      return;
    }
    void this.startSession();
  };

  private async startSession(): Promise<void> {
    if (!navigator.xr || this.isStarting) {
      return;
    }
    this.isStarting = true;
    let session: XRSession | null = null;
    try {
      session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'hand-tracking'],
      });
      this.activeSession = session;
      session.addEventListener('end', this.handleSessionEnded);

      this.renderer.shadowMap.enabled = false;
      this.renderer.xr.setReferenceSpaceType('local-floor');
      this.renderer.xr.setFoveation(1.0);
      await this.renderer.xr.setSession(session);
      this.renderer.xr.setFoveation(1.0);

      this.button.textContent = 'Ukončit VR';
      this.hooks.onStatus(null);
      this.hooks.onSessionStart();
    } catch {
      if (session) {
        session.removeEventListener('end', this.handleSessionEnded);
        void session.end().catch(() => undefined);
      }
      this.activeSession = null;
      this.hooks.onStatus(
        'Nepodařilo se spustit relaci WebXR (ověřte oprávnění prohlížeče nebo připojení headsetu).',
      );
    } finally {
      this.isStarting = false;
    }
  }

  private readonly handleSessionEnded = (): void => {
    if (this.activeSession) {
      this.activeSession.removeEventListener('end', this.handleSessionEnded);
      this.activeSession = null;
    }
    this.button.textContent = 'Vstoupit do VR (Quest 3)';
    this.hooks.onSessionEnd();
  };
}
