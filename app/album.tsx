"use client";
import { useRef, type ReactNode } from "react";
import { useText } from "./language";
export default function Zoom({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tr = useText();
  return (
    <div>
      <button
        type="button"
        className="cursor-zoom-in text-left"
        onClick={() => dialog.current?.showModal()}
      >
        {children}
      </button>
      <dialog ref={dialog} aria-label={tr("Gallery")}>
        <button className="save" onClick={() => dialog.current?.close()}>
          {tr("Close")}
        </button>
        {children}
      </dialog>
    </div>
  );
}
