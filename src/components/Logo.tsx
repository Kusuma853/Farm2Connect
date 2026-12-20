interface LogoProps {
  tone?: 'light' | 'dark';
}

export function Logo({ tone = 'dark' }: LogoProps) {
  const isLight = tone === 'light';
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="9"
          fill={isLight ? '#B7E36A' : '#123D2A'}
        />
        <path
          d="M9.5 21.5C9.5 14.5 14.5 9.5 22.5 9.5C22.5 17.5 17.5 22.5 10.5 22.5"
          stroke={isLight ? '#123D2A' : '#B7E36A'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9.5 22.5L16.5 15.5"
          stroke={isLight ? '#123D2A' : '#4CAF50'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-display text-lg font-bold tracking-tight ${
          isLight ? 'text-white' : 'text-[#123D2A]'
        }`}
      >
        Farm2Connect
      </span>
    </span>
  );
}
