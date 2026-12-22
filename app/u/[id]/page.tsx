'use client';

import { useEffect, useState, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ArrowLeft, Edit3, X } from 'lucide-react';
import styles from './profile-view.module.css';

const supabase = createClient();

interface ProfileData {
  id: string;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
}

function ProfileViewContent() {
  const params = useParams();
  const router = useRouter();
  const targetId = params.id as string;

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [alias, setAlias] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [nicknameSaving, setNicknameSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push(`/login?next=${encodeURIComponent(`/u/${targetId}`)}`);
        return;
      }
      setCurrentUser(session.user);

      const { data } = await supabase
        .from('profiles')
        .select('id, username, avatar_url, bio')
        .eq('id', targetId)
        .single();

      if (!data) {
        setNotFound(true);
        setIsLoading(false);
        return;
      }
      setProfile(data as ProfileData);

      if (session.user.id !== targetId) {
        const { data: aliasData } = await supabase
          .from('contact_aliases')
          .select('alias')
          .eq('owner_id', session.user.id)
          .eq('contact_id', targetId)
          .maybeSingle();
        if (aliasData) {
          setAlias(aliasData.alias);
          setNicknameInput(aliasData.alias);
        }
      }
      setIsLoading(false);
    };
    load();
  }, [targetId, router]);

  const openNicknameModal = () => {
    setNicknameInput(alias || '');
    setNicknameOpen(true);
  };

  const saveNickname = async () => {
    if (!currentUser || !profile) return;
    const trimmed = nicknameInput.trim();
    setNicknameSaving(true);

    if (!trimmed) {
      await supabase
        .from('contact_aliases')
        .delete()
        .eq('owner_id', currentUser.id)
        .eq('contact_id', profile.id);
      setAlias(null);
      setNicknameOpen(false);
      setNicknameSaving(false);
      return;
    }

    const { error } = await supabase
      .from('contact_aliases')
      .upsert(
        { owner_id: currentUser.id, contact_id: profile.id, alias: trimmed },
        { onConflict: 'owner_id,contact_id' }
      );

    setNicknameSaving(false);
    if (error) {
      alert('Could not save nickname: ' + error.message);
      return;
    }
    setAlias(trimmed);
    setNicknameOpen(false);
  };

  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.card}>
          <p className={styles.status}>Loading…</p>
        </div>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className={styles.container}>
        <div className={styles.card}>
          <p className={styles.status}>This user does not exist.</p>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => router.push('/')}
          >
            Back to Beam
          </button>
        </div>
      </div>
    );
  }

  const isMe = currentUser?.id === profile.id;
  const displayName = alias || profile.username || 'Unknown';
  const avatarUrl =
    profile.avatar_url ||
    `https://api.dicebear.com/7.x/bottts/svg?seed=${profile.id}`;

  return (
    <div className={styles.container}>
      <div className={styles.topBar}>
        <button
          type="button"
          className={styles.backBtn}
          onClick={() => router.back()}
          aria-label="Back"
        >
          <ArrowLeft size={16} /> Back
        </button>
        {isMe && (
          <button
            type="button"
            className={styles.editBtn}
            onClick={() => router.push('/profile')}
          >
            <Edit3 size={14} /> Edit
          </button>
        )}
      </div>

      <div className={styles.card}>
        <img src={avatarUrl} alt="" className={styles.avatar} />
        <h1 className={styles.name}>{displayName}</h1>
        {!isMe && alias && profile.username && (
          <p className={styles.realName}>Real name: {profile.username}</p>
        )}
        {profile.bio && <p className={styles.bio}>{profile.bio}</p>}

        {isMe ? (
          <p className={styles.youBadge}>This is you</p>
        ) : (
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={openNicknameModal}
          >
            {alias ? 'Change nickname' : 'Set nickname'}
          </button>
        )}
      </div>

      {nicknameOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setNicknameOpen(false)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Set nickname</h2>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setNicknameOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <p className={styles.modalHint}>
              Only you will see this name. Leave empty to use their real name.
            </p>
            <input
              type="text"
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              className={styles.input}
              placeholder={`Current: ${profile.username || 'Unknown'}`}
              autoFocus
            />
            <div className={styles.modalButtons}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setNicknameOpen(false)}
                disabled={nicknameSaving}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={saveNickname}
                disabled={nicknameSaving}
              >
                {nicknameSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProfileViewPage() {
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
      <ProfileViewContent />
    </Suspense>
  );
}