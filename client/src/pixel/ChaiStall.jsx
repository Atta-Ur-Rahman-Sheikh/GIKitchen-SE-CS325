// Integer coordinates keep the artwork on the same pixel grid as the site sprites.
// The phone header uses the chef on its own to leave room for search.
const ink = '#412d29';
const ivory = '#fff8e9';
const shade = '#ecd8bd';

// Three poses share a fixed wrist. Swapping drawings avoids rotating the pixel grid.
function Mitten() {
  return (
    <>
      <g className="chef-mitten-rest">
        <path d="M39 54h2v-2h6v2h2v3h3v9h-5v-2h-3v-2h-3v-2h-2z"/>
        <path fill={ivory} d="M41 55h2v-1h3v2h1v3h3v5h-2v-2h-3v-2h-2v-1h-2z"/>
      </g>
      <g className="chef-mitten-up" opacity="0">
        <path d="M37 51h3v2h-3zM40 46h2v3h-2z"/>
        <path d="M42 52h2v-2h6v2h2v14h-5v-2h-2v-3h-2v-3h-1z"/>
        <path fill={ivory} d="M44 53h2v-1h3v2h1v10h-2v-3h-1v-2h-2v-2h-1z"/>
      </g>
      <g className="chef-mitten-out" opacity="0">
        <path d="M37 56h2v-2h6v2h3v2h4v8h-5v-2h-4v-2h-4v-2h-2z"/>
        <path fill={ivory} d="M39 57h2v-1h3v2h3v2h3v4h-2v-2h-4v-2h-4v-1h-1z"/>
      </g>
    </>
  );
}

function Chef() {
  return (
    <g fill={ink}>
      <Mitten />
      {/* Lid */}
      <path d="M54 50v-2h3v-5h3v-2h28v2h3v5h3v2z"/>
      <path fill="#aa9282" d="M59 44h30v4H59z"/>
      <path fill={shade} d="M59 44h27v2H59z"/>
      {/* Chef hat */}
      <path d="M58 31h2v-2h2v-2h6v-2h2v-2h8v2h2v2h6v2h2v2h2v6h-2v2h-3v5H63v-5h-3v-2h-2z"/>
      <path fill={ivory} d="M60 32h2v-2h2v-1h6v-2h2v-2h4v2h2v2h6v1h2v2h2v4h-2v1h-3v5H65v-5h-3v-1h-2z"/>
      <path fill={shade} d="M65 40h18v2H65zM68 36h1v4h-1zM73 37h2v3h-2zM79 36h1v4h-1zM83 35h3v2h-3z"/>
      {/* Enamel body, face and the little blue band */}
      <path d="M50 52h2v-2h2v-2h40v2h2v2h2v22H50z"/>
      <path fill={ivory} d="M52 53h2v-2h2v-1h36v1h2v2h2v18H52z"/>
      <path fill={shade} d="M54 51h40v2h2v17h-4V53H54z"/>
      <path fill="var(--cooker-band)" d="M52 69h44v3H52z"/>
      {/* The one-pixel eyelids remain visible during a blink. */}
      <path d="M61 60h4v1h-4zM83 60h4v1h-4zM70 61h2v2h4v-2h2v3h-2v1h-4v-1h-2z"/>
      <path className="chef-eyes" d="M61 57h4v5h-4zM83 57h4v5h-4z"/>
      <path fill="#f19b92" d="M57 63h6v3h-6zM85 63h6v3h-6z"/>
      <path d="M35 35h2v-2h3v2h2v-2h3v2h2v4h-2v2h-2v2h-4v-2h-2v-2h-2z"/>
      <path fill="#df6256" d="M37 35h3v2h2v-2h3v4h-2v2h-4v-2h-2z"/>
      <path fill={ivory} d="M38 36h1v1h-1z"/>
    </g>
  );
}

function Campus() {
  return (
    <>
      <path fill="var(--stall-sky)" d="M0 0h148v74H0z"/>
      <path className="stall-clouds" fill={ivory} d="M11 30h5v-2h4v-2h8v2h4v2h3v2H11zM95 26h5v-2h4v-2h6v2h4v2h6v2H95z"/>
      <path className="stall-moon" fill="#ffe7b0" d="M21 25h6v1h-3v2h-1v4h2v1h5v-1h1v2h-2v2h-7v-1h-2v-2h-1v-6h2zM56 28h1v3h-1zM55 29h3v1h-3zM100 35h1v1h-1zM126 25h1v3h-1zM125 26h3v1h-3z"/>
      <path fill="var(--stall-hills)" d="M0 44h16v-2h8v2h5v2h5v2h8v-2h6v-2h6v-2h8v-2h16v4h10v3h10v-2h5v-3h6v-2h8v2h14v3h17v28H0z"/>
      {/* Twin towers in the distance */}
      <g fill="var(--stall-brick)" transform="translate(0 -3)">
        <path d="M105 52h26v15h-26z"/>
        <path fill="var(--stall-window)" d="M108 54h20v1h-20zM116 58h4v8h-4z"/>
        {[106, 123].map(x => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M0 38h1v-2h2v-2h3v2h2v2h1v27H0z"/>
            <path fill="#654640" opacity=".6" d="M-1 38h11v2H-1zM3 49h3v13H3z"/>
            <path fill="var(--stall-window)" d="M2 42h5v5H2z"/>
            <path fill={ink} d="M4 43h1v1h1v1H4z"/>
          </g>
        ))}
      </g>
      <path fill="var(--stall-trees)" d="M0 56h16v-3h8v2h7v4h6v-2h15v-2h38v2h11v-1h8v2h13v-2h6v-3h20v21H0z"/>
    </>
  );
}

function Awning() {
  return (
    <>
      {[6, 135].map(x => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path fill={ink} d="M0 12h7v61H0z"/>
          <path fill="#b47b56" d="M1 12h5v60H1z"/>
          <path fill="#e5b47e" d="M1 23h2v49H1z"/>
        </g>
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i} transform={`translate(${i * 17 - 2} 0)`}>
          <path fill={ink} d="M-1 0h19v15h-2v2h-2v2H3v-2H1v-2h-2z"/>
          <path fill={i % 2 ? 'var(--stall-stripe)' : 'var(--stall-canvas)'} d="M0 0h17v14h-2v2h-2v1H4v-1H2v-2H0z"/>
          <path fill={ink} opacity=".16" d="M0 11h17v1H0zM2 14h13v2h-2v1H4v-1H2z"/>
        </g>
      ))}
    </>
  );
}

function Counter() {
  return (
    <g fill={ink}>
      <path d="M0 72h148v28H0z"/>
      <path fill="var(--stall-wood)" d="M0 73h148v21H0z"/>
      <path fill="#ab6d49" d="M0 95h148v5H0z"/>
      <path fill={ivory} opacity=".38" d="M0 73h148v1H0zM0 95h148v1H0zM65 84h9v1h-9zM2 88h5v1H2zM80 90h11v1H80z"/>
      <path opacity=".16" d="M0 80h148v1H0zM61 90h8v1h-8zM137 85h7v1h-7z"/>
      {/* Resting mitten */}
      <path d="M85 71h2v-2h8v2h2v5h-2v2h-8v-2h-2z"/>
      <path fill={ivory} d="M87 72h2v-1h4v1h2v3h-2v1h-4v-1h-2z"/>
      {/* Samosas */}
      <path opacity=".25" d="M12 86h46v3H12z"/>
      <path d="M10 80h49v5h-3v2H13v-2h-3z"/>
      <path fill={ivory} d="M12 82h45v2h-3v1H15v-1h-3z"/>
      {[[24, 62], [14, 66], [31, 66]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 13h2v-3h2V7h2V4h2V1h5v3h2v4h2v3h2v3h1v3H0z"/>
          <path fill="#e69543" d="M2 14h2v-3h2V8h2V5h2V3h2v2h1v4h2v3h2v3H2z"/>
          <path fill="#ffce6c" d="M2 14h2v-3h2V8h2V5h2V3h2v5h-2v2h3v2h-2v2z"/>
          <path fill="#b36436" d="M6 12h2v1H6zM14 13h1v1h-1z"/>
        </g>
      ))}
      {/* Keep the cloth and its shadow above the front lip of the counter. */}
      <path opacity=".26" d="M102 76h34v17h-34z"/>
      <path fill="var(--stall-canvas)" d="M101 75h34v17h-34z"/>
      <path fill="var(--stall-stripe)" opacity=".44" d="M104 75h2v17h-2zM130 75h2v17h-2zM101 90h34v1h-34z"/>
      <path opacity=".22" d="M109 88h17v2h-17z"/>
      <path d="M108 74h16v3h5v9h-5v2h-2v1h-12v-2h-2z"/>
      <path fill={ivory} d="M110 76h12v11h-12zM124 79h3v5h-3z"/>
      <path fill="#ab6338" d="M111 79h10v7h-10zM111 76h10v1h-10z"/>
      <path fill="#f4c180" d="M112 80h2v4h-2z"/>
      <path className="stall-steam" fill={ivory} d="M114 71v-3h2v-2h-2v-3h2v-1h2v2h-2v1h2v4h-2v2z"/>
    </g>
  );
}

export default function ChaiStall({ compact = false }) {
  if (compact) {
    return (
      <svg aria-hidden="true" width="66" height="54" viewBox="34 22 66 54" shapeRendering="crispEdges">
        <Chef />
        <path fill={ink} d="M50 72h48v2H50z"/>
      </svg>
    );
  }
  return (
    <svg className="chai-stall" viewBox="0 0 148 100" shapeRendering="crispEdges" aria-hidden="true">
      <Campus />
      <Awning />
      <Chef />
      <Counter />
      <path fill="none" stroke="var(--ink)" d="M.5 .5h147v99H.5z"/>
    </svg>
  );
}
