import { BadgeCheck } from "lucide-react";
import type { CSSProperties } from "react";

// ---------------------------------------------------------------------------
// The official "Anivoflix" comment identity.
//
// Replies sent from the admin panel (and comments written by the admin account
// on the public page) are saved with this name + logo, and shown with an
// "Admin" badge. Everybody else can never use the name: safeAuthorName() turns
// any Google display name that contains "anivoflix" into plain "User".
// ---------------------------------------------------------------------------

export const ADMIN_COMMENT_NAME = "Anivoflix";
export const ADMIN_COMMENT_PHOTO = "/favicon.png";

export const isAdminComment = (name?: string | null, photo?: string | null) =>
  name === ADMIN_COMMENT_NAME && photo === ADMIN_COMMENT_PHOTO;

export function safeAuthorName(name: string | null | undefined): string {
  const n = (name || "User").trim().slice(0, 80) || "User";
  return n.toLowerCase().replace(/[\s._-]/g, "").includes("anivoflix") ? "User" : n;
}

export function Avatar({ name, photo }: { name: string; photo: string | null }) {
  if (isAdminComment(name, photo)) {
    return (
      <img
        src={ADMIN_COMMENT_PHOTO}
        alt=""
        className="h-8 w-8 shrink-0 rounded-full bg-black object-cover ring-2 ring-pink-500/70"
      />
    );
  }
  if (photo) {
    return <img src={photo} alt="" referrerPolicy="no-referrer" className="h-8 w-8 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-pink-500 text-xs font-bold text-white">
      {(name || "U").charAt(0).toUpperCase()}
    </span>
  );
}

/** Author name; the official account also gets an "Admin" badge. */
export function AuthorName({
  name,
  photo,
  className,
  style,
}: {
  name: string;
  photo: string | null;
  className?: string;
  style?: CSSProperties;
}) {
  const admin = isAdminComment(name, photo);
  return (
    <span className="inline-flex items-center gap-1">
      <span className={className} style={style}>
        {name}
      </span>
      {admin && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wide text-white">
          <BadgeCheck className="h-2.5 w-2.5" /> Admin
        </span>
      )}
    </span>
  );
}

/**
 * Comment text. A reply to a reply starts with "@Name " - when that name belongs
 * to somebody in the same thread, the mention is highlighted.
 */
export function CommentText({
  text,
  names = [],
  className,
  style,
}: {
  text: string;
  names?: string[];
  className?: string;
  style?: CSSProperties;
}) {
  const hit = names
    .filter((n) => n && text.startsWith(`@${n} `))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <p className={className} style={style}>
      {hit ? (
        <>
          <span className="font-bold text-pink-300">@{hit}</span>
          {text.slice(hit.length + 1)}
        </>
      ) : (
        text
      )}
    </p>
  );
}
