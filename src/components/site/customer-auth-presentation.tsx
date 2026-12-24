import type { ReactNode } from "react";
import { DialogContent } from "@/components/ui/dialog";

/** One decorative picture and one form; the existing parents still own sign-in and navigation. */
export function CustomerAuthPresentation({ children }: { children: ReactNode }) {
  return (
    <DialogContent className="customer-auth-modal customer-auth-art-modal" overlayClassName="customer-auth-overlay">
      <div className="customer-auth-layout">
        <picture className="customer-auth-art" aria-hidden="true">
          <source media="(min-width: 800px)" srcSet="/images/foxy/login-desktop.webp" width={1122} height={1402} />
          <img src="/images/foxy/login-mobile.webp" alt="" width={1600} height={533} decoding="async" draggable={false} />
        </picture>
        <div className="customer-auth-body">{children}</div>
      </div>
    </DialogContent>
  );
}