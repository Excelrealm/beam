'use client';

import { useRef, useState } from 'react';
import YouTubePlayer from '@/components/YouTubePlayer';
import styles from './VideoMessage.module.css';

const PICKER_EMOJIS = [
  '👍', '❤️', '😂', '😮', '😢', '🔥', '🙏', '👏', '🎉', '😍',
  '🤔', '😎', '🥰', '😭', '🤯', '😡', '🤮', '🤝', '💯', '👀',
];

export interface VideoMsgLike {
  id: number | string;
  created_at?: string | null;
  content: string | null;
  video_id: string;
  clip_start: number | null;
  clip_end: number | null;
  user_id: string;
  reactions?: Record<string, string[]> | null;
  deleted_for_everyone?: boolean | null;
}

interface Props {
  message: VideoMsgLike;
  isMe: boolean;
  isGroup: boolean;
  senderName?: string | null;
  currentUserId: string;
  onTimeUpdate?: (messageId: string | number, seconds: number) => void;
  onOpenMenu: (x: number, y: number, message: any) => void;
  onToggleReaction: (message: any, emoji: string) => void;
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function fmtMsgTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function VideoMessage({
  message,
  isMe,
  isGroup,
  senderName,
  currentUserId,
  onTimeUpdate,
  onOpenMenu,
  onToggleReaction,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const longPressTimer = useRef<number | null>(null);

  const isClip = message.clip_start !== null && message.clip_end !== null;
  const reactions = message.reactions || {};
  const entries = Object.entries(reactions).filter(
    ([, ids]) => Array.isArray(ids) && ids.length > 0
  );
  const timeLabel = fmtMsgTime(message.created_at);

  const openPicker = () => {
    if (hideTimer.current) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
    setPickerOpen(true);
  };

  const scheduleClosePicker = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setPickerOpen(false);
      hideTimer.current = null;
    }, 150);
  };

  const startLongPress = (x: number, y: number) => {
    longPressTimer.current = window.setTimeout(() => {
      onOpenMenu(x, y, message);
      longPressTimer.current = null;
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  return (
    <div
      className={`${styles.wrap} ${isMe ? styles.wrapMe : styles.wrapOther}`}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu(e.clientX, e.clientY, message);
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) startLongPress(t.clientX, t.clientY);
      }}
      onTouchMove={cancelLongPress}
      onTouchEnd={cancelLongPress}
      onTouchCancel={cancelLongPress}
    >
      {!isMe && isGroup && senderName && (
        <span className={styles.senderName}>
          {senderName}
          {timeLabel && <span className={styles.senderTime}> · {timeLabel}</span>}
        </span>
      )}

      <div
        className={styles.card}
        onMouseEnter={openPicker}
        onMouseLeave={scheduleClosePicker}
      >
        <div className={styles.videoWrap}>
          <YouTubePlayer
            videoId={message.video_id}
            start={message.clip_start}
            end={message.clip_end}
            clipLabel={
              isClip
                ? `${fmt(message.clip_start!)} - ${fmt(message.clip_end!)}`
                : null
            }
            showPiPButton
            onTimeUpdate={(t) => onTimeUpdate?.(message.id, t)}
          />

          <button
            type="button"
            className={styles.moreBtn}
            aria-label="Video options"
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              onOpenMenu(r.left, r.bottom + 6, message);
            }}
          >
            ⋮
          </button>
        </div>

        <div
          className={styles.footer}
          onMouseEnter={openPicker}
          onMouseLeave={scheduleClosePicker}
        >
          <div className={styles.caption}>
            {isClip && (
              <span className={styles.clipBadge}>
                {fmt(message.clip_start!)} - {fmt(message.clip_end!)}
              </span>
            )}
            {message.content && (
              <span className={styles.captionText}>{message.content}</span>
            )}
          </div>

          <div className={styles.footerRight}>
            {timeLabel && <span className={styles.msgTime}>{timeLabel}</span>}
            <button
              type="button"
              className={styles.reactBtn}
              title="React"
              onClick={(e) => {
                e.stopPropagation();
                setPickerOpen((v) => !v);
              }}
            >
              😊
            </button>
          </div>
        </div>

        {pickerOpen && (
          <div
            className={styles.pickerBar}
            onMouseEnter={openPicker}
            onMouseLeave={scheduleClosePicker}
          >
            {PICKER_EMOJIS.map((emoji) => {
              const active = (reactions[emoji] || []).includes(currentUserId);
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`${styles.pickerEmoji} ${active ? styles.pickerEmojiActive : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReaction(message, emoji);
                  }}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        )}

        {entries.length > 0 && (
          <div className={styles.reactionRow}>
            {entries.map(([emoji, ids]) => {
              const mine = ids.includes(currentUserId);
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`${styles.pill} ${mine ? styles.pillMine : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReaction(message, emoji);
                  }}
                >
                  <span>{emoji}</span>
                  <span className={styles.pillCount}>{ids.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}