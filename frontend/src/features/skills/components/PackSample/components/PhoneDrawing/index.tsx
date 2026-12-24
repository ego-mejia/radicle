import * as S from './style';

/** A page on a phone: with its text and button past the edge, or in their place. */
export function PhoneDrawing({ broken = false }: { broken?: boolean }) {
  const right = broken ? 34 : 0;
  return (
    <S.Drawing viewBox="0 0 160 150" aria-hidden>
      <S.Screen x="30" y="6" width="100" height="138" rx="12" />
      <S.Ink x="42" y="22" width={46 + right} height="9" rx="4.5" />
      <S.Line x="42" y="40" width={76 + right} height="6" rx="3" />
      <S.Line x="42" y="52" width={58 + right} height="6" rx="3" />
      <S.Line x="42" y={broken ? 50 : 72} width={76 + right} height="26" rx="6" />
      <S.Fill x={broken ? 74 : 42} y="112" width="76" height="18" rx="9" />
      {broken && <S.Edge d="M130 18v114" />}
    </S.Drawing>
  );
}
