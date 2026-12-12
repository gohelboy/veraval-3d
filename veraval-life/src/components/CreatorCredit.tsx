const INSTAGRAM_URL = "https://www.instagram.com/gohelboy/";

type CreatorCreditProps = {
  highlighted?: boolean;
};

export function CreatorCredit({ highlighted = false }: CreatorCreditProps) {
  return (
    <p
      className={
        highlighted ? "creator-credit creator-credit-badge" : "creator-credit"
      }
    >
      Created by{" "}
      <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
        @gohelboy
      </a>
    </p>
  );
}
