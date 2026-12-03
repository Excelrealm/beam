// app/api/download/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';

export const maxDuration = 60;

function parseTime(timeStr: string | null): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const videoUrl = searchParams.get('url');
  const format = searchParams.get('format') || 'mp4';
  const quality = searchParams.get('quality') || 'highest';
  const start = parseTime(searchParams.get('start'));
  const end = parseTime(searchParams.get('end'));

  if (!videoUrl) {
    return NextResponse.json({ error: 'Video URL is required' }, { status: 400 });
  }

  try {
    const ytdlpArgs = [
      '--js-runtimes', `node:${process.execPath}`, // THE FIX: Gives yt-dlp the exact path to Node.js
      '--no-playlist',
      '--force-ipv4', // Prevents timeouts
      '--extractor-args', 'youtube:player_client=tv,ios,android', 
    ];

    if (format === 'mp3') {
      ytdlpArgs.push('-f', 'bestaudio', '-o', '-'); 
    } else {
      const heightFilter = quality !== 'highest' ? `[height<=${quality.replace('p', '')}]` : '';
      // b = best combined video+audio
      ytdlpArgs.push('-f', `b${heightFilter}/best`, '-o', '-');
    }
    ytdlpArgs.push(videoUrl);

    const ffmpegArgs = [];
    if (start > 0) ffmpegArgs.push('-ss', start.toString());
    ffmpegArgs.push('-i', 'pipe:0'); 
    if (end > start) ffmpegArgs.push('-t', (end - start).toString());

    let contentType;
    let fileExtension;

    if (format === 'mp3') {
      ffmpegArgs.push('-vn', '-acodec', 'libmp3lame', '-f', 'mp3', 'pipe:1');
      contentType = 'audio/mpeg';
      fileExtension = 'mp3';
    } else {
      ffmpegArgs.push('-c:v', 'copy', '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1');
      contentType = 'video/mp4';
      fileExtension = 'mp4';
    }

    const ytdlp = spawn('/usr/local/bin/yt-dlp', ytdlpArgs); // Use the absolute path
    const ffmpeg = spawn('ffmpeg', ffmpegArgs);

    let ytdlpError = '';
    ytdlp.stderr.on('data', (data) => {
      ytdlpError += data.toString();
      console.log('yt-dlp log:', data.toString().trim());
    });

    // We need to listen for the 'spawn' event to catch immediate errors
    ytdlp.on('error', (err) => {
      console.error('Failed to spawn yt-dlp:', err);
      ffmpeg.stdin.end();
    });

    ytdlp.stdout.pipe(ffmpeg.stdin);

    ytdlp.on('close', (code) => {
      if (code !== 0) {
        console.error(`yt-dlp failed with code ${code}`);
        // If yt-dlp fails, we end ffmpeg's input so it doesn't hang
        ffmpeg.stdin.end(); 
      }
    });

    const webStream = new ReadableStream({
      start(controller) {
        ffmpeg.stdout.on('data', (chunk) => controller.enqueue(chunk));
        ffmpeg.on('close', () => controller.close());
        ffmpeg.on('error', (err) => {
          console.error('FFmpeg error:', err);
          controller.error(err);
        });
      },
      cancel() {
        ytdlp.kill();
        ffmpeg.kill();
      }
    });

    const headers = new Headers();
    headers.set('Content-Disposition', `attachment; filename="video.${fileExtension}"`);
    headers.set('Content-Type', contentType);
    
    // If yt-dlp failed immediately, throw an error instead of returning a 0-byte file
    if (ytdlpError.includes('ERROR:')) {
       return NextResponse.json({ error: ytdlpError }, { status: 500 });
    }

    return new NextResponse(webStream, { headers });
  } catch (error: any) {
    console.error('Download error:', error);
    return NextResponse.json({ error: error.message || 'Failed to process video' }, { status: 500 });
  }
}