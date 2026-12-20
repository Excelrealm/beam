import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return NextResponse.json({ skipped: true, reason: 'no service role key' });
  }

  try {
    const supabase = createClient(url, serviceKey);
    const nowIso = new Date().toISOString();

    const { data: expired } = await supabase
      .from('stories')
      .select('id, storage_path')
      .lt('expires_at', nowIso);

    let removedFiles = 0;

    if (expired && expired.length > 0) {
      const paths = expired.map((s: any) => s.storage_path).filter(Boolean);
      if (paths.length > 0) {
        const { error: rmErr } = await supabase.storage.from('stories').remove(paths);
        if (!rmErr) removedFiles = paths.length;
      }

      const ids = expired.map((s: any) => s.id);
      await supabase.from('stories').delete().in('id', ids);
    }

    return NextResponse.json({
      removed: expired?.length || 0,
      removedFiles,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'cleanup failed' }, { status: 500 });
  }
}