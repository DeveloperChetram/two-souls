import type { PlayerRole } from '@shared/events';

interface SuccessOverlayProps {
  myRole: PlayerRole;
  myName: string;
  partnerName: string;
}

export function SuccessOverlay({ myRole, myName, partnerName }: SuccessOverlayProps) {
  const maleName = myRole === 'male' ? myName : partnerName;
  const femaleName = myRole === 'female' ? myName : partnerName;

  return (
    <section id="success" className="screen">
      <div className="merge">
        <span className="h l">♥︎</span>
        <span className="h r">♥︎</span>
        <span className="h c">♥︎</span>
      </div>
      <div className="names" id="successNames">
        <span className="m">{maleName}</span>
        {' ♥ '}
        <span className="f">{femaleName}</span>
      </div>
      <div className="sub2">connected · entering your world</div>
    </section>
  );
}
