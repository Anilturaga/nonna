// Nonna's portrait: a soft painted bust, not a cartoon. Light from the top left, no outlines, shading only.
// Moods change small things (mouth, gaze, lids), the way a real face does.
export type FaceMood = "idle" | "listen" | "think" | "talk" | "happy";

const SKIN = "#e9bfa0", SKIN_LT = "#f6dcc6", SKIN_DK = "#c48f72", SKIN_DEEP = "#a87258";
const HAIR = "#d8d4ce", HAIR_LT = "#f4f2ee", HAIR_DK = "#a8a29a";

export function faceSvg(mood: FaceMood): string {
  const gazeX = mood === "think" ? 1.4 : 0;
  const gazeY = mood === "think" ? -1.3 : 0;
  const lid = mood === "happy" ? 1.6 : mood === "listen" ? -0.4 : 0.6;
  const eye = (cx: number): string => `
    <g>
      <path d="M${cx - 5.2} 49.6 Q${cx} ${45.6 + lid} ${cx + 5.2} 49.4 Q${cx} 52.4 ${cx - 5.2} 49.6Z" fill="#f4ebe2"/>
      <circle cx="${cx + gazeX}" cy="${49.4 + gazeY}" r="2.35" fill="#5a3f30"/>
      <circle cx="${cx + gazeX}" cy="${49.4 + gazeY}" r="1.15" fill="#2a1d17"/>
      <circle cx="${cx + gazeX - 0.8}" cy="${48.6 + gazeY}" r=".6" fill="#fff" opacity=".9"/>
      <path d="M${cx - 5.6} 49.5 Q${cx} ${44.8 + lid} ${cx + 5.6} 49.2" fill="none" stroke="#6e4a3a" stroke-width="1.05" stroke-linecap="round" opacity=".85"/>
      <path d="M${cx - 5} ${46.4 + lid * 0.6} Q${cx} ${43 + lid * 0.6} ${cx + 5} ${46.2 + lid * 0.6}" fill="none" stroke="${SKIN_DK}" stroke-width=".7" opacity=".5"/>
      <path d="M${cx - 4.2} 53 Q${cx} 54.6 ${cx + 4.2} 52.8" fill="none" stroke="${SKIN_DK}" stroke-width=".6" opacity=".45"/>
    </g>`;
  const mouth =
    mood === "talk"
      ? `<g><path d="M44.6 69.4 Q50 68.2 55.4 69.4 Q50 73.6 44.6 69.4Z" fill="#7a3a33"><animate attributeName="d" dur=".82s" repeatCount="indefinite"
            values="M44.6 69.4 Q50 68.2 55.4 69.4 Q50 70.6 44.6 69.4Z;M44.6 69.4 Q50 68.2 55.4 69.4 Q50 74.2 44.6 69.4Z;M44.6 69.4 Q50 68.2 55.4 69.4 Q50 71.6 44.6 69.4Z;M44.6 69.4 Q50 68.2 55.4 69.4 Q50 73.4 44.6 69.4Z;M44.6 69.4 Q50 68.2 55.4 69.4 Q50 70.6 44.6 69.4Z"/></path>
         <path d="M44 69.3 Q47 67.4 50 68.1 Q53 67.4 56 69.3 Q50 68.6 44 69.3Z" fill="#b8706a"/></g>`
      : mood === "listen"
        ? `<path d="M45 69.2 Q47.4 67.8 50 68.4 Q52.6 67.8 55 69.2 Q50 71.4 45 69.2Z" fill="#b8706a"/><path d="M46.4 69.3 Q50 70.2 53.6 69.3" stroke="#7a3a33" stroke-width=".7" fill="none"/>`
        : mood === "think"
          ? `<path d="M45.4 69.6 Q48 68.4 50.4 68.9 Q53 68.6 54.6 69.2 Q50 70.8 45.4 69.6Z" fill="#b8706a"/><path d="M46 69.6 Q50 69.9 54 69.3" stroke="#7a3a33" stroke-width=".7" fill="none"/>`
          : `<path d="M44 68.8 Q47 67.6 50 68.2 Q53 67.6 56 68.8 Q50 72.6 44 68.8Z" fill="#b8706a"/><path d="M44.6 68.9 Q50 ${mood === "happy" ? 71.6 : 70.6} 55.4 68.9" stroke="#7a3a33" stroke-width=".75" fill="none" stroke-linecap="round"/>`;
  return `<svg viewBox="14 13 72 72" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="nf-bg" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#f7efe2"/><stop offset="1" stop-color="#e3d3bd"/></radialGradient>
    <radialGradient id="nf-skin" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="${SKIN_LT}"/><stop offset=".55" stop-color="${SKIN}"/><stop offset="1" stop-color="${SKIN_DK}"/></radialGradient>
    <radialGradient id="nf-hair" cx=".35" cy=".25" r=".85"><stop offset="0" stop-color="${HAIR_LT}"/><stop offset=".6" stop-color="${HAIR}"/><stop offset="1" stop-color="${HAIR_DK}"/></radialGradient>
    <linearGradient id="nf-cardi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9c6b58"/><stop offset="1" stop-color="#6f4a3e"/></linearGradient>
    <filter id="nf-b2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
    <filter id="nf-b1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".9"/></filter>
    <clipPath id="nf-clip"><circle cx="50" cy="50" r="50"/></clipPath>
  </defs>
  <g>
    <!-- shoulders: cardigan over a cream blouse -->
    <path d="M6 104 Q10 84 30 80 Q40 78 44 82 L56 82 Q60 78 70 80 Q90 84 94 104Z" fill="url(#nf-cardi)"/>
    <path d="M40 80 L50 92 L60 80 Q55 84 50 84 Q45 84 40 80Z" fill="#f1e8da"/>
    <path d="M36 82 Q43 86 50 93 Q57 86 64 82" fill="none" stroke="#5a3a30" stroke-width=".8" opacity=".35"/>
    <circle cx="50" cy="96" r="1.2" fill="#e8dccb" opacity=".9"/>
    <!-- neck -->
    <path d="M41 70 Q41 80 40 82 Q50 88 60 82 Q59 80 59 70Z" fill="${SKIN_DK}"/>
    <path d="M42 74 Q50 80 58 74 L58 72 Q50 77 42 72Z" fill="${SKIN_DEEP}" opacity=".35" filter="url(#nf-b1)"/>
    <!-- hair behind -->
    <path d="M24 52 Q20 26 50 20 Q80 26 76 52 Q74 62 70 64 L30 64 Q26 62 24 52Z" fill="${HAIR_DK}"/>
    <!-- ears + pearls -->
    <ellipse cx="27.6" cy="53" rx="3.4" ry="5.4" fill="${SKIN_DK}"/><ellipse cx="72.4" cy="53" rx="3.4" ry="5.4" fill="${SKIN_DK}"/>
    <circle cx="27.8" cy="59.6" r="1.5" fill="#f6f1ea"/><circle cx="27.4" cy="59.2" r=".5" fill="#fff"/>
    <circle cx="72.2" cy="59.6" r="1.5" fill="#efe7dc"/>
    <!-- face -->
    <path d="M29 50 Q29 30 50 29 Q71 30 71 50 Q71 64 63 71 Q57 76 50 76 Q43 76 37 71 Q29 64 29 50Z" fill="url(#nf-skin)"/>
    <!-- soft modelling: jaw + cheek shadow, cheek warmth, forehead light -->
    <path d="M60 58 Q66 66 58 74 Q66 70 69 60Z" fill="${SKIN_DEEP}" opacity=".28" filter="url(#nf-b2)"/>
    <ellipse cx="39" cy="61" rx="5.6" ry="3.4" fill="#e08f80" opacity=".32" filter="url(#nf-b2)"/>
    <ellipse cx="61" cy="61" rx="5.6" ry="3.4" fill="#d98274" opacity=".28" filter="url(#nf-b2)"/>
    <ellipse cx="44" cy="37" rx="9" ry="4" fill="#fff4ea" opacity=".45" filter="url(#nf-b2)"/>
    <!-- age: soft laugh lines + crow's feet -->
    <path d="M43.4 62 Q41.6 66 43.6 70" fill="none" stroke="${SKIN_DEEP}" stroke-width=".7" opacity=".38"/>
    <path d="M56.6 62 Q58.4 66 56.4 70" fill="none" stroke="${SKIN_DEEP}" stroke-width=".7" opacity=".38"/>
    <path d="M31.6 48 l-2 -1 M31.8 50.4 l-2.2 .2" stroke="${SKIN_DEEP}" stroke-width=".45" opacity=".35"/>
    <path d="M68.4 48 l2 -1 M68.2 50.4 l2.2 .2" stroke="${SKIN_DEEP}" stroke-width=".45" opacity=".35"/>
    <path d="M42 39.6 Q50 38.6 58 39.6" stroke="${SKIN_DEEP}" stroke-width=".5" fill="none" opacity=".25"/>
    <!-- nose: shading only -->
    <path d="M50 51 Q48.4 58 47 61.4 Q50 63.4 53 61.4 Q51.8 58 50 51Z" fill="${SKIN_DK}" opacity=".35" filter="url(#nf-b1)"/>
    <path d="M46.6 61.4 Q48 62.8 50 62.4 Q52 62.8 53.4 61.4" fill="none" stroke="${SKIN_DEEP}" stroke-width=".7" opacity=".55"/>
    <ellipse cx="49.2" cy="58" rx="1.1" ry="2.2" fill="#fff3e8" opacity=".5"/>
    <!-- brows -->
    <path d="M33.6 44.4 Q38.6 41.6 43.8 43.6" fill="none" stroke="#9a928a" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>
    <path d="M56.2 43.6 Q61.4 41.6 66.4 44.4" fill="none" stroke="#9a928a" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>
    <g class="blink">${eye(38.6)}${eye(61.4)}</g>
    ${mouth}
    <!-- glasses: thin gold wire -->
    <g fill="none" stroke="#b08a4e" stroke-width=".85" opacity=".95">
      <rect x="31" y="44" width="15" height="11.6" rx="5.4"/><rect x="54" y="44" width="15" height="11.6" rx="5.4"/>
      <path d="M46 48.4 Q50 46.6 54 48.4"/><path d="M31 48 L28 47"/><path d="M69 48 L72 47"/>
    </g>
    <path d="M33.4 46 Q36 45 38.4 45.4" stroke="#fff" stroke-width=".7" opacity=".55" fill="none"/>
    <path d="M56.4 46 Q59 45 61.4 45.4" stroke="#fff" stroke-width=".7" opacity=".55" fill="none"/>
    <!-- hair front: silver, parted in the middle -->
    <path d="M28.4 50 Q25 26 50 21.6 Q75 26 71.6 50 Q70 38 62 34 Q56 31.6 50 33.4 Q44 31.6 38 34 Q30 38 28.4 50Z" fill="url(#nf-hair)"/>
    <path d="M32 44 Q34 34 44 30.6 M36 41 Q40 33 48 31.4 M68 44 Q66 34 56 30.6 M64 41 Q60 33 52 31.4" fill="none" stroke="${HAIR_DK}" stroke-width=".55" opacity=".55"/>
    <!-- swept out to each side from the crown -->
    <path d="M48.6 22.6 Q40 24.4 32 37 M48.4 26 Q38 28.4 30.6 44 M51.4 22.6 Q60 24.4 68 37 M51.6 26 Q62 28.4 69.4 44" fill="none" stroke="${HAIR_DK}" stroke-width=".55" opacity=".5"/>
    <path d="M38 31 Q46 28 54 29" fill="none" stroke="#fff" stroke-width="1.1" opacity=".55" filter="url(#nf-b1)"/>
  </g>
</svg>`;
}
