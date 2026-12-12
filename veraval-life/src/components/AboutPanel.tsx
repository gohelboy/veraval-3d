import { CityTitle } from "./CityTitle.tsx";
import { CreatorCredit } from "./CreatorCredit.tsx";

type AboutPanelProps = {
  onClose: () => void;
};

export function AboutPanel({ onClose }: AboutPanelProps) {
  return (
    <section className="menu-card about-panel">
      <div className="panel-head">
        <p className="eyebrow">About</p>
        <button type="button" onClick={onClose}>
          Back
        </button>
      </div>
      <CityTitle as="h2" size="panel" />
      <p>
        A third-person walk through one real square kilometre of Veraval,
        Gujarat. The streets, footprints, and place names come from the cached
        map. The light is painted for the low-poly world.
      </p>
      <CreatorCredit />
      <p>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </p>
      <p>
        <a
          href="https://docs.overturemaps.org/attribution/"
          target="_blank"
          rel="noreferrer"
        >
          © Overture Maps Foundation
        </a>
      </p>
      <p>
        Google Open Buildings (CC BY 4.0). Microsoft Global ML Building
        Footprints via Overture.
      </p>
      <p>
        Characters by Quaternius, public domain (CC0), stored locally: Man and
        Woman Casual.
      </p>
    </section>
  );
}
