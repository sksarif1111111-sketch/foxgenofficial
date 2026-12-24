import { useState } from "react";
import { ProductLogo } from "./product-logo";

/** Shared decorative plate beneath original artwork or its official-logo fallback. */
export function ProductStage({ name, logo, image = null, detail = false, eager = false, onImageError }: { name: string; logo: string | null; image?: string | null; detail?: boolean; eager?: boolean; onImageError?: () => void }) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  return <div className={`product-stage${detail ? " product-stage-detail" : ""}`}>
    <img className="product-stage-backdrop" src="/images/foxy/product-stage.webp" alt="" width={960} height={720} loading={eager ? "eager" : "lazy"} decoding="async" />
    {image && failedImage !== image ? (
      <div className="product-stage-art"><img src={image} alt={detail ? name : ""} width={480} height={360} loading={eager ? "eager" : "lazy"} fetchPriority={detail && eager ? "high" : "auto"} decoding="async" onError={() => { setFailedImage(image); onImageError?.(); }} /></div>
    ) : (
      <div className="product-stage-logo"><ProductLogo key={logo ?? name} name={name} logoUrl={logo} emoji={null} size={detail ? "showcase" : "lg"} /></div>
    )}
  </div>;
}