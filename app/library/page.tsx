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
  const [sections, setSections] = useState<Section[]>([]);
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newComment, setNewComment] = useState('');
  const [newSectionId, setNewSectionId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);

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

  const fetchData = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { router.push('/login'); return; }

    const { data: secData } = await supabase.from('library_sections').select('*').order('created_at', { ascending: true });
    if (secData) setSections(secData);

    const { data: clipData } = await supabase.from('saved_clips').select('*').order('created_at', { ascending: false });
    if (clipData) setClips(clipData);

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

  if (isLoading) {
    return <div style={{ padding: '2rem', color: 'white', background: '#09090b', minHeight: '100vh' }}>Loading Library...</div>;
  }

  const displayedClips =
    activeSection === null
      ? clips
      : activeSection === 0
        ? clips.filter(c => !c.section_id)
        : clips.filter(c => c.section_id === activeSection);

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
            <button onClick={() => setActiveSection(null)} className={`${styles.sectionBtn} ${activeSection === null ? styles.sectionBtnActive : ''}`}>
              📁 All Saved <span>{clips.length}</span>
            </button>
            <button onClick={() => setActiveSection(0)} className={`${styles.sectionBtn} ${activeSection === 0 ? styles.sectionBtnActive : ''}`}>
              📥 Uncategorized <span>{clips.filter(c => !c.section_id).length}</span>
            </button>
            {sections.map(sec => (
              <button key={sec.id} onClick={() => setActiveSection(sec.id)} className={`${styles.sectionBtn} ${activeSection === sec.id ? styles.sectionBtnActive : ''}`}>
                🗂️ {sec.name} <span>{clips.filter(c => c.section_id === sec.id).length}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleCreateSection} className={styles.addSectionForm}>
            <input type="text" placeholder="New Section..." value={newSectionName} onChange={(e) => setNewSectionName(e.target.value)} className={styles.inputSection} />
            <button type="submit" className={styles.addSectionBtn}>+</button>
          </form>
        </aside>

        <main className={styles.mainContent}>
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
                  />
                  <div className={styles.cardFooter}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span className={isClip ? styles.badge : styles.badgeFull}>
                        {isClip ? `${formatTime(clip.clip_start!)} - ${formatTime(clip.clip_end!)}` : 'Full Video'}
                      </span>
                      <p className={styles.comment}>{clip.content || "No note saved."}</p>
                      <select className={styles.moveSelect} value={clip.section_id || ''} onChange={(e) => handleMoveClip(clip.id, e.target.value)}>
                        <option value="">Uncategorized</option>
                        {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                    <button onClick={() => handleDeleteClip(clip.id)} className={styles.deleteBtn} aria-label="Delete">🗑️</button>
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      </div>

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
              Click the video above to play and load its timeline. Leave both time fields blank to save the whole video, or fill both to save a clipped part.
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