'use client';

import { useEffect, useState, Suspense } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, useParams } from 'next/navigation';
import styles from './invite.module.css';

const supabase = createClient();

function InviteContent() {
  const router = useRouter();
  const params = useParams();
  const code = params.code as string;
  const [status, setStatus] = useState('Joining conversation...');

  useEffect(() => {
    const joinChat = async () => {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push(`/login?next=/invite/${code}`);
        return;
      }

      if (!code) return;

      if (code.length > 20) {
        // User ID → create (or reuse) a 1:1 conversation
        const { data: convId, error } = await supabase.rpc('create_conversation', {
          participant_ids: [code],
          group_name: null,
        });

        if (error) {
          setStatus(`Failed: ${error.message}`);
        } else {
          setStatus('Chat created! Redirecting...');
          const dest = convId ? `/?conv=${convId}` : '/';
          setTimeout(() => router.push(dest), 1000);
        }
      } else {
        // Invite code → join an existing group conversation
        const { data: convId, error } = await supabase.rpc('join_conversation_by_invite', {
          code,
        });

        if (error) {
          setStatus(`Failed: ${error.message}`);
        } else {
          setStatus('Joined! Redirecting...');
          const dest = convId ? `/?conv=${convId}` : '/';
          setTimeout(() => router.push(dest), 1000);
        }
      }
    };
    joinChat();
  }, [code, router]);

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <h1 className={styles.logo}>⚡ Beam</h1>
        <p className={styles.status}>{status}</p>
      </div>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className={styles.container}>
          <div className={styles.card}>
            <p className={styles.status}>Loading...</p>
          </div>
        </div>
      }
    >
      <InviteContent />
    </Suspense>
  );
}