import { useMemo } from "react";
import { encode } from "uqr";

/** Theme-aware QR code (dark modules use currentColor). */
export function QrCode({ value, className = "size-40", label }: { value: string; className?: string; label: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(value, { border: 1, ecc: "M" });
    let d = "";
    data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
    return { path: d, size };
  }, [value]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="white" rx={1} />
      <path d={path} fill="#16131f" />
    </svg>
  );
}
