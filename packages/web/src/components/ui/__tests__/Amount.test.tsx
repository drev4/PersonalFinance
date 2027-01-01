import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Amount } from '../Amount';

const textOf = (value: number | undefined, sign?: boolean) =>
  render(<Amount value={value} sign={sign} />).container.textContent;

describe('Amount', () => {
  it('always shows negative amounts as negative', () => {
    expect(textOf(-1205)).toBe('−12,05 €');
    expect(textOf(-1205, true)).toBe('−12,05 €');
  });

  it('marks positive amounts only on request', () => {
    expect(textOf(1999)).toBe('19,99 €');
    expect(textOf(1999, true)).toBe('+19,99 €');
    expect(textOf(0, true)).toBe('0,00 €');
  });

  it('does not pass off an unknown amount as zero', () => {
    expect(textOf(undefined)).toBe('—');
  });
});
