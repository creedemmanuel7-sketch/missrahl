import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import { MentionsLegalesPage } from "./components/MentionsLegalesPage.tsx";
import { PrivacyPage } from "./components/PrivacyPage.tsx";
import { ReviewPage } from "./components/ReviewPage.tsx";
import { processAuthCallback } from "./lib/auth";

const path = window.location.pathname.replace(/\/$/, "") || "/";

function pickRoot() {
  switch (path) {
    case "/suivi":
      return ReviewPage;
    case "/confidentialite":
      return PrivacyPage;
    case "/mentions-legales":
      return MentionsLegalesPage;
    default:
      return App;
  }
}

const Root = pickRoot();

registerSW({
  immediate: true,
  onNeedRefresh() {
    const ok = window.confirm(
      "Une nouvelle version de Miss Rahl est prête. Recharger maintenant pour éviter les bugs de connexion Google ?",
    );
    if (ok) window.location.reload();
  },
});

void processAuthCallback()
  .catch((e) => {
    const msg =
      e instanceof Error ? e.message : "Connexion Google impossible.";
    sessionStorage.setItem("miss-rahl-auth-error", msg);
  })
  .finally(() => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <Root />
      </StrictMode>,
    );
  });
