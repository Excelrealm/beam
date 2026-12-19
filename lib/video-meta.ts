'use client';

import { useEffect, useState } from 'react';

export interface VideoMeta {
  videoId: string;
  title: string | null;
  channel: string | null;
  thumbnailUrl: string | null;
}

const cache = new Map<string, VideoMeta>();
const inflight = new Map<string, Promise<VideoMeta>>();

export function getYouTubeThumbnail(videoId: string) {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

export function getCachedVideoMeta(videoId: string): VideoMeta | undefined {
  return cache.get(videoId);
}

export async function fetchVideoMeta(videoId: string): Promise<VideoMeta> {
  const cached = cache.get(videoId);
  if (cached) return cached;

  const existing = inflight.get(videoId);
  if (existing) return existing;

  const p = (async () => {
    try {
      const res = await fetch(
        `/api/video-metadata?videoId=${encodeURIComponent(videoId)}`
      );
      if (!res.ok) throw new Error('Metadata fetch failed');
      const data = await res.json();
      const meta: VideoMeta = {
        videoId,
        title: data.title ?? null,
        channel: data.channel ?? null,
        thumbnailUrl: data.thumbnailUrl ?? getYouTubeThumbnail(videoId),
      };
      cache.set(videoId, meta);
      return meta;
    } catch {
      const fallback: VideoMeta = {
        videoId,
        title: null,
        channel: null,
        thumbnailUrl: getYouTubeThumbnail(videoId),
      };
      cache.set(videoId, fallback);
      return fallback;
    } finally {
      inflight.delete(videoId);
    }
  })();

  inflight.set(videoId, p);
  return p;
}

export function useVideoMeta(videoId?: string | null) {
  const [meta, setMeta] = useState<VideoMeta | null>(() =>
    videoId ? getCachedVideoMeta(videoId) ?? null : null
  );

  useEffect(() => {
    let active = true;
    if (!videoId) {
      setMeta(null);
      return;
    }

    const cached = getCachedVideoMeta(videoId);
    if (cached) setMeta(cached);

    fetchVideoMeta(videoId).then((m) => {
      if (active) setMeta(m);
    });

    return () => {
      active = false;
    };
  }, [videoId]);

  return meta;
}