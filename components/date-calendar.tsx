'use client';

import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import styles from './date-calendar.module.css';

interface Props {
  messageDates: Set<string>; // keys like "2026-11-21"
  initialDate: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
}

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];
const WEEKDAYS = ['S','M','T','W','T','F','S'];

function keyOf(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function DateCalendar({
  messageDates,
  initialDate,
  onSelect,
  onClose,
}: Props) {
  const [month, setMonth] = useState(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1)
  );

  const days = useMemo(() => {
    const year = month.getFullYear();
    const m = month.getMonth();
    const first = new Date(year, m, 1);
    const last = new Date(year, m + 1, 0);
    const grid: (Date | null)[] = [];
    for (let i = 0; i < first.getDay(); i++) grid.push(null);
    for (let d = 1; d <= last.getDate(); d++) grid.push(new Date(year, m, d));
    return grid;
  }, [month]);

  const todayKey = keyOf(new Date());
  const initialKey = keyOf(initialDate);

  const prevMonth = () =>
    setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
  const nextMonth = () =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={prevMonth}
            aria-label="Previous month"
          >
            <ChevronLeft size={18} />
          </button>
          <div className={styles.monthLabel}>
            {MONTHS[month.getMonth()]} {month.getFullYear()}
          </div>
          <button
            type="button"
            className={styles.navBtn}
            onClick={nextMonth}
            aria-label="Next month"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.weekdays}>
          {WEEKDAYS.map((d, i) => (
            <div key={i} className={styles.weekday}>
              {d}
            </div>
          ))}
        </div>

        <div className={styles.grid}>
          {days.map((d, i) => {
            if (!d) return <div key={i} className={styles.empty} />;
            const k = keyOf(d);
            const has = messageDates.has(k);
            const isToday = k === todayKey;
            const isInitial = k === initialKey;
            return (
              <button
                key={i}
                type="button"
                className={`${styles.day} ${has ? styles.dayHas : ''} ${isToday ? styles.dayToday : ''} ${isInitial ? styles.dayActive : ''}`}
                disabled={!has}
                onClick={() => onSelect(d)}
              >
                {d.getDate()}
                {has && <span className={styles.dot} />}
              </button>
            );
          })}
        </div>

        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} /> Has messages
          </span>
        </div>
      </div>
    </div>
  );
}