// Line icons for the client card, 16 px, stroke follows the text color (same style as the menu icons).
import type { JSX, ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }): JSX.Element {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export const FemaleIcon = (): JSX.Element => (
  <Icon>
    <circle cx="12" cy="8" r="5" />
    <path d="M12 13v8m-4-3h8" />
  </Icon>
);
export const MaleIcon = (): JSX.Element => (
  <Icon>
    <circle cx="9" cy="15" r="5" />
    <path d="m13 11 7-7m-6 0h6v6" />
  </Icon>
);

export const UserIcon = (): JSX.Element => (
  <Icon>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
  </Icon>
);

export const PinIcon = (): JSX.Element => (
  <Icon>
    <path d="M19 10c0 5.5-7 11-7 11s-7-5.5-7-11a7 7 0 0 1 14 0Z" />
    <circle cx="12" cy="10" r="2.5" />
  </Icon>
);

export const IdCardIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="11" r="2" />
    <path d="M6.5 16c.5-1.5 1.5-2 2.5-2s2 .5 2.5 2M14 10h4M14 13h3" />
  </Icon>
);

export const HeartPulseIcon = (): JSX.Element => (
  <Icon>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
    <path d="M6 12h3l1.5-2.5 2 4L14 12h2" />
  </Icon>
);

export const ReceiptIcon = (): JSX.Element => (
  <Icon>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6M9 12h6" />
  </Icon>
);

export const LandmarkIcon = (): JSX.Element => (
  <Icon>
    <path d="M3 9 12 4l9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 21h18" />
  </Icon>
);

export const PhoneIcon = (): JSX.Element => (
  <Icon>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />
  </Icon>
);

export const BriefcaseIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18" />
  </Icon>
);

export const NoteIcon = (): JSX.Element => (
  <Icon>
    <path d="M5 4h14v12l-5 5H5z" />
    <path d="M14 21v-5h5M8.5 9h7M8.5 13h4" />
  </Icon>
);

export const GroupIcon = (): JSX.Element => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.6 2.6 3 5.2" />
  </Icon>
);

export const CarIcon = (): JSX.Element => (
  <Icon>
    <path d="M5 16V12l2-5h10l2 5v4" />
    <path d="M3 16h18v3H3z" />
    <circle cx="7.5" cy="19" r="1.5" />
    <circle cx="16.5" cy="19" r="1.5" />
  </Icon>
);

export const PolicyIcon = (): JSX.Element => (
  <Icon>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M14 3v5h5M9 13h7M9 17h5" />
  </Icon>
);

export const ClockIcon = (): JSX.Element => (
  <Icon>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

export const CalendarIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M7 3v4m10-4v4M3 10h18" />
  </Icon>
);

export const PaymentIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 10h18M7 15h4" />
  </Icon>
);

export const ListIcon = (): JSX.Element => (
  <Icon>
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </Icon>
);

export const PlusIcon = (): JSX.Element => (
  <Icon>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const MoreIcon = (): JSX.Element => (
  <Icon>
    <circle cx="6" cy="12" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="18" cy="12" r="1" />
  </Icon>
);

export const StarIcon = (): JSX.Element => (
  <Icon>
    <path d="m12 4 2.5 5 5.5.8-4 3.9.9 5.5L12 16.6l-4.9 2.6.9-5.5-4-3.9 5.5-.8z" />
  </Icon>
);

export const CloseIcon = (): JSX.Element => (
  <Icon>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);

export const CheckIcon = (): JSX.Element => (
  <Icon>
    <path d="m5 12 5 5L20 7" />
  </Icon>
);

export const CopyIcon = (): JSX.Element => (
  <Icon>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </Icon>
);

export const ReloadIcon = (): JSX.Element => (
  <Icon>
    <path d="M20 12a8 8 0 1 1-2.3-5.7" />
    <path d="M20 4v5h-5" />
  </Icon>
);

export const ChevronIcon = (): JSX.Element => (
  <Icon>
    <path d="m9 6 6 6-6 6" />
  </Icon>
);

export const GiftIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M5 12v8h14v-8M12 8v12m0-12H8.5A2.5 2.5 0 1 1 11 5.5L12 8Zm0 0h3.5A2.5 2.5 0 1 0 13 5.5L12 8Z" />
  </Icon>
);

export const WarningIcon = (): JSX.Element => (
  <Icon>
    <path d="M10.3 4.9 3.2 17.7a1.6 1.6 0 0 0 1.4 2.3h14.8a1.6 1.6 0 0 0 1.4-2.3L13.7 4.9a2 2 0 0 0-3.4 0ZM12 9v4m0 3v.1" />
  </Icon>
);

export const CheckCircleIcon = (): JSX.Element => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="m9 12.2 2 2 4-4.2" />
  </Icon>
);

export const XCircleIcon = (): JSX.Element => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="m9.5 9.5 5 5m0-5-5 5" />
  </Icon>
);

export const ExternalLinkIcon = (): JSX.Element => (
  <Icon>
    <path d="M14 5h5v5M10 14 19 5" />
    <path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
  </Icon>
);

export const DownloadIcon = (): JSX.Element => (
  <Icon>
    <path d="M12 4v11m0 0-4-4m4 4 4-4" />
    <path d="M5 18h14" />
  </Icon>
);

export const UploadIcon = (): JSX.Element => (
  <Icon>
    <path d="M12 15V4m0 0L8 8m4-4 4 4M5 15v4h14v-4" />
  </Icon>
);

export const AtIcon = (): JSX.Element => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
  </Icon>
);

export const MailIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m4 7 8 6 8-6" />
  </Icon>
);

export const WhatsAppIcon = (): JSX.Element => (
  <Icon>
    <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
    <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
  </Icon>
);

export const EyeIcon = (): JSX.Element => (
  <Icon>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

export const TrashIcon = (): JSX.Element => (
  <Icon>
    <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" />
  </Icon>
);

/** A small round button that shows only an icon; the label is for screen readers and the tooltip. */
export function IconButton(props: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      className="press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40"
    >
      {props.children}
    </button>
  );
}
