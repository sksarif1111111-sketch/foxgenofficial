import { createContext, useCallback, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CustomerAuthForm } from "@/components/site/customer-auth-form";
import { safeCustomerRedirect } from "@/lib/customer-auth.policy";

const AuthDialogContext = createContext<(redirect?: string) => void>(() => {});
export function useCustomerSignIn() { return useContext(AuthDialogContext); }
export function CustomerAuthDialog({ children }: { children: ReactNode }) {
  const [destination, setDestination] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  useEffect(() => { setDestination(null); }, [location.href]);
  const open = useCallback((redirect = "/account") => setDestination(safeCustomerRedirect(redirect)), []);
  const complete = useCallback(async () => {
    const target = destination;
    setDestination(null);
    await queryClient.invalidateQueries();
    if (target && target !== location.href) await navigate({ to: target });
  }, [destination, location.href, navigate, queryClient]);
  return <AuthDialogContext.Provider value={open}>{children}
    <Dialog open={destination !== null} onOpenChange={isOpen => { if (!isOpen) setDestination(null); }}>
      <DialogContent className="customer-auth-modal max-w-[384px] gap-0 p-5 sm:p-6" overlayClassName="customer-auth-overlay">
        {destination && <CustomerAuthForm redirect={destination} onComplete={complete}/>}
      </DialogContent>
    </Dialog>
  </AuthDialogContext.Provider>;
}
export function SignInButton({ redirect = "/account", onClick, ...props }: ComponentProps<typeof Button> & { redirect?: string }) {
  const open = useCustomerSignIn();
  return <Button {...props} type="button" onClick={event => { onClick?.(event); if (!event.defaultPrevented) open(redirect); }}/>;
}
