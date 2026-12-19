import { createClient } from '@/lib/supabase/server';
import YouTubePlayer from '@/components/YouTubePlayer';
import styles from './page.module.css';

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
export const instant = false;
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_shared_clip', { p_id: id });
  const clip = data?.[0];

  const title = clip
    ? `${clip.video_title || 'YouTube clip'} — Beam`
    : 'Beam clip';
  const description = clip?.comment
    ? `${clip.comment}${clip.clip_start != null ? ` · ${formatTime(clip.clip_start)}` : ''}`
    : 'Watch this YouTube clip on Beam';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: clip?.video_thumbnail ? [clip.video_thumbnail] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: clip?.video_thumbnail ? [clip.video_thumbnail] : [],
    },
  };
}

export default async function SharedClipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_shared_clip', { p_id: id });
  const clip = data?.[0];

  if (!clip) {
    return (
      <div className={styles.container}>
        <div className={styles.card}>
          <h1>Clip not found</h1>
          <a href="/" className={styles.cta}>Open Beam</a>
        </div>
      </div>
    );
  }

  const isClip = clip.clip_start != null && clip.clip_end != null;

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <div className={styles.playerWrap}>
          <YouTubePlayer
            videoId={clip.video_id}
            start={clip.clip_start}
            end={clip.clip_end}
          />
        </div>

        <div className={styles.meta}>
          <h1>{clip.video_title || 'YouTube video'}</h1>
          <p className={styles.channel}>{clip.video_channel || 'YouTube'}</p>

          {isClip && (
            <span className={styles.badge}>
              {formatTime(clip.clip_start!)} - {formatTime(clip.clip_end!)}
            </span>
          )}

          {clip.comment && <p className={styles.comment}>{clip.comment}</p>}

          <div className={styles.ctaRow}>
            <a href="/" className={styles.cta}>
              Open Beam to reply or make your own clip
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}