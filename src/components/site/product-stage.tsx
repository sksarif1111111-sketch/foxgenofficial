import { ProductLogo } from "./product-logo";

/** Decorative plate only for missing or failed product artwork. */
export function ProductStage({ name, logo, detail = false, eager = false }: { name: string; logo: string | null; detail?: boolean; eager?: boolean }) {
  return <div className={`product-stage${detail ? " product-stage-detail" : ""}`}>
    <img className="product-stage-backdrop" src="/images/foxy/product-stage.webp" alt="" width={960} height={720} loading={eager ? "eager" : "lazy"} decoding="async" />
    <div className="product-stage-logo"><ProductLogo name={name} logoUrl={logo} emoji={null} size={detail ? "showcase" : "lg"} /></div>
  </div>;
}