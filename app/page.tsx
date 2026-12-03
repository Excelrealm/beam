// app/page.tsx
'use client';

import { useState, useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import YouTubePlayer from '@/components/YouTubePlayer';
import { useRouter } from 'next/navigation';
import styles from './page.module.css';

const supabase = createClient();

interface Message { id: number | string; content: string | null; video_id: string | null; clip_start: number | null; clip_end: number | null; user_id: string; conversation_id: number; }
interface Profile { id: string; username: string; avatar_url: string; }
interface Conversation { id: number; name: string | null; is_group: boolean; invite_code: string; participants: Profile[]; }
interface Story { id: number; image_url: string; user_id: string; profiles: { username: string; avatar_url: string }; }
interface StoryComment { id: number; content: string; user_id: string; profiles: { username: string; avatar_url: string }; }
interface OnlineUser { user_id: string; username: string; }

function formatTime(seconds: number) { const m = Math.floor(seconds / 60); const s = seconds % 60; return `${m}:${s.toString().padStart(2, '0')}`; }
function parseTime(timeStr: string) { const parts = timeStr.split(':').map(Number); if (parts.length === 2) return parts[0] * 60 + parts[1]; return parts[0] || 0; }

export default function ChatPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [myProfile, setMyProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Global Online Users State
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);

  // Conversations State
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  // New Chat Modal State
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<Profile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [isCreatingChat, setIsCreatingChat] = useState(false);

  // Stories State
  const [stories, setStories] = useState<Story[]>([]);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [storyComments, setStoryComments] = useState<StoryComment[]>([]);
  const [newStoryComment, setNewStoryComment] = useState('');
  const [activeStoryLikes, setActiveStoryLikes] = useState<number>(0);
  const [hasLiked, setHasLiked] = useState<boolean>(false);

  // Chat Input State
  const [newMessage, setNewMessage] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Modals State
  const [mySections, setMySections] = useState<any[]>([]);
  const [saveSectionId, setSaveSectionId] = useState('');
  const [clipModalOpen, setClipModalOpen] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [clipStart, setClipStart] = useState('0:00');
  const [clipEnd, setClipEnd] = useState('0:30');
  const [clipComment, setClipComment] = useState('');
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [activeSaveMessage, setActiveSaveMessage] = useState<Message | null>(null);
  const [saveComment, setSaveComment] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; message: Message | null } | null>(null);

  // 1. Initialize User & Auth
  useEffect(() => {
    const getUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) router.push('/login');
      else {
        setUser(session.user);
        const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
        if (profile) setMyProfile(profile);
        const { data: sections } = await supabase.from('library_sections').select('*').order('name');
        if (sections) setMySections(sections);
        setIsLoading(false);
      }
    };
    getUser();
  }, [router]);

  // 2. Global Presence (Online Users)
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
            if (presence.username) users.push({ user_id: presence.user_id, username: presence.username });
          });
        });
        const uniqueUsers = Array.from(new Map(users.map(item => [item.user_id, item])).values());
        setOnlineUsers(uniqueUsers);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: user.id,
            username: myProfile.username || 'Anonymous',
          });
        }
      });

    return () => { supabase.removeChannel(channel); };
  }, [user, myProfile]);

  // 3. Fetch Conversations
    const fetchConversations = async () => {
    if (!user) return;
    
    // We explicitly name the joined table 'conversation_participants' and include the user_id
    const { data, error } = await supabase
      .from('conversations')
      .select(`
        id, 
        name, 
        is_group, 
        invite_code, 
        created_at,
        conversation_participants (
          user_id,
          profiles (*)
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error fetching conversations:", JSON.stringify(error, null, 2));
    }

    if (data) {
      const formattedConvs = data.map((c: any) => ({
        id: c.id, 
        name: c.name, 
        is_group: c.is_group, 
        invite_code: c.invite_code,
        participants: c.conversation_participants.map((p: any) => p.profiles)
      }));
      
      setConversations(formattedConvs);
      
      if (!activeConv && formattedConvs.length > 0) {
        setActiveConv(formattedConvs[0]);
      } else if (activeConv) {
        const updatedActive = formattedConvs.find((c: any) => c.id === activeConv.id);
        if (updatedActive) setActiveConv(updatedActive);
      }
    }
  };

  useEffect(() => { fetchConversations(); }, [user]);

  // 4. Fetch Messages & Realtime for Active Chat
  useEffect(() => {
    if (!activeConv || !user) return;

    const fetchMessages = async () => {
      const { data } = await supabase.from('messages').select('*').eq('conversation_id', activeConv.id).order('created_at', { ascending: true });
      if (data) setMessages(data);
    };
    fetchMessages();

    const subscription = supabase
      .channel(`chat_${activeConv.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConv.id}` }, payload => {
        setMessages((current) => {
          if (current.find(m => String(m.id) === String(payload.new.id))) return current;
          return [...current, payload.new as Message];
        });
      })
      .subscribe();

    return () => { supabase.removeChannel(subscription); };
  }, [activeConv, user]);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // 5. Start a New Chat
  const openNewChatModal = async () => {
    setNewChatModalOpen(true);
    if (!user) return;
    const { data, error } = await supabase.from('profiles').select('*').neq('id', user.id);
    if (error) {
      alert("Failed to load users: " + error.message);
    } else if (data) {
      setAllUsers(data);
    }
  };

  const handleCreateChat = async () => {
    if (selectedUsers.length === 0) return;
    setIsCreatingChat(true);
    
    const { data, error } = await supabase.rpc('create_conversation', {
      participant_ids: selectedUsers,
      group_name: selectedUsers.length > 1 ? groupName || 'New Group' : null
    });

    if (error) {
      alert("Error creating chat: " + error.message);
      setIsCreatingChat(false);
    } else if (data) {
      setNewChatModalOpen(false);
      setSelectedUsers([]);
      setGroupName('');
      await fetchConversations();
      
      // Find the newly created chat and set it active
      const { data: newConv } = await supabase.from('conversations').select('*, conversation_participants(profiles(*))').eq('id', data).single();
      if (newConv) {
        setActiveConv({
          id: newConv.id, name: newConv.name, is_group: newConv.is_group, invite_code: newConv.invite_code,
          participants: newConv.conversation_participants.map((p: any) => p.profiles)
        });
      }
      setIsCreatingChat(false);
    }
  };

  // 6. Send Message
     // 6. Send Message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user || !activeConv) {
      alert("No active conversation selected.");
      return;
    }

    let content = newMessage.trim();
    let videoId = null;

    if (videoUrl.trim()) {
      videoId = getYouTubeId(videoUrl.trim());
      if (!videoId) { alert("Invalid YouTube link!"); return; }
    }

    if (!content && !videoId) return;

    // 1. Backup the inputs in case it fails
    const backupMessage = newMessage;
    const backupVideo = videoUrl;

    // 2. Optimistically clear inputs and show message instantly
    setNewMessage(''); 
    setVideoUrl('');

    const tempId = `temp-${Date.now()}`;
    const tempMsg: Message = {
      id: tempId,
      content: content || null,
      video_id: videoId,
      clip_start: null,
      clip_end: null,
      user_id: user.id,
      conversation_id: activeConv.id
    };
    
    setMessages(prev => [...prev, tempMsg]);

    // 3. Insert into database and request the newly created row back (.select().single())
    const { data, error } = await supabase.from('messages').insert({ 
      content: content || null, 
      video_id: videoId, 
      user_id: user.id, 
      conversation_id: activeConv.id 
    }).select().single();

    // 4. Handle the result
    if (error) {
      console.error("Message send error:", error);
      alert(`Failed to send message: ${error.message}`);
      // Remove the fake message and restore the text
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setNewMessage(backupMessage);
      setVideoUrl(backupVideo);
    } else if (data) {
      // Replace the temporary message with the real database message
      setMessages(prev => prev.map(m => m.id === tempId ? data : m));
    }
  };

  const fetchStories = async () => {
    const { data } = await supabase.from('stories').select('*, profiles:profiles!stories_user_id_fkey(username, avatar_url)').order('created_at', { ascending: false });
    if (data) setStories(data as any);
  };
  useEffect(() => { fetchStories(); }, []);

  useEffect(() => {
    if (!activeStory || !user) return;
    const fetchStoryData = async () => {
      const { data: comments } = await supabase.from('story_comments').select('*, profiles:profiles!story_comments_user_id_fkey(username, avatar_url)').eq('story_id', activeStory.id).order('created_at', { ascending: true });
      if (comments) setStoryComments(comments as any);
      const { count } = await supabase.from('story_likes').select('*', { count: 'exact', head: true }).eq('story_id', activeStory.id);
      setActiveStoryLikes(count || 0);
      const { data: myLike } = await supabase.from('story_likes').select('*').eq('story_id', activeStory.id).eq('user_id', user.id).single();
      setHasLiked(!!myLike);
    };
    fetchStoryData();
    const subscription = supabase.channel(`story_comments:${activeStory.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'story_comments', filter: `story_id=eq.${activeStory.id}` }, async payload => {
        const { data: profile } = await supabase.from('profiles').select('username, avatar_url').eq('id', payload.new.user_id).single();
        setStoryComments((current) => {
          if (current.find(c => c.id === payload.new.id)) return current;
          return [...current, { ...payload.new, profiles: profile }] as any;
        });
      }).subscribe();
    return () => { supabase.removeChannel(subscription); };
  }, [activeStory, user]);

  const uploadStory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const fileExt = file.type.startsWith('video/') ? 'mp4' : 'jpg';
    const filePath = `${user.id}-${Date.now()}.${fileExt}`;
    try {
      await supabase.storage.from('stories').upload(filePath, file);
      const { data } = supabase.storage.from('stories').getPublicUrl(filePath);
      await supabase.from('stories').insert({ user_id: user.id, image_url: data.publicUrl });
      fetchStories();
    } catch (error: any) { alert(error.message); }
  };

  const toggleLike = async () => {
    if (!user || !activeStory) return;
    if (hasLiked) {
      setHasLiked(false); setActiveStoryLikes(prev => Math.max(0, prev - 1));
      await supabase.from('story_likes').delete().match({ story_id: activeStory.id, user_id: user.id });
    } else {
      setHasLiked(true); setActiveStoryLikes(prev => prev + 1);
      await supabase.from('story_likes').insert({ story_id: activeStory.id, user_id: user.id });
    }
  };

  const submitStoryComment = async () => {
    if (!user || !activeStory || !newStoryComment.trim()) return;
    const commentText = newStoryComment.trim(); setNewStoryComment(''); 
    await supabase.from('story_comments').insert({ content: commentText, story_id: activeStory.id, user_id: user.id });
  };

  const getYouTubeId = (url: string): string | null => { const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i; const match = url.match(regExp); return (match && match[1]) ? match[1] : null; };
  const submitClip = async () => { if (!user || !activeVideoId || !activeConv) return; const startSec = parseTime(clipStart); const endSec = parseTime(clipEnd); if (endSec <= startSec) { alert("End time must be greater than start time!"); return; } setClipModalOpen(false); await supabase.from('messages').insert({ content: clipComment.trim() || null, video_id: activeVideoId, clip_start: startSec, clip_end: endSec, user_id: user.id, conversation_id: activeConv.id }); setClipComment(''); };
  const openSaveModal = (msg: Message) => { setActiveSaveMessage(msg); setSaveComment(''); setSaveSectionId(''); setSaveModalOpen(true); setContextMenu(null); };
  const confirmSaveToLibrary = async () => { if (!user || !activeSaveMessage) return; const parsedSectionId = saveSectionId === '' ? null : parseInt(saveSectionId); await supabase.from('saved_clips').insert({ content: saveComment.trim() || null, video_id: activeSaveMessage.video_id, clip_start: activeSaveMessage.clip_start, clip_end: activeSaveMessage.clip_end, user_id: user.id, section_id: parsedSectionId }); alert("Saved!"); setSaveModalOpen(false); };
  const openClipMenu = (videoId: string) => { setActiveVideoId(videoId); setClipStart('0:00'); setClipEnd('0:30'); setClipComment(''); setClipModalOpen(true); setContextMenu(null); };

  if (isLoading) return <div>Loading Beam...</div>;

  const activeConvName = activeConv?.is_group 
    ? activeConv.name 
    : activeConv?.participants.find(p => p.id !== user.id)?.username || 'Unknown User';

  const activeConvAvatar = activeConv?.is_group 
    ? null 
    : activeConv?.participants.find(p => p.id !== user.id)?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${activeConv?.participants.find(p => p.id !== user.id)?.id}`;

  return (
    <div className={styles.layout}>
      
      <aside className={styles.sidebar}>
        <div className={styles.brand}><span>⚡</span> Beam</div>
        
        <div className={styles.profileCard} onClick={() => router.push('/profile')}>
          <img src={myProfile?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id}`} className={styles.avatar} alt="Profile" />
          <div className={styles.profileInfo}><h3>{myProfile?.username || 'User'}</h3><p>View Profile</p></div>
        </div>

        {/* NEW: My Invite Link Button */}
        <button 
          onClick={() => {
            navigator.clipboard.writeText(`${window.location.origin}/invite/${user.id}`);
            alert("Your personal chat link has been copied! Send it to anyone to start chatting.");
          }}
          style={{ background: '#18181b', color: '#3b82f6', border: '1px dashed #3b82f6', padding: '10px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
        >
          🔗 Copy My Chat Link
        </button>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
            <div className={styles.sectionTitle}>Messages</div>
            <button onClick={openNewChatModal} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '1.2rem', fontWeight: 'bold' }}>+</button>
          </div>
          
          <div className={styles.convList}>
            {conversations.map(conv => {
              const isDm = !conv.is_group;
              const otherUser = conv.participants.find(p => p.id !== user.id);
              const displayName = isDm ? otherUser?.username : conv.name;
              const displayAvatar = isDm ? otherUser?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${otherUser?.id}` : null;
              
              return (
                <div key={conv.id} className={`${styles.convItem} ${activeConv?.id === conv.id ? styles.convItemActive : ''}`} onClick={() => setActiveConv(conv)}>
                  {isDm ? <img src={displayAvatar!} style={{ width: '36px', height: '36px', borderRadius: '50%' }} /> : <div className={styles.convAvatar}>{displayName?.substring(0, 2).toUpperCase()}</div>}
                  <div className={styles.convInfo}>
                    <h4>{displayName}</h4>
                    <p>{isDm ? 'Direct Message' : `${conv.participants.length} members`}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* GLOBAL ONLINE USERS */}
        <div style={{ marginTop: '10px' }}>
          <div className={styles.sectionTitle}>Online — {onlineUsers.length}</div>
          <div className={styles.onlineList} style={{ maxHeight: '150px', overflowY: 'auto' }}>
            {onlineUsers.map(u => (
              <div key={u.user_id} className={styles.onlineUser}>
                <div className={styles.onlineDot}></div>
                {u.username} {u.user_id === user?.id && "(You)"}
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className={styles.sectionTitle} style={{ marginTop: '15px' }}>Stories</div>
          <div className={styles.storyBar}>
            <label className={styles.addStory}>
              <div className={styles.addStoryCircle}>+</div><span>Add</span>
              <input type="file" accept="image/*,video/*" onChange={uploadStory} hidden />
            </label>
            {stories.map(story => (
              <div key={story.id} className={styles.storyItem} onClick={() => setActiveStory(story)}>
                <div className={styles.storyRing}><img src={story.profiles?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${story.user_id}`} /></div>
                <span>{story.profiles?.username?.substring(0, 8)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.navLinks} style={{ marginTop: 'auto' }}>
          <button onClick={() => router.push('/library')} className={styles.navBtn}>📚 My Library</button>
          <button onClick={() => supabase.auth.signOut()} className={`${styles.navBtn} ${styles.navBtnLogout}`}>🚪 Log Out</button>
        </div>
      </aside>

      <main className={styles.mainArea}>
        <header className={styles.header}>
          {activeConv ? (
             <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
               {activeConv.is_group ? <div className={styles.convAvatar}>{activeConvName?.substring(0, 2).toUpperCase()}</div> : <img src={activeConvAvatar!} style={{ width: '40px', height: '40px', borderRadius: '50%' }} />}
               <div>
                 <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>{activeConvName}</h2>
                 {activeConv.is_group && <p style={{ fontSize: '0.75rem', color: '#a1a1aa', margin: 0 }}>{activeConv.participants.map(p => p.username).join(', ')}</p>}
               </div>
               {activeConv.is_group && (
                 <button 
                   onClick={() => {
                     const link = `${window.location.origin}/invite/${activeConv.invite_code}`;
                     navigator.clipboard.writeText(link);
                     alert("Group invite link copied to clipboard!");
                   }}
                   style={{ marginLeft: 'auto', background: '#18181b', color: '#3b82f6', border: '1px solid #27272a', padding: '6px 12px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.8rem' }}
                 >
                   🔗 Invite to Group
                 </button>
               )}
             </div>
          ) : (
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Select a chat</h2>
          )}
        </header>

        <div className={styles.chatArea}>
          {messages.map((msg) => {
            const isMe = msg.user_id === user?.id;
            const isClip = msg.clip_start !== null && msg.clip_end !== null;
            const sender = activeConv?.participants.find(p => p.id === msg.user_id);
            
            return (
              <div key={msg.id} className={`${styles.messageRow} ${isMe ? styles.messageRowMe : styles.messageRowOther}`} onContextMenu={(e) => { if (!msg.video_id) return; e.preventDefault(); setContextMenu({ x: e.pageX, y: e.pageY, message: msg }); }}>
                {!isMe && activeConv?.is_group && <span style={{ fontSize: '0.75rem', color: '#a1a1aa', marginBottom: '4px', marginLeft: '8px' }}>{sender?.username || 'User'}</span>}
                <div className={`${styles.bubble} ${isMe ? styles.bubbleMe : styles.bubbleOther}`} style={{ padding: '4px', cursor: msg.video_id ? 'context-menu' : 'default' }}>
                  {msg.video_id && (
                    <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden' }}>
                      <YouTubePlayer videoId={msg.video_id} start={msg.clip_start} end={msg.clip_end} />
                      {!isClip && <button className={styles.menuTrigger} onClick={(e) => { e.stopPropagation(); const rect = e.currentTarget.getBoundingClientRect(); setContextMenu({ x: rect.left, y: rect.bottom + 5, message: msg }); }}>⋮</button>}
                    </div>
                  )}
                  {msg.content && (
                    <div className={msg.video_id ? styles.videoCaption : styles.textContent}>
                      {isClip && <span className={styles.clipBadge}>{formatTime(msg.clip_start!)} - {formatTime(msg.clip_end!)}</span>}
                      <p style={{ display: 'inline' }}>{msg.content}</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {activeConv && (
          <div className={styles.inputArea}>
            <form onSubmit={handleSendMessage} className={styles.form}>
              <input type="text" placeholder="Paste a YouTube link here..." value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} className={styles.inputField} />
              <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                <input type="text" placeholder={`Message ${activeConvName}...`} value={newMessage} onChange={(e) => setNewMessage(e.target.value)} className={styles.inputField} style={{ flex: 1 }} />
                <button type="submit" className={styles.sendButton}>Send</button>
              </div>
            </form>
          </div>
        )}
      </main>

      {newChatModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2 className={styles.modalTitle}>New Message</h2>
            
            <input 
              type="text" placeholder="Search users..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.timeInput} style={{ textAlign: 'left', fontFamily: 'inherit', width: '100%', marginBottom: '16px' }}
            />

            {selectedUsers.length > 1 && (
              <input 
                type="text" placeholder="Group Name (Optional)" value={groupName} onChange={(e) => setGroupName(e.target.value)}
                className={styles.timeInput} style={{ textAlign: 'left', fontFamily: 'inherit', width: '100%', marginBottom: '16px' }}
              />
            )}

            <div className={styles.searchUserList}>
              {allUsers.filter(u => u.username.toLowerCase().includes(searchQuery.toLowerCase())).map(u => (
                <label key={u.id} className={styles.userCheckboxLabel}>
                  <input 
                    type="checkbox" 
                    checked={selectedUsers.includes(u.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedUsers([...selectedUsers, u.id]);
                      else setSelectedUsers(selectedUsers.filter(id => id !== u.id));
                    }}
                  />
                  <img src={u.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${u.id}`} style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                  <span>{u.username}</span>
                </label>
              ))}
            </div>

            <div className={styles.modalButtons}>
              <button onClick={() => setNewChatModalOpen(false)} className={styles.cancelBtn}>Cancel</button>
              <button onClick={handleCreateChat} className={styles.confirmBtn} disabled={selectedUsers.length === 0 || isCreatingChat}>
                {isCreatingChat ? 'Creating...' : 'Start Chat'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KEEP YOUR EXISTING MODALS HERE (Story Viewer, Context Menu, Clip Modal, Save Modal) */}
      {activeStory && ( <div></div> /* ... */ )}
      {contextMenu && ( <div></div> /* ... */ )}
      {clipModalOpen && ( <div></div> /* ... */ )}
      {saveModalOpen && ( <div></div> /* ... */ )}

    </div>
  );
}