import { publishDue, enqueueReminders } from "../../scheduled";
import { store } from "../../store";
import { flush } from "../../notifications";
export async function POST(req: Request) {
  const { conf } = await store();
  if (
    !conf("JOB_SECRET") ||
    req.headers.get("authorization") !== "Bearer " + conf("JOB_SECRET")
  )
    return new Response(null, { status: 403 });
  await enqueueReminders();
  return Response.json({
    published: await publishDue(),
    processed: await flush(),
  });
}
