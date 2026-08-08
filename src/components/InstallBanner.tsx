import { useEffect, useState } from "react";

const DISMISS_KEY = "miss-rahl-install-dismissed";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallBanner() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [visible, setVisible] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(DISMISS_KEY) === "1") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator &&
        (navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) return;

    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    if (isIos) {
      setIosHint(true);
      setVisible(true);
      return;
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!visible) return null;

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setVisible(false);
    setDeferred(null);
  }

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, "1");
    setVisible(false);
  }

  return (
    <div className="install-banner" role="status">
      <div>
        <strong>Installer Miss Rahl</strong>
        <p>
          {iosHint
            ? "Sur iPhone : Partager → Sur l’écran d’accueil. Tu pourras l’ouvrir hors ligne."
            : "Ajoute l’app à ton téléphone : ouverture hors ligne, comme une vraie appli."}
        </p>
      </div>
      <div className="install-banner-actions">
        {!iosHint && deferred && (
          <button className="btn btn-primary" type="button" onClick={() => void install()}>
            Installer
          </button>
        )}
        <button className="btn btn-soft" type="button" onClick={dismiss}>
          Plus tard
        </button>
      </div>
    </div>
  );
}

export function OfflineBanner({
  online,
  pending,
  onRetry,
  onDiscard,
}: {
  online: boolean;
  pending: number;
  onRetry?: () => void;
  onDiscard?: () => void;
}) {
  if (online && pending === 0) return null;
  return (
    <div className={`offline-banner ${online ? "syncing" : ""}`} role="status">
      <div className="offline-banner-copy">
        {!online
          ? "Mode hors ligne — catalogue, docs et historique restent dispo. Miss Rahl répond dès qu’Internet revient."
          : pending > 0
            ? `Synchronisation de ${pending} élément(s) en attente…`
            : null}
      </div>
      {online && pending > 0 && (
        <div className="offline-banner-actions">
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => onRetry?.()}
          >
            Réessayer
          </button>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => onDiscard?.()}
          >
            Ignorer
          </button>
        </div>
      )}
    </div>
  );
}
