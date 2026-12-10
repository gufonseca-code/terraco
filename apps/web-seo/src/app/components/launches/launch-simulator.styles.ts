export const SIMULATOR_RANGE_STYLES = `
  .simulator-range {
    -webkit-appearance: none;
    appearance: none;
    display: block;
    width: 100%;
    height: 44px;
    margin: 0;
    padding: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    cursor: pointer;
    touch-action: manipulation;
  }

  .simulator-range:focus-visible {
    outline: none;
  }

  .simulator-range::-webkit-slider-runnable-track {
    height: 16px;
    border-radius: var(--radius-pill);
    background: linear-gradient(
      to right,
      var(--color-brand-primary) 0%,
      var(--color-brand-primary) var(--slider-progress, 0%),
      var(--color-bg-surface-container-highest) var(--slider-progress, 0%),
      var(--color-bg-surface-container-highest) 100%
    );
    box-shadow: inset 0 0 0 1px var(--color-border-control);
  }

  .simulator-range::-moz-range-track {
    height: 16px;
    border: 0;
    border-radius: var(--radius-pill);
    background-color: var(--color-bg-surface-container-highest);
    box-shadow: inset 0 0 0 1px var(--color-border-control);
  }

  .simulator-range::-moz-range-progress {
    height: 16px;
    border-radius: var(--radius-pill) 4px 4px var(--radius-pill);
    background-color: var(--color-brand-primary);
  }

  .simulator-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 8px;
    height: 32px;
    margin-top: -8px;
    border: 0;
    border-radius: var(--radius-pill);
    background-color: var(--color-brand-primary);
    box-shadow: 0 0 0 4px var(--color-bg-surface);
    transition:
      transform var(--duration-spring-fast) var(--ease-spring-fast),
      background-color var(--duration-ui) var(--ease-ui),
      box-shadow var(--duration-ui) var(--ease-ui);
  }

  .simulator-range:hover::-webkit-slider-thumb {
    background-color: var(--color-brand-primary-hover);
    transform: scaleY(1.06);
  }

  .simulator-range:active::-webkit-slider-thumb {
    background-color: var(--color-brand-primary-hover);
    transform: scaleX(0.8) scaleY(1.12);
  }

  .simulator-range:focus-visible::-webkit-slider-thumb {
    background-color: var(--color-brand-primary-hover);
    box-shadow:
      0 0 0 calc(var(--focus-ring-offset) + 2px) var(--color-bg-surface),
      0 0 0 calc(var(--focus-ring-offset) + 2px + var(--focus-ring-width)) var(--focus-ring-color);
  }

  .simulator-range::-moz-range-thumb {
    box-sizing: border-box;
    width: 8px;
    height: 32px;
    border: 0;
    border-radius: var(--radius-pill);
    background-color: var(--color-brand-primary);
    box-shadow: 0 0 0 4px var(--color-bg-surface);
    transition:
      transform var(--duration-spring-fast) var(--ease-spring-fast),
      background-color var(--duration-ui) var(--ease-ui),
      box-shadow var(--duration-ui) var(--ease-ui);
  }

  .simulator-range:hover::-moz-range-thumb {
    background-color: var(--color-brand-primary-hover);
    transform: scaleY(1.06);
  }

  .simulator-range:active::-moz-range-thumb {
    background-color: var(--color-brand-primary-hover);
    transform: scaleX(0.8) scaleY(1.12);
  }

  .simulator-range:focus-visible::-moz-range-thumb {
    background-color: var(--color-brand-primary-hover);
    box-shadow:
      0 0 0 calc(var(--focus-ring-offset) + 2px) var(--color-bg-surface),
      0 0 0 calc(var(--focus-ring-offset) + 2px + var(--focus-ring-width)) var(--focus-ring-color);
  }

  @media (prefers-reduced-motion: reduce) {
    .simulator-range::-webkit-slider-thumb,
    .simulator-range::-moz-range-thumb {
      transition: none;
    }

    .simulator-range:hover::-webkit-slider-thumb,
    .simulator-range:active::-webkit-slider-thumb,
    .simulator-range:hover::-moz-range-thumb,
    .simulator-range:active::-moz-range-thumb {
      transform: none;
    }
  }
`;
