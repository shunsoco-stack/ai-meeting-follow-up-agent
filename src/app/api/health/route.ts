export function GET() {
  return Response.json(
    {
      ok: true,
      status: "ok",
      app: "ai-meeting-follow-up-agent",
      version: "1.0.0",
      mode: "deterministic-demo",
      delayDetection: "code-only",
      autoSend: false,
      humanReviewRequired: true,
      autoTaskMutation: false,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
