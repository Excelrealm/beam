'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './ClipRangeSlider.module.css';

interface ClipRangeSliderProps {
  duration: number;
  start: number | null;
  end: number | null;
  currentTime?: number;
  onChangeStart: (seconds: number) => void;
  onChangeEnd: (seconds: number) => void;
  onReset?: () => void;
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
  currentTime = 0,
  onChangeStart,
  onChangeEnd,
  onReset,
}: ClipRangeSliderProps) {
  const [dragging, setDragging] = useState<'start' | 'end' | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const hasDuration = duration > 0;
  const max = hasDuration ? Math.max(1, Math.floor(duration)) : 600;

  const isFullVideo = start === null && end === null;
  const effectiveStart =
    start === null ? 0 : Math.min(Math.max(0, Math.floor(start)), max - 1);
  const effectiveEnd =
    end === null
      ? max
      : Math.min(Math.max(effectiveStart + 1, Math.floor(end)), max);

  const startPct = (effectiveStart / max) * 100;
  const endPct = (effectiveEnd / max) * 100;
  const currentClamped = Math.min(Math.max(0, Math.floor(currentTime)), max);
  const currentPct = (currentClamped / max) * 100;

  const valueFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return effectiveStart;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(ratio * max);
  };

  const applyStart = (val: number) => {
    const next = Math.min(Math.max(0, val), effectiveEnd - 1);
    onChangeStart(next);
    if (start === null || end === null) {
      onChangeEnd(effectiveEnd);
    }
  };

  const applyEnd = (val: number) => {
    const next = Math.max(Math.min(max, val), effectiveStart + 1);
    onChangeEnd(next);
    if (start === null || end === null) {
      onChangeStart(effectiveStart);
    }
  };

  useEffect(() => {
    if (!dragging) return;

    const onMove = (e: PointerEvent) => {
      const val = valueFromClientX(e.clientX);
      if (dragging === 'start') applyStart(val);
      else applyEnd(val);
    };

    const onUp = () => setDragging(null);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, max, effectiveStart, effectiveEnd, start, end]);

  const handleTrackDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasDuration) return;
    const val = valueFromClientX(e.clientX);
    const distStart = Math.abs(val - effectiveStart);
    const distEnd = Math.abs(val - effectiveEnd);

    if (distStart <= distEnd) {
      setDragging('start');
      applyStart(val);
    } else {
      setDragging('end');
      applyEnd(val);
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.headerRow}>
        <span className={styles.label}>Clip range</span>
        <div className={styles.headerRight}>
          <span className={styles.duration}>
            {!hasDuration
              ? 'Click play to load timeline'
              : isFullVideo
                ? `Full video · ${fmt(max)}`
                : `${fmt(effectiveStart)} – ${fmt(effectiveEnd)} / ${fmt(max)}`}
          </span>
          {onReset && !isFullVideo && (
            <button type="button" className={styles.resetBtn} onClick={onReset}>
              Full video
            </button>
          )}
        </div>
      </div>

      <div
        ref={trackRef}
        className={`${styles.trackArea} ${!hasDuration ? styles.disabled : ''}`}
        onPointerDown={handleTrackDown}
      >
        <div className={styles.track} />
        <div
          className={styles.rangeFill}
          style={{
            left: `${startPct}%`,
            width: `${Math.max(0, endPct - startPct)}%`,
          }}
        />
        {hasDuration && (
          <div
            className={styles.currentMarker}
            style={{ left: `${currentPct}%` }}
          />
        )}
        <div
          className={`${styles.thumb} ${dragging === 'start' ? styles.thumbActive : ''}`}
          style={{ left: `${startPct}%` }}
          role="slider"
          aria-label="Clip start"
          aria-valuemin={0}
          aria-valuemax={effectiveEnd - 1}
          aria-valuenow={effectiveStart}
          tabIndex={0}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (!hasDuration) return;
            setDragging('start');
          }}
          onKeyDown={(e) => {
            if (!hasDuration) return;
            if (e.key === 'ArrowLeft') applyStart(effectiveStart - 1);
            if (e.key === 'ArrowRight') applyStart(effectiveStart + 1);
          }}
        />
        <div
          className={`${styles.thumb} ${dragging === 'end' ? styles.thumbActive : ''}`}
          style={{ left: `${endPct}%` }}
          role="slider"
          aria-label="Clip end"
          aria-valuemin={effectiveStart + 1}
          aria-valuemax={max}
          aria-valuenow={effectiveEnd}
          tabIndex={0}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (!hasDuration) return;
            setDragging('end');
          }}
          onKeyDown={(e) => {
            if (!hasDuration) return;
            if (e.key === 'ArrowLeft') applyEnd(effectiveEnd - 1);
            if (e.key === 'ArrowRight') applyEnd(effectiveEnd + 1);
          }}
        />
      </div>

      <div className={styles.footerRow}>
        <span>{fmt(effectiveStart)}</span>
        {hasDuration && (
          <span className={styles.currentLabel}>
            <span className={styles.currentDot} /> Current: {fmt(currentClamped)}
          </span>
        )}
        <span>{fmt(effectiveEnd)}</span>
      </div>
    </div>
  );
}