import { memo, useMemo } from 'react';
import { getSprite } from './sprites.js';

// Renders a sprite grid as crisp SVG rectangles (horizontal runs merged).
function Sprite({ name, size = 32, title, className = '', style, outline = false, tints }) {
  const rects = useMemo(() => {
    const { grid, colours } = getSprite(name);
    const out = [];
    grid.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        // Keep just the ink pixels for empty hearts, stars and effort indicators.
        if ((outline && ch !== 'k') || ch === '.' || !colours[ch]) { x++; continue; }
        let end = x + 1;
        while (end < row.length && row[end] === ch) end++;
        out.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1} fill={outline ? 'currentColor' : (tints?.[ch] ?? colours[ch])} />);
        x = end;
      }
    });
    return out;
  }, [name, outline, tints]);

  return (
    <svg
      className={`sprite ${className}`}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {rects}
    </svg>
  );
}

export default memo(Sprite);
