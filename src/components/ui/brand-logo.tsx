import { cn } from "@/lib/cn";

export function BrandLogo({ className, size = 40 }: { className?: string; size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <rect width="512" height="512" rx="116" fill="#194432" />
      <rect x="16" y="16" width="480" height="480" rx="102" stroke="#26714E" strokeWidth="6" />
      <path
        d="M112 184C112 157.49 133.49 136 160 136H316C342.51 136 364 157.49 364 184V212H112V184Z"
        fill="#BEF264"
      />
      <path
        d="M112 224H364V240H392C414.091 240 432 257.909 432 280V328C432 341.255 421.255 352 408 352H394C389.582 329.188 369.512 312 345.5 312C321.488 312 301.418 329.188 297 352H215C210.582 329.188 190.512 312 166.5 312C142.488 312 122.418 329.188 118 352H112C98.7452 352 88 341.255 88 328V248C88 234.745 98.7452 224 112 224Z"
        fill="#F8F6F0"
      />
      <rect x="140" y="246" width="144" height="52" rx="12" fill="#194432" />
      <path d="M356 254H388C399.046 254 408 262.954 408 274V294H356V254Z" fill="#194432" />
      <circle cx="166.5" cy="360" r="34" fill="#BEF264" />
      <circle cx="166.5" cy="360" r="14" fill="#194432" />
      <circle cx="345.5" cy="360" r="34" fill="#BEF264" />
      <circle cx="345.5" cy="360" r="14" fill="#194432" />
      <rect x="156" y="264" width="112" height="12" rx="6" fill="#FCD34D" />
    </svg>
  );
}
