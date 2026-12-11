export function BrandLogo({
  size = 24,
  className = '',
  light = false,
}: {
  size?: number;
  className?: string;
  light?: boolean;
}) {
  const stroke = light ? '#FAF6EE' : '#171717';
  const accent = light ? '#D1A983' : '#9C765A';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="7"
        stroke={accent}
        strokeWidth="1.4"
      />
      <path
        d="M11 24V14.5C11 10.9 13.2 8.5 16 8.5C18.8 8.5 21 10.9 21 14.5V24"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M19.5 12.2C18.4 11.1 16.9 10.8 15.4 11.2C13.7 11.7 13.1 13.4 14.5 14.4L17.5 16.3C19 17.3 18.6 19.3 16.7 19.8C15 20.3 13.3 19.7 12.4 18.5"
        stroke={accent}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
