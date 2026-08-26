import { MeetingFollowUpWorkbench } from "@/components/meeting-follow-up-workbench";

const allowedViews = new Set([
  "dashboard",
  "input",
  "actions",
  "review",
  "continuity",
  "activity",
]);

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const requestedView = Array.isArray(query.view) ? query.view[0] : query.view;
  const initialView =
    requestedView && allowedViews.has(requestedView) ? requestedView : "dashboard";

  return <MeetingFollowUpWorkbench initialView={initialView} />;
}
