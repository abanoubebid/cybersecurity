import React from 'react';
import { hasArabic, isLongOrMultiLineCommand, splitMixedLine } from '../lib/bidi';

interface BidiTextProps {
  text: string;
  className?: string;
  as?: 'p' | 'div' | 'span';
  /** Force every line LTR (e.g. for command answers) */
  forceLtr?: boolean;
  /** Render inline English/code runs with .code-chip styling */
  useCodeChips?: boolean;
}

/**
 * Reusable plain-text renderer for mixed Arabic/English content:
 * - Multi-line or long commands render in `<pre class="code-block-pre">` (LTR).
 * - Lines containing Arabic render with `dir="rtl"` and `text-align: right`.
 * - Inline English terms, commands, flags, paths, and URLs inside Arabic lines
 *   are wrapped in `<bdi dir="ltr" class="code-chip">`.
 */
export const BidiText: React.FC<BidiTextProps> = ({
  text,
  className = '',
  as: Tag = 'div',
  forceLtr = false,
  useCodeChips = true,
}) => {
  if (forceLtr || isLongOrMultiLineCommand(text)) {
    if (text.includes('\n') || text.trim().length >= 60) {
      return <pre className={`code-block-pre ${className}`}>{text}</pre>;
    }
    return (
      <Tag dir="ltr" style={{ textAlign: 'left' }} className={className}>
        {text}
      </Tag>
    );
  }

  const lines = text.split('\n');
  const chipClass = useCodeChips ? 'code-chip' : undefined;

  if (lines.length === 1) {
    const line = lines[0];
    const rtl = hasArabic(line);
    const segments = splitMixedLine(line);
    return (
      <Tag
        dir={rtl ? 'rtl' : 'ltr'}
        style={{ textAlign: rtl ? 'right' : 'left' }}
        className={className}
      >
        {segments.map((seg, i) =>
          seg.isLtrRun ? (
            <bdi key={i} dir="ltr" className={chipClass}>
              {seg.text}
            </bdi>
          ) : (
            <React.Fragment key={i}>{seg.text}</React.Fragment>
          )
        )}
      </Tag>
    );
  }

  return (
    <Tag className={className}>
      {lines.map((line, lineIdx) => {
        const rtl = hasArabic(line);
        const segments = splitMixedLine(line);
        return (
          <span
            key={lineIdx}
            dir={rtl ? 'rtl' : 'ltr'}
            style={{ textAlign: rtl ? 'right' : 'left' }}
            className="block min-h-[1.25em]"
          >
            {segments.map((seg, segIdx) =>
              seg.isLtrRun ? (
                <bdi key={segIdx} dir="ltr" className={chipClass}>
                  {seg.text}
                </bdi>
              ) : (
                <React.Fragment key={segIdx}>{seg.text}</React.Fragment>
              )
            )}
          </span>
        );
      })}
    </Tag>
  );
};
