// components/YouTubePlayer.tsx
'use client';

import styles from './YouTubePlayer.module.css';

interface YouTubePlayerProps {
  videoId: string;
  start?: number | null;
  end?: number | null;
}

export default function YouTubePlayer({ videoId, start, end }: YouTubePlayerProps) {
  // Build the URL with start and end parameters if they exist
  const params = new URLSearchParams();
  if (start) params.append('start', start.toString());
  if (end) params.append('end', end.toString());
  const queryString = params.toString();
  
  const videoUrl = `https://www.youtube.com/embed/${videoId}${queryString ? `?${queryString}` : ''}`;

  return (
    <div className={styles.playerWrapper}>
      <iframe
        style={{ width: '100%', height: '100%', border: 'none' }}
        src={videoUrl}
        title="YouTube video player"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      ></iframe>
    </div>
  );
}