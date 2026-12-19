'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function SharePage() {
  const router = useRouter();

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const raw = p.get('url') || p.get('text') || '';
    const match = raw.match(/https?:\/\/[^\s]+/);
    const target = match ? match[0] : raw;

    router.replace(
      target ? `/?shareUrl=${encodeURIComponent(target)}` : '/'
    );
  }, [router]);

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#09090b',
        color: 'white',
      }}
    >
      Opening Beam...
    </div>
  );
}