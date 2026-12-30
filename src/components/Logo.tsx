import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
}

export const Logo: React.FC<LogoProps> = ({ size = 'md', variant = 'dark' }) => {
  const dims =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';
  const strokeColor = variant === 'light' ? '#ffffff' : '#111c33';
  const fillColor = variant === 'light' ? 'rgba(255,255,255,0.08)' : '#111c33';
  const innerColor = '#ffffff';

  return (
    <svg
      viewBox="0 0 40 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${dims} shrink-0`}
      aria-hidden="true"
    >
      <path
        d="M20 2L4 8.5V20.5C4 30.8 10.8 39.6 20 42C29.2 39.6 36 30.8 36 20.5V8.5L20 2Z"
        fill={fillColor}
        stroke={strokeColor}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 17.5L17.5 21.5L12.5 25.5"
        stroke={innerColor}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 25.5H27"
        stroke={innerColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
};
