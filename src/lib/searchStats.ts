import { collection, doc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";

// Firestore collection that counts how many times each title/term is searched.
const COLLECTION = "search_stats";

export type TopSearch = { term: string; count: number };

const normalize = (term: string) => term.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);

// Counts one search. Fails silently so a search never breaks because of it.
// The same term is counted only once per browser tab session.
export async function recordSearch(term: string) {
  const clean = term.trim().replace(/\s+/g, " ").slice(0, 60);
  const key = normalize(clean).replace(/\//g, "-");
  if (key.length < 2) return;
  try {
    const seenKey = `anivoflix:searched:${key}`;
    if (sessionStorage.getItem(seenKey)) return;
    sessionStorage.setItem(seenKey, "1");
  } catch {}
  try {
    await setDoc(
      doc(db, COLLECTION, key),
      { term: clean, count: increment(1), updated_at: serverTimestamp() },
      { merge: true },
    );
  } catch (error) {
    console.error("Error recording search:", error);
  }
}

// Most-searched terms on the site, highest count first.
export async function fetchTopSearches(count = 10): Promise<TopSearch[]> {
  try {
    const snap = await getDocs(query(collection(db, COLLECTION), orderBy("count", "desc"), limit(count)));
    return snap.docs
      .map((d) => ({ term: String(d.data().term ?? "").trim(), count: Number(d.data().count ?? 0) }))
      .filter((s) => s.term && s.count > 0);
  } catch (error) {
    console.error("Error fetching top searches:", error);
    return [];
  }
}
