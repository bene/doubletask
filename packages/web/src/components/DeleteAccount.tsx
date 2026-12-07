import type { Me } from "@doubletask/shared";
import { AlertDialog, Button, FieldError, Form, Input, Label, TextField, toast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { ApiError } from "../lib/api";
import { deleteAccount } from "../lib/queries";

/** "Delete account" and the dialog it opens, which asks for the password before anything is deleted. */
export function DeleteAccountButton({ me, size, className }: { me: Me; size?: "sm" | "md"; className?: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const setOpenAndReset = (next: boolean) => {
    if (pending) return;
    setOpen(next);
    setPassword("");
    setError(null);
  };

  const submit = async () => {
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      await deleteAccount(qc, password);
      setOpen(false);
      toast.success("Your account was deleted", { description: "Thanks for doubling up." });
      void navigate({ to: "/login" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setError(err.message);
      else toast.danger(err instanceof Error ? err.message : "Couldn't delete your account.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Button variant="ghost" size={size} className={`text-danger ${className ?? ""}`} onPress={() => setOpenAndReset(true)}>
        <Trash2 className="size-4" /> Delete account
      </Button>
      <AlertDialog.Backdrop isOpen={open} onOpenChange={setOpenAndReset}>
        <AlertDialog.Container size="sm">
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>Delete your account?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="space-y-4">
              <p className="text-muted">
                This deletes your account and everything in it right away: your tasks, repeating tasks, streaks and activity. It can't be
                undone.
                {me.buddy && ` ${me.buddy.name} will be unpaired. Their own tasks and streak stay.`}
              </p>
              <Form
                id={formId}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <TextField
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(value) => {
                    setPassword(value);
                    setError(null);
                  }}
                  isInvalid={!!error}
                  isRequired
                  autoFocus
                  className="w-full"
                >
                  <Label>Your password</Label>
                  <Input placeholder="••••••••" />
                  <FieldError>{error}</FieldError>
                </TextField>
              </Form>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" isDisabled={pending}>
                Cancel
              </Button>
              <Button type="submit" form={formId} variant="danger" isPending={pending} isDisabled={!password}>
                Delete account
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
