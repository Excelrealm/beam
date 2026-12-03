// app/profile/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import styles from './profile.module.css';

const supabase = createClient();

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    const getProfile = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }
      setUser(session.user);

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (data) {
        setUsername(data.username || '');
        setBio(data.bio || '');
        setAvatarUrl(data.avatar_url || '');
      }
      setIsLoading(false);
    };
    getProfile();
  }, [router]);

  const uploadAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setIsUploading(true);
      if (!event.target.files || event.target.files.length === 0) return;

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}-${Math.random()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
      setAvatarUrl(data.publicUrl);
      
    } catch (error: any) {
      alert(`Error uploading avatar: ${error.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const updateProfile = async () => {
    const { error } = await supabase.from('profiles').upsert({
      id: user.id,
      username,
      bio,
      avatar_url: avatarUrl,
      updated_at: new Date().toISOString(),
    });

    if (error) alert(error.message);
    else {
      alert('Profile updated successfully!');
      router.push('/'); 
    }
  };

  if (isLoading) return <div style={{ padding: '2rem', color: 'white', background: '#09090b', minHeight: '100vh' }}>Loading Profile...</div>;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <button onClick={() => router.push('/')} className={styles.backBtn}>← Back to Chat</button>
        <h1 style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>Edit Profile</h1>
        <div style={{ width: '100px' }}></div>
      </header>

      <main className={styles.main}>
        <div className={styles.avatarSection}>
          <div className={styles.avatarWrapper}>
            <img 
              src={avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id}`} 
              alt="Avatar" 
              className={styles.avatarImage} 
            />
          </div>
          <label className={styles.uploadBtn}>
            {isUploading ? 'Uploading...' : 'Change Avatar'}
            <input type="file" accept="image/*" onChange={uploadAvatar} hidden disabled={isUploading} />
          </label>
        </div>

        <div className={styles.formGroup}>
          <label>Username</label>
          <input 
            type="text" 
            value={username} 
            onChange={(e) => setUsername(e.target.value)} 
            className={styles.input}
            placeholder="Choose a username"
          />
        </div>

        <div className={styles.formGroup}>
          <label>Bio</label>
          <textarea 
            value={bio} 
            onChange={(e) => setBio(e.target.value)} 
            className={styles.textarea}
            placeholder="Tell us about yourself..."
            rows={3}
          />
        </div>

        <button onClick={updateProfile} className={styles.saveBtn}>
          Save Profile
        </button>
      </main>
    </div>
  );
}