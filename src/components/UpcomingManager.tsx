import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DUB_OPTIONS,
  fetchUpcoming,
  fetchUpcomingSettings,
  formatDate,
  saveUpcomingSettings,
  type Dub,
  type UpcomingItem,
  type UpcomingSettings,
} from "@/lib/upcoming";
import { cn } from "@/lib/utils";

/** Admin: add dubbing tags to upcoming titles, or hide them from the home page. */
export function UpcomingManager() {
  const [items, setItems] = useState<UpcomingItem[]>([]);
  const [settings, setSettings] = useState<UpcomingSettings | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Saving stays disabled unless the saved tags loaded, so they are never overwritten.
    Promise.all([fetchUpcoming(), fetchUpcomingSettings()])
      .then(([list, s]) => {
        setItems(list);
        setSettings(s);
      })
      .catch((e) => {
        console.error(e);
        setError(true);
      });
  }, []);

  const toggleDub = (key: string, dub: Dub) =>
    setSettings((s) => {
      if (!s) return s;
      const current = s.dubs[key] ?? [];
      const next = current.includes(dub) ? current.filter((d) => d !== dub) : [...current, dub];
      return { ...s, dubs: { ...s.dubs, [key]: next } };
    });

  const toggleHidden = (key: string) =>
    setSettings((s) =>
      s && { ...s, hidden: s.hidden.includes(key) ? s.hidden.filter((k) => k !== key) : [...s.hidden, key] },
    );

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await saveUpcomingSettings(settings);
      toast.success("Upcoming settings saved");
    } catch (e) {
      console.error(e);
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  };

  if (error) return <p className="text-sm text-red-400">Upcoming লিস্ট লোড করা যায়নি। পেজ রিফ্রেশ করুন।</p>;
  if (!settings) return <p className="text-sm text-white/60">Loading...</p>;

  const chip = (on: boolean) =>
    cn("rounded-full border px-3 py-1.5 text-[11px] font-bold", on ? "border-pink-400 bg-pink-600 text-white" : "border-white/15 text-white/70");

  return (
    <div className="max-w-2xl space-y-3">
      {items.map((item) => (
        <div key={item.key} className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <img src={item.poster} alt="" className="h-24 w-16 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-sm font-bold">{item.title}</p>
            <p className="text-xs text-white/50">{item.kind} · {formatDate(item.date)}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {DUB_OPTIONS.map((d) => (
                <button key={d} type="button" onClick={() => toggleDub(item.key, d)} className={chip((settings.dubs[item.key] ?? []).includes(d))}>
                  {d} Dubbed
                </button>
              ))}
              <button type="button" onClick={() => toggleHidden(item.key)} className={chip(settings.hidden.includes(item.key))}>
                {settings.hidden.includes(item.key) ? "Hidden" : "Hide"}
              </button>
            </div>
          </div>
        </div>
      ))}
      <Button disabled={saving} onClick={save} className="sticky bottom-3 w-full bg-white text-black hover:bg-white/90 font-bold">
        {saving ? "Saving..." : "Save Upcoming Settings"}
      </Button>
    </div>
  );
}
