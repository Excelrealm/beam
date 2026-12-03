// app/library/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import YouTubePlayer from '@/components/YouTubePlayer';
import { useRouter } from 'next/navigation';
import styles from './library.module.css';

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
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function LibraryPage() {
  const router = useRouter();
  const [clips, setClips] = useState<SavedClip[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [activeSection, setActiveSection] = useState<number | null>(null); // null = All Clips
  const [newSectionName, setNewSectionName] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Fetch Sections & Clips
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

    await supabase.from('library_sections').insert({
      name: newSectionName.trim(),
      user_id: session.user.id
    });
    setNewSectionName('');
    fetchData();
  };

  const handleMoveClip = async (clipId: number, newSectionId: string) => {
    const parsedId = newSectionId === '' ? null : parseInt(newSectionId);
    
    // Optimistic UI update
    setClips(current => current.map(c => c.id === clipId ? { ...c, section_id: parsedId } : c));
    
    await supabase.from('saved_clips').update({ section_id: parsedId }).eq('id', clipId);
  };

  const handleDeleteClip = async (id: number) => {
    if (!confirm("Delete this clip from your library?")) return;
    setClips((current) => current.filter(c => c.id !== id));
    await supabase.from('saved_clips').delete().eq('id', id);
  };

  if (isLoading) return <div style={{ padding: '2rem', color: 'white', background: '#09090b', minHeight: '100vh' }}>Loading Library...</div>;

  const displayedClips = activeSection === null 
    ? clips 
    : clips.filter(c => c.section_id === activeSection);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <button onClick={() => router.push('/')} className={styles.backBtn}>← Back to Chat</button>
        <h1 style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>My Library</h1>
        <div style={{ width: '100px' }}></div>
      </header>

      <div className={styles.layout}>
        {/* SIDEBAR FOR SECTIONS */}
        <aside className={styles.sidebar}>
          <div>
            <div className={styles.sidebarTitle}>Sections</div>
            <button 
              onClick={() => setActiveSection(null)} 
              className={`${styles.sectionBtn} ${activeSection === null ? styles.sectionBtnActive : ''}`}
            >
              📁 All Clips <span>{clips.length}</span>
            </button>
            <button 
              onClick={() => setActiveSection(0)} 
              className={`${styles.sectionBtn} ${activeSection === 0 ? styles.sectionBtnActive : ''}`}
            >
              📥 Uncategorized <span>{clips.filter(c => !c.section_id).length}</span>
            </button>
            {sections.map(sec => (
              <button 
                key={sec.id} 
                onClick={() => setActiveSection(sec.id)}
                className={`${styles.sectionBtn} ${activeSection === sec.id ? styles.sectionBtnActive : ''}`}
              >
                🗂️ {sec.name} <span>{clips.filter(c => c.section_id === sec.id).length}</span>
              </button>
            ))}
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

        {/* MAIN CONTENT */}
        <main className={styles.mainContent}>
          <div className={styles.grid}>
            {displayedClips.length === 0 && (
              <div style={{ color: '#a1a1aa', gridColumn: '1 / -1', textAlign: 'center', marginTop: '2rem' }}>
                No clips in this section yet.
              </div>
            )}
            {displayedClips.map((clip) => (
              <div key={clip.id} className={styles.card}>
                <YouTubePlayer videoId={clip.video_id} start={clip.clip_start} end={clip.clip_end} />
                
                <div className={styles.cardFooter}>
                  <div style={{ flex: 1 }}>
                    {clip.clip_start !== null && (
                      <span className={styles.badge}>{formatTime(clip.clip_start!)} - {formatTime(clip.clip_end!)}</span>
                    )}
                    <p className={styles.comment}>{clip.content || "No comment saved."}</p>
                    
                    {/* Move to Section Dropdown */}
                    <select 
                      className={styles.moveSelect}
                      value={clip.section_id || ''}
                      onChange={(e) => handleMoveClip(clip.id, e.target.value)}
                    >
                      <option value="">Uncategorized</option>
                      {sections.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <button onClick={() => handleDeleteClip(clip.id)} className={styles.deleteBtn}>🗑️</button>
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}