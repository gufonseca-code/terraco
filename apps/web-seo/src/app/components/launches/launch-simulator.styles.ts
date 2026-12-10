export const SIMULATOR_RANGE_STYLES = `
  .simulator-range {
    -webkit-appearance: none;
    appearance: none;
    display: block;
    width: 100%;
    height: 44px;
    margin: 0;
    padding: 0;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    touch-action: manipulation;
  }

  .simulator-range::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: var(--radius-pill);
    background-color: var(--color-track-bg);
  }

  .simulator-range::-moz-range-track {
    height: 6px;
    border-radius: var(--radius-pill);
    background-color: var(--color-track-bg);
  }

  .simulator-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 28px;
    height: 28px;
    margin-top: -11px;
    border-radius: var(--radius-pill);
    background-color: var(--color-brand-primary);
    border: 3px solid var(--color-bg-elevated);
    box-shadow: 0 2px 8px color-mix(in srgb, var(--color-text-primary) 18%, transparent);
    transition:
      transform var(--duration-spring-fast) var(--ease-spring-fast),
      background-color var(--duration-ui) var(--ease-ui);
  }

  .simulator-range::-webkit-slider-thumb:hover {
    background-color: var(--color-brand-primary-hover);
    transform: scale(1.06);
  }

  .simulator-range::-moz-range-thumb {
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-pill);
    background-color: var(--color-brand-primary);
    border: 3px solid var(--color-bg-elevated);
    box-shadow: 0 2px 8px color-mix(in srgb, var(--color-text-primary) 18%, transparent);
    transition:
      transform var(--duration-spring-fast) var(--ease-spring-fast),
      background-color var(--duration-ui) var(--ease-ui);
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
