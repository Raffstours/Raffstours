/** Only the designated mailbox may participate while the live site is a preview. */
export function allowedDuringPreview(
  conf: (name: string) => string,
  email?: string | null,
) {
  if (conf("STAGE") !== "prelaunch") return true;
  const tester = conf("PRELAUNCH_EMAIL").trim().toLowerCase();
  return !!tester && !!email && email.trim().toLowerCase() === tester;
}
