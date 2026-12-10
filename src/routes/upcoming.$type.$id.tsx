import { createFileRoute, notFound } from "@tanstack/react-router";
import { UpcomingDetailPage } from "@/components/UpcomingDetailPage";

// Opened from the Upcoming row on the home page: /upcoming/tv/12345 or /upcoming/movie/12345
export const Route = createFileRoute("/upcoming/$type/$id")({
  head: () => ({
    meta: [
      { title: "Upcoming — AnivoFlix" },
      { name: "description", content: "Release date, platform and episode schedule." },
    ],
  }),
  beforeLoad: ({ params }) => {
    if ((params.type !== "movie" && params.type !== "tv") || !/^\d+$/.test(params.id)) throw notFound();
  },
  component: UpcomingDetailRoute,
});

function UpcomingDetailRoute() {
  const { type, id } = Route.useParams();
  return <UpcomingDetailPage type={type as "movie" | "tv"} id={id} />;
}
