// Small vector prints for the three rehearsal tickets, in a shared four-ink palette.
function Dhol() {
  return <g transform="rotate(-17 120 65)">
    <path d="M66 54 Q110 -18 168 50" fill="none" stroke="var(--ink)" strokeWidth="7" />
    <path d="M66 54 Q110 -18 168 50" fill="none" stroke="var(--paper)" strokeDasharray="4 4" strokeWidth="3" />
    <path d="M62 38 Q110 27 166 41 V106 Q107 118 62 97Z" fill="var(--ink)" />
    <path d="M64 41 Q106 34 160 43 V101 Q108 110 64 95Z" fill="var(--red)" />
    <path d="M67 43 L83 98 103 39 119 104 139 41 156 103 M67 96 L83 41 103 103 119 40 139 102 156 43"
      stroke="var(--paper)" strokeWidth="2.5" fill="none"/>
    {[82,101,120,139].map(x => <g key={x}>
      <path d={'M' + x + ' 57l7 14 -7 14 -7 -14z'} fill="var(--ink)"/>
      <circle cx={x} cy="71" r="2" fill="var(--paper)" />
    </g>)}
    {[62,164].map(x => <g key={x}>
      <ellipse cx={x} cy="70" rx={x === 62 ? 8 : 19} ry="35" fill="var(--ink)" />
      <ellipse cx={x + 1} cy="70" rx={x === 62 ? 4 : 16} ry="31" fill="var(--paper)" />
    </g>)}
    <ellipse cx="167" cy="70" rx="12" ry="26" fill="none" stroke="var(--ink)" strokeDasharray="2 3" />
    <ellipse cx="167" cy="70" rx="7" ry="14" fill="var(--ink)" />
    <path d="M31 78Q21 33 81 28M206 98Q189 56 179 59" fill="none" stroke="var(--ink)" strokeLinecap="round" strokeWidth="5"/>
    <circle cx="81" cy="28" r="5" fill="var(--red)" />
    <path d="M53 83L35 101L53 110Z M144 101L128 122L148 123Z" fill="var(--red)" />
  </g>
}

function Auto() {
  return <g stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round">
    <path d="M67 43V23Q68 18 72 18H111Q116 18 116 23V43Z" fill="var(--red)" />
    <path d="M79 20V38M104 20V38M84 18V12H99V18M50 31H135" fill="none" />
    <path d="M53 101L50 50Q50 34 65 34H146Q166 34 182 77L186 101Z" fill="var(--paper)" />
    <path d="M50 51V44Q50 33 67 33H150Q158 33 165 48Z" fill="var(--ink)"/>
    <path d="M49 70H92L99 90H137V71H180Q192 76 186 102H52Z" fill="var(--red)" />
    <path d="M142 48L150 69H179L166 48ZM64 50H91V67H64ZM99 50H131V79H103Z" fill="var(--ink)"/>
    <path d="M151 51L157 64M159 51L165 64" stroke="var(--paper)" strokeWidth="2"/>
    <path d="M51 78H89M58 85H82" stroke="var(--paper)"/>
    <path d="M153 93Q175 81 196 98" fill="var(--paper)" />
    <circle cx="184" cy="79" r="6" fill="var(--paper)" />
    {[79,174].map(x => <g key={x}>
      <circle cx={x} cy="102" r="15" fill="var(--ink)" />
      <circle cx={x} cy="102" r="8" fill="var(--paper)" />
      <circle cx={x} cy="102" r="2" />
    </g>)}
    <path d="M25 64H42M16 73H38M36 82H44" strokeLinecap="round"/>
  </g>
}

function Tape() {
  return <g transform="rotate(10 120 66)" stroke="var(--ink)" strokeWidth="3">
    <rect x="52" y="24" width="136" height="88" rx="8" fill="var(--ink)"/>
    <rect x="57" y="29" width="126" height="77" rx="5" fill="var(--paper)"/>
    <path d="M62 50H178V80H62Z" fill="var(--red)" stroke="none"/>
    <path d="M68 40H103M137 40H172M78 107L85 91H155L162 107Z" fill="var(--red)"/>
    <path d="M120 47Q101 30 120 36Q139 30 120 47" stroke="none" fill="var(--red)"/>
    <rect x="79" y="54" width="82" height="23" rx="11" fill="var(--ink)"/>
    {[92,148].map(x => <g key={x}>
      <circle cx={x} cy="65.5" r="9" fill="var(--paper)" stroke="none" />
      <circle cx={x} cy="65.5" r="5" strokeDasharray="3 2" />
      <circle cx={x} cy="100" r="2" fill="var(--ink)"/>
    </g>)}
    <rect x="108" y="61" width="24" height="9" rx="2" fill="var(--paper)" stroke="none"/>
    <path d="M30 65V34L47 28V57 M194 69V45L211 39V61" fill="none"/>
    {[25,42,189,206].map((x,i) => <ellipse key={x} cx={x} cy={[64,57,69,61][i]} rx="5" ry="4" fill="var(--ink)"/>)}
  </g>
}

export function TicketArt({ index }: { index: number }) {
  return <svg className="ticket-art" viewBox="0 0 240 132" aria-hidden="true">
    <g fill="none" stroke="var(--ink)" opacity=".5">
      {Array.from({ length: 36 }, (_, i) => <path key={i} d="M120 10V22"
        transform={'rotate(' + i * 10 + ' 120 66)'}/>)}
      <circle cx="120" cy="66" r="60" strokeDasharray="1 4" strokeWidth="2" />
    </g>
    {[[32,27,1],[204,25,.7],[215,86,1],[28,101,.65],[51,13,.4],[192,116,.5]].map(([x,y,s]) =>
      <path key={x} transform={'translate(' + x + ' ' + y + ')scale(' + s + ')'}
        fill="var(--ink)" d="M0-11 Q1 0 9 0 Q0 1 0 11 Q-1 0-9 0 Q0-1 0-11" />)}
    {index === 0 ? <Dhol/> : index === 1 ? <Auto/> : <Tape/>}
  </svg>
}
