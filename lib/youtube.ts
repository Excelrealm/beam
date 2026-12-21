// lib/youtube.ts
export function getYouTubeId(rawInput: string): string | null {
  if (!rawInput) return null;
  const input = rawInput.trim();
  const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

  if (VIDEO_ID_REGEX.test(input)) return input;

  try {
    const url = new URL(
      input.startsWith("http") ? input : `https://${input}`
    );
    const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && VIDEO_ID_REGEX.test(id) ? id : null;
    }

    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const watchId = url.searchParams.get("v");
      if (watchId && VIDEO_ID_REGEX.test(watchId)) return watchId;

      const parts = url.pathname.split("/").filter(Boolean);
      if (
        parts.length >= 2 &&
        ["shorts", "embed", "live", "v"].includes(parts[0])
      ) {
        return VIDEO_ID_REGEX.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}