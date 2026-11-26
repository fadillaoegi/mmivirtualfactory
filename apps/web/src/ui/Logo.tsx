/** Original logo supplied by the user; preserve its colors and proportions. */
export function Logo({ size = 40, title = "Mash Moshem Indonesia" }: { size?: number; title?: string }) {
  return (
    <img src="/mmi-logo.png" width={size} height={size} alt={title} style={{ flex: "none", objectFit: "contain" }} />
  );
}
