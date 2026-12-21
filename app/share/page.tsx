// app/share/page.tsx
'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getYouTubeId } from '@/lib/youtube';
import styles from './share.module.css';

function ShareContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState('Looking for a YouTube link…');

  useEffect(() => {
    const url = params.get('url') || '';
    const text = params.get('text') || '';
    const title = params.get('title') || '';
    const combined = [url, text, title].filter(Boolean).join(' ');

    const videoId =
      getYouTubeId(url) ||
      getYouTubeId(text) ||
      getYouTubeId(combined) ||
      getYouTubeId(url.match(/https?:\/\/\S+/)?.[0] || '');

    if (videoId) {
      setStatus('Opening Beam…');
      router.replace(`/?share=${encodeURIComponent(`https://youtu.be/${videoId}`)}`);
      return;
    }

    if (url) {
      setStatus('Opening Beam with the shared link…');
      router.replace(`/?share=${encodeURIComponent(url)}`);
      return;
    }

    setStatus('No link found in the share. Opening Beam…');
    setTimeout(() => router.replace('/'), 1200);
  }, [params, router]);

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <div className={styles.logo}>⚡</div>
        <h1 className={styles.title}>Beam</h1>
        <p className={styles.status}>{status}</p>
      </div>
    </div>
  );
}

export default function SharePage() {
  return (
    <Suspense
      fallback={
        <div className={styles.container}>
          <div className={styles.card}>
            <p className={styles.status}>Loading…</p>
          </div>
        </div>
      }
    >
      <ShareContent />
    </Suspense>
  );
}