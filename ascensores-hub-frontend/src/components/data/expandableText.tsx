import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from 'antd';
import './expandableText.css';

export function ExpandableText({
  children,
  lines = 3,
  className = '',
}: {
  children: string;
  lines?: number;
  className?: string;
}) {
  const textRef = useRef<HTMLSpanElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const textElement = textRef.current;
    if (!textElement) return;

    const measure = () => {
      const lineHeight = Number.parseFloat(getComputedStyle(textElement).lineHeight) || 22;
      setOverflows(textElement.scrollHeight > lineHeight * lines + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(textElement);
    return () => observer.disconnect();
  }, [children, lines]);

  return (
    <span className={`expandable-text ${className}`}>
      <span
        ref={textRef}
        className={`expandable-text-content ${expanded ? 'is-expanded' : ''}`}
        style={{ '--expandable-text-lines': lines } as CSSProperties}
      >
        {children}
      </span>
      {overflows && (
        <Button
          type="link"
          size="small"
          className="expandable-text-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? 'Ver menos' : 'Ver más'}
        </Button>
      )}
    </span>
  );
}
