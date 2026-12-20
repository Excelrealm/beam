import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const videoId = req.nextUrl.searchParams.get('videoId');
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return NextResponse.json({ error: 'Invalid videoId' }, { status: 400 });
  }

  const url = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  try {
    const r = await fetch(url);
    if (!r.ok) return NextResponse.json({ error: 'Thumbnail fetch failed' }, { status: 502 });
    const buf = await r.arrayBuffer();
    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Thumbnail fetch error' }, { status: 502 });
  }
}