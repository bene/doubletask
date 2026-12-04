import { Button } from "@heroui/react";
import { MailWarning } from "lucide-react";
import { useResendVerification } from "../lib/queries";

/** Until the address is confirmed, a reminder above every page (the live stream drops it once the link is opened). */
export function VerifyEmailBanner({ email }: { email: string }) {
  const resend = useResendVerification();
  return (
    <div className="mb-5 flex items-center gap-3 rounded-2xl bg-accent-soft py-2.5 pr-2.5 pl-4">
      <MailWarning className="size-5 shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-1 text-sm wrap-anywhere">
        <span className="font-semibold text-accent-soft-foreground">Confirm your email.</span>{" "}
        <span className="text-muted">We sent a link to {email}.</span>
      </p>
      <Button size="sm" variant="ghost" className="shrink-0" isPending={resend.isPending} onPress={() => resend.mutate()}>
        Send again
      </Button>
    </div>
  );
}
