import Sprite from './Sprite.jsx';

// The medal and its ornaments share a 48-unit grid. The inner 16x16 slot
// fits any of the sprites an admin can choose, including food and utensils.
const rim = 'M18 7H30V9H34V12H37V16H39V28H37V32H34V35H30V37H18V35H14V32H11V28H9V16H11V12H14V9H18Z';
const face = 'M19 11H29V13H33V17H35V27H33V31H29V33H19V31H15V27H13V17H15V13H19Z';

function Side({ tier }) {
  return <>
    <path fill="var(--edge)" stroke="var(--ink)" strokeWidth="2"
      d="M14 31H23V39H21V45H19V43H17V41H14V42H10V39H12V35H14Z" />
    <path fill="var(--enamel)" d="M14 35H21V39H20V43H19V41H17V40H14V41H11V40H13V37H14Z" />
    <path fill="var(--glint)" d="M15 35H17V38H16V39H14V38H15Z" />
    {(tier === 'Rare' || tier === 'Legendary') && (
      <g className="medal-wing">
        <path fill="var(--glint)" stroke="var(--ink)" strokeWidth="2"
          d="M12 17H9V15H6V13H2V20H4V24H6V27H9V29H13V17Z" />
        <path fill="var(--enamel)" d="M3 17H5V19H9V21H6V20H4V19H3ZM5 22H7V23H10V26H7V24H5Z" />
      </g>
    )}
    {tier === 'Epic' && (
      <g className="medal-gem">
        <path fill="var(--enamel)" stroke="var(--ink)" strokeWidth="2"
          d="M5 16H7V19H9V25H7V28H5V25H3V19H5Z" />
        <path fill="white" d="M5 19H7V21H6V23H4V21H5Z" />
      </g>
    )}
  </>;
}

function Spark({ x, y, second }) {
  return <g transform={`translate(${x} ${y})`}>
    <g className={second ? 'medal-spark second' : 'medal-spark'}>
      <path fill="var(--edge)" d="M-1 -4H1V-2H2V-1H4V1H2V2H1V4H-1V2H-2V1H-4V-1H-2V-2H-1Z" />
      <path fill="#fffce5" d="M-1 -2H1V-1H2V1H1V2H-1V1H-2V-1H-1Z" />
    </g>
  </g>;
}

export default function BadgeMedal({ badge }) {
  const tier = badge.rarity;
  return <span className="badge-art" data-tier={tier} aria-hidden="true">
    <span className="medal-float">
      <svg viewBox="0 0 48 48" shapeRendering="crispEdges" fill="none">
        <Side tier={tier} />
        <g transform="translate(48 0) scale(-1 1)"><Side tier={tier} /></g>
        <path d={rim} stroke="var(--ink)" strokeWidth="2" fill="var(--edge)" />
        <path fill="var(--enamel)" d="M18 8H30V10H34V13H36V16H38V26H36V30H33V33H29V35H19V33H15V30H12V26H10V16H12V13H14V10H18Z" />
        <path fill="var(--glint)" d="M18 8H30V10H18V12H14V10H18ZM12 13H15V16H12V21H10V16H12ZM30 10H33V12H30ZM33 27H36V30H33Z" />
        <path d={face} stroke="var(--edge)" strokeWidth="2" fill="#fff8e6" />
        <path fill="var(--wash)" d="M20 12H28V14H20V16H17V19H15V25H14V17H16V14H20Z" />
        {tier === 'Legendary' && <g className="medal-crown">
          <path fill="#ffca38" stroke="var(--ink)" strokeWidth="2" d="M16 4H19V6H21V4H23V2H25V4H27V6H29V4H32V8H31V11H17V8H16Z" />
          <path fill="#fffaab" d="M17 5H19V8H17ZM23 3H25V5H23ZM29 5H31V8H29Z" />
          <path fill="#e34c38" d="M23 6H25V9H23Z" />
        </g>}
        {tier === 'Epic' && <path stroke="var(--ink)" strokeWidth="2" fill="var(--enamel)" d="M22 3H26V5H28V9H26V11H22V9H20V5H22Z" />}
        {tier === 'Epic' && <path fill="#fff4ff" d="M23 4H25V6H23V8H21V6H23Z" />}
        {tier !== 'Common' && <><Spark x={40} y={9} /><Spark x={7} y={34} second /></>}
        {tier === 'Legendary' && <><Spark x={8} y={7} second /><Spark x={41} y={35} /></>}
      </svg>
      <Sprite name={badge.sprite} size={32} />
    </span>
  </span>;
}
