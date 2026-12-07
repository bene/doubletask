import { AlertDialog, Button, toast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { plural } from "../lib/format";
import { pendingCount } from "../lib/pending";
import { postToServiceWorker } from "../lib/pwa";
import { signOut } from "../lib/queries";

/** "Sign out". Changes made offline that haven't synced yet are lost with the session, so it asks first if there are any. */
export function SignOutButton({ size, className }: { size?: "sm" | "md"; className?: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [unsynced, setUnsynced] = useState(0);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const signOutNow = async () => {
    setPending(true);
    try {
      await signOut(qc);
      setOpen(false);
      void navigate({ to: "/login" });
    } catch (err) {
      // Offline, too: the session only ends on the server.
      toast.danger("Couldn't sign out", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size={size}
        className={className}
        isPending={pending && !open}
        onPress={() => {
          const count = pendingCount();
          if (!count || !navigator.onLine) return void signOutNow();
          // They may still get through while the question is up.
          postToServiceWorker({ type: "REPLAY_QUEUE" });
          setUnsynced(count);
          setOpen(true);
        }}
      >
        <LogOut className="size-4" /> Sign out
      </Button>
      <AlertDialog.Backdrop isOpen={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <AlertDialog.Container size="sm">
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Icon status="warning" />
              <AlertDialog.Heading>Sign out?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p className="text-muted">
                {plural(unsynced, "change")} you made offline {unsynced === 1 ? "hasn't" : "haven't"} synced yet and will be lost.
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" isDisabled={pending}>
                Cancel
              </Button>
              <Button variant="danger" isPending={pending} onPress={() => void signOutNow()}>
                Sign out
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
