'use client';

import { useEffect, useState } from 'react';
import { Download, X, Share } from 'lucide-react';
import styles from './install-prompt.module.css';

const SNOOZE_KEY = 'beam:pwa-snooze';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 3500;

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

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
  const [mode, setMode] = useState<'native' | 'ios' | null>(null);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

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
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (mode === 'native' && deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') setShow(false);
      } catch {}
      setDeferredPrompt(null);
      setShow(false);
    }
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {}
    setShow(false);
  };

  if (!show) return null;

  return (
    <div className={styles.wrap} role="dialog" aria-label="Install Beam">
      <button type="button" className={styles.closeBtn} onClick={handleDismiss} aria-label="Dismiss">
        <X size={13} />
      </button>

      <div className={styles.header}>
        <div className={styles.logo}>⚡</div>
        <div className={styles.headerText}>
          <h3 className={styles.title}>Install Beam</h3>
          <p className={styles.subtitle}>Get the full app experience</p>
        </div>
      </div>

      <ul className={styles.benefits}>
        <li><span className={styles.bullet}>⚡</span> Instant launch from your home screen</li>
        <li><span className={styles.bullet}>🪟</span> Runs in its own window — no browser tabs</li>
        <li><span className={styles.bullet}>📱</span> Works on phone, tablet, and desktop</li>
      </ul>

      {mode === 'native' && (
        <div className={styles.actions}>
          <button type="button" className={styles.installBtn} onClick={handleInstall}>
            <Download size={14} /> Install
          </button>
          <button type="button" className={styles.laterBtn} onClick={handleDismiss}>
            Not now
          </button>
        </div>
      )}

      {mode === 'ios' && (
        <>
          <div className={styles.iosHint}>
            <Share size={14} />
            <span>Tap <strong>Share</strong> then <strong>Add to Home Screen</strong></span>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.laterBtn} onClick={handleDismiss}>
              Got it
            </button>
          </div>
        </>
      )}
    </div>
  );
}