'use client';

import { useEffect, useState, useRef } from 'react';
import { Download, X, Share, Check, AlertCircle } from 'lucide-react';
import styles from './install-prompt.module.css';

const SNOOZE_KEY = 'beam:pwa-snooze';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 3500;
const SHOW_EVENT = 'beam:show-install-prompt';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type Mode = 'native' | 'ios' | 'installed' | 'unsupported' | null;

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
}

function isIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
}

function isSnoozed() {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY);
    if (!raw) return false;
    const ts = parseInt(raw, 10);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < SNOOZE_MS;
  } catch {
    return false;
  }
}

export default function InstallPrompt() {
  const [show, setShow] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const deferredRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    deferredRef.current = deferredPrompt;
  }, [deferredPrompt]);

  useEffect(() => {
    if (isStandalone()) return;

    const timer = window.setTimeout(() => {
      if (isSnoozed()) return;
      if (isIOS()) {
        setMode('ios');
        setShow(true);
      }
    }, SHOW_DELAY_MS);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (isSnoozed()) return;
      setMode('native');
      setShow(true);
    };

    const onInstalled = () => {
      setShow(false);
      setMode(null);
      setDeferredPrompt(null);
    };

    const onManualShow = () => {
      if (isStandalone()) {
        setMode('installed');
        setShow(true);
        return;
      }
      if (deferredRef.current) {
        setMode('native');
        setShow(true);
        return;
      }
      if (isIOS()) {
        setMode('ios');
        setShow(true);
        return;
      }
      setMode('unsupported');
      setShow(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener(SHOW_EVENT, onManualShow);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener(SHOW_EVENT, onManualShow);
    };
  }, []);

  const handleInstall = async () => {
    if (mode === 'native' && deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setShow(false);
          setMode(null);
        }
      } catch {}
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    if (mode !== 'installed' && mode !== 'unsupported') {
      try {
        localStorage.setItem(SNOOZE_KEY, String(Date.now()));
      } catch {}
    }
    setShow(false);
    setMode(null);
  };

  if (!show || !mode) return null;

  return (
    <div className={styles.wrap} role="dialog" aria-label="Install Beam">
      <button
        type="button"
        className={styles.closeBtn}
        onClick={handleDismiss}
        aria-label="Dismiss"
      >
        <X size={13} />
      </button>

      <div className={styles.header}>
        <div className={styles.logo}>⚡</div>
        <div className={styles.headerText}>
          <h3 className={styles.title}>
            {mode === 'installed' ? 'Beam is installed' : 'Install Beam'}
          </h3>
          <p className={styles.subtitle}>
            {mode === 'installed'
              ? 'You are already using the app version'
              : mode === 'unsupported'
                ? 'Install is not available here'
                : 'Get the full app experience'}
          </p>
        </div>
      </div>

      {mode === 'native' && (
        <>
          <ul className={styles.benefits}>
            <li><span className={styles.bullet}>⚡</span> Instant launch from your home screen</li>
            <li><span className={styles.bullet}>🪟</span> Runs in its own window — no browser tabs</li>
            <li><span className={styles.bullet}>📱</span> Works on phone, tablet, and desktop</li>
          </ul>
          <div className={styles.actions}>
            <button type="button" className={styles.installBtn} onClick={handleInstall}>
              <Download size={14} /> Install
            </button>
            <button type="button" className={styles.laterBtn} onClick={handleDismiss}>
              Not now
            </button>
          </div>
        </>
      )}

      {mode === 'ios' && (
        <>
          <ul className={styles.benefits}>
            <li><span className={styles.bullet}>⚡</span> Instant launch from your home screen</li>
            <li><span className={styles.bullet}>🪟</span> Runs in its own window — no browser tabs</li>
            <li><span className={styles.bullet}>📱</span> Works on phone, tablet, and desktop</li>
          </ul>
          <div className={styles.iosHint}>
            <Share size={14} />
            <span>
              Tap <strong>Share</strong> then <strong>Add to Home Screen</strong>
            </span>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.laterBtn} onClick={handleDismiss}>
              Got it
            </button>
          </div>
        </>
      )}

      {mode === 'installed' && (
        <div
          className={styles.iosHint}
          style={{
            background: 'rgba(34, 197, 94, 0.1)',
            borderColor: 'rgba(34, 197, 94, 0.3)',
            color: '#86efac',
            marginBottom: 0,
          }}
        >
          <Check size={14} />
          <span>Beam is already installed on this device</span>
        </div>
      )}

      {mode === 'unsupported' && (
        <div
          className={styles.iosHint}
          style={{
            background: 'rgba(251, 191, 36, 0.1)',
            borderColor: 'rgba(251, 191, 36, 0.3)',
            color: '#fcd34d',
            marginBottom: 0,
          }}
        >
          <AlertCircle size={14} />
          <span>Open this site in Chrome or Edge on desktop, or Chrome on Android, to install.</span>
        </div>
      )}
    </div>
  );
}