'use client';

import { Fragment, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import YouTubePlayer from '@/components/YouTubePlayer';
import ClipRangeSlider from '@/components/ClipRangeSlider';
import VideoMessage from '@/components/VideoMessage';
import InstallPrompt from '@/components/install-prompt';
import SharePicker from '@/components/share-picker';
import DateCalendar from '@/components/date-calendar';
import { useMiniPlayer } from '@/components/mini-player';
import { useRouter } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import styles from './page.module.css';
import { useVideoMeta, getYouTubeThumbnail } from '@/lib/video-meta';
import { getYouTubeId } from '@/lib/youtube';

const supabase = createClient();
const MENU_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🙏'];

interface Message {
  id: number | string;
  created_at?: string;
  content: string | null;
  video_id: string | null;
  clip_start: number | null;
  clip_end: number | null;
  user_id: string;
  conversation_id: number;
  reactions?: Record<string, string[]> | null;
  deleted_for_everyone?: boolean | null;
}
interface Profile {
  id: string;
  username: string;
  avatar_url: string;
  show_online?: boolean;
  send_read_receipts?: boolean;
  theme?: string;
  chat_wallpaper_url?: string | null;
}
interface Participant extends Profile {
  last_read_at?: string | null;
}
interface LastMessage {
  content: string | null;
  videoId: string | null;
  clipStart: number | null;
  clipEnd: number | null;
  createdAt: string | null;
  userId: string | null;
}
interface Conversation {
  id: number;
  name: string | null;
  is_group: boolean;
  invite_code: string;
  created_at?: string;
  participants: Participant[];
  lastReadAt?: string | null;
  unreadCount?: number;
  lastMessage?: LastMessage | null;
}
interface Story {
  id: number;
  image_url: string | null;
  user_id: string;
  kind?: string | null;
  video_id?: string | null;
  clip_start?: number | null;
  clip_end?: number | null;
  caption?: string | null;
  expires_at?: string | null;
  storage_path?: string | null;
  profiles: { username: string; avatar_url: string };
}
interface StoryComment {
  id: number;
  content: string;
  user_id: string;
  profiles: { username: string; avatar_url: string };
}
interface OnlineUser {
  user_id: string;
  username: string;
}

const THEMES = [
  { id: 'dark', label: 'Dark', bg: '#09090b', accent: '#3b82f6' },
  { id: 'midnight', label: 'Midnight', bg: '#071226', accent: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', bg: '#04140e', accent: '#10b981' },
  { id: 'violet', label: 'Violet', bg: '#0d0716', accent: '#8b5cf6' },
  { id: 'rose', label: 'Rose', bg: '#15070c', accent: '#f43f5e' },
  { id: 'light', label: 'Light', bg: '#f5f5f7', accent: '#2563eb' },
];

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatRelativeTime(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso).getTime();
  if (!Number.isFinite(d)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - d) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatMsgTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDateDivider(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const now = new Date();
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function dateKeyOf(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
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

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      const d = v.duration;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) ? d : 0);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    v.src = url;
  });
}

async function captureTabFrame(): Promise<string | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia)
      return null;
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((r) => setTimeout(r, 250));
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stream.getTracks().forEach((t) => t.stop());
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export default function ChatPage() {
  const router = useRouter();
  const { playMini } = useMiniPlayer();
  const [user, setUser] = useState<any>(null);
  const [myProfile, setMyProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    []
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState<string>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return window.localStorage.getItem('beam:theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem('beam:sound') !== '0';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const playBeep = useCallback(() => {
    try {
      const AudioCtx =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
      setTimeout(() => {
        try {
          ctx.close();
        } catch {}
      }, 300);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      if (window.localStorage.getItem('beam:sidebar-collapsed') === '1') {
        setIsSidebarCollapsed(true);
      }
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('beam:sidebar-collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const activeConvRef = useRef<Conversation | null>(null);
  const isMobileChatOpenRef = useRef(false);
  useEffect(() => {
    activeConvRef.current = activeConv;
  }, [activeConv]);
  useEffect(() => {
    isMobileChatOpenRef.current = isMobileChatOpen;
  }, [isMobileChatOpen]);

  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<Profile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [isCreatingChat, setIsCreatingChat] = useState(false);

  const [stories, setStories] = useState<Story[]>([]);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [storyComments, setStoryComments] = useState<StoryComment[]>([]);
  const [newStoryComment, setNewStoryComment] = useState('');
  const [activeStoryLikes, setActiveStoryLikes] = useState<number>(0);
  const [hasLiked, setHasLiked] = useState<boolean>(false);

  const [newMessage, setNewMessage] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [composeStart, setComposeStart] = useState('');
  const [composeEnd, setComposeEnd] = useState('');
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastConvIdRef = useRef<number | string | null>(null);

  const [mySections, setMySections] = useState<any[]>([]);
  const [aliases, setAliases] = useState<Record<string, string>>({});

  const [clipModalOpen, setClipModalOpen] = useState(false);
  const [clipVideoId, setClipVideoId] = useState<string | null>(null);
  const [clipStart, setClipStart] = useState('0:00');
  const [clipEnd, setClipEnd] = useState('0:30');
  const [clipComment, setClipComment] = useState('');
  const [clipSectionId, setClipSectionId] = useState('');
  const [clipCurrentTime, setClipCurrentTime] = useState(0);
  const [clipDuration, setClipDuration] = useState(0);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    message: Message | null;
  } | null>(null);

  const messageTimesRef = useRef<Record<string, number>>({});
  const [snapshotTarget, setSnapshotTarget] = useState<{
    videoId: string;
    time: number;
  } | null>(null);
  const [snapshotNote, setSnapshotNote] = useState('');
  const [snapshotSaving, setSnapshotSaving] = useState(false);

  // Share target
  const [pendingShareUrl, setPendingShareUrl] = useState<string | null>(null);
  const [sharePickerUsers, setSharePickerUsers] = useState<Profile[]>([]);

  // Date calendar
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarInitialDate, setCalendarInitialDate] = useState<Date>(() => new Date());
  const dateDividerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const sendButtonRef = useRef<HTMLButtonElement>(null);

  const previewVideoId = getYouTubeId(videoUrl.trim());
  const previewMeta = useVideoMeta(previewVideoId);
  const clipMeta = useVideoMeta(clipVideoId);
  const snapshotMeta = useVideoMeta(snapshotTarget?.videoId || null);

  const composeStartSec =
    composeStart.trim() === ''
      ? null
      : Number.isFinite(parseTime(composeStart))
        ? parseTime(composeStart)
        : null;
  const composeEndSec =
    composeEnd.trim() === ''
      ? null
      : Number.isFinite(parseTime(composeEnd))
        ? parseTime(composeEnd)
        : null;

  const clipStartSec = Number.isFinite(parseTime(clipStart))
    ? parseTime(clipStart)
    : null;
  const clipEndSec = Number.isFinite(parseTime(clipEnd))
    ? parseTime(clipEnd)
    : null;

  // Set of date keys that have messages (for calendar highlighting)
  const messageDateKeys = useMemo(() => {
    const set = new Set<string>();
    messages.forEach((m) => {
      const k = dateKeyOf(m.created_at);
      if (k) set.add(k);
    });
    return set;
  }, [messages]);

  useEffect(() => {
    setPreviewCurrentTime(0);
    setPreviewDuration(0);
  }, [previewVideoId]);

  useEffect(() => {
    setClipCurrentTime(0);
    setClipDuration(0);
  }, [clipVideoId]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  useEffect(() => {
    const total = conversations.reduce(
      (sum, c) => sum + (c.unreadCount || 0),
      0
    );
    if (typeof document !== 'undefined') {
      document.title = total > 0 ? `(${total}) Beam` : 'Beam';
    }
  }, [conversations]);

  useEffect(() => {
    if (!calendarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [calendarOpen]);

  // PWA Share Target
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const shared = params.get('share');
      if (shared) {
        setPendingShareUrl(decodeURIComponent(shared));
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!pendingShareUrl || !user) return;
    supabase
      .from('profiles')
      .select('id, username, avatar_url')
      .neq('id', user.id)
      .then(({ data }) => {
        if (data) setSharePickerUsers(data);
      });
  }, [pendingShareUrl, user]);

  const cleanShareUrl = () => {
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {}
  };

  const scrollToSendButton = () => {
    setTimeout(() => {
      try {
        sendButtonRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      } catch {}
    }, 400);
  };

  const handleSharePickConv = async (convId: number) => {
    if (!pendingShareUrl) return;
    const conv = conversations.find((c) => c.id === convId);
    if (!conv) return;
    setActiveConv(conv);
    setVideoUrl(pendingShareUrl);
    setPendingShareUrl(null);
    cleanShareUrl();
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setIsMobileChatOpen(true);
    }
    scrollToSendButton();
  };

  const handleSharePickUser = async (userId: string) => {
    if (!pendingShareUrl || !user) return;

    const existing = conversations.find(
      (c) => !c.is_group && c.participants.some((p) => p.id === userId)
    );
    if (existing) {
      await handleSharePickConv(existing.id);
      return;
    }

    const { data, error } = await supabase.rpc('create_conversation', {
      participant_ids: [userId],
      group_name: null,
    });
    if (error) {
      alert('Could not create chat: ' + error.message);
      return;
    }
    if (data) {
      await fetchConversations();
      const { data: newConv } = await supabase
        .from('conversations')
        .select(
          '*, conversation_participants(last_read_at, profiles(id, username, avatar_url, show_online, send_read_receipts))'
        )
        .eq('id', data)
        .single();
      if (newConv) {
        const conv: Conversation = {
          id: newConv.id,
          name: newConv.name,
          is_group: newConv.is_group,
          invite_code: newConv.invite_code,
          participants: newConv.conversation_participants
            .map((p: any) =>
              p.profiles ? { ...p.profiles, last_read_at: p.last_read_at } : null
            )
            .filter(Boolean),
          unreadCount: 0,
          lastMessage: null,
        };
        setActiveConv(conv);
        setVideoUrl(pendingShareUrl);
        setPendingShareUrl(null);
        cleanShareUrl();
        if (typeof window !== 'undefined' && window.innerWidth <= 960) {
          setIsMobileChatOpen(true);
        }
        scrollToSendButton();
      }
    }
  };

  const handleShareSaveToLibrary = async () => {
    if (!pendingShareUrl || !user) return;
    const videoId = getYouTubeId(pendingShareUrl);
    if (!videoId) {
      alert('That link is not a valid YouTube video.');
      return;
    }
    const { error } = await supabase.from('saved_clips').insert({
      user_id: user.id,
      video_id: videoId,
      clip_start: null,
      clip_end: null,
      content: null,
      section_id: null,
    });
    if (error) {
      alert('Could not save: ' + error.message);
      return;
    }
    showToast('Saved to Library');
    setPendingShareUrl(null);
    cleanShareUrl();
  };

  const handleShareCancel = () => {
    setPendingShareUrl(null);
    cleanShareUrl();
  };

  const openCalendarFromDate = (iso?: string | null) => {
    if (!iso) return;
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return;
    setCalendarInitialDate(d);
    setCalendarOpen(true);
  };

  const jumpToDate = (date: Date) => {
    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    setCalendarOpen(false);
    setTimeout(() => {
      const el = dateDividerRefs.current[key];
      if (el) {
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch {}
      }
    }, 80);
  };

  const isChatVisibleNow = useCallback((convId: number) => {
    if (
      typeof document === 'undefined' ||
      document.visibilityState !== 'visible'
    )
      return false;
    if (activeConvRef.current?.id !== convId) return false;
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      return isMobileChatOpenRef.current;
    }
    return true;
  }, []);

  const markConversationRead = useCallback(
    async (convId: number) => {
      if (!user) return;
      const nowIso = new Date().toISOString();
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                unreadCount: 0,
                lastReadAt: nowIso,
                participants: c.participants.map((p) =>
                  p.id === user.id ? { ...p, last_read_at: nowIso } : p
                ),
              }
            : c
        )
      );
      setActiveConv((prev) =>
        prev && prev.id === convId
          ? {
              ...prev,
              unreadCount: 0,
              lastReadAt: nowIso,
              participants: prev.participants.map((p) =>
                p.id === user.id ? { ...p, last_read_at: nowIso } : p
              ),
            }
          : prev
      );
      try {
        await supabase
          .from('conversation_participants')
          .update({ last_read_at: nowIso })
          .eq('conversation_id', convId)
          .eq('user_id', user.id);
      } catch {}
    },
    [user]
  );

  const fetchConversationsRef = useRef<(() => void) | null>(null);

  const bumpConversationWithMessage = useCallback(
    (newMsg: Message) => {
      if (!user) return;
      setConversations((prev) => {
        const exists = prev.find((c) => c.id === newMsg.conversation_id);
        if (!exists) {
          fetchConversationsRef.current?.();
          return prev;
        }
        const isMine = newMsg.user_id === user.id;
        const viewing = isChatVisibleNow(newMsg.conversation_id);
        if (!isMine && !viewing && soundEnabledRef.current) playBeep();
        const updated = prev.map((c) => {
          if (c.id !== newMsg.conversation_id) return c;
          const nextUnread = isMine || viewing ? 0 : (c.unreadCount || 0) + 1;
          return {
            ...c,
            unreadCount: nextUnread,
            lastMessage: {
              content: newMsg.content,
              videoId: newMsg.video_id,
              clipStart: newMsg.clip_start,
              clipEnd: newMsg.clip_end,
              createdAt: newMsg.created_at || new Date().toISOString(),
              userId: newMsg.user_id,
            },
          };
        });
        const target = updated.find((c) => c.id === newMsg.conversation_id);
        if (!target) return updated;
        return [target, ...updated.filter((c) => c.id !== newMsg.conversation_id)];
      });
      if (
        isChatVisibleNow(newMsg.conversation_id) &&
        newMsg.user_id !== user.id
      ) {
        markConversationRead(newMsg.conversation_id);
      }
    },
    [user, isChatVisibleNow, markConversationRead, playBeep]
  );

  const fetchConversations = useCallback(async () => {
    if (!user) return;
    const [{ data, error }, { data: summaries }] = await Promise.all([
      supabase
        .from('conversations')
        .select(
          `id, name, is_group, invite_code, created_at, conversation_participants (user_id, last_read_at, profiles (id, username, avatar_url, show_online, send_read_receipts))`
        )
        .order('created_at', { ascending: false }),
      supabase.rpc('get_conversation_summaries'),
    ]);
    if (error) {
      console.error('Error fetching conversations:', error);
      return;
    }
    if (data) {
      const summaryMap = new Map<number, any>();
      if (Array.isArray(summaries)) {
        summaries.forEach((s: any) =>
          summaryMap.set(Number(s.conversation_id), s)
        );
      }
      const formattedConvs: Conversation[] = data.map((c: any) => {
        const sum = summaryMap.get(Number(c.id));
        const hasLast =
          sum &&
          (sum.last_message_at ||
            sum.last_message_content ||
            sum.last_message_video_id);
        return {
          id: c.id,
          name: c.name,
          is_group: c.is_group,
          invite_code: c.invite_code,
          created_at: c.created_at,
          participants: c.conversation_participants
            .map((p: any) =>
              p.profiles ? { ...p.profiles, last_read_at: p.last_read_at } : null
            )
            .filter(Boolean),
          lastReadAt: sum?.last_read_at ?? null,
          unreadCount: Number(sum?.unread_count ?? 0),
          lastMessage: hasLast
            ? {
                content: sum.last_message_content ?? null,
                videoId: sum.last_message_video_id ?? null,
                clipStart: sum.last_message_clip_start ?? null,
                clipEnd: sum.last_message_clip_end ?? null,
                createdAt: sum.last_message_at ?? null,
                userId: sum.last_message_user_id ?? null,
              }
            : null,
        };
      });
      formattedConvs.sort((a, b) => {
        const ta = a.lastMessage?.createdAt
          ? new Date(a.lastMessage.createdAt).getTime()
          : a.created_at
            ? new Date(a.created_at).getTime()
            : 0;
        const tb = b.lastMessage?.createdAt
          ? new Date(b.lastMessage.createdAt).getTime()
          : b.created_at
            ? new Date(b.created_at).getTime()
            : 0;
        return tb - ta;
      });
      setConversations(formattedConvs);

      let targetConvId: number | null = null;
      if (typeof window !== 'undefined') {
        try {
          const params = new URLSearchParams(window.location.search);
          const convStr = params.get('conv');
          if (convStr) {
            const parsed = Number(convStr);
            if (Number.isFinite(parsed)) targetConvId = parsed;
          }
        } catch {}
      }
      if (targetConvId) {
        const target = formattedConvs.find((c) => c.id === targetConvId);
        if (target) {
          setActiveConv(target);
          try {
            window.history.replaceState({}, '', window.location.pathname);
          } catch {}
          return;
        }
      }
      setActiveConv((prev) => {
        if (prev) {
          const updated = formattedConvs.find((c) => c.id === prev.id);
          return updated || prev;
        }
        return formattedConvs.length > 0 ? formattedConvs[0] : null;
      });
    }
  }, [user]);

  useEffect(() => {
    fetchConversationsRef.current = fetchConversations;
  }, [fetchConversations]);

  const fetchStories = useCallback(async () => {
    if (!user) return;
    supabase.rpc('cleanup_expired_stories').then(() => {});
    const nowIso = new Date().toISOString();
    const { data } = await supabase
      .from('stories')
      .select('*, profiles:profiles!stories_user_id_fkey(username, avatar_url)')
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false });
    if (data) setStories(data as any);
  }, [user]);

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        let next = '/';
        try {
          const search =
            typeof window !== 'undefined' ? window.location.search : '';
          if (search && new URLSearchParams(search).get('share')) {
            next = `/${search}`;
          }
        } catch {}
        if (next !== '/') {
          router.push(`/login?next=${encodeURIComponent(next)}`);
        } else {
          router.push('/login');
        }
        return;
      }
      setUser(session.user);
      setIsLoading(false);
      fetch('/api/cleanup-stories', { method: 'POST' }).catch(() => {});
      supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single()
        .then(({ data }) => {
          if (data) {
            setMyProfile(data);
            if (data.theme) {
              setTheme(data.theme);
              try {
                window.localStorage.setItem('beam:theme', data.theme);
              } catch {}
            }
          }
        });
      supabase
        .from('library_sections')
        .select('*')
        .order('name')
        .then(({ data }) => {
          if (data) setMySections(data);
        });
      supabase
        .from('contact_aliases')
        .select('contact_id, alias')
        .eq('owner_id', session.user.id)
        .then(({ data }) => {
          if (data) {
            const map: Record<string, string> = {};
            data.forEach((row: any) => { map[row.contact_id] = row.alias; });
            setAliases(map);
          }
        });
    };
    getUser();
  }, [router]);

  useEffect(() => {
    if (user) fetchConversations();
  }, [user, fetchConversations]);
  useEffect(() => {
    if (user) fetchStories();
  }, [user, fetchStories]);

  useEffect(() => {
    if (!activeConv || !user) return;
    markConversationRead(activeConv.id);
  }, [activeConv?.id, user, markConversationRead]);

  useEffect(() => {
    if (!activeConv || !user) return;
    if (
      typeof document !== 'undefined' &&
      document.visibilityState !== 'visible'
    )
      return;
    const current = conversations.find((c) => c.id === activeConv.id);
    if (current && (current.unreadCount || 0) > 0) {
      markConversationRead(activeConv.id);
    }
  }, [messages.length, activeConv?.id, user, conversations, markConversationRead]);

  useEffect(() => {
    if (!user || !myProfile) return;
    const channel = supabase.channel('global_presence', {
      config: { presence: { key: user.id } },
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const users: OnlineUser[] = [];
        Object.keys(state).forEach((key) => {
          state[key].forEach((presence: any) => {
            if (presence.username)
              users.push({
                user_id: presence.user_id,
                username: presence.username,
              });
          });
        });
        const uniqueUsers = Array.from(
          new Map(users.map((item) => [item.user_id, item])).values()
        );
        setOnlineUsers(uniqueUsers);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          if (myProfile.show_online !== false) {
            await channel.track({
              user_id: user.id,
              username: myProfile.username || 'Anonymous',
            });
          } else {
            await channel.untrack();
          }
        }
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, myProfile?.username, myProfile?.show_online]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('profiles-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        (payload) => {
          const updated = (payload.new ?? {}) as any;
          if (!updated?.id) return;
          if (updated.id === user.id) {
            setMyProfile((prev: any) =>
              prev ? { ...prev, ...updated } : updated
            );
          }
          const applyToConv = (conv: Conversation): Conversation => ({
            ...conv,
            participants: conv.participants.map((p) =>
              p.id === updated.id
                ? {
                    ...p,
                    username: updated.username ?? p.username,
                    avatar_url: updated.avatar_url ?? p.avatar_url,
                    show_online: updated.show_online ?? p.show_online,
                    send_read_receipts:
                      updated.send_read_receipts ?? p.send_read_receipts,
                  }
                : p
            ),
          });
          setConversations((prev) => prev.map(applyToConv));
          setActiveConv((prev) => (prev ? applyToConv(prev) : prev));
          setOnlineUsers((prev) =>
            prev.map((u) =>
              u.user_id === updated.id
                ? { ...u, username: updated.username ?? u.username }
                : u
            )
          );
          setAllUsers((prev) =>
            prev.map((u) =>
              u.id === updated.id
                ? {
                    ...u,
                    username: updated.username ?? u.username,
                    avatar_url: updated.avatar_url ?? u.avatar_url,
                  }
                : u
            )
          );
          setSharePickerUsers((prev) =>
            prev.map((u) =>
              u.id === updated.id
                ? {
                    ...u,
                    username: updated.username ?? u.username,
                    avatar_url: updated.avatar_url ?? u.avatar_url,
                  }
                : u
            )
          );
          setStories((prev) =>
            prev.map((s) =>
              s.user_id === updated.id
                ? {
                    ...s,
                    profiles: {
                      ...s.profiles,
                      username: updated.username ?? s.profiles.username,
                      avatar_url: updated.avatar_url ?? s.profiles.avatar_url,
                    },
                  }
                : s
            )
          );
          setActiveStory((prev) =>
            prev && prev.user_id === updated.id
              ? {
                  ...prev,
                  profiles: {
                    ...prev.profiles,
                    username: updated.username ?? prev.profiles.username,
                    avatar_url:
                      updated.avatar_url ?? prev.profiles.avatar_url,
                  },
                }
              : prev
          );
          setStoryComments((prev) =>
            prev.map((c) =>
              c.user_id === updated.id
                ? {
                    ...c,
                    profiles: {
                      ...c.profiles,
                      username: updated.username ?? c.profiles.username,
                      avatar_url: updated.avatar_url ?? c.profiles.avatar_url,
                    },
                  }
                : c
            )
          );
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('conversation_participants-realtime')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_participants' },
        (payload) => {
          const updated = payload.new as any;
          if (!updated?.conversation_id || !updated?.user_id) return;
          const apply = (conv: Conversation): Conversation => ({
            ...conv,
            participants: conv.participants.map((p) =>
              p.id === updated.user_id
                ? { ...p, last_read_at: updated.last_read_at }
                : p
            ),
          });
          setConversations((prev) =>
            prev.map((c) => (c.id === updated.conversation_id ? apply(c) : c))
          );
          setActiveConv((prev) =>
            prev && prev.id === updated.conversation_id ? apply(prev) : prev
          );
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('global-messages-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as Message;
          if (!newMsg || !newMsg.conversation_id) return;
          bumpConversationWithMessage(newMsg);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, bumpConversationWithMessage]);

  useEffect(() => {
    if (!activeConv || !user) return;
    const convId = activeConv.id;
    if (lastConvIdRef.current !== convId) {
      setMessages([]);
      lastConvIdRef.current = convId;
      messageTimesRef.current = {};
    }
    let cancelled = false;

    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', convId)
        .order('created_at', { ascending: true });
      if (error) {
        console.error('Failed to load messages:', error);
        return;
      }
      if (!cancelled && lastConvIdRef.current === convId && data) {
        setMessages(data);
      }
    };
    fetchMessages();

    const subscription = supabase
      .channel(`chat_${convId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${convId}`,
        },
        (payload) => {
          setMessages((current) =>
            current.find((m) => String(m.id) === String(payload.new.id))
              ? current
              : [...current, payload.new as Message]
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${convId}`,
        },
        (payload) => {
          const updated = payload.new as Message;
          setMessages((current) =>
            current.map((m) =>
              String(m.id) === String(updated.id) ? { ...m, ...updated } : m
            )
          );
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(subscription);
    };
  }, [activeConv?.id, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !user) return;
      fetchConversations();
      fetchStories();
      if (activeConvRef.current) {
        markConversationRead(activeConvRef.current.id);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [user, fetchConversations, fetchStories, markConversationRead]);

  const openNewChatModal = async () => {
    setNewChatModalOpen(true);
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, show_online, send_read_receipts')
      .neq('id', user.id);
    if (data) setAllUsers(data);
  };

  const handleCreateChat = async () => {
    if (selectedUsers.length === 0) return;
    if (selectedUsers.length === 1) {
      const targetId = selectedUsers[0];
      const existing = conversations.find(
        (c) => !c.is_group && c.participants.some((p) => p.id === targetId)
      );
      if (existing) {
        setActiveConv(existing);
        setNewChatModalOpen(false);
        setSelectedUsers([]);
        setGroupName('');
        setIsMobileChatOpen(true);
        return;
      }
    }
    setIsCreatingChat(true);
    const { data, error } = await supabase.rpc('create_conversation', {
      participant_ids: selectedUsers,
      group_name: selectedUsers.length > 1 ? groupName || 'New Group' : null,
    });
    if (error) {
      alert('Error creating chat: ' + error.message);
      setIsCreatingChat(false);
      return;
    }
    if (data) {
      setNewChatModalOpen(false);
      setSelectedUsers([]);
      setGroupName('');
      await fetchConversations();
      const { data: newConv } = await supabase
        .from('conversations')
        .select(
          '*, conversation_participants(last_read_at, profiles(id, username, avatar_url, show_online, send_read_receipts))'
        )
        .eq('id', data)
        .single();
      if (newConv) {
        setActiveConv({
          id: newConv.id,
          name: newConv.name,
          is_group: newConv.is_group,
          invite_code: newConv.invite_code,
          participants: newConv.conversation_participants
            .map((p: any) =>
              p.profiles ? { ...p.profiles, last_read_at: p.last_read_at } : null
            )
            .filter(Boolean),
          unreadCount: 0,
          lastMessage: null,
        });
        setIsMobileChatOpen(true);
      }
      setIsCreatingChat(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeConv) return;
    const content = newMessage.trim();
    let videoId: string | null = null;
    let startSec: number | null = null;
    let endSec: number | null = null;
    if (videoUrl.trim()) {
      videoId = getYouTubeId(videoUrl.trim());
      if (!videoId) {
        alert('Invalid YouTube link!');
        return;
      }
      const hasStart = composeStart.trim() !== '';
      const hasEnd = composeEnd.trim() !== '';
      if (hasStart !== hasEnd) {
        alert(
          'Provide both Start and End time, or leave both blank to send the full video.'
        );
        return;
      }
      if (hasStart && hasEnd) {
        const ps = parseTime(composeStart);
        const pe = parseTime(composeEnd);
        if (!Number.isFinite(ps) || !Number.isFinite(pe) || pe <= ps) {
          alert(
            'Invalid clip times. End time must be greater than start time (use M:SS).'
          );
          return;
        }
        startSec = ps;
        endSec = pe;
      }
    }
    if (!content && !videoId) return;
    const backup = { newMessage, videoUrl, composeStart, composeEnd };
    setNewMessage('');
    setVideoUrl('');
    setComposeStart('');
    setComposeEnd('');
    setPreviewCurrentTime(0);
    setPreviewDuration(0);

    const nowIso = new Date().toISOString();
    const tempId = `temp-${Date.now()}`;
    const tempMsg: Message = {
      id: tempId,
      created_at: nowIso,
      content: content || null,
      video_id: videoId,
      clip_start: startSec,
      clip_end: endSec,
      user_id: user.id,
      conversation_id: activeConv.id,
    };
    setMessages((prev) => [...prev, tempMsg]);

    const { data, error } = await supabase
      .from('messages')
      .insert({
        content: content || null,
        video_id: videoId,
        clip_start: startSec,
        clip_end: endSec,
        user_id: user.id,
        conversation_id: activeConv.id,
      })
      .select()
      .single();

    if (error) {
      console.error(error);
      alert(`Failed to send: ${error.message}`);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setNewMessage(backup.newMessage);
      setVideoUrl(backup.videoUrl);
      setComposeStart(backup.composeStart);
      setComposeEnd(backup.composeEnd);
    } else if (data) {
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        const exists = withoutTemp.some(
          (m) => String(m.id) === String(data.id)
        );
        return exists ? withoutTemp : [...withoutTemp, data];
      });
      bumpConversationWithMessage(data as Message);
    }
  };

  const saveComposeToLibrary = async () => {
    if (!user) return;
    if (!previewVideoId) {
      alert('Paste a valid YouTube link first.');
      return;
    }
    const hasStart = composeStart.trim() !== '';
    const hasEnd = composeEnd.trim() !== '';
    if (hasStart !== hasEnd) {
      alert(
        'Provide both Start and End time, or leave both blank to save the full video.'
      );
      return;
    }
    let startSec: number | null = null;
    let endSec: number | null = null;
    if (hasStart && hasEnd) {
      const ps = parseTime(composeStart);
      const pe = parseTime(composeEnd);
      if (!Number.isFinite(ps) || !Number.isFinite(pe) || pe <= ps) {
        alert(
          'Invalid clip times. End time must be greater than start time (use M:SS).'
        );
        return;
      }
      startSec = ps;
      endSec = pe;
    }
    const { error } = await supabase.from('saved_clips').insert({
      user_id: user.id,
      video_id: previewVideoId,
      clip_start: startSec,
      clip_end: endSec,
      content: newMessage.trim() || null,
      section_id: null,
    });
    if (error) {
      alert(`Failed to save: ${error.message}`);
      return;
    }
    showToast('Saved to library!');
    setVideoUrl('');
    setComposeStart('');
    setComposeEnd('');
    setNewMessage('');
    setPreviewCurrentTime(0);
    setPreviewDuration(0);
  };

  const useCurrentAsComposeStart = () => {
    setComposeStart(formatTime(previewCurrentTime));
    if (
      composeEnd.trim() === '' ||
      (Number.isFinite(parseTime(composeEnd)) &&
        parseTime(composeEnd) <= previewCurrentTime)
    ) {
      const dur =
        previewDuration > 0 ? previewDuration : previewCurrentTime + 30;
      const endVal = Math.max(
        previewCurrentTime + 1,
        Math.min(dur, previewCurrentTime + 30)
      );
      setComposeEnd(formatTime(endVal));
    }
  };

  const useCurrentAsComposeEnd = () => {
    if (previewCurrentTime <= 0) {
      setComposeStart('0:00');
      setComposeEnd('0:30');
      return;
    }
    setComposeEnd(formatTime(previewCurrentTime));
    if (
      composeStart.trim() === '' ||
      (Number.isFinite(parseTime(composeStart)) &&
        parseTime(composeStart) >= previewCurrentTime)
    ) {
      setComposeStart('0:00');
    }
  };

  const openSnapshotModal = (videoId: string, time: number) => {
    setSnapshotTarget({ videoId, time });
    setSnapshotNote('');
  };

  const saveSnapshot = async (useCapture: boolean) => {
    if (!user || !snapshotTarget) return;
    let imageDataUrl: string | null = null;
    if (useCapture) {
      imageDataUrl = await captureTabFrame();
      if (!imageDataUrl) {
        alert(
          'Could not capture tab. On mobile this is not supported; use "Save timestamp" instead.'
        );
        return;
      }
    }
    setSnapshotSaving(true);
    const meta = snapshotMeta;
    const { error } = await supabase.from('snapshots').insert({
      user_id: user.id,
      video_id: snapshotTarget.videoId,
      timestamp_seconds: Math.floor(snapshotTarget.time),
      title: meta?.title ?? null,
      channel: meta?.channel ?? null,
      thumbnail_url:
        meta?.thumbnailUrl || getYouTubeThumbnail(snapshotTarget.videoId),
      image_data_url: imageDataUrl,
      note: snapshotNote.trim() || null,
    });
    setSnapshotSaving(false);
    if (error) {
      alert(`Failed to save snapshot: ${error.message}`);
      return;
    }
    showToast('Snapshot saved to Library → Snapshots');
    setSnapshotTarget(null);
    setSnapshotNote('');
  };

  useEffect(() => {
    if (!activeStory || !user) return;
    const fetchStoryData = async () => {
      const { data: comments } = await supabase
        .from('story_comments')
        .select(
          '*, profiles:profiles!story_comments_user_id_fkey(username, avatar_url)'
        )
        .eq('story_id', activeStory.id)
        .order('created_at', { ascending: true });
      if (comments) setStoryComments(comments as any);
      const { count } = await supabase
        .from('story_likes')
        .select('*', { count: 'exact', head: true })
        .eq('story_id', activeStory.id);
      setActiveStoryLikes(count || 0);
      const { data: myLike } = await supabase
        .from('story_likes')
        .select('*')
        .eq('story_id', activeStory.id)
        .eq('user_id', user.id)
        .single();
      setHasLiked(!!myLike);
    };
    fetchStoryData();

    const subscription = supabase
      .channel(`story_comments:${activeStory.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'story_comments',
          filter: `story_id=eq.${activeStory.id}`,
        },
        async (payload) => {
          const { data: profile } = await supabase
            .from('profiles')
            .select('username, avatar_url')
            .eq('id', payload.new.user_id)
            .single();
          setStoryComments((current) =>
            current.find((c) => c.id === payload.new.id)
              ? current
              : ([...current, { ...payload.new, profiles: profile }] as any)
          );
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(subscription);
    };
  }, [activeStory, user]);

  const uploadStory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    if (file.size > 30 * 1024 * 1024) {
      alert('File too large. Max 30MB for stories.');
      return;
    }
    if (file.type.startsWith('video/')) {
      const dur = await getVideoDuration(file);
      if (dur > 120) {
        alert('Story videos must be 2 minutes or shorter.');
        return;
      }
    }
    const fileExt = file.type.startsWith('video/')
      ? 'mp4'
      : file.name.split('.').pop() || 'jpg';
    const filePath = `${user.id}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}.${fileExt}`;
    try {
      const { error: upErr } = await supabase.storage
        .from('stories')
        .upload(filePath, file);
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('stories').getPublicUrl(filePath);
      const expiresAt = new Date(
        Date.now() + 12 * 60 * 60 * 1000
      ).toISOString();
      await supabase.from('stories').insert({
        user_id: user.id,
        image_url: data.publicUrl,
        kind: 'media',
        storage_path: filePath,
        expires_at: expiresAt,
      });
      fetchStories();
    } catch (error: any) {
      alert(error.message);
    }
  };

  const toggleLike = async () => {
    if (!user || !activeStory) return;
    if (hasLiked) {
      setHasLiked(false);
      setActiveStoryLikes((p) => Math.max(0, p - 1));
      await supabase
        .from('story_likes')
        .delete()
        .match({ story_id: activeStory.id, user_id: user.id });
    } else {
      setHasLiked(true);
      setActiveStoryLikes((p) => p + 1);
      await supabase
        .from('story_likes')
        .insert({ story_id: activeStory.id, user_id: user.id });
    }
  };

  const submitStoryComment = async () => {
    if (!user || !activeStory || !newStoryComment.trim()) return;
    const commentText = newStoryComment.trim();
    setNewStoryComment('');
    await supabase
      .from('story_comments')
      .insert({ content: commentText, story_id: activeStory.id, user_id: user.id });
  };

  const openClipModal = async (
    videoId: string,
    start?: number | null,
    end?: number | null,
    comment?: string | null
  ) => {
    setClipVideoId(videoId);
    setClipStart(start !== null && start !== undefined ? formatTime(start) : '0:00');
    setClipEnd(end !== null && end !== undefined ? formatTime(end) : '0:30');
    setClipComment(comment || '');
    setClipSectionId('');
    setClipModalOpen(true);
    setContextMenu(null);
    const { data } = await supabase
      .from('library_sections')
      .select('*')
      .order('name');
    if (data) setMySections(data);
  };

  const sendClipFromModal = async () => {
    if (!user || !clipVideoId || !activeConv) {
      alert('Unable to send clip: missing chat or video.');
      return;
    }
    const ps = parseTime(clipStart);
    const pe = parseTime(clipEnd);
    if (!Number.isFinite(ps) || !Number.isFinite(pe) || pe <= ps) {
      alert('Invalid clip times. End time must be greater than start time (use M:SS).');
      return;
    }
    const content = clipComment.trim() || null;
    const convId = activeConv.id;
    setClipModalOpen(false);

    const nowIso = new Date().toISOString();
    const tempId = `temp-clip-${Date.now()}`;
    const tempMsg: Message = {
      id: tempId,
      created_at: nowIso,
      content,
      video_id: clipVideoId,
      clip_start: ps,
      clip_end: pe,
      user_id: user.id,
      conversation_id: convId,
    };
    setMessages((prev) => [...prev, tempMsg]);

    const { data, error } = await supabase
      .from('messages')
      .insert({
        content,
        video_id: clipVideoId,
        clip_start: ps,
        clip_end: pe,
        user_id: user.id,
        conversation_id: convId,
      })
      .select()
      .single();

    if (error) {
      console.error('Clip insert error:', error);
      alert(`Failed to send clip: ${error.message}`);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      return;
    }
    setMessages((prev) => {
      const withoutTemp = prev.filter((m) => m.id !== tempId);
      if (!data) return withoutTemp;
      const exists = withoutTemp.some((m) => String(m.id) === String(data.id));
      return exists ? withoutTemp : [...withoutTemp, data];
    });
    if (data) bumpConversationWithMessage(data as Message);
    showToast('Clip sent!');
  };

  const saveClipFromModal = async () => {
    if (!user || !clipVideoId) return;
    const ps = parseTime(clipStart);
    const pe = parseTime(clipEnd);
    if (!Number.isFinite(ps) || !Number.isFinite(pe) || pe <= ps) {
      alert('Invalid clip times. End time must be greater than start time (use M:SS).');
      return;
    }
    const parsedSectionId = clipSectionId === '' ? null : parseInt(clipSectionId);
    const { error } = await supabase.from('saved_clips').insert({
      user_id: user.id,
      video_id: clipVideoId,
      clip_start: ps,
      clip_end: pe,
      content: clipComment.trim() || null,
      section_id: parsedSectionId,
    });
    if (error) {
      alert(`Failed to save: ${error.message}`);
      return;
    }
    showToast('Saved to library!');
    setClipModalOpen(false);
  };

  const toggleReaction = async (msg: Message, emoji: string) => {
    if (!user || typeof msg.id === 'string') return;
    const current = msg.reactions || {};
    const list = current[emoji] || [];
    const has = list.includes(user.id);
    const nextList = has ? list.filter((id) => id !== user.id) : [...list, user.id];
    const nextReactions = { ...current };
    if (nextList.length === 0) delete nextReactions[emoji];
    else nextReactions[emoji] = nextList;

    setMessages((prev) =>
      prev.map((m) =>
        String(m.id) === String(msg.id) ? { ...m, reactions: nextReactions } : m
      )
    );
    const { error } = await supabase
      .from('messages')
      .update({ reactions: nextReactions })
      .eq('id', msg.id);
    if (error) console.error('Reaction update failed:', error);
  };

  const deleteMessage = async (msg: Message) => {
    if (!user || typeof msg.id === 'string') return;
    if (msg.user_id !== user.id) {
      alert('You can only delete your own messages.');
      return;
    }
    if (!confirm('Delete this message for everyone?')) return;
    setContextMenu(null);
    setMessages((prev) =>
      prev.map((m) =>
        String(m.id) === String(msg.id)
          ? {
              ...m,
              deleted_for_everyone: true,
              content: null,
              video_id: null,
              clip_start: null,
              clip_end: null,
              reactions: {},
            }
          : m
      )
    );
    const { error } = await supabase
      .from('messages')
      .update({
        deleted_for_everyone: true,
        content: null,
        video_id: null,
        clip_start: null,
        clip_end: null,
        reactions: {},
      })
      .eq('id', msg.id);
    if (error) {
      alert(`Failed to delete: ${error.message}`);
    } else {
      showToast('Message deleted');
    }
  };

  const copyClipLink = async (msg: Message) => {
    setContextMenu(null);
    const ok = await copyText(`${window.location.origin}/c/${msg.id}`);
    showToast(ok ? 'Clip link copied!' : 'Could not copy');
  };

  const openContextMenu = (x: number, y: number, message: Message) => {
    const menuWidth = 250;
    const menuHeight = 340;
    const safeX = Math.min(x, window.innerWidth - menuWidth - 12);
    const safeY = Math.min(y, window.innerHeight - menuHeight - 12);
    setContextMenu({ x: Math.max(8, safeX), y: Math.max(8, safeY), message });
  };

  const touchTimerRef = useRef<number | null>(null);
  const touchMsgRef = useRef<Message | null>(null);
  const startTouchPress = (e: React.TouchEvent, msg: Message) => {
    const t = e.touches[0];
    if (!t) return;
    touchMsgRef.current = msg;
    const x = t.clientX;
    const y = t.clientY;
    touchTimerRef.current = window.setTimeout(() => {
      if (touchMsgRef.current) openContextMenu(x, y, touchMsgRef.current);
      touchTimerRef.current = null;
    }, 450);
  };
  const cancelTouchPress = () => {
    if (touchTimerRef.current) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    touchMsgRef.current = null;
  };

  const copyMyLink = async () => {
    const ok = await copyText(`${window.location.origin}/invite/${user.id}`);
    showToast(ok ? 'Link copied!' : 'Could not copy — long-press to copy manually');
  };

  const copyInviteLink = async (inviteCode: string) => {
    const ok = await copyText(`${window.location.origin}/invite/${inviteCode}`);
    showToast(ok ? 'Invite link copied!' : 'Could not copy — long-press to copy manually');
  };

  const updateProfileField = async (field: string, value: any) => {
    if (!user) return;
    setMyProfile((prev: any) => ({ ...(prev || {}), [field]: value }));
    if (field === 'theme') {
      setTheme(value);
      try {
        window.localStorage.setItem('beam:theme', value);
      } catch {}
    }
    const { error } = await supabase
      .from('profiles')
      .update({ [field]: value })
      .eq('id', user.id);
    if (error) {
      showToast(`Failed to save setting: ${error.message}`);
    }
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('beam:sound', next ? '1' : '0');
      } catch {}
      soundEnabledRef.current = next;
      return next;
    });
  };

  const displayNameFor = useCallback(
    (userId?: string | null, fallback?: string | null) => {
      if (!userId) return fallback || 'Unknown';
      return aliases[userId] || fallback || 'Unknown';
    },
    [aliases]
  );


  const getReadStatus = (msg: Message) => {
    if (!user || msg.user_id !== user.id) return null;
    if (typeof msg.id === 'string' && msg.id.startsWith('temp-')) {
      return { text: 'Sending…', seen: false, pending: true };
    }
    const others = (activeConv?.participants || []).filter(
      (p) => p && p.id !== user.id
    );
    if (others.length === 0) return { text: 'Sent', seen: false, pending: false };
    const msgTime = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
    const readers = others.filter((p) => {
      if (p.send_read_receipts === false) return false;
      if (!p.last_read_at) return false;
      return new Date(p.last_read_at).getTime() >= msgTime;
    });
    if (activeConv?.is_group) {
      return readers.length > 0
        ? { text: `Seen by ${readers.length}`, seen: true, pending: false }
        : { text: 'Sent', seen: false, pending: false };
    }
    return readers.length > 0
      ? { text: 'Seen', seen: true, pending: false }
      : { text: 'Sent', seen: false, pending: false };
  };

  if (isLoading) return <div className={styles.loadingScreen}>Loading Beam...</div>;

  const activeOther = activeConv?.participants.filter(Boolean).find((p) => p.id !== user.id);
  const activeConvName = activeConv?.is_group
  ? activeConv.name
  : displayNameFor(activeOther?.id, activeOther?.username) || 'Unknown User';
  const activeConvAvatar = activeConv?.is_group
    ? null
    : activeOther?.avatar_url ||
      `https://api.dicebear.com/7.x/bottts/svg?seed=${activeOther?.id}`;

  const previewStartSec = composeStartSec;
  const previewEndSec = composeEndSec;
  const isComposingClip =
    previewVideoId && (composeStartSec !== null || composeEndSec !== null);

  const buildPreviewText = (conv: Conversation) => {
    if (conv.lastMessage) {
      const lm = conv.lastMessage;
      const isMine = lm.userId === user?.id;
      const senderUser = conv.participants.find((p) => p.id === lm.userId);
      const sender = isMine
        ? 'You'
        : displayNameFor(senderUser?.id, senderUser?.username) ||
          (conv.is_group ? 'Someone' : '');
      let body = '';
      if (lm.videoId) {
        const clipPart =
          lm.clipStart !== null && lm.clipEnd !== null
            ? ` ${formatTime(lm.clipStart)}–${formatTime(lm.clipEnd)}`
            : '';
        body = `🎬${clipPart}${lm.content ? ` · ${lm.content}` : ''}`;
      } else {
        body = lm.content || '';
      }
      const prefix =
        conv.is_group && sender ? `${sender}: ` : isMine ? 'You: ' : '';
      return `${prefix}${body}`;
    }
    return conv.is_group ? `${conv.participants.length} members` : 'Direct Message';
  };

  return (
    <div className={styles.layout} data-theme={theme}>
      <aside
        className={`${styles.sidebar} ${isSidebarCollapsed ? styles.sidebarCollapsed : ''} ${isMobileChatOpen ? styles.mobileHidden : ''}`}
      >
        <div className={styles.sidebarTop}>
          <div className={styles.brand}>
            <span>⚡</span> Beam
          </div>

          <div className={styles.profileCard} onClick={() => router.push('/profile')}>
            <img
              src={
                myProfile?.avatar_url ||
                `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id}`
              }
              className={styles.avatar}
              alt="Profile"
            />
            <div className={styles.profileInfo}>
              <h3>{myProfile?.username || 'User'}</h3>
              <p>View Profile</p>
            </div>
          </div>

          <button type="button" className={styles.copyLinkBtn} onClick={copyMyLink}>
            🔗 Copy My Chat Link
          </button>

          <div>
            <div className={styles.sectionTitle}>Stories</div>
            <div className={styles.storyBar}>
              <label className={styles.addStory}>
                <div className={styles.addStoryCircle}>+</div>
                <span>Add</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={uploadStory}
                  hidden
                />
              </label>
              {stories.map((story) => (
                <div
                  key={story.id}
                  className={styles.storyItem}
                  onClick={() => setActiveStory(story)}
                >
                  <div className={styles.storyRing}>
                    <img
                      src={
                        story.profiles?.avatar_url ||
                        `https://api.dicebear.com/7.x/bottts/svg?seed=${story.user_id}`
                      }
                      alt=""
                    />
                  </div>
                  <span>{story.profiles?.username?.substring(0, 8)}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.sectionTitle}>Online — {onlineUsers.length}</div>
            <div className={styles.onlineList}>
              {onlineUsers.map((u) => (
                <div
                  key={u.user_id}
                  className={styles.onlineUser}
                  onClick={() => router.push(`/u/${u.user_id}`)}
                  style={{ cursor: 'pointer' }}
                  title={`View ${displayNameFor(u.user_id, u.username)}`}
                >
                  <div className={styles.onlineDot}></div>
                  <span>
                    {displayNameFor(u.user_id, u.username)}{' '}
                    {u.user_id === user?.id && '(You)'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.messagesSection}>
          <div className={styles.sectionHeaderRow}>
            <div className={styles.sectionTitle}>Messages</div>
            <button
              type="button"
              onClick={openNewChatModal}
              className={styles.newChatBtn}
              aria-label="New chat"
            >
              +
            </button>
          </div>

          <div className={styles.convList}>
            {conversations.map((conv) => {
              const isDm = !conv.is_group;
              const otherUser = conv.participants
                .filter(Boolean)
                .find((p) => p.id !== user.id);
              const displayName = isDm
                ? displayNameFor(otherUser?.id, otherUser?.username)
                : conv.name;
              const displayAvatar = isDm
                ? otherUser?.avatar_url ||
                  `https://api.dicebear.com/7.x/bottts/svg?seed=${otherUser?.id}`
                : null;
              const unread = conv.unreadCount || 0;
              const previewText = buildPreviewText(conv);
              const timeLabel = formatRelativeTime(conv.lastMessage?.createdAt);

              return (
                <div
                  key={conv.id}
                  className={`${styles.convItem} ${activeConv?.id === conv.id ? styles.convItemActive : ''} ${unread > 0 ? styles.convItemUnread : ''}`}
                  onClick={() => {
                    setActiveConv(conv);
                    setIsMobileChatOpen(true);
                  }}
                >
                  {isDm ? (
                    <img src={displayAvatar!} className={styles.convImg} alt="" />
                  ) : (
                    <div className={styles.convAvatar}>
                      {displayName?.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className={styles.convInfo}>
                    <div className={styles.convTopRow}>
                      <h4 className={unread > 0 ? styles.convNameUnread : undefined}>
                        {displayName}
                      </h4>
                      {timeLabel && <span className={styles.convTime}>{timeLabel}</span>}
                    </div>
                    <div className={styles.convBottomRow}>
                      <p
                        className={`${styles.convPreview} ${unread > 0 ? styles.convPreviewUnread : ''}`}
                      >
                        {previewText}
                      </p>
                      {unread > 0 && (
                        <span className={styles.unreadBadge}>
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className={styles.navLinks}>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={styles.navBtn}
          >
            ⚙️ Settings
          </button>
          <button
            type="button"
            onClick={() => router.push('/library')}
            className={styles.navBtn}
          >
            📚 Library
          </button>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className={`${styles.navBtn} ${styles.navBtnLogout} ${styles.navBtnFull}`}
          >
            🚪 Log Out
          </button>
        </div>
      </aside>

      <main
        className={`${styles.mainArea} ${!isMobileChatOpen ? styles.mobileHidden : ''}`}
      >
        <header className={styles.header}>
          <button
            type="button"
            className={styles.sidebarToggle}
            onClick={toggleSidebar}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isSidebarCollapsed}
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isSidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>

          {activeConv ? (
            <div className={styles.headerInner}>
              <button
                type="button"
                className={styles.mobileBackBtn}
                onClick={() => setIsMobileChatOpen(false)}
                aria-label="Back to chats"
              >
                ←
              </button>
              <button
                type="button"
                className={styles.headerProfileLink}
                onClick={() => {
                  if (!activeConv.is_group && activeOther?.id) {
                    router.push(`/u/${activeOther.id}`);
                  }
                }}
                disabled={activeConv.is_group}
              >
                {activeConv.is_group ? (
                  <div className={styles.convAvatar}>
                    {activeConvName?.substring(0, 2).toUpperCase()}
                  </div>
                ) : (
                  <img src={activeConvAvatar!} className={styles.headerAvatar} alt="" />
                )}
                <div className={styles.headerTitleWrap}>
                  <h2>{activeConvName}</h2>
                  {activeConv.is_group && (
                    <p>{activeConv.participants.length} members</p>
                  )}
                </div>
              </button>
              {activeConv.is_group && (
                <button
                  type="button"
                  className={styles.inviteBtn}
                  onClick={() => copyInviteLink(activeConv.invite_code)}
                >
                  Invite
                </button>
              )}
            </div>
          ) : (
            <h2 className={styles.headerEmpty}>Select a chat</h2>
          )}
        </header>

        <div
          className={styles.chatArea}
          style={
            myProfile?.chat_wallpaper_url
              ? {
                  backgroundImage: `linear-gradient(rgba(9,9,11,0.72), rgba(9,9,11,0.72)), url(${myProfile.chat_wallpaper_url})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        >
          {messages.map((msg, idx) => {
            const isMe = msg.user_id === user?.id;
            const sender = activeConv?.participants.find((p) => p.id === msg.user_id);
            const readStatus = getReadStatus(msg);
            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const showDateDivider =
              idx === 0 ||
              (!!msg.created_at &&
                !!prevMsg?.created_at &&
                new Date(msg.created_at).toDateString() !==
                  new Date(prevMsg.created_at).toDateString());
            const msgTime = formatMsgTime(msg.created_at);
            const dateKey = dateKeyOf(msg.created_at);

            const DateDivider = showDateDivider ? (
              <button
                type="button"
                ref={(el) => {
                  if (dateKey) dateDividerRefs.current[dateKey] = el;
                }}
                className={styles.dateDividerBtn}
                onClick={() => openCalendarFromDate(msg.created_at)}
              >
                <span>{formatDateDivider(msg.created_at)}</span>
              </button>
            ) : null;

            if (msg.deleted_for_everyone) {
              return (
                <Fragment key={msg.id}>
                  {DateDivider}
                  <div
                    className={`${styles.messageRow} ${isMe ? styles.messageRowMe : styles.messageRowOther}`}
                  >
                    {!isMe && activeConv?.is_group && (
                      <span className={styles.senderName}>
                        {displayNameFor(sender?.id, sender?.username)}
                      </span>
                    )}
                    <div
                      className={`${styles.bubble} ${isMe ? styles.bubbleMe : styles.bubbleOther} ${styles.deletedBubble}`}
                    >
                      <p className={styles.deletedText}>🚫 This message was deleted</p>
                    </div>
                  </div>
                </Fragment>
              );
            }

            if (msg.video_id) {
              return (
                <Fragment key={msg.id}>
                  {DateDivider}
                  <div
                    className={`${styles.messageRow} ${isMe ? styles.messageRowMe : styles.messageRowOther}`}
                  >
                    <VideoMessage
                      message={{
                        id: msg.id,
                        created_at: msg.created_at,
                        content: msg.content,
                        video_id: msg.video_id,
                        clip_start: msg.clip_start,
                        clip_end: msg.clip_end,
                        user_id: msg.user_id,
                        reactions: msg.reactions,
                        deleted_for_everyone: msg.deleted_for_everyone,
                      }}
                      isMe={isMe}
                      isGroup={!!activeConv?.is_group}
                      senderName={displayNameFor(sender?.id, sender?.username)}
                      currentUserId={user?.id || ''}
                      onTimeUpdate={(id, t) => {
                        messageTimesRef.current[String(id)] = t;
                      }}
                      onOpenMenu={(x, y, m) => openContextMenu(x, y, m)}
                      onToggleReaction={(m, emoji) => toggleReaction(m, emoji)}
                    />
                    <div className={styles.messageMetaRow}>
                      {msgTime && (
                        <span className={styles.messageTime}>{msgTime}</span>
                      )}
                      {isMe && readStatus && (
                        <span
                          className={`${styles.seenText} ${readStatus.seen ? styles.seenTextSeen : ''}`}
                        >
                          {readStatus.text}
                        </span>
                      )}
                    </div>
                  </div>
                </Fragment>
              );
            }

            const reactions = msg.reactions || {};
            const entries = Object.entries(reactions).filter(
              ([, ids]) => Array.isArray(ids) && ids.length > 0
            );

            return (
              <Fragment key={msg.id}>
                {DateDivider}
                <div
                  className={`${styles.messageRow} ${isMe ? styles.messageRowMe : styles.messageRowOther}`}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openContextMenu(e.clientX, e.clientY, msg);
                  }}
                  onTouchStart={(e) => startTouchPress(e, msg)}
                  onTouchMove={cancelTouchPress}
                  onTouchEnd={cancelTouchPress}
                  onTouchCancel={cancelTouchPress}
                >
                  {!isMe && activeConv?.is_group && (
                    <span className={styles.senderName}>
                      {displayNameFor(sender?.id, sender?.username)}
                    </span>
                  )}
                  <div
                    className={`${styles.bubble} ${isMe ? styles.bubbleMe : styles.bubbleOther}`}
                  >
                    <div className={styles.textContent}>
                      <p>{msg.content}</p>
                    </div>
                  </div>
                  {entries.length > 0 && (
                    <div className={styles.textReactionsRow}>
                      {entries.map(([emoji, ids]) => {
                        const mine = ids.includes(user?.id);
                        return (
                          <button
                            key={emoji}
                            type="button"
                            className={`${styles.reactionPill} ${mine ? styles.reactionPillMine : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleReaction(msg, emoji);
                            }}
                          >
                            <span>{emoji}</span>
                            <span className={styles.reactionCount}>{ids.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className={styles.messageMetaRow}>
                    {msgTime && (
                      <span className={styles.messageTime}>{msgTime}</span>
                    )}
                    {isMe && readStatus && (
                      <span
                        className={`${styles.seenText} ${readStatus.seen ? styles.seenTextSeen : ''}`}
                      >
                        {readStatus.text}
                      </span>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {activeConv && (
          <div className={styles.inputArea}>
            <form onSubmit={handleSendMessage} className={styles.form}>
              <input
                type="text"
                placeholder="Paste a YouTube link here..."
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className={styles.videoInputField}
              />

              {previewVideoId && (
                <div className={styles.composePreview}>
                  <div className={styles.composePreviewTop}>
                    <span className={styles.composePreviewLabel}>
                      Preview{' '}
                      {previewMeta?.title
                        ? `— ${previewMeta.title}`
                        : '— clip before sending'}
                    </span>
                    <button
                      type="button"
                      className={styles.clearComposeBtn}
                      onClick={() => {
                        setVideoUrl('');
                        setComposeStart('');
                        setComposeEnd('');
                        setPreviewCurrentTime(0);
                        setPreviewDuration(0);
                      }}
                    >
                      Clear
                    </button>
                  </div>

                  <div className={styles.composePreviewBody}>
                    <div className={styles.composeVideoWrap}>
                      <YouTubePlayer
                        videoId={previewVideoId}
                        start={previewStartSec}
                        end={previewEndSec}
                        showClipHint={previewDuration === 0}
                        onTimeUpdate={setPreviewCurrentTime}
                        onDurationChange={setPreviewDuration}
                      />
                    </div>

                    <div className={styles.composeControls}>
                      <ClipRangeSlider
                        duration={previewDuration}
                        start={composeStartSec}
                        end={composeEndSec}
                        currentTime={previewCurrentTime}
                        onChangeStart={(sec) => setComposeStart(formatTime(sec))}
                        onChangeEnd={(sec) => setComposeEnd(formatTime(sec))}
                        onReset={() => {
                          setComposeStart('');
                          setComposeEnd('');
                        }}
                      />

                      <div className={styles.composeClipRow}>
                        <div className={styles.composeTimeField}>
                          <label>Start</label>
                          <div className={styles.composeTimeInputRow}>
                            <input
                              type="text"
                              placeholder="0:00"
                              value={composeStart}
                              onChange={(e) => setComposeStart(e.target.value)}
                              className={styles.timeInput}
                            />
                            <button
                              type="button"
                              className={styles.useCurrentBtn}
                              onClick={useCurrentAsComposeStart}
                            >
                              Use current
                            </button>
                          </div>
                        </div>
                        <div className={styles.composeTimeField}>
                          <label>End</label>
                          <div className={styles.composeTimeInputRow}>
                            <input
                              type="text"
                              placeholder="0:30"
                              value={composeEnd}
                              onChange={(e) => setComposeEnd(e.target.value)}
                              className={styles.timeInput}
                            />
                            <button
                              type="button"
                              className={styles.useCurrentBtn}
                              onClick={useCurrentAsComposeEnd}
                            >
                              Use current
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className={styles.composeBottomRow}>
                        <p className={styles.composeHint}>
                          ▶ Click the video to play and load the timeline, or type
                          Start/End manually. Leave blank to send full video.
                        </p>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={saveComposeToLibrary}
                        >
                          💾 Save to Library
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className={styles.messageInputRow}>
                <input
                  type="text"
                  placeholder={`Message ${activeConvName}...`}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  className={styles.messageInputField}
                />
                <button
                  type="submit"
                  ref={sendButtonRef}
                  className={styles.sendButton}
                >
                  {isComposingClip ? 'Send Clip' : 'Send'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {settingsOpen && (
        <div className={styles.modalOverlay} onClick={() => setSettingsOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.settingsHeader}>
              <h2 className={styles.modalTitle}>⚙️ Settings</h2>
              <button
                type="button"
                className={styles.settingsCloseBtn}
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.settingsProfileCard}>
              <img
                src={
                  myProfile?.avatar_url ||
                  `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id}`
                }
                className={styles.settingsAvatar}
                alt=""
              />
              <div className={styles.settingsProfileInfo}>
                <h3>{myProfile?.username || 'User'}</h3>
                <p>{myProfile?.bio || 'Beam member'}</p>
              </div>
              <button
                type="button"
                className={styles.settingsEditBtn}
                onClick={() => {
                  setSettingsOpen(false);
                  router.push('/profile');
                }}
              >
                Edit
              </button>
            </div>

            <div className={styles.settingsSection}>
              <div className={styles.settingsTitle}>Privacy</div>
              <div className={styles.settingsRow}>
                <div className={styles.settingsRowText}>
                  <span>Show online status</span>
                  <small>Others can see when you're online</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={myProfile?.show_online !== false}
                  className={`${styles.switch} ${myProfile?.show_online !== false ? styles.switchOn : ''}`}
                  onClick={() =>
                    updateProfileField(
                      'show_online',
                      !(myProfile?.show_online !== false)
                    )
                  }
                >
                  <span className={styles.switchThumb} />
                </button>
              </div>
              <div className={styles.settingsRow}>
                <div className={styles.settingsRowText}>
                  <span>Send read receipts</span>
                  <small>Others see "Seen" when you open their messages</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={myProfile?.send_read_receipts !== false}
                  className={`${styles.switch} ${myProfile?.send_read_receipts !== false ? styles.switchOn : ''}`}
                  onClick={() =>
                    updateProfileField(
                      'send_read_receipts',
                      !(myProfile?.send_read_receipts !== false)
                    )
                  }
                >
                  <span className={styles.switchThumb} />
                </button>
              </div>
            </div>

            <div className={styles.settingsSection}>
              <div className={styles.settingsTitle}>Chat theme</div>
              <div className={styles.themeGrid}>
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`${styles.themeOption} ${theme === t.id ? styles.themeOptionActive : ''}`}
                    onClick={() => updateProfileField('theme', t.id)}
                  >
                    <span className={styles.themeSwatch} style={{ background: t.bg }} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
              {myProfile?.chat_wallpaper_url && (
                <div className={styles.settingsRow}>
                  <div className={styles.settingsRowText}>
                    <span>Chat wallpaper</span>
                    <small>Custom background set from a snapshot</small>
                  </div>
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    onClick={() => updateProfileField('chat_wallpaper_url', null)}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            <div className={styles.settingsSection}>
              <div className={styles.settingsTitle}>Install</div>
              <div className={styles.settingsRow}>
                <div className={styles.settingsRowText}>
                  <span>Install Beam app</span>
                  <small>Add Beam to your home screen and open it like an app</small>
                </div>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => {
                    setSettingsOpen(false);
                    try {
                      window.localStorage.removeItem('beam:pwa-snooze');
                    } catch {}
                    setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('beam:show-install-prompt'));
                    }, 100);
                  }}
                >
                  Install
                </button>
              </div>
            </div>
            <div className={styles.settingsSection}>
              <div className={styles.settingsTitle}>Notifications</div>
              <div className={styles.settingsRow}>
                <div className={styles.settingsRowText}>
                  <span>Message sound</span>
                  <small>Play a soft beep for new messages in other chats</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  className={`${styles.switch} ${soundEnabled ? styles.switchOn : ''}`}
                  onClick={toggleSound}
                >
                  <span className={styles.switchThumb} />
                </button>
              </div>
            </div>

            <div className={styles.settingsFooter}>
              <button
                type="button"
                onClick={() => supabase.auth.signOut()}
                className={`${styles.navBtn} ${styles.navBtnLogout}`}
              >
                🚪 Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {snapshotTarget && (
        <div
          className={styles.modalOverlay}
          onClick={() => {
            if (!snapshotSaving) {
              setSnapshotTarget(null);
              setSnapshotNote('');
            }
          }}
        >
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>📸 Save Snapshot</h2>
            <div className={styles.snapshotPreview}>
              <img
                src={
                  snapshotMeta?.thumbnailUrl ||
                  getYouTubeThumbnail(snapshotTarget.videoId)
                }
                alt=""
                className={styles.snapshotPreviewImg}
              />
              <span className={styles.snapshotPreviewTime}>
                {formatTime(snapshotTarget.time)}
              </span>
            </div>
            {snapshotMeta?.title && (
              <div className={styles.modalVideoTitle}>{snapshotMeta.title}</div>
            )}
            <div className={styles.modalField}>
              <label>Note (optional)</label>
              <input
                type="text"
                value={snapshotNote}
                onChange={(e) => setSnapshotNote(e.target.value)}
                className={styles.modalInput}
                placeholder="e.g., great explanation here"
              />
            </div>
            <p className={styles.composeHint}>
              Save a timestamp snapshot (clickable, zero storage) or capture the
              actual current tab as a PNG (desktop browsers only, asks permission).
            </p>
            <div className={styles.modalButtons}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => {
                  setSnapshotTarget(null);
                  setSnapshotNote('');
                }}
                disabled={snapshotSaving}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => saveSnapshot(true)}
                disabled={snapshotSaving}
              >
                🖥️ Capture tab (PNG)
              </button>
              <button
                type="button"
                className={styles.confirmBtn}
                onClick={() => saveSnapshot(false)}
                disabled={snapshotSaving}
              >
                {snapshotSaving ? 'Saving...' : 'Save timestamp'}
              </button>
            </div>
          </div>
        </div>
      )}

      {newChatModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2 className={styles.modalTitle}>New Message</h2>
            <input
              type="text"
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.modalInput}
            />
            {selectedUsers.length > 1 && (
              <input
                type="text"
                placeholder="Group Name (Optional)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className={styles.modalInput}
              />
            )}
            <div className={styles.searchUserList}>
              {allUsers
                .filter((u) =>
                  u.username.toLowerCase().includes(searchQuery.toLowerCase())
                )
                .map((u) => (
                  <label key={u.id} className={styles.userCheckboxLabel}>
                    <input
                      type="checkbox"
                      checked={selectedUsers.includes(u.id)}
                      onChange={(e) =>
                        e.target.checked
                          ? setSelectedUsers([...selectedUsers, u.id])
                          : setSelectedUsers(
                              selectedUsers.filter((id) => id !== u.id)
                            )
                      }
                    />
                    <img
                      src={
                        u.avatar_url ||
                        `https://api.dicebear.com/7.x/bottts/svg?seed=${u.id}`
                      }
                      className={styles.userRowAvatar}
                      alt=""
                    />
                    <span>{u.username}</span>
                  </label>
                ))}
            </div>
            <div className={styles.modalButtons}>
              <button
                type="button"
                onClick={() => setNewChatModalOpen(false)}
                className={styles.cancelBtn}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateChat}
                className={styles.confirmBtn}
                disabled={selectedUsers.length === 0 || isCreatingChat}
              >
                {isCreatingChat ? 'Creating...' : 'Start Chat'}
              </button>
            </div>
          </div>
        </div>
      )}

      {contextMenu && contextMenu.message && (
        <div
          className={styles.contextMenu}
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {!contextMenu.message.deleted_for_everyone &&
            !contextMenu.message.video_id && (
              <div className={styles.menuReactionBar}>
                {MENU_REACTIONS.map((emoji) => {
                  const active = (
                    contextMenu.message!.reactions?.[emoji] || []
                  ).includes(user?.id);
                  return (
                    <button
                      key={emoji}
                      type="button"
                      className={`${styles.menuReactionBtn} ${active ? styles.menuReactionBtnActive : ''}`}
                      onClick={() => {
                        toggleReaction(contextMenu.message!, emoji);
                        setContextMenu(null);
                      }}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            )}
          {contextMenu.message.user_id !== user?.id && (
            <button
              type="button"
              className={styles.contextMenuItem}
              onClick={() => {
                router.push(`/u/${contextMenu.message!.user_id}`);
                setContextMenu(null);
              }}
            >
              👤 View profile
            </button>
          )}
          {contextMenu.message.video_id &&
            !contextMenu.message.deleted_for_everyone && (
              <>
                {(() => {
                  const live =
                    messageTimesRef.current[String(contextMenu.message!.id)];
                  const snapTime =
                    live && live > 0
                      ? live
                      : contextMenu.message!.clip_start ?? 0;
                  return (
                    <button
                      type="button"
                      className={styles.contextMenuItem}
                      onClick={() => {
                        openSnapshotModal(
                          contextMenu.message!.video_id!,
                          snapTime
                        );
                        setContextMenu(null);
                      }}
                    >
                      📸 Save Snapshot ({formatTime(snapTime)})
                    </button>
                  );
                })()}

                <button
                  type="button"
                  className={styles.contextMenuItem}
                  onClick={() =>
                    openClipModal(
                      contextMenu.message!.video_id!,
                      contextMenu.message!.clip_start,
                      contextMenu.message!.clip_end,
                      contextMenu.message!.content
                    )
                  }
                >
                  ✂️ Clip & Comment
                </button>
                <button
                  type="button"
                  className={styles.contextMenuItem}
                  onClick={() =>
                    openClipModal(
                      contextMenu.message!.video_id!,
                      contextMenu.message!.clip_start,
                      contextMenu.message!.clip_end,
                      contextMenu.message!.content
                    )
                  }
                >
                  💾 Save to Library
                </button>
                <button
                  type="button"
                  className={styles.contextMenuItem}
                  onClick={() => {
                    const live =
                      messageTimesRef.current[String(contextMenu.message!.id)];
                    playMini({
                      videoId: contextMenu.message!.video_id!,
                      start:
                        live && live > 0
                          ? Math.floor(live)
                          : contextMenu.message!.clip_start,
                      end: contextMenu.message!.clip_end,
                      title: 'Beam mini player',
                    });
                    setContextMenu(null);
                  }}
                >
                  🖼️ Open in Mini Player
                </button>
                <button
                  type="button"
                  className={styles.contextMenuItem}
                  onClick={() => copyClipLink(contextMenu.message!)}
                >
                  🔗 Copy Clip Link
                </button>
              </>
            )}

          {contextMenu.message.user_id === user?.id &&
            !contextMenu.message.deleted_for_everyone && (
              <button
                type="button"
                className={`${styles.contextMenuItem} ${styles.contextMenuDanger}`}
                onClick={() => deleteMessage(contextMenu.message!)}
              >
                🗑️ Delete Message
              </button>
            )}
        </div>
      )}

      {clipModalOpen && clipVideoId && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2 className={styles.modalTitle}>✂️ Clip & Comment</h2>
            {clipMeta?.title && (
              <div className={styles.modalVideoTitle}>{clipMeta.title}</div>
            )}
            <div className={styles.composeVideoWrap} style={{ width: '100%' }}>
              <YouTubePlayer
                videoId={clipVideoId}
                start={clipStartSec}
                end={clipEndSec}
                showClipHint={clipDuration === 0}
                onTimeUpdate={setClipCurrentTime}
                onDurationChange={setClipDuration}
              />
            </div>
            <ClipRangeSlider
              duration={clipDuration}
              start={clipStartSec}
              end={clipEndSec}
              currentTime={clipCurrentTime}
              onChangeStart={(sec) => setClipStart(formatTime(sec))}
              onChangeEnd={(sec) => setClipEnd(formatTime(sec))}
              onReset={() => {
                setClipStart('0:00');
                setClipEnd('0:30');
              }}
            />
            <div className={styles.timeInputs}>
              <div className={styles.timeField}>
                <label>Start Time (M:SS)</label>
                <div className={styles.composeTimeInputRow}>
                  <input
                    type="text"
                    value={clipStart}
                    onChange={(e) => setClipStart(e.target.value)}
                    className={styles.timeInput}
                    placeholder="0:00"
                  />
                  <button
                    type="button"
                    className={styles.useCurrentBtn}
                    onClick={() => setClipStart(formatTime(clipCurrentTime))}
                  >
                    Use current
                  </button>
                </div>
              </div>
              <div className={styles.timeField}>
                <label>End Time (M:SS)</label>
                <div className={styles.composeTimeInputRow}>
                  <input
                    type="text"
                    value={clipEnd}
                    onChange={(e) => setClipEnd(e.target.value)}
                    className={styles.timeInput}
                    placeholder="0:30"
                  />
                  <button
                    type="button"
                    className={styles.useCurrentBtn}
                    onClick={() => setClipEnd(formatTime(clipCurrentTime))}
                  >
                    Use current
                  </button>
                </div>
              </div>
            </div>
            <div className={styles.modalField}>
              <label>Comment</label>
              <input
                type="text"
                value={clipComment}
                onChange={(e) => setClipComment(e.target.value)}
                className={styles.modalInput}
                placeholder="Bro check this part..."
              />
            </div>
            <div className={styles.modalField}>
              <label>Save to Section (used when saving to library)</label>
              <select
                value={clipSectionId}
                onChange={(e) => setClipSectionId(e.target.value)}
                className={styles.modalSelect}
              >
                <option value="">-- Uncategorized --</option>
                {mySections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.modalButtons}>
              <button
                type="button"
                onClick={() => setClipModalOpen(false)}
                className={styles.cancelBtn}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveClipFromModal}
                className={styles.secondaryBtn}
              >
                💾 Save to Library
              </button>
              <button
                type="button"
                onClick={sendClipFromModal}
                className={styles.confirmBtn}
              >
                Send Clip
              </button>
            </div>
          </div>
        </div>
      )}

      {activeStory && (
        <div
          className={`${styles.modalOverlay} ${styles.storyOverlay}`}
          onClick={() => setActiveStory(null)}
        >
          <div
            className={styles.storyViewerContainer}
            onClick={(e) => e.stopPropagation()}
          >
            {activeStory.kind === 'youtube' && activeStory.video_id ? (
              <div className={styles.storyYoutubeWrap}>
                <YouTubePlayer
                  key={activeStory.id}
                  videoId={activeStory.video_id}
                  start={activeStory.clip_start ?? 0}
                  end={activeStory.clip_end ?? null}
                  stopAtEnd={true}
                  autoPlay={true}
                />
              </div>
            ) : activeStory.image_url ? (
              activeStory.image_url.match(/\.(mp4|webm|ogg)$/i) ? (
                <video
                  src={activeStory.image_url}
                  className={styles.storyImage}
                  autoPlay
                  loop
                  controls
                  playsInline
                />
              ) : (
                <img
                  src={activeStory.image_url}
                  className={styles.storyImage}
                  alt=""
                />
              )
            ) : null}
            <div className={styles.storyHeader}>
              <div className={styles.storyUserInfo}>
                <img
                  src={
                    activeStory.profiles?.avatar_url ||
                    `https://api.dicebear.com/7.x/bottts/svg?seed=${activeStory.user_id}`
                  }
                  className={styles.storyAvatar}
                  alt=""
                />
                <span>{activeStory.profiles?.username}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                className={styles.closeStoryBtn}
                aria-label="Close story"
              >
                ✕
              </button>
            </div>
            <div className={styles.storyLikeWrapper}>
              <button
                type="button"
                onClick={toggleLike}
                className={styles.likeBtn}
              >
                {hasLiked ? '❤️' : '🤍'}{' '}
                {activeStoryLikes > 0 && activeStoryLikes}
              </button>
            </div>
            <div className={styles.storyCommentSection}>
              <div className={styles.storyCommentList}>
                {storyComments.map((comment) => (
                  <div key={comment.id} className={styles.storyCommentItem}>
                    <img
                      src={
                        comment.profiles?.avatar_url ||
                        `https://api.dicebear.com/7.x/bottts/svg?seed=${comment.user_id}`
                      }
                      className={styles.storyCommentAvatar}
                      alt=""
                    />
                    <div>
                      <span className={styles.storyCommentName}>
                        {comment.profiles?.username}
                      </span>
                      <p className={styles.storyCommentText}>{comment.content}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className={styles.storyCommentInputWrapper}>
                <input
                  type="text"
                  placeholder="Reply to story..."
                  value={newStoryComment}
                  onChange={(e) => setNewStoryComment(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' && submitStoryComment()
                  }
                  className={styles.storyCommentInput}
                />
                <button
                  type="button"
                  onClick={submitStoryComment}
                  className={styles.storyCommentSend}
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingShareUrl && user && (
        <SharePicker
          currentUserId={user.id}
          conversations={conversations}
          allUsers={sharePickerUsers}
          sharedUrl={pendingShareUrl}
          onPickConv={handleSharePickConv}
          onPickUser={handleSharePickUser}
          onSaveToLibrary={handleShareSaveToLibrary}
          onCancel={handleShareCancel}
        />
      )}

      {calendarOpen && (
        <DateCalendar
          messageDates={messageDateKeys}
          initialDate={calendarInitialDate}
          onSelect={jumpToDate}
          onClose={() => setCalendarOpen(false)}
        />
      )}

      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}

      <InstallPrompt />
    </div>
  );
}