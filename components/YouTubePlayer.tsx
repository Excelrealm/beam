'use client';

import { useState } from 'react';
import styles from './YouTubePlayer.module.css';

interface YouTubePlayerProps {
  videoId: string;
  start?: number | null;
  end?: number | null;
}

export default function YouTubePlayer({ videoId, start, end }: YouTubePlayerProps) {
  const [playing, setPlaying] = useState(false);

  const params = new URLSearchParams();
  if (start !== null && start !== undefined) params.append('start', String(start));
  if (end !== null && end !== undefined) params.append('end', String(end));
  if (playing) params.append('autoplay', '1');
  const queryString = params.toString();
  const videoUrl = `https://www.youtube.com/embed/${videoId}${queryString ? `?${queryString}` : ''}`;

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
          src={`https://img.youtube.com/vi/${videoId}/hqdefault.jpg`}
          alt="Video thumbnail"
          loading="lazy"
        />
        <div className={styles.playButton}>▶</div>
      </div>
    );
  }

  return (
    <div className={styles.playerWrapper}>
      <iframe
        className={styles.iframe}
        src={videoUrl}
        title="YouTube video player"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}