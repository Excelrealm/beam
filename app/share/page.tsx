// app/share/page.tsx
'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import styles from './share.module.css';

function extractYouTubeUrl(raw: string): string | null {
  const regExp =
    /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/watch\?[^ \n]*v=[a-zA-Z0-9_-]{11}[^ \n]*|youtu\.be\/[a-zA-Z0-9_-]{11}[^ \n]*|youtube\.com\/shorts\/[a-zA-Z0-9_-]{11}[^ \n]*)/i;
  const match = raw.match(regExp);
  return match ? match[0] : null;
}

function ShareContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState('Looking for a YouTube link…');

  useEffect(() => {
    const url = params.get('url') || '';
    const text = params.get('text') || '';
    const title = params.get('title') || '';
    const combined = [url, text, title].filter(Boolean).join(' ');
    const yt = extractYouTubeUrl(combined) || extractYouTubeUrl(url);

    if (yt) {
      setStatus('Opening Beam…');
      router.replace(`/?share=${encodeURIComponent(yt)}`);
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