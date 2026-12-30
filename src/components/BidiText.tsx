import React from 'react';
import { hasArabic, splitMixedLine } from '../lib/bidi';

interface BidiTextProps {
  text: string;
  className?: string;
  as?: 'p' | 'div' | 'span';
  /** Force every line LTR (e.g. for command answers) */
  forceLtr?: boolean;
}

/**
 * Renders multi-line text with per-line direction detection:
 * - Any line containing an Arabic letter renders with `dir="rtl"` and `text-align: right`.
 * - Lines without Arabic render with `dir="ltr"` and `text-align: left`.
 * - English terms and commands inside Arabic lines are wrapped in `<bdi dir="ltr">`.
 */
export const BidiText: React.FC<BidiTextProps> = ({
  text,
  className = '',
  as: Tag = 'div',
  forceLtr = false,
}) => {
  if (forceLtr) {
    return (
      <Tag dir="ltr" style={{ textAlign: 'left' }} className={className}>
        {text}
      </Tag>
    );
  }

  const lines = text.split('\n');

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
            <bdi key={i} dir="ltr" className="unicode-bidi-isolate">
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
                <bdi key={segIdx} dir="ltr" className="unicode-bidi-isolate">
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
