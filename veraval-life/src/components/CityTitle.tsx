type CityTitleProps = {
  as?: "h1" | "h2";
  size?: "poster" | "panel";
};

export function CityTitle({ as = "h1", size = "poster" }: CityTitleProps) {
  const Tag = as;
  return (
    <Tag className={`city-title city-title-${size}`}>
      <span className="city-word" data-text="Veraval">
        Veraval
      </span>
      <span className="city-word city-word-city" data-text="City">
        City
      </span>
    </Tag>
  );
}
