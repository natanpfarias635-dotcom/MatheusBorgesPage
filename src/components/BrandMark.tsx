import React from "react";

interface BrandMarkProps {
  size?: number;
  variant?: "badge" | "bare";
  className?: string;
}

/**
 * Monograma oficial MBC (Dr. Matheus Borges Coronado).
 * No modo "badge", envolve o monograma metálico em um selo verde eucalipto profundo
 * para garantir alto contraste em superfícies claras.
 */
export function BrandMark({
  size = 42,
  variant = "badge",
  className = "",
}: BrandMarkProps) {
  if (variant === "bare") {
    return (
      <img
        src="/images/logo-mbc-mark.png"
        alt="Monograma Dr. Matheus Borges Coronado"
        width={size}
        height={size}
        className={`brand-mark-bare ${className}`.trim()}
        style={{ width: size, height: size, objectFit: "contain", flexShrink: 0 }}
      />
    );
  }

  return (
    <span
      className={`brand-logo-badge ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img
        src="/images/logo-mbc-mark.png"
        alt=""
        style={{
          width: "82%",
          height: "82%",
          objectFit: "contain",
          filter: "brightness(1.18) contrast(1.06)",
        }}
      />
    </span>
  );
}
