// app/invite/[code]/page.tsx
'use client';

import { useEffect, useState, Suspense } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, useParams } from 'next/navigation';

const supabase = createClient();

function InviteContent() {
  const router = useRouter();
  const params = useParams();
  const code = params.code as string;
  const [status, setStatus] = useState('Joining conversation...');

  useEffect(() => {
    const joinChat = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      // THE FIX IS HERE: Pass the invite code to the login page
      if (!session) { 
        router.push(`/login?next=/invite/${code}`); 
        return; 
      }
      
      if (!code) return;

      if (code.length > 20) {
        const { error } = await supabase.rpc('create_conversation', { participant_ids: [code], group_name: null });
        if (error) setStatus(`Failed: ${error.message}`);
        else { setStatus('Chat created! Redirecting...'); setTimeout(() => router.push('/'), 1500); }
      } else {
        const { error } = await supabase.rpc('join_conversation_by_invite', { code });
        if (error) setStatus(`Failed: ${error.message}`);
        else { setStatus('Joined! Redirecting...'); setTimeout(() => router.push('/'), 1500); }
      }
    };
    joinChat();
  }, [code, router]);

  return (
    <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#09090b', color: 'white', flexDirection: 'column', gap: '20px' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 'bold' }}>Beam</h1>
      <p style={{ color: '#a1a1aa' }}>{status}</p>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#09090b', color: 'white' }}>Loading...</div>}>
      <InviteContent />
    </Suspense>
  );
}