import { toast } from "@heroui/react";
import { haptic } from "./pwa";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function confettiBurst() {
  if (reducedMotion()) return;
  const { default: confetti } = await import("canvas-confetti");
  const colors = ["#6d4aff", "#a48bff", "#ff8a5c", "#ffc15c", "#4ade80"];
  const defaults = { spread: 70, ticks: 220, gravity: 0.9, scalar: 1, colors, disableForReducedMotion: true };
  confetti({ ...defaults, particleCount: 80, origin: { x: 0.2, y: 0.75 }, angle: 60 });
  confetti({ ...defaults, particleCount: 80, origin: { x: 0.8, y: 0.75 }, angle: 120 });
  setTimeout(() => confetti({ ...defaults, particleCount: 60, spread: 120, origin: { y: 0.6 } }), 250);
}

export function celebrate(kind: "perfect-day" | "paired", streak = 0) {
  void confettiBurst();
  haptic([30, 60, 30, 60, 90]);
  if (kind === "perfect-day") {
    toast.success(streak > 1 ? `Perfect day! ${streak}-day streak 🔥` : "Perfect day! Your streak begins 🔥", {
      description: "Every planned task done. Your buddy just got the news.",
      timeout: 6000,
    });
  }
}
