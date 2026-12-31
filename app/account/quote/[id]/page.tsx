import { notFound } from "next/navigation";
import { current, store } from "../../../store";
import { Printable, readerQuery } from "../../../quote-view";
import type { Quote } from "../../../quotation";
export const metadata = {
  title: "Raffs · Quote",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await current();
  if (!user) notFound();
  const { sql } = await store(),
    { id } = await params;
  const quote =
    (await sql(
      "SELECT h.* FROM quote_history h JOIN enquiries e ON h.ref=e.reference WHERE h.id=? AND (e.uid=? OR ? IN ('admin','agent'))",
      id,
      user.id,
      user.role,
    ).first<Quote>()) ||
    (await sql(readerQuery + " AND h.id=?", user.email, id).first<Quote>());
  if (!quote) notFound();
  return <Printable quote={quote} />;
}
