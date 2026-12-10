export const SIMULATOR_RANGE_STYLES = `
  .simulator-range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 6px;
    border-radius: var(--radius-pill);
    background-color: var(--color-track-bg);
    cursor: pointer;
  }

  .simulator-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 22px;
    height: 22px;
    border-radius: var(--radius-pill);
    background-color: var(--color-brand-primary);
    border: 3px solid var(--color-bg-elevated);
    box-shadow: 0 2px 8px color-mix(in srgb, var(--color-text-primary) 18%, transparent);
    transition:
      transform 140ms var(--ease-ui),
      background-color 140ms var(--ease-ui);
  }

  .simulator-range::-webkit-slider-thumb:hover {
    background-color: var(--color-brand-primary-hover);
    transform: scale(1.06);
  }

  .simulator-range::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border-radius: var(--radius-pill);
    background-color: var(--color-brand-primary);
    border: 3px solid var(--color-bg-elevated);
    box-shadow: 0 2px 8px color-mix(in srgb, var(--color-text-primary) 18%, transparent);
    transition:
      transform 140ms var(--ease-ui),
      background-color 140ms var(--ease-ui);
  }

  .simulator-range::-moz-range-thumb:hover {
    background-color: var(--color-brand-primary-hover);
    transform: scale(1.06);
  }

  @media (prefers-reduced-motion: reduce) {
    .simulator-range::-webkit-slider-thumb,
    .simulator-range::-moz-range-thumb {
      transition: none;
      transform: none;
    }
  }
`;
