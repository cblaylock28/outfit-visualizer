const FEATURES = [
  "Your closet's full. Your excuses are not.",
  "That shirt you bought in 2019?\nYeah, it still goes hard.",
  "Dress like you have a stylist.\nPay like you don't.",
]

export default function LandingHero({ onStart }) {
  return (
    <section className="landing-hero">
      <div className="landing-copy">
        <h1>
          <span className="first-word">Stylish?</span> We help you find your
          perfect outfit!
        </h1>

        <ul className="landing-features">
          {FEATURES.map(text => (
            <li key={text}>
              <span className="check-icon" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </span>
              {text}
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="btn btn-primary btn-hero"
          onClick={onStart}
        >
          Try it now
        </button>
      </div>

      <div className="landing-collage" aria-hidden="true">
        <div className="tile tile-1"></div>
        <div className="tile tile-2"></div>
        <div className="tile tile-3"></div>
      </div>
    </section>
  )
}
