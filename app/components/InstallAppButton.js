"use client";
import { useEffect, useRef, useState } from "react";
import { AppIcon } from "./AppIcons";
import { usePwa } from "./PwaClient";

export default function InstallAppButton() {
  const { deferred, standalone, installed, promptInstall } = usePwa();
  const dialog = useRef(null);
  const [instructions, setInstructions] = useState(null);
  useEffect(() => {
    if (instructions) dialog.current?.showModal();
  }, [instructions]);

  if (standalone || installed) return null;

  function showInstall() {
    if (deferred) return promptInstall();
    setInstructions(
      /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "browser",
    );
  }

  return (
    <>
      <button type="button" className="install-app" onClick={showInstall}>
        <AppIcon name="download" /> Install App
      </button>
      {instructions && (
        <dialog
          ref={dialog}
          onClose={() => setInstructions(null)}
          className="install-help"
          aria-label="Install instructions"
          onClick={(event) => {
            if (event.target === dialog.current) dialog.current.close();
          }}
        >
          <div>
            <h2>Install Digital Khata</h2>
            {instructions === "ios" ? (
              <ol>
                <li>Open Digital Khata in Safari.</li>
                <li>Tap the Share button.</li>
                <li>
                  Select <strong>Add to Home Screen</strong>.
                </li>
                <li>Confirm installation.</li>
              </ol>
            ) : (
              <p>
                Open your browser menu and choose <strong>Install app</strong>{" "}
                or <strong>Add to Home Screen</strong> if available.
              </p>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => dialog.current.close()}
            >
              Got it
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
