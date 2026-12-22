import { useEffect, useRef, useState } from 'react';
import { Button } from 'antd';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getDayWindowStart, type FechaCalendario } from '../../utils/calendarUtils';
import './dayPicker.css';
interface PropiedadesSelectorDia {
  year: number;
  month: number;
  selectedDays: number[];
  periodLabel?: string;
  days: { day: number; count: number }[];
  today: FechaCalendario;
  onSelectDay: (day: number) => void;
  onAllDays: () => void;
  onToday: () => void;
}
export function DayPicker({
  year,
  month,
  selectedDays,
  periodLabel,
  days,
  today,
  onSelectDay,
  onAllDays,
  onToday,
}: PropiedadesSelectorDia) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(7);
  const [requestedStart, setRequestedStart] = useState<number | null>(null);
  const isCurrentMonth = !periodLabel && year === today.anio && month === today.mes;
  const anchor = selectedDays[selectedDays.length - 1] ?? (isCurrentMonth ? today.dia : 1);
  const maxStart = Math.max(1, days.length - visibleCount + 1);
  const start =
    requestedStart === null
      ? getDayWindowStart(anchor, visibleCount, days.length)
      : Math.min(maxStart, Math.max(1, requestedStart));
  const visibleDays = days.slice(start - 1, start - 1 + visibleCount);
  const monthLabel =
    periodLabel ??
    new Intl.DateTimeFormat('es-PE', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, 1)));
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width > 0) setVisibleCount(Math.max(1, Math.min(31, Math.floor((width + 8) / 64))));
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setRequestedStart(null), [year, month, selectedDays.join(','), visibleCount]);
  function focusDay(day: number) {
    if (day < start || day >= start + visibleCount)
      setRequestedStart(getDayWindowStart(day, visibleCount, days.length));
    window.requestAnimationFrame(() =>
      document.getElementById(`calendar-day-${year}-${month}-${day}`)?.focus(),
    );
  }
  return (
    <section className="day-picker" aria-label="Seleccionar días del período">
      <div className="day-picker-toolbar">
        <strong>{monthLabel}</strong>
        <div>
          <Button size="large" onClick={onToday}>
            Hoy
          </Button>
          <Button
            size="large"
            type={selectedDays.length === 0 ? 'primary' : 'default'}
            aria-pressed={selectedDays.length === 0}
            onClick={onAllDays}
          >
            Todos los días
          </Button>
        </div>
      </div>
      <div className="day-picker-track">
        <Button
          size="large"
          type="text"
          aria-label="Días anteriores"
          icon={<ChevronLeft size={20} />}
          disabled={start === 1}
          onClick={() => setRequestedStart(Math.max(1, start - visibleCount))}
        />
        <div
          className="day-picker-grid"
          ref={gridRef}
          style={{ gridTemplateColumns: `repeat(${visibleDays.length || 1}, minmax(0, 1fr))` }}
        >
          {visibleDays.map((item) => {
            const isToday = isCurrentMonth && item.day === today.dia;
            const weekday = periodLabel
              ? 'Día'
              : new Intl.DateTimeFormat('es-PE', { weekday: 'short', timeZone: 'UTC' })
                  .format(new Date(Date.UTC(year, month - 1, item.day)))
                  .replace('.', '');
            return (
              <button
                type="button"
                id={`calendar-day-${year}-${month}-${item.day}`}
                key={item.day}
                className={`day-picker-day ${selectedDays.includes(item.day) ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`}
                aria-current={isToday ? 'date' : undefined}
                aria-pressed={selectedDays.includes(item.day)}
                aria-label={`${periodLabel ? `Día ${item.day}, ${periodLabel}` : `${item.day} de ${monthLabel}`}${isToday ? ', hoy' : ''}, ${item.count} ${item.count === 1 ? 'llamada' : 'llamadas'}`}
                onClick={() => onSelectDay(item.day)}
                onKeyDown={(event) => {
                  const target =
                    event.key === 'ArrowRight'
                      ? Math.min(days.length, item.day + 1)
                      : event.key === 'ArrowLeft'
                        ? Math.max(1, item.day - 1)
                        : event.key === 'Home'
                          ? 1
                          : event.key === 'End'
                            ? days.length
                            : null;
                  if (target !== null) {
                    event.preventDefault();
                    focusDay(target);
                  }
                }}
              >
                <small>{weekday}</small>
                <strong>{item.day}</strong>
                <span>{isToday ? 'Hoy' : item.count > 0 ? <i aria-hidden="true" /> : null}</span>
              </button>
            );
          })}
        </div>
        <Button
          size="large"
          type="text"
          aria-label="Días siguientes"
          icon={<ChevronRight size={20} />}
          disabled={start + visibleCount > days.length}
          onClick={() => setRequestedStart(Math.min(maxStart, start + visibleCount))}
        />
      </div>
    </section>
  );
}
