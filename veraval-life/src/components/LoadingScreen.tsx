import { CityTitle } from "./CityTitle.tsx";

type LoadingScreenProps = {
  status: "loading" | "ready" | "error";
  error: string | null;
};

export function LoadingScreen({ status, error }: LoadingScreenProps) {
  if (status === "ready") return null;
  const failed = status === "error";
  return (
    <div
      className={`loading-screen${failed ? " loading-failed" : ""}`}
      role={failed ? "alert" : "status"}
    >
      <div className="loading-copy">
        <p className="eyebrow">Veraval, Gujarat</p>
        <CityTitle />
        <p className="loading-line">
          {failed
            ? "The city did not load."
            : "Mapped roads and footprints are loading."}
        </p>
        {failed ? (
          <p className="loading-error">{error}</p>
        ) : (
          <div className="loading-bar" aria-hidden="true">
            <span />
          </div>
        )}
      </div>
    </div>
  );
}
