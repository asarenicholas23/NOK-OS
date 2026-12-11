import { useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

// Client activity the server records in notifications/{id}: new leads,
// discovery-call bookings, calendar approvals, proposal views, comments and payments.
export interface ClientActivity {
  id: string;
  kind: "lead" | "booking" | "calendar_review" | "proposal_view" | "proposal_comment" | "payment";
  title: string;
  body: string;
  view: string;
  read: boolean;
  createdAt: string;
}

const canNotify = () => typeof window !== "undefined" && "Notification" in window;

// Live feed of client activity for signed-in staff. New items that arrive while
// the app is open also show as a desktop notification, if allowed.
export function useClientActivity(enabled: boolean) {
  const [items, setItems] = useState<ClientActivity[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    canNotify() ? Notification.permission : "unsupported"
  );
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    seen.current = null;
    const q = query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        const next = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientActivity, "id">) }));
        // The first snapshot is history; only later arrivals pop up.
        if (seen.current) {
          for (const n of next) {
            if (!seen.current.has(n.id) && !n.read && canNotify() && Notification.permission === "granted") {
              try {
                new Notification(n.title, { body: n.body, tag: n.id, icon: "/favicon.ico" });
              } catch {
                // Some browsers only allow notifications from a service worker.
              }
            }
          }
        }
        seen.current = new Set(next.map((n) => n.id));
        setItems(next);
      },
      (err) => console.warn("Client activity subscription failed:", err)
    );
  }, [enabled]);

  const markRead = (id: string) => updateDoc(doc(db, "notifications", id), { read: true }).catch(console.warn);
  const markAllRead = async () => {
    const unread = items.filter((n) => !n.read);
    if (!unread.length) return;
    const batch = writeBatch(db);
    unread.forEach((n) => batch.update(doc(db, "notifications", n.id), { read: true }));
    await batch.commit().catch(console.warn);
  };
  const remove = (id: string) => deleteDoc(doc(db, "notifications", id)).catch(console.warn);
  const requestPermission = async () => {
    if (!canNotify()) return;
    setPermission(await Notification.requestPermission());
  };

  return { items, unread: items.filter((n) => !n.read).length, markRead, markAllRead, remove, permission, requestPermission };
}
