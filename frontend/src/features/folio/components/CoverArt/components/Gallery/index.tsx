import { useId } from 'react';
import { COVER_COLORS as C } from '../../../../../../styles/theme';

// The gallery's images, drawn here with the palette (no stock photos). Each fills a 3:1 box
// and is cut to fit wider or taller covers.
const SCENES: Record<string, (id: string) => React.ReactNode> = {
  hills: (id) => (
    <>
      <Sky id={id} top={C.sky} bottom={C.limeSoft} />
      <circle cx="900" cy="120" r="56" fill={C.sun} />
      <path d="M0 250C200 170 380 190 560 240S900 290 1200 200V400H0Z" fill={C.sprout} />
      <path d="M0 310C240 240 480 270 700 310S1000 330 1200 280V400H0Z" fill={C.moss} />
      <path d="M0 360C300 320 600 350 900 340S1100 350 1200 330V400H0Z" fill={C.teal} />
    </>
  ),
  sea: (id) => (
    <>
      <Sky id={id} top={C.blue} bottom={C.sky} />
      <circle cx="300" cy="170" r="64" fill={C.sun} />
      <rect y="250" width="1200" height="150" fill={C.teal} />
      <path d="M0 290Q150 270 300 290T600 290T900 290T1200 290" stroke={C.sky} strokeWidth="6" />
      <path d="M0 340Q150 320 300 340T600 340T900 340T1200 340" stroke={C.sky} strokeWidth="4" />
    </>
  ),
  sunset: (id) => (
    <>
      <Sky id={id} top={C.magenta} bottom={C.orange} />
      <circle cx="600" cy="280" r="110" fill={C.sun} />
      <path d="M0 300C260 260 420 330 640 300S1000 250 1200 290V400H0Z" fill={C.ink} />
    </>
  ),
  stripes: () => (
    <>
      <rect width="1200" height="400" fill={C.teal} />
      <g transform="rotate(-25 600 200)" fill={C.moss}>
        {Array.from({ length: 16 }, (_, i) => (
          <rect key={i} x={-200 + i * 110} y="-400" width="48" height="1200" />
        ))}
      </g>
    </>
  ),
  night: (id) => (
    <>
      <Sky id={id} top={C.night} bottom={C.blue} />
      <circle cx="920" cy="110" r="44" fill={C.mist} />
      {[160, 330, 470, 640, 760, 1080].map((x, i) => (
        <circle key={x} cx={x} cy={60 + ((i * 47) % 140)} r="3" fill={C.mist} />
      ))}
      <path d="M0 300C220 230 420 260 620 300S1000 260 1200 300V400H0Z" fill={C.ink} />
    </>
  ),
  leaves: () => (
    <>
      <rect width="1200" height="400" fill={C.limeSoft} />
      <g fill={C.sprout}>
        <ellipse cx="220" cy="210" rx="160" ry="56" transform="rotate(-30 220 210)" />
        <ellipse cx="980" cy="170" rx="180" ry="60" transform="rotate(25 980 170)" />
      </g>
      <g fill={C.moss}>
        <ellipse cx="520" cy="280" rx="200" ry="64" transform="rotate(-12 520 280)" />
        <ellipse cx="760" cy="90" rx="120" ry="40" transform="rotate(35 760 90)" />
      </g>
      <ellipse cx="380" cy="60" rx="110" ry="36" fill={C.lime} transform="rotate(15 380 60)" />
    </>
  ),
};

function Sky({ id, top, bottom }: { id: string; top: string; bottom: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="1200" height="400" fill={`url(#${id})`} />
    </>
  );
}

/** One of the gallery's images by name (`hills`), or nothing for an unknown one. */
export function Gallery({ name }: { name: string }) {
  // Without colons, so url(#id) works everywhere.
  const id = `cover-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scene = SCENES[name];
  if (!scene) return null;
  return (
    <svg viewBox="0 0 1200 400" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden>
      {scene(id)}
    </svg>
  );
}
