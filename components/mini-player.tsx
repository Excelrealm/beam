'use client';

import { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import YouTubePlayer from '@/components/YouTubePlayer';
import styles from './mini-player.module.css';

interface MiniPlayerState {
  videoId: string;
  start?: number | null;
  end?: number | null;
  title?: string | null;
}

interface MiniPlayerContextValue {
  playMini: (state: MiniPlayerState) => void;
  closeMini: () => void;
}

const MiniPlayerContext = createContext<MiniPlayerContextValue | null>(null);

export function useMiniPlayer() {
  const ctx = useContext(MiniPlayerContext);
  if (!ctx) throw new Error('useMiniPlayer must be used inside MiniPlayerProvider');
  return ctx;
}

export function MiniPlayerProvider({ children }: { children: ReactNode }) {
  const [mini, setMini] = useState<MiniPlayerState | null>(null);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);

  const playMini = (state: MiniPlayerState) => setMini(state);
  const closeMini = () => {
    setMini(null);
    if (pipWindow) {
      try { pipWindow.close(); } catch {}
      setPipWindow(null);
    }
  };

  const openFloatWindow = async () => {
    if (typeof window === 'undefined') return;
    const dpip = (window as any).documentPictureInPicture;
    if (!dpip || typeof dpip.requestWindow !== 'function') {
      alert(
        'Picture-in-Picture window is not supported in this browser. On desktop Chrome/Edge it works; on mobile use the PiP button on the video itself.'
      );
      return;
    }
    if (pipWindow) return;

    try {
      const win: Window = await dpip.requestWindow({ width: 360, height: 260 });

      // Copy styles from main document head to pip window
      Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).forEach((node) => {
        win.document.head.appendChild(node.cloneNode(true));
      });

      // Base styles so it looks right even before links load
      const base = win.document.createElement('style');
      base.textContent = `
        html, body { margin:0; padding:0; background:#09090b; color:#f4f4f5; overflow:hidden; }
      `;
      win.document.head.appendChild(base);

      win.document.body.style.margin = '0';
      win.document.body.style.background = '#09090b';

      win.addEventListener('pagehide', () => {
        setPipWindow(null);
      });

      setPipWindow(win);
    } catch (e: any) {
      alert(e?.message || 'Could not open Picture-in-Picture window');
    }
  };

  useEffect(() => {
    return () => {
      if (pipWindow) {
        try { pipWindow.close(); } catch {}
      }
    };
  }, [pipWindow]);

  const renderContent = (inPip: boolean) =>
    mini && (
      <div
        className={`${inPip ? styles.pipInner : styles.dock}`}
        role="region"
        aria-label="Mini player"
      >
        <div className={styles.header}>
          <span className={styles.title}>{mini.title || 'Now playing'}</span>
          <div className={styles.headerActions}>
            {!inPip && (
              <button
                type="button"
                onClick={openFloatWindow}
                className={styles.headerBtn}
                title="Float over other windows (Chrome/Edge desktop)"
              >
                ⧉
              </button>
            )}
            <button
              type="button"
              onClick={closeMini}
              className={styles.closeBtn}
              aria-label="Close mini player"
            >
              ✕
            </button>
          </div>
        </div>
        <div className={styles.playerWrap}>
          <YouTubePlayer
            videoId={mini.videoId}
            start={mini.start}
            end={mini.end}
            autoPlay={true}
            showPiPButton={true}
          />
        </div>
      </div>
    );

  return (
    <MiniPlayerContext.Provider value={{ playMini, closeMini }}>
      {children}

      {/* Regular dock on main page when no PiP window */}
      {mini && !pipWindow && renderContent(false)}

      {/* Portal into Document PiP window if active */}
      {mini && pipWindow && typeof document !== 'undefined'
        ? createPortal(renderContent(true), pipWindow.document.body)
        : null}
    </MiniPlayerContext.Provider>
  );
}

export default MiniPlayerProvider;