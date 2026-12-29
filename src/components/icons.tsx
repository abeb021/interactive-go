import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 15, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...rest,
  };
}

export function HomeIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 7.2 8 2.5l5.5 4.7V13.5h-3.7V9.8H6.2v3.7H2.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function GitHubIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path
        d="M8 1.4a6.7 6.7 0 0 0-2.1 13c.3 0 .5-.2.5-.4v-1.4c-1.9.4-2.3-.9-2.3-.9-.3-.8-.8-1-.8-1-.6-.4.1-.4.1-.4.7 0 1 .7 1 .7.6 1.1 1.6.8 2 .6 0-.5.2-.8.5-1-1.5-.2-3.1-.8-3.1-3.4 0-.7.3-1.3.7-1.8-.1-.2-.3-.9.1-1.8 0 0 .6-.2 1.9.7a6.5 6.5 0 0 1 3.4 0c1.3-.9 1.9-.7 1.9-.7.4.9.2 1.6.1 1.8.4.5.7 1.1.7 1.8 0 2.6-1.6 3.2-3.1 3.4.2.2.5.7.5 1.4v2c0 .2.2.4.5.4A6.7 6.7 0 0 0 8 1.4Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function KeyboardIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="1.5" y="3.5" width="13" height="9" rx="1" />
      <path d="M4 6.5h.01M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01M4 9h.01M11.8 9h.01M6 9h4" />
    </svg>
  );
}

export function ListIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 4.5h10M3 8h10M3 11.5h10" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="0.5" />
      <path d="M10.5 5.5v-3h-8v8h3" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m3.5 3.5 9 9m0-9-9 9" />
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 8h11m-4-4 4 4-4 4" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M13.5 8h-11m4-4-4 4 4 4" />
    </svg>
  );
}

export function PlayIcon({ size = 14, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" {...rest}>
      <path d="M4.2 2.4v11.2L13 8 4.2 2.4Z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon({ size = 14, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" {...rest}>
      <rect x="3.4" y="2.4" width="3.2" height="11.2" fill="currentColor" />
      <rect x="9.4" y="2.4" width="3.2" height="11.2" fill="currentColor" />
    </svg>
  );
}

export function RestartIcon({ size = 15, ...rest }: IconProps) {
  return (
    <svg {...base({ size, ...rest })}>
      <path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4" />
      <path d="M2.6 2.6v2.8h2.8" />
    </svg>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 13V3m-4 4 4-4 4 4" />
    </svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 3v10m-4-4 4 4 4-4" />
    </svg>
  );
}
