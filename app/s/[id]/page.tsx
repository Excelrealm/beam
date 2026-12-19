import { createClient } from '@/lib/supabase/server';
import YouTubePlayer from '@/components/YouTubePlayer';
import styles from './page.module.css';

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default async function SharedCollectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_shared_collection', { p_id: id });
  const clips = data || [];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1>Shared Beam collection</h1>
        <a href="/" className={styles.cta}>Open Beam</a>
      </header>

      {clips.length === 0 ? (
        <div className={styles.empty}>No clips in this collection.</div>
      ) : (
        <div className={styles.grid}>
          {clips.map((clip: any) => {
            const isClip = clip.clip_start != null && clip.clip_end != null;
            return (
              <div key={clip.id} className={styles.card}>
                <YouTubePlayer
                  videoId={clip.video_id}
                  start={clip.clip_start}
                  end={clip.clip_end}
                />
                <div className={styles.body}>
                  <h2>{clip.video_title || 'YouTube video'}</h2>
                  <p className={styles.channel}>{clip.video_channel || 'YouTube'}</p>
                  {isClip && (
                    <span className={styles.badge}>
                      {formatTime(clip.clip_start!)} - {formatTime(clip.clip_end!)}
                    </span>
                  )}
                  {clip.content && <p className={styles.comment}>{clip.content}</p>}
                  {clip.tags?.length > 0 && (
                    <div className={styles.tags}>
                      {clip.tags.map((t: string) => (
                        <span key={t} className={styles.tag}>{t}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}