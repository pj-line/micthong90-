import { MicVocal } from "lucide-react";

interface LogoProps {
  small?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

export function Logo({ small = false, compact = false, onClick }: LogoProps) {
  const content = (
    <>
      <span className="logo-mark" aria-hidden="true">
        <span className="logo-ring" />
        <MicVocal size={small ? 19 : 25} strokeWidth={2.4} />
        <span className="logo-spark logo-spark-a" />
        <span className="logo-spark logo-spark-b" />
      </span>
      {!compact && (
        <span className="logo-copy">
          <span className="logo-name">
            ไมค์ทอง <span className="logo-badge">90</span>
          </span>
          {!small && <span className="logo-tag">KARAOKE • VCD • DIGITAL</span>}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={`logo ${small ? "logo--sm" : ""} logo--button`} onClick={onClick} aria-label="ไมค์ทอง 90 — กลับหน้าแรก">
        {content}
      </button>
    );
  }
  return <div className={`logo ${small ? "logo--sm" : ""}`}>{content}</div>;
}
