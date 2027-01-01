import { current, store } from "../../store";
export async function GET() {
  const u = await current();
  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Disposition": 'attachment; filename="raffs-account.json"',
    "X-Robots-Tag": "noindex",
  };
  if (!u) return new Response(null, { status: 401, headers });
  const { all } = await store();
  const [
    requests,
    favourites,
    plans,
    messages,
    quotes,
    referrals,
    points,
    newsletter,
    profile,
    privacy,
    events,
    checklist,
    briefing,
    cases,
  ] = await Promise.all([
    all(
      "SELECT reference,created,updated,status,consent,request FROM enquiries WHERE uid=?",
      u.id,
    ),
    all("SELECT trip FROM favourites WHERE uid=?", u.id),
    all("SELECT days FROM plans WHERE uid=?", u.id),
    all(
      "SELECT ref,body,created,sender FROM messages WHERE author=? ORDER BY id",
      u.id,
    ),
    all(
      "SELECT q.ref,q.items,q.total,q.currency,q.expires,q.version,q.document,q.approved,q.outcome,q.reason FROM quote_history q JOIN enquiries e ON q.ref=e.reference WHERE e.uid=?",
      u.id,
    ),
    all("SELECT created FROM referrals WHERE uid=?", u.id),
    all("SELECT delta FROM points WHERE uid=?", u.id),
    all(
      "SELECT consent,state,updated FROM subscriptions WHERE email=?",
      u.email,
    ),
    all(
      "SELECT display_name,zone,updates,reminders,updated FROM traveller_profiles WHERE uid=?",
      u.id,
    ),
    all(
      "SELECT created,reviewed,outcome FROM privacy_requests WHERE uid=?",
      u.id,
    ),
    all(
      "SELECT t.ref,t.label,t.created FROM timeline t JOIN enquiries e ON e.reference=t.ref WHERE e.uid=? ORDER BY t.id",
      u.id,
    ),
    all(
      "SELECT t.ref,t.items FROM trip_checklist t JOIN enquiries e ON e.reference=t.ref WHERE e.uid=?",
      u.id,
    ),
    all(
      "SELECT d.ref,d.pickup,d.driver,d.guide,d.languages,d.vehicle,d.stay,d.brief FROM dispatch d JOIN enquiries e ON e.reference=d.ref WHERE e.uid=? AND e.status IN ('confirmed','completed')",
      u.id,
    ),
    all(
      "SELECT ref,category,created,closed,resolution FROM service_cases WHERE author=?",
      u.id,
    ),
  ]);
  return Response.json(
    {
      email: u.email,
      referralCode: u.code,
      requests,
      favourites,
      plans,
      messages,
      quotes,
      referrals,
      points,
      newsletter,
      profile,
      privacy,
      events,
      checklist,
      briefing,
      cases,
      amountUnit: "minor units",
    },
    { headers },
  );
}
