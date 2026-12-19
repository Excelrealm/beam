'use client';

import { createContext, useContext, useState, ReactNode } from 'react';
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
  if (!ctx) {
    throw new Error('useMiniPlayer must be used inside MiniPlayerProvider');
  }
  return ctx;
}

export function MiniPlayerProvider({ children }: { children: ReactNode }) {
  const [mini, setMini] = useState<MiniPlayerState | null>(null);

  const playMini = (state: MiniPlayerState) => setMini(state);
  const closeMini = () => setMini(null);

  return (
    <MiniPlayerContext.Provider value={{ playMini, closeMini }}>
      {children}

      {mini && (
        <div className={styles.dock} role="region" aria-label="Mini player">
          <div className={styles.header}>
            <span className={styles.title}>{mini.title || 'Now playing'}</span>
            <button
              type="button"
              onClick={closeMini}
              className={styles.closeBtn}
              aria-label="Close mini player"
            >
              ✕
            </button>
          </div>
          <div className={styles.playerWrap}>
            <YouTubePlayer
              videoId={mini.videoId}
              start={mini.start}
              end={mini.end}
            />
          </div>
        </div>
      )}
    </MiniPlayerContext.Provider>
  );
}

export default MiniPlayerProvider;