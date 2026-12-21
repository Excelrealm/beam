'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { X, Search, Library, Users } from 'lucide-react';
import styles from './share-picker.module.css';

interface Conversation {
  id: number;
  name: string | null;
  is_group: boolean;
  participants: {
    id: string;
    username: string;
    avatar_url: string;
  }[];
}

interface Profile {
  id: string;
  username: string;
  avatar_url: string;
}

interface Props {
  currentUserId: string;
  conversations: Conversation[];
  allUsers: Profile[];
  sharedUrl: string;
  onPickConv: (convId: number) => void;
  onPickUser: (userId: string) => void;
  onSaveToLibrary: () => void;
  onCancel: () => void;
}

export default function SharePicker({
  currentUserId,
  conversations,
  allUsers,
  sharedUrl,
  onPickConv,
  onPickUser,
  onSaveToLibrary,
  onCancel,
}: Props) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  const knownDmUserIds = useMemo(() => {
    const set = new Set<string>();
    conversations.forEach((c) => {
      if (!c.is_group) {
        c.participants.forEach((p) => {
          if (p.id !== currentUserId) set.add(p.id);
        });
      }
    });
    return set;
  }, [conversations, currentUserId]);

  const newUsers = useMemo(
    () => allUsers.filter((u) => !knownDmUserIds.has(u.id) && u.id !== currentUserId),
    [allUsers, knownDmUserIds, currentUserId]
  );

  const convName = (c: Conversation) => {
    if (c.is_group) return c.name || 'Group';
    return c.participants.find((p) => p.id !== currentUserId)?.username || 'Unknown';
  };
  const convAvatar = (c: Conversation) => {
    if (c.is_group) return null;
    const other = c.participants.find((p) => p.id !== currentUserId);
    return other?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${other?.id}`;
  };

  const filteredConversations = useMemo(() => {
    if (!query.trim()) return conversations;
    const q = query.toLowerCase();
    return conversations.filter((c) => convName(c).toLowerCase().includes(q));
  }, [conversations, query]);

  const filteredUsers = useMemo(() => {
    if (!query.trim()) return newUsers;
    const q = query.toLowerCase();
    return newUsers.filter((u) => u.username.toLowerCase().includes(q));
  }, [newUsers, query]);

  const handlePickConv = async (convId: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await onPickConv(convId);
    } finally {
      setBusy(false);
    }
  };

  const handlePickUser = async (userId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await onPickUser(userId);
    } finally {
      setBusy(false);
    }
  };

  const nothingLoaded = conversations.length === 0 && allUsers.length === 0;
  const nothingMatched = filteredConversations.length === 0 && filteredUsers.length === 0;

  return (
    <div className={styles.overlay} onClick={onCancel}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Send to…</h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onCancel}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.linkPreview}>
          <div className={styles.linkBadge}>🔗</div>
          <span className={styles.linkText}>{sharedUrl}</span>
        </div>

        <div className={styles.searchBox}>
          <Search size={15} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search conversations or people…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className={styles.list}>
          {filteredConversations.length > 0 && (
            <>
              <div className={styles.sectionLabel}>Chats</div>
              {filteredConversations.map((c) => {
                const name = convName(c);
                const avatar = convAvatar(c);
                return (
                  <button
                    key={`conv-${c.id}`}
                    type="button"
                    className={styles.row}
                    onClick={() => handlePickConv(c.id)}
                    disabled={busy}
                  >
                    {avatar ? (
                      <img src={avatar} alt="" className={styles.avatar} />
                    ) : (
                      <div className={styles.avatarPlaceholder}>
                        {name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className={styles.rowText}>
                      <span className={styles.rowName}>{name}</span>
                      <span className={styles.rowSub}>
                        {c.is_group ? `${c.participants.length} members` : 'Direct Message'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </>
          )}

          {filteredUsers.length > 0 && (
            <>
              <div className={styles.sectionLabel}>
                <Users size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Start new chat
              </div>
              {filteredUsers.map((u) => (
                <button
                  key={`user-${u.id}`}
                  type="button"
                  className={styles.row}
                  onClick={() => handlePickUser(u.id)}
                  disabled={busy}
                >
                  <img
                    src={u.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${u.id}`}
                    alt=""
                    className={styles.avatar}
                  />
                  <div className={styles.rowText}>
                    <span className={styles.rowName}>{u.username}</span>
                    <span className={styles.rowSub}>New conversation</span>
                  </div>
                </button>
              ))}
            </>
          )}

          {nothingMatched && (
            <div className={styles.empty}>
              {nothingLoaded
                ? 'Loading conversations…'
                : query
                  ? `No matches for “${query}”`
                  : 'No conversations or people yet. Invite a friend first.'}
            </div>
          )}
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            className={styles.libraryBtn}
            onClick={onSaveToLibrary}
            disabled={busy}
          >
            <Library size={14} /> Save to Library instead
          </button>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}