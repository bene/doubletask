import type { Me } from "@doubletask/shared";
import {
  AlertDialog,
  Button,
  Card,
  ComboBox,
  Input,
  Label,
  ListBox,
  Separator,
  Switch,
  TextField,
  toast,
  ToggleButton,
  ToggleButtonGroup,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BellRing, HeartCrack, LogOut, Monitor, Moon, Send, Sun } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PageHeader } from "../../components/PageHeader";
import { InstallCard } from "../../components/PwaPrompts";
import { UserAvatar } from "../../components/UserAvatar";
import { api } from "../../lib/api";
import { firstName } from "../../lib/format";
import { isNative } from "../../lib/native";
import { disablePush, enablePush, getPushState, isStandalone, type PushState } from "../../lib/pwa";
import { meQuery, signOut, useSaveProfile } from "../../lib/queries";
import { useAppTheme } from "../../lib/theme";

export const Route = createFileRoute("/_app/settings")({ component: Settings });

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <Card.Header>
        <Card.Title className="text-lg">{title}</Card.Title>
        {description && <Card.Description>{description}</Card.Description>}
      </Card.Header>
      <Card.Content className="gap-4">{children}</Card.Content>
    </Card>
  );
}

function SettingSwitch({
  label,
  description,
  isSelected,
  onChange,
  isDisabled,
}: {
  label: string;
  description: string;
  isSelected: boolean;
  onChange: (v: boolean) => void;
  isDisabled?: boolean;
}) {
  return (
    <Switch isSelected={isSelected} onChange={onChange} isDisabled={isDisabled} className="w-full">
      <Switch.Content className="flex w-full items-center justify-between gap-4">
        <span className="min-w-0">
          <span className="block font-semibold">{label}</span>
          <span className="block text-sm text-muted">{description}</span>
        </span>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
    </Switch>
  );
}

const PUSH_COPY: Record<PushState, string> = {
  subscribed: "On for this device.",
  unsubscribed: "Off for this device.",
  default: "Get a heads-up when your buddy starts or finishes a task.",
  denied: "Blocked in your browser settings. Allow notifications for this site to turn them on.",
  unsupported: isNative
    ? "Push notifications aren't available in the app yet."
    : "This browser doesn't support push notifications.",
  "needs-install": "On iPhone and iPad, install DoubleTask to your Home Screen first.",
};

function Notifications({ me }: { me: Me }) {
  const save = useSaveProfile();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void getPushState().then(setState), []);

  const toggle = async () => {
    setBusy(true);
    try {
      const next = state === "subscribed" ? await disablePush() : await enablePush();
      setState(next);
      if (next === "subscribed") toast.success("Notifications are on");
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Couldn't change notifications.");
    } finally {
      setBusy(false);
    }
  };

  const on = state === "subscribed";
  const setPref = (key: keyof Me["prefs"]) => (value: boolean) => save.mutate({ prefs: { [key]: value } });

  return (
    <Section title="Notifications" description="Body doubling works best when you feel each other's progress.">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-surface-secondary p-4">
        <span className={`grid size-10 place-items-center rounded-full ${on ? "bg-accent text-accent-foreground" : "bg-default text-muted"}`}>
          <BellRing className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Push notifications</p>
          <p className="text-sm text-muted">{state ? PUSH_COPY[state] : "Checking…"}</p>
        </div>
        {(state === "default" || state === "unsubscribed" || state === "subscribed") && (
          <div className="flex gap-2">
            {on && (
              <Button variant="ghost" size="sm" onPress={() => void api("/push/test", { body: {} })}>
                <Send className="size-4" /> Test
              </Button>
            )}
            <Button size="sm" variant={on ? "secondary" : "primary"} isPending={busy} onPress={() => void toggle()}>
              {on ? "Turn off" : "Turn on"}
            </Button>
          </div>
        )}
      </div>
      <SettingSwitch
        label="Buddy starts a task"
        description="Perfect moment to start one of yours."
        isSelected={me.prefs.notifyStart}
        onChange={setPref("notifyStart")}
      />
      <Separator />
      <SettingSwitch
        label="Buddy finishes a task"
        description="Including when they complete their whole day."
        isSelected={me.prefs.notifyFinish}
        onChange={setPref("notifyFinish")}
      />
      <Separator />
      <SettingSwitch label="Cheers" description="Emoji high-fives from your buddy." isSelected={me.prefs.notifyCheer} onChange={setPref("notifyCheer")} />
      <Separator />
      <SettingSwitch
        label="Planning reminders"
        description="At 9 PM if tomorrow is still empty, and when your buddy nudges you."
        isSelected={me.prefs.notifyReminder}
        onChange={setPref("notifyReminder")}
      />
    </Section>
  );
}

function Profile({ me }: { me: Me }) {
  const save = useSaveProfile();
  const [name, setName] = useState(me.name);
  const zones = useMemo(() => {
    const list = Intl.supportedValuesOf?.("timeZone") ?? [me.timezone];
    return (list.includes(me.timezone) ? list : [me.timezone, ...list]).map((id) => ({ id, label: id.replaceAll("_", " ") }));
  }, [me.timezone]);
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <Section title="Profile">
      <div className="flex items-center gap-4">
        <UserAvatar name={me.name} who="me" size="lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{me.name}</p>
          <p className="truncate text-sm text-muted">{me.email}</p>
        </div>
      </div>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && name.trim() !== me.name) save.mutate({ name: name.trim() }, { onSuccess: () => toast.success("Saved") });
        }}
      >
        <TextField value={name} onChange={setName} isRequired maxLength={40}>
          <Label>Display name</Label>
          <Input onBlur={(e) => e.currentTarget.form?.requestSubmit()} />
        </TextField>
        <ComboBox
          defaultItems={zones}
          selectedKey={me.timezone}
          onSelectionChange={(key) => key && key !== me.timezone && save.mutate({ timezone: String(key) }, { onSuccess: () => toast.success("Time zone updated") })}
        >
          <Label>Time zone</Label>
          <ComboBox.InputGroup>
            <Input />
            <ComboBox.Trigger />
          </ComboBox.InputGroup>
          <ComboBox.Popover>
            <ListBox>
              {(item: { id: string; label: string }) => (
                <ListBox.Item id={item.id} textValue={item.label}>
                  <Label>{item.label}</Label>
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              )}
            </ListBox>
          </ComboBox.Popover>
        </ComboBox>
      </form>
      {deviceTz !== me.timezone && (
        <p className="text-sm text-muted">
          Your device is set to {deviceTz.replaceAll("_", " ")}.{" "}
          <button type="button" className="font-semibold text-accent hover:underline" onClick={() => save.mutate({ timezone: deviceTz })}>
            Use it
          </button>
        </p>
      )}
    </Section>
  );
}

function Buddy({ me }: { me: Me }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!me.buddy) return null;
  const name = firstName(me.buddy.name);
  const since = me.pairedAt ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(me.pairedAt) : null;
  return (
    <Section title="Your buddy">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar name={me.buddy.name} who="buddy" size="lg" />
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate text-lg font-bold">{me.buddy.name}</p>
          <p className="text-sm text-muted">
            {since ? `Doubling up since ${since}` : "Your buddy"} · {me.buddy.timezone.replaceAll("_", " ")}
          </p>
        </div>
        <AlertDialog>
          <Button variant="danger-soft" size="sm">
            <HeartCrack className="size-4" /> Unpair
          </Button>
          <AlertDialog.Backdrop>
            <AlertDialog.Container size="sm">
              <AlertDialog.Dialog>
                <AlertDialog.Header>
                  <AlertDialog.Icon status="danger" />
                  <AlertDialog.Heading>End your pairing with {name}?</AlertDialog.Heading>
                </AlertDialog.Header>
                <AlertDialog.Body>
                  <p className="text-muted">
                    You'll stop seeing each other's tasks and notifications. Your own tasks and streak stay. You'll need to add a new buddy to keep
                    using DoubleTask.
                  </p>
                </AlertDialog.Body>
                <AlertDialog.Footer>
                  <Button slot="close" variant="tertiary">
                    Keep {name}
                  </Button>
                  <Button
                    slot="close"
                    variant="danger"
                    onPress={async () => {
                      const next = await api<Me>("/buddy/unpair", { body: {} });
                      qc.setQueryData(meQuery.queryKey, next);
                      void navigate({ to: "/onboarding" });
                    }}
                  >
                    Unpair
                  </Button>
                </AlertDialog.Footer>
              </AlertDialog.Dialog>
            </AlertDialog.Container>
          </AlertDialog.Backdrop>
        </AlertDialog>
      </div>
    </Section>
  );
}

function Appearance() {
  const { theme, setTheme } = useAppTheme();
  return (
    <Section title="App">
      {!isStandalone() && <InstallCard compact />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Theme</p>
          <p className="text-sm text-muted">Match your device or pick a side.</p>
        </div>
        <ToggleButtonGroup
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[theme ?? "system"]}
          onSelectionChange={(keys) => {
            const next = [...keys][0];
            if (next) setTheme(String(next));
          }}
          size="sm"
        >
          <ToggleButton id="light" aria-label="Light">
            <Sun className="size-4" /> Light
          </ToggleButton>
          <ToggleButton id="dark" aria-label="Dark">
            <ToggleButtonGroup.Separator />
            <Moon className="size-4" /> Dark
          </ToggleButton>
          <ToggleButton id="system" aria-label="System">
            <ToggleButtonGroup.Separator />
            <Monitor className="size-4" /> Auto
          </ToggleButton>
        </ToggleButtonGroup>
      </div>
    </Section>
  );
}

function Settings() {
  const { data: me } = useQuery(meQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!me) return null;
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Settings" title="You & your buddy" />
      <Profile me={me} />
      <Buddy me={me} />
      <Notifications me={me} />
      <Appearance />
      <div className="flex justify-center pt-2">
        <Button
          variant="ghost"
          onPress={async () => {
            await signOut(qc);
            void navigate({ to: "/login" });
          }}
        >
          <LogOut className="size-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}
