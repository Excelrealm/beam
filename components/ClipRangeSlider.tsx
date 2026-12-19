'use client';

import styles from './ClipRangeSlider.module.css';

interface ClipRangeSliderProps {
  duration: number;
  start: number;
  end: number;
  currentTime?: number;
  onChangeStart: (seconds: number) => void;
  onChangeEnd: (seconds: number) => void;
}

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}`;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export default function ClipRangeSlider({
  duration,
  start,
  end,
  currentTime,
  onChangeStart,
  onChangeEnd,
}: ClipRangeSliderProps) {
  const max = Math.max(1, Math.floor(duration || 600));
  const safeStart = Math.min(Math.max(0, Math.floor(start)), max - 1);
  const safeEnd = Math.min(Math.max(safeStart + 1, Math.floor(end)), max);
  const current = currentTime !== undefined ? Math.min(Math.max(0, currentTime), max) : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.headerRow}>
        <span className={styles.label}>Clip range</span>
        <span className={styles.duration}>
          {fmt(safeStart)} – {fmt(safeEnd)}
          {duration ? ` / ${fmt(max)}` : ' (play video to load exact length)'}
        </span>
      </div>

      <div className={styles.sliderRow}>
        <span className={styles.tag}>Start</span>
        <input
          className={styles.range}
          type="range"
          min={0}
          max={Math.max(1, safeEnd - 1)}
          step={1}
          value={safeStart}
          onChange={(e) => onChangeStart(Number(e.target.value))}
        />
        <span className={styles.time}>{fmt(safeStart)}</span>
      </div>

      <div className={styles.sliderRow}>
        <span className={styles.tag}>End</span>
        <input
          className={styles.range}
          type="range"
          min={Math.min(max, safeStart + 1)}
          max={max}
          step={1}
          value={safeEnd}
          onChange={(e) => onChangeEnd(Number(e.target.value))}
        />
        <span className={styles.time}>{fmt(safeEnd)}</span>
      </div>

      {current !== null && (
        <div className={styles.currentRow}>
          <span className={styles.currentDot} />
          <span>Current: {fmt(current)}</span>
        </div>
      )}
    </div>
  );
}