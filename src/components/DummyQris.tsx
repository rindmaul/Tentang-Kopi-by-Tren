// Pola mirip QR untuk demo pembayaran. Bukan QR yang valid, jadi tidak bisa dipindai.
const SIZE = 29;

function random(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function inFinder(x: number, y: number) {
  const near = (v: number, start: number) => v >= start && v < start + 8;
  return (
    (near(x, 0) && near(y, 0)) ||
    (near(x, SIZE - 8) && near(y, 0)) ||
    (near(x, 0) && near(y, SIZE - 8))
  );
}

export function DummyQris({ seed }: { seed: string }) {
  const next = random(seed);
  const logo = (v: number) => v >= 10 && v < SIZE - 10;
  const cells: string[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (inFinder(x, y) || (logo(x) && logo(y))) continue;
      const timing = (x === 6 || y === 6) && (x + y) % 2 === 0;
      if (timing || next() > 0.52) cells.push(`M${x} ${y}h1v1h-1z`);
    }
  }
  const finders = [
    [0, 0],
    [SIZE - 7, 0],
    [0, SIZE - 7],
  ].map(
    ([x, y]) =>
      `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`,
  );
  return (
    <svg
      viewBox={`-2 -2 ${SIZE + 4} ${SIZE + 4}`}
      role="img"
      aria-label="Kode QRIS dummy untuk simulasi pembayaran"
      shapeRendering="crispEdges"
    >
      <rect x="-2" y="-2" width={SIZE + 4} height={SIZE + 4} fill="#fff" />
      <path
        d={cells.join("") + finders.join("")}
        fill="#111"
        fillRule="evenodd"
      />
      <rect x="10.4" y="12.4" width="8.2" height="4.2" rx=".6" fill="#111" />
      <text
        x={SIZE / 2}
        y="15.2"
        fill="#fff"
        fontSize="1.7"
        fontWeight="600"
        textAnchor="middle"
        fontFamily="Arial, sans-serif"
      >
        DUMMY
      </text>
    </svg>
  );
}
