"use client";

// ============================================
// /draft/[id] — a draft board
// ============================================
// Public: anyone can watch. The two captains in the match get their turn's
// buttons on it, and admins get theirs plus the admin panel. The server checks
// every move again, so what this page shows is convenience, not permission.

import { useParams } from "next/navigation";
import { DraftBoard } from "@/components/v2/draft/draft-board";

export default function DraftPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <DraftBoard draftId={id} />
    </div>
  );
}
