"use client";
import { useText } from "./language";
import { upload } from "./work";
import { useFormStatus } from "react-dom";
function Submit() {
  const { pending } = useFormStatus(),
    tr = useText();
  return (
    <button className="btn" disabled={pending}>
      {tr("Upload photo")}
    </button>
  );
}
export function UploadPhoto() {
  const tr = useText();
  async function save(data: FormData) {
    const file = data.get("photo");
    if (
      file instanceof File &&
      file.size <= 4000000 &&
      ["image/jpeg", "image/webp", "image/png"].includes(file.type)
    ) {
      const bitmap = await createImageBitmap(file).catch(() => null);
      if (
        bitmap &&
        bitmap.width > 640 &&
        bitmap.width * bitmap.height <= 40000000
      ) {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = Math.max(
          1,
          Math.round((bitmap.height * 640) / bitmap.width),
        );
        if (canvas.height <= 2000) {
          canvas
            .getContext("2d")
            ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/webp", 0.82),
          );
          if (blob && blob.size < 750000 && blob.type === "image/webp")
            data.set("small", blob, "small.webp");
        }
      }
      bitmap?.close();
    }
    await upload(data);
  }
  return (
    <form action={save} className="panel">
      <h3>{tr("Photo library")}</h3>
      <label>
        {tr("JPEG, PNG or WebP up to 4 MB")}
        <input
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
        />
      </label>
      <label>
        {tr("Alt text")}
        <input name="alt" required maxLength={400} />
      </label>
      <label>
        {tr("Caption and credit")}
        <input name="caption" maxLength={800} />
      </label>
      <details>
        <summary>{tr("Translations")}</summary>
        {["sw", "fr"].map((k) => (
          <fieldset key={k}>
            <legend>{k === "sw" ? "Kiswahili" : "Français"}</legend>
            <label>
              {tr("Alt text")}
              <input name={k + "_alt"} maxLength={400} />
            </label>
            <label>
              {tr("Caption and credit")}
              <input name={k + "_caption"} maxLength={800} />
            </label>
          </fieldset>
        ))}
      </details>
      <Submit />
    </form>
  );
}
