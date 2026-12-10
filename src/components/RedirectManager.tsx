import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_REDIRECT,
  fetchRedirectSettings,
  saveRedirectSettings,
  setRedirectEnabled,
  normalizeRedirectUrl,
  type RedirectSettings,
} from "@/lib/redirectGate";

export function RedirectManager() {
  const [settings, setSettings] = useState<RedirectSettings>(DEFAULT_REDIRECT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchRedirectSettings().then((s) => {
      setSettings(s);
      setLoading(false);
    });
  }, []);

  const toggleEnabled = async (value: boolean) => {
    const previous = settings.is_enabled;
    setSettings((s) => ({ ...s, is_enabled: value }));
    try {
      await setRedirectEnabled(value);
      toast.success(value ? "Redirect ON" : "Redirect OFF");
    } catch (error) {
      console.error(error);
      setSettings((s) => ({ ...s, is_enabled: previous }));
      toast.error("Failed to update status");
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const next = {
        ...settings,
        link_1: normalizeRedirectUrl(settings.link_1),
        link_2: normalizeRedirectUrl(settings.link_2),
      };
      await saveRedirectSettings(next);
      setSettings(next);
      toast.success("Redirect settings saved");
    } catch (error) {
      console.error(error);
      toast.error("Failed to save redirect settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-5">
        <div className={`flex items-center justify-between gap-4 rounded-xl border p-4 ${settings.is_enabled ? "border-emerald-500/30 bg-emerald-500/10" : "border-white/10 bg-black/30"}`}>
          <div>
            <h2 className="text-lg font-bold">Redirect System</h2>
            <p className="text-xs mt-1">
              <span className={settings.is_enabled ? "text-emerald-400 font-bold" : "text-white/50 font-bold"}>
                {settings.is_enabled ? "● ON — Player/Download ক্লিকে রিডাইরেক্ট হচ্ছে" : "○ OFF — রিডাইরেক্ট বন্ধ"}
              </span>
            </p>
            <p className="text-[11px] text-white/40 mt-1">Switch চাপলেই সাথে সাথে চালু/বন্ধ হবে (Save লাগবে না)।</p>
          </div>
          <Switch disabled={loading} checked={settings.is_enabled} onCheckedChange={toggleEnabled} />
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-white/60">Link 1 (প্রথম ক্লিকে যাবে — যেমন Telegram)</Label>
          <Input
            value={settings.link_1}
            onChange={(e) => setSettings((s) => ({ ...s, link_1: e.target.value }))}
            placeholder="https://t.me/yourchannel"
            className="bg-black/30 border-white/10 h-10 text-xs"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-white/60">Link 2 (এরপর সময় পার হলে যাবে — যেমন Facebook)</Label>
          <Input
            value={settings.link_2}
            onChange={(e) => setSettings((s) => ({ ...s, link_2: e.target.value }))}
            placeholder="https://facebook.com/yourpage"
            className="bg-black/30 border-white/10 h-10 text-xs"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-white/60">প্রতিটা ইউজার কত ঘন্টা পর পর রিডাইরেক্ট পাবে (ডিফল্ট ১)</Label>
          <Input
            type="number"
            min={0.5}
            step={0.5}
            value={settings.interval_hours}
            onChange={(e) => setSettings((s) => ({ ...s, interval_hours: Math.max(0.5, Number(e.target.value) || 1) }))}
            className="bg-black/30 border-white/10 h-10 text-xs w-32"
          />
          <p className="text-[11px] text-white/40">
            কাজ করার নিয়ম: ইউজারের প্রথম Play/Download ক্লিক → Link 1। এরপর এই ঘন্টা পার না হওয়া পর্যন্ত ক্লিক স্বাভাবিকভাবে কাজ করবে। সময় পার হলে পরের ক্লিক → Link 2, তারপর আবার Link 1। এভাবে প্রতিটা ইউজার প্রতি এই ঘন্টায় একবার রিডাইরেক্ট পাবে।
            শুধু একটা লিংক দিলে সবসময় সেটাই কাজ করবে।
          </p>
        </div>
      </div>

      <Button disabled={loading || saving} onClick={save} className="w-full bg-white text-black hover:bg-white/90 font-bold">
        {saving ? "Saving..." : "Save Redirect Settings"}
      </Button>
    </div>
  );
}
