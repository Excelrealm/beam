'use client';

import { useEffect, useId, useRef, useState } from 'react';
import styles from './YouTubePlayer.module.css';
import { useVideoMeta, getYouTubeThumbnail } from '@/lib/video-meta';

interface YouTubePlayerProps {
  videoId: string;
  start?: number | null;
  end?: number | null;
  stopAtEnd?: boolean;
  clipLabel?: string | null;
  title?: string | null;
  channel?: string | null;
  showClipHint?: boolean;
  autoPlay?: boolean;
  showPiPButton?: boolean;
  // kept optional for backward compatibility; not rendered
  showSnapshotButton?: boolean;
  onSnapshot?: (seconds: number) => void;
  onTimeUpdate?: (seconds: number) => void;
  onDurationChange?: (seconds: number) => void;
  onReady?: () => void;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<any> | null = null;

function loadYouTubeApi(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const existing = document.getElementById('youtube-iframe-api');
    if (!existing) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      if (window.YT) resolve(window.YT);
    };
    if (window.YT && window.YT.Player) resolve(window.YT);
  });
  return ytApiPromise;
}

export default function YouTubePlayer({
  videoId,
  start,
  end,
  stopAtEnd = true,
  clipLabel,
  title,
  channel,
  showClipHint = false,
  autoPlay = false,
  showPiPButton = false,
  onTimeUpdate,
  onDurationChange,
  onReady,
}: YouTubePlayerProps) {
  const [playing, setPlaying] = useState(autoPlay);
  const meta = useVideoMeta(videoId);

  const titleText = title ?? meta?.title ?? null;
  const channelText = channel ?? meta?.channel ?? null;
  const thumbUrl = meta?.thumbnailUrl || getYouTubeThumbnail(videoId);

  const rawId = useId();
  const playerId = `yt-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const playerRef = useRef<any>(null);
  const intervalRef = useRef<number | null>(null);

  const startRef = useRef(start);
  const endRef = useRef(end);
  const stopRef = useRef(stopAtEnd);
  const timeRef = useRef(onTimeUpdate);
  const durRef = useRef(onDurationChange);
  const readyRef = useRef(onReady);

  useEffect(() => { startRef.current = start; }, [start]);
  useEffect(() => { endRef.current = end; }, [end]);
  useEffect(() => { stopRef.current = stopAtEnd; }, [stopAtEnd]);
  useEffect(() => { timeRef.current = onTimeUpdate; }, [onTimeUpdate]);
  useEffect(() => { durRef.current = onDurationChange; }, [onDurationChange]);
  useEffect(() => { readyRef.current = onReady; }, [onReady]);
  useEffect(() => { setPlaying(autoPlay); }, [videoId, autoPlay]);

  const clearIntervalSafe = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    if (!playing) return;
    let destroyed = false;

    const init = async () => {
      try {
        const YT = await loadYouTubeApi();
        if (destroyed) return;
        const container = document.getElementById(playerId);
        if (!container) return;

        const playerVars: any = {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        };
        if (startRef.current !== null && startRef.current !== undefined) {
          playerVars.start = Math.max(0, Math.floor(startRef.current));
        }
        if (stopRef.current && endRef.current !== null && endRef.current !== undefined) {
          playerVars.end = Math.max(0, Math.floor(endRef.current));
        }

        const player = new YT.Player(playerId, {
          videoId,
          playerVars,
          events: {
            onReady: (e: any) => {
              playerRef.current = e.target;
              try {
                const dur = e.target.getDuration?.();
                if (typeof dur === 'number' && dur > 0) durRef.current?.(dur);
              } catch {}
              try { e.target.playVideo(); } catch {}
              readyRef.current?.();
            },
            onStateChange: (e: any) => {
              if (e.data === 1) {
                clearIntervalSafe();
                intervalRef.current = window.setInterval(() => {
                  const p = playerRef.current;
                  if (p && typeof p.getCurrentTime === 'function') {
                    const t = p.getCurrentTime();
                    if (typeof t === 'number') {
                      timeRef.current?.(t);
                      if (
                        stopRef.current &&
                        endRef.current !== null &&
                        endRef.current !== undefined &&
                        t >= endRef.current
                      ) {
                        try { p.pauseVideo(); } catch {}
                        clearIntervalSafe();
                      }
                    }
                  }
                }, 500);
              } else {
                clearIntervalSafe();
                const p = playerRef.current;
                if (p && typeof p.getCurrentTime === 'function') {
                  const t = p.getCurrentTime();
                  if (typeof t === 'number') timeRef.current?.(t);
                }
              }
            },
          },
        });
        playerRef.current = player;
      } catch (err) {
        console.error('YouTube player init failed', err);
      }
    };

    init();

    return () => {
      destroyed = true;
      clearIntervalSafe();
      try { playerRef.current?.destroy?.(); } catch {}
      playerRef.current = null;
    };
  }, [playing, videoId, playerId]);

  const requestPiP = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const iframe = playerRef.current?.getIframe?.() as HTMLIFrameElement | undefined;
      if (iframe && document.pictureInPictureEnabled) {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await (iframe as any).requestPictureInPicture();
      }
    } catch {}
  };

  if (!playing) {
    return (
      <div
        className={styles.playerWrapper}
        role="button"
        tabIndex={0}
        aria-label="Play video"
        onClick={() => setPlaying(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setPlaying(true);
        }}
      >
        <img
          className={styles.thumbnail}
          src={thumbUrl}
          alt={titleText || 'Video thumbnail'}
          loading="lazy"
        />
        {clipLabel && <div className={styles.clipPill}>{clipLabel}</div>}
        {showClipHint && (
          <div className={styles.playToClipHint}>▶ Play to load clip slider</div>
        )}
        <div className={styles.playButton}>▶</div>
        {(titleText || channelText) && (
          <div className={styles.metaOverlay}>
            {titleText && <div className={styles.metaTitle}>{titleText}</div>}
            {channelText && <div className={styles.metaChannel}>{channelText}</div>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={styles.playerWrapper}>
      <div id={playerId} className={styles.playerHost} />
      {showPiPButton && (
        <div className={styles.playerOverlayButtons}>
          <button
            type="button"
            className={styles.overlayBtn}
            onClick={requestPiP}
            title="Picture-in-Picture"
          >
            ⧉
          </button>
        </div>
      )}
    </div>
  );
}