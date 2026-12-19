import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);

export async function GET(req: NextRequest) {
  const videoId = req.nextUrl.searchParams.get('videoId');

  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return NextResponse.json({ error: 'Invalid videoId' }, { status: 400 });
  }

  const fallbackThumb = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;

  try {
    // 1) DB cache
    try {
      const { data: cached } = await supabase
        .from('videos')
        .select('*')
        .eq('video_id', videoId)
        .maybeSingle();

      if (cached) {
        return NextResponse.json({
          videoId,
          title: cached.title ?? null,
          channel: cached.channel ?? null,
          thumbnailUrl: cached.thumbnail_url ?? fallbackThumb,
        });
      }
    } catch {
      // ignore cache read errors
    }

    // 2) YouTube oEmbed (no API key needed)
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      watchUrl
    )}&format=json`;

    const r = await fetch(oembedUrl, { next: { revalidate: 86400 } });
    if (!r.ok) throw new Error('oEmbed failed');

    const j = await r.json();
    const payload = {
      videoId,
      title: j.title ?? null,
      channel: j.author_name ?? null,
      thumbnailUrl: j.thumbnail_url ?? fallbackThumb,
    };

    // 3) Cache write
    try {
      await supabase.from('videos').upsert({
        video_id: videoId,
        title: payload.title,
        channel: payload.channel,
        thumbnail_url: payload.thumbnailUrl,
      });
    } catch {
      // ignore cache write errors
    }

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json({
      videoId,
      title: null,
      channel: null,
      thumbnailUrl: fallbackThumb,
    });
  }
}