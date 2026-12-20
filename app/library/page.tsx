'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import YouTubePlayer from '@/components/YouTubePlayer';
import ClipRangeSlider from '@/components/ClipRangeSlider';
import { useRouter } from 'next/navigation';
import styles from './library.module.css';
import { useVideoMeta } from '@/lib/video-meta';

const supabase = createClient();

interface Section { id: number; name: string; }
interface SavedClip {
  id: number;
  content: string | null;
  video_id: string;
  clip_start: number | null;
  clip_end: number | null;
  section_id: number | null;
}
interface Snapshot {
  id: number;
  user_id: string;
  video_id: string;
  timestamp_seconds: number;
  title: string | null;
  channel: string | null;
  thumbnail_url: string | null;
  image_data_url: string | null;
  note: string | null;
  created_at: string;
}

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function parseTime(timeStr: string) {
  const trimmed = timeStr.trim();
  if (!trimmed) return NaN;
  const parts = trimmed.split(':').map(Number);
  if (parts.some(Number.isNaN)) return NaN;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return NaN;
}

function getYouTubeId(url: string): string | null {
  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
  const match = url.match(regExp);
  return match && match[1] ? match[1] : null;
}

export default function LibraryPage() {
  const router = useRouter();
  const [clips, setClips] = useState<SavedClip[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [activeSection, setActiveSection] = useState<string>('all'); // 'all' | 'uncat' | 'snapshots' | 'sec-<id>'
  const [newSectionName, setNewSectionName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newComment, setNewComment] = useState('');
  const [newSectionId, setNewSectionId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);

  const [snapshotMenu, setSnapshotMenu] = useState<{ x: number; y: number; snapshot: Snapshot } | null>(null);

  const previewVideoId = getYouTubeId(newVideoUrl.trim());
  const previewMeta = useVideoMeta(previewVideoId);

  const newStartSec =
    newStart.trim() === ''
      ? null
      : Number.isFinite(parseTime(newStart))
        ? parseTime(newStart)
        : null;
  const newEndSec =
    newEnd.trim() === ''
      ? null
      : Number.isFinite(parseTime(newEnd))
        ? parseTime(newEnd)
        : null;

  const previewClipLabel =
    newStartSec !== null && newEndSec !== null
      ? `${formatTime(newStartSec)} - ${formatTime(newEndSec)}`
      : null;

  useEffect(() => {
    setPreviewCurrentTime(0);
    setPreviewDuration(0);
  }, [previewVideoId]);

  useEffect(() => {
    if (!snapshotMenu) return;
    const close = () => setSnapshotMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [snapshotMenu]);

  const fetchData = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { router.push('/login'); return; }
    setUserId(session.user.id);

    const { data: secData } = await supabase.from('library_sections').select('*').order('created_at', { ascending: true });
    if (secData) setSections(secData);

    const { data: clipData } = await supabase.from('saved_clips').select('*').order('created_at', { ascending: false });
    if (clipData) setClips(clipData);

    const { data: snapData } = await supabase.from('snapshots').select('*').order('created_at', { ascending: false });
    if (snapData) setSnapshots(snapData as Snapshot[]);

    setIsLoading(false);
  };

  useEffect(() => { fetchData(); }, [router]);

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionName.trim()) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    await supabase.from('library_sections').insert({ name: newSectionName.trim(), user_id: session.user.id });
    setNewSectionName('');
    fetchData();
  };

  const handleMoveClip = async (clipId: number, newSectionIdValue: string) => {
    const parsedId = newSectionIdValue === '' ? null : parseInt(newSectionIdValue);
    setClips(current => current.map(c => c.id === clipId ? { ...c, section_id: parsedId } : c));
    await supabase.from('saved_clips').update({ section_id: parsedId }).eq('id', clipId);
  };

  const handleDeleteClip = async (id: number) => {
    if (!confirm("Delete this clip from your library?")) return;
    setClips(current => current.filter(c => c.id !== id));
    await supabase.from('saved_clips').delete().eq('id', id);
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVideoUrl.trim()) { alert('Paste a YouTube link first.'); return; }
    const videoId = getYouTubeId(newVideoUrl.trim());
    if (!videoId) { alert('Invalid YouTube link.'); return; }

    const hasStart = newStart.trim() !== '';
    const hasEnd = newEnd.trim() !== '';
    if (hasStart !== hasEnd) { alert('Provide both Start and End time, or leave both blank to save the full video.'); return; }

    let startSec: number | null = null;
    let endSec: number | null = null;

    if (hasStart && hasEnd) {
      const parsedStart = parseTime(newStart);
      const parsedEnd = parseTime(newEnd);
      if (!Number.isFinite(parsedStart) || !Number.isFinite(parsedEnd) || parsedEnd <= parsedStart) {
        alert('Invalid clip times. End time must be greater than start time (use M:SS).');
        return;
      }
      startSec = parsedStart;
      endSec = parsedEnd;
    }

    setIsSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setIsSaving(false); router.push('/login'); return; }

    const parsedSectionId = newSectionId === '' ? null : parseInt(newSectionId);

    const { error } = await supabase.from('saved_clips').insert({
      user_id: session.user.id,
      video_id: videoId,
      clip_start: startSec,
      clip_end: endSec,
      content: newComment.trim() || null,
      section_id: parsedSectionId,
    });

    setIsSaving(false);

    if (error) { alert(`Failed to save: ${error.message}`); return; }

    setAddModalOpen(false);
    setNewVideoUrl('');
    setNewStart('');
    setNewEnd('');
    setNewComment('');
    setNewSectionId('');
    setPreviewCurrentTime(0);
    setPreviewDuration(0);
    fetchData();
  };

  const snapshotImageUrl = (snap: Snapshot) =>
    snap.image_data_url ||
    snap.thumbnail_url ||
    `https://img.youtube.com/vi/${snap.video_id}/hqdefault.jpg`;

  const downloadSnapshot = async (snap: Snapshot) => {
    setSnapshotMenu(null);
    try {
      if (snap.image_data_url) {
        const a = document.createElement('a');
        a.href = snap.image_data_url;
        a.download = `beam-snapshot-${snap.id}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }

      const res = await fetch(`/api/thumbnail?videoId=${encodeURIComponent(snap.video_id)}`);
      if (!res.ok) throw new Error('Thumbnail download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `beam-snapshot-${snap.id}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e: any) {
      alert(e?.message || 'Could not download snapshot');
    }
  };

  const useSnapshotAsProfile = async (snap: Snapshot) => {
    setSnapshotMenu(null);
    if (!userId) return;
    const imageUrl = snapshotImageUrl(snap);
    const { error } = await supabase.from('profiles').update({ avatar_url: imageUrl }).eq('id', userId);
    if (error) alert(error.message);
    else alert('Profile picture updated!');
  };

  const useSnapshotAsWallpaper = async (snap: Snapshot) => {
    setSnapshotMenu(null);
    if (!userId) return;
    const imageUrl = snapshotImageUrl(snap);
    const { error } = await supabase.from('profiles').update({ chat_wallpaper_url: imageUrl }).eq('id', userId);
    if (error) alert(error.message);
    else alert('Chat wallpaper updated!');
  };

  const useSnapshotAsStory = async (snap: Snapshot) => {
    setSnapshotMenu(null);
    if (!userId) return;
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const caption = snap.note || snap.title || null;

    let payload: any;
    if (snap.image_data_url) {
      payload = {
        user_id: userId,
        image_url: snap.image_data_url,
        kind: 'media',
        caption,
        expires_at: expiresAt,
      };
    } else {
      payload = {
        user_id: userId,
        image_url: null,
        kind: 'youtube',
        video_id: snap.video_id,
        clip_start: snap.timestamp_seconds,
        clip_end: null,
        caption,
        expires_at: expiresAt,
      };
    }

    const { error } = await supabase.from('stories').insert(payload);
    if (error) alert(error.message);
    else alert('Story posted (expires in 12 hours)');
  };

  const deleteSnapshot = async (id: number) => {
    setSnapshotMenu(null);
    if (!confirm('Delete this snapshot?')) return;
    setSnapshots(current => current.filter(s => s.id !== id));
    await supabase.from('snapshots').delete().eq('id', id);
  };

  const useClipAsStory = async (clip: SavedClip) => {
    if (!userId) return;
    const start = clip.clip_start ?? 0;
    let end = clip.clip_end ?? start + 120;
    if (end <= start) end = start + 120;
    if (end - start > 120) end = start + 120;

    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    const { error } = await supabase.from('stories').insert({
      user_id: userId,
      image_url: null,
      kind: 'youtube',
      video_id: clip.video_id,
      clip_start: start,
      clip_end: end,
      caption: clip.content || null,
      expires_at: expiresAt,
    });

    if (error) alert(error.message);
    else alert('Story posted (expires in 12 hours)');
  };

  const quickSaveSnapshot = async (videoId: string, time: number) => {
    if (!userId) return;
    const thumb = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    const { error } = await supabase.from('snapshots').insert({
      user_id: userId,
      video_id: videoId,
      timestamp_seconds: Math.floor(time),
      thumbnail_url: thumb,
      note: null,
    });
    if (error) alert(error.message);
    else {
      alert('Snapshot saved to Snapshots');
      fetchData();
    }
  };

  if (isLoading) {
    return <div style={{ padding: '2rem', color: 'white', background: '#09090b', minHeight: '100vh' }}>Loading Library...</div>;
  }

  const displayedClips =
    activeSection === 'all'
      ? clips
      : activeSection === 'uncat'
        ? clips.filter(c => !c.section_id)
        : activeSection.startsWith('sec-')
          ? clips.filter(c => c.section_id === parseInt(activeSection.slice(4)))
          : [];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <button onClick={() => router.push('/')} className={styles.backBtn}>← Back to Chat</button>
        <h1>My Library</h1>
        <button onClick={() => setAddModalOpen(true)} className={styles.addClipBtn}>➕ Add Video / Clip</button>
      </header>

      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div>
            <div className={styles.sidebarTitle}>Sections</div>
            <button
              onClick={() => setActiveSection('all')}
              className={`${styles.sectionBtn} ${activeSection === 'all' ? styles.sectionBtnActive : ''}`}
            >
              📁 All Saved <span>{clips.length}</span>
            </button>
            <button
              onClick={() => setActiveSection('uncat')}
              className={`${styles.sectionBtn} ${activeSection === 'uncat' ? styles.sectionBtnActive : ''}`}
            >
              📥 Uncategorized <span>{clips.filter(c => !c.section_id).length}</span>
            </button>
            <button
              onClick={() => setActiveSection('snapshots')}
              className={`${styles.sectionBtn} ${activeSection === 'snapshots' ? styles.sectionBtnActive : ''}`}
            >
              📸 Snapshots <span>{snapshots.length}</span>
            </button>
            {sections.map(sec => {
              const key = `sec-${sec.id}`;
              return (
                <button
                  key={sec.id}
                  onClick={() => setActiveSection(key)}
                  className={`${styles.sectionBtn} ${activeSection === key ? styles.sectionBtnActive : ''}`}
                >
                  🗂️ {sec.name} <span>{clips.filter(c => c.section_id === sec.id).length}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreateSection} className={styles.addSectionForm}>
            <input
              type="text"
              placeholder="New Section..."
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              className={styles.inputSection}
            />
            <button type="submit" className={styles.addSectionBtn}>+</button>
          </form>
        </aside>

        <main className={styles.mainContent}>
          {activeSection === 'snapshots' ? (
            <div className={styles.grid}>
              {snapshots.length === 0 && (
                <div style={{ color: '#a1a1aa', gridColumn: '1 / -1', textAlign: 'center', marginTop: '2rem' }}>
                  No snapshots yet. Use the 📸 button while a video is playing.
                </div>
              )}
              {snapshots.map((snap) => (
                <div key={snap.id} className={styles.snapshotCard}>
                  <div className={styles.snapshotImageWrap}>
                    <img src={snapshotImageUrl(snap)} alt="" className={styles.snapshotImg} />
                    <span className={styles.snapshotTime}>{formatTime(snap.timestamp_seconds)}</span>
                  </div>
                  <div className={styles.snapshotFooter}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className={styles.snapshotTitle}>{snap.title || 'YouTube video'}</p>
                      {snap.note && <p className={styles.snapshotNote}>{snap.note}</p>}
                    </div>
                    <button
                      type="button"
                      className={styles.dotsBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        const r = e.currentTarget.getBoundingClientRect();
                        setSnapshotMenu({ x: r.left, y: r.bottom + 6, snapshot: snap });
                      }}
                    >
                      ⋮
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.grid}>
              {displayedClips.length === 0 && (
                <div style={{ color: '#a1a1aa', gridColumn: '1 / -1', textAlign: 'center', marginTop: '2rem' }}>
                  No videos or clips in this section yet. Use “Add Video / Clip” or save from chat.
                </div>
              )}
              {displayedClips.map((clip) => {
                const isClip = clip.clip_start !== null && clip.clip_end !== null;
                return (
                  <div key={clip.id} className={styles.card}>
                    <YouTubePlayer
                      videoId={clip.video_id}
                      start={clip.clip_start}
                      end={clip.clip_end}
                      clipLabel={isClip ? `${formatTime(clip.clip_start!)} - ${formatTime(clip.clip_end!)}` : null}
                      showSnapshotButton
                      onSnapshot={(t) => quickSaveSnapshot(clip.video_id, t)}
                    />
                    <div className={styles.cardFooter}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span className={isClip ? styles.badge : styles.badgeFull}>
                          {isClip ? `${formatTime(clip.clip_start!)} - ${formatTime(clip.clip_end!)}` : 'Full Video'}
                        </span>
                        <p className={styles.comment}>{clip.content || "No note saved."}</p>
                        <select
                          className={styles.moveSelect}
                          value={clip.section_id || ''}
                          onChange={(e) => handleMoveClip(clip.id, e.target.value)}
                        >
                          <option value="">Uncategorized</option>
                          {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </div>
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.storyBtn}
                          onClick={() => useClipAsStory(clip)}
                        >
                          📖 Story
                        </button>
                        <button onClick={() => handleDeleteClip(clip.id)} className={styles.deleteBtn} aria-label="Delete">🗑️</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {snapshotMenu && (
        <div
          className={styles.contextMenu}
          style={{ top: snapshotMenu.y, left: snapshotMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" className={styles.contextMenuItem} onClick={() => downloadSnapshot(snapshotMenu.snapshot)}>
            ⬇️ Download
          </button>
          <button type="button" className={styles.contextMenuItem} onClick={() => useSnapshotAsProfile(snapshotMenu.snapshot)}>
            👤 Use as profile
          </button>
          <button type="button" className={styles.contextMenuItem} onClick={() => useSnapshotAsWallpaper(snapshotMenu.snapshot)}>
            🎨 Use as chat wallpaper
          </button>
          <button type="button" className={styles.contextMenuItem} onClick={() => useSnapshotAsStory(snapshotMenu.snapshot)}>
            📖 Use as story
          </button>
          <button
            type="button"
            className={`${styles.contextMenuItem} ${styles.contextMenuItemDanger}`}
            onClick={() => deleteSnapshot(snapshotMenu.snapshot.id)}
          >
            🗑️ Delete
          </button>
        </div>
      )}

      {addModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2 className={styles.modalTitle}>➕ Add YouTube Video / Clip</h2>

            <div className={styles.modalField}>
              <label>YouTube Link</label>
              <input
                type="text"
                value={newVideoUrl}
                onChange={(e) => setNewVideoUrl(e.target.value)}
                className={styles.modalInput}
                placeholder="https://youtube.com/watch?v=..."
                autoFocus
              />
            </div>

            {previewVideoId && (
              <div className={styles.previewWrap}>
                <YouTubePlayer
                  videoId={previewVideoId}
                  start={newStartSec}
                  end={newEndSec}
                  clipLabel={previewClipLabel}
                  showClipHint={previewDuration === 0}
                  showSnapshotButton
                  onSnapshot={(t) => quickSaveSnapshot(previewVideoId, t)}
                  onTimeUpdate={setPreviewCurrentTime}
                  onDurationChange={setPreviewDuration}
                />
              </div>
            )}

            {previewMeta?.title && (
              <div className={styles.previewTitle}>{previewMeta.title}</div>
            )}

            {previewVideoId && (
              <ClipRangeSlider
                duration={previewDuration}
                start={newStartSec}
                end={newEndSec}
                currentTime={previewCurrentTime}
                onChangeStart={(sec) => setNewStart(formatTime(sec))}
                onChangeEnd={(sec) => setNewEnd(formatTime(sec))}
                onReset={() => { setNewStart(''); setNewEnd(''); }}
              />
            )}

            <div className={styles.timeInputs}>
              <div className={styles.timeField}>
                <label>Start Time (optional)</label>
                <div className={styles.timeInputRow}>
                  <input type="text" value={newStart} onChange={(e) => setNewStart(e.target.value)} className={styles.timeInput} placeholder="e.g. 1:20" />
                  {previewVideoId && (
                    <button
                      type="button"
                      className={styles.useCurrentBtn}
                      onClick={() => {
                        setNewStart(formatTime(previewCurrentTime));
                        if (!newEnd.trim()) {
                          const dur = previewDuration > 0 ? previewDuration : previewCurrentTime + 30;
                          setNewEnd(formatTime(Math.min(dur, previewCurrentTime + 30)));
                        }
                      }}
                    >
                      Use current
                    </button>
                  )}
                </div>
              </div>
              <div className={styles.timeField}>
                <label>End Time (optional)</label>
                <div className={styles.timeInputRow}>
                  <input type="text" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className={styles.timeInput} placeholder="e.g. 2:15" />
                  {previewVideoId && (
                    <button
                      type="button"
                      className={styles.useCurrentBtn}
                      onClick={() => {
                        setNewEnd(formatTime(previewCurrentTime));
                        if (!newStart.trim()) setNewStart('0:00');
                      }}
                    >
                      Use current
                    </button>
                  )}
                </div>
              </div>
            </div>

            <p className={styles.modalHint}>
              ▶ Click the video above to play and load its timeline. Leave both time fields blank to save the whole video, or fill both to save a clipped part.
            </p>

            <div className={styles.modalField}>
              <label>Note (optional)</label>
              <input type="text" value={newComment} onChange={(e) => setNewComment(e.target.value)} className={styles.modalInput} placeholder="e.g., Watch this part later" />
            </div>

            <div className={styles.modalField}>
              <label>Assign to Section</label>
              <select value={newSectionId} onChange={(e) => setNewSectionId(e.target.value)} className={styles.modalInput}>
                <option value="">-- Uncategorized --</option>
                {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            <div className={styles.modalButtons}>
              <button type="button" onClick={() => setAddModalOpen(false)} className={styles.cancelBtn}>Cancel</button>
              <button type="button" onClick={handleAddVideo} className={styles.confirmBtn} disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save to Library'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}