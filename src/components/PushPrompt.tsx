import { useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// Shows on every visit until the visitor turns notifications on. Once granted it never shows again.
// "default" = not asked yet / ignored  -> a tap asks the browser for permission.
// "denied"  = blocked in the browser   -> browsers do not let a site re-ask, so we show how to unblock
//             and switch on automatically as soon as the visitor allows it.
export function PushPrompt() {
  const [visible, setVisible] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const stopListen = useRef<(() => void) | undefined>(undefined);

  const activate = async () => {
    const push = await import("@/lib/push");
    await push.subscribeToPush();
    stopListen.current?.();
    stopListen.current = push.listenForPush();
  };

  useEffect(() => {
    let cancelled = false;
    let permStatus: PermissionStatus | undefined;

    const onPermissionChange = async () => {
      if (cancelled || Notification.permission !== "granted") return;
      try {
        await activate();
        toast.success("নোটিফিকেশন চালু হয়েছে");
        setVisible(false);
      } catch (error) {
        console.error("Push enable failed:", error);
      }
    };

    const timer = window.setTimeout(async () => {
      try {
        const push = await import("@/lib/push");
        if (!(await push.canUsePush()) || cancelled) return;
        if (Notification.permission === "granted") {
          await activate();
          return;
        }
        setBlocked(Notification.permission === "denied");
        setVisible(true);
        // Notice when the visitor allows notifications from the browser's site settings.
        try {
          permStatus = await navigator.permissions.query({ name: "notifications" as PermissionName });
          permStatus.onchange = onPermissionChange;
        } catch {}
      } catch (error) {
        console.error("Push setup failed:", error);
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (permStatus) permStatus.onchange = null;
      stopListen.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing only hides it for this visit; it comes back next time the site is opened.
  const dismiss = () => setVisible(false);

  const enable = async () => {
    if (Notification.permission === "denied") {
      setBlocked(true);
      setShowHelp(true);
      return;
    }
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      if (result === "denied") {
        setBlocked(true);
        setShowHelp(true);
        return;
      }
      if (result !== "granted") return; // closed the browser popup without choosing
      await activate();
      toast.success("নোটিফিকেশন চালু হয়েছে");
      setVisible(false);
    } catch (error) {
      console.error("Push enable failed:", error);
      toast.error("নোটিফিকেশন চালু করা যায়নি, পরে আবার চেষ্টা করুন");
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl border border-white/10 bg-[#16171d] p-4 text-white shadow-2xl">
      <div className="flex items-start gap-3">
        <Bell className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="flex-1 text-sm">
          {blocked
            ? "আপনার ব্রাউজারে নোটিফিকেশন বন্ধ করা আছে। নতুন মুভি ও এপিসোডের খবর পেতে এটা চালু করুন।"
            : "নতুন মুভি ও এপিসোড আসলে সাথে সাথে জানতে নোটিফিকেশন চালু করুন।"}
        </p>
        <button onClick={dismiss} aria-label="বন্ধ করুন" className="text-white/60 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>

      {blocked && showHelp && (
        <ol className="mt-3 list-decimal space-y-1 rounded-xl bg-white/5 p-3 pl-7 text-xs text-white/80">
          <li>অ্যাড্রেস বারের বাঁ পাশের আইকনে (তালা বা সেটিংস) চাপুন</li>
          <li>"Permissions" বা "সাইট সেটিংস" খুলুন</li>
          <li>"Notifications" এ গিয়ে <b>Allow</b> করুন</li>
          <li>এরপর এই পেজে ফিরে আসুন, নিজে থেকেই চালু হয়ে যাবে</li>
        </ol>
      )}

      <Button onClick={enable} disabled={busy} className="mt-3 w-full bg-white font-bold text-black hover:bg-white/90">
        {busy ? "চালু হচ্ছে..." : "নোটিফিকেশন চালু করুন"}
      </Button>
    </div>
  );
}
