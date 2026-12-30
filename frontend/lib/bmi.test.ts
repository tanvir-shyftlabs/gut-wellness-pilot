import { describe, expect, it } from 'vitest';
import { bmi, validateBasics } from './bmi';

// AI-Pilot [AAP-829]: BMI rounding and validation boundary tests
const ok = { age: '30', heightCm: '170', weightKg: '65' };

describe('bmi', () => {
  it('rounds to one decimal', () => {
    expect(bmi(170, 65)).toBe(22.5);
    expect(bmi(180, 80)).toBe(24.7);
    expect(bmi(160, 50)).toBe(19.5);
  });
});

describe('validateBasics', () => {
  it.each([
    ['age', '17', false], ['age', '18', true], ['age', '100', true], ['age', '101', false],
    ['heightCm', '99', false], ['heightCm', '100', true], ['heightCm', '250', true], ['heightCm', '251', false],
    ['weightKg', '24', false], ['weightKg', '25', true], ['weightKg', '300', true], ['weightKg', '301', false],
  ] as const)('%s %s -> %s', (field, value, expected) => {
    expect(validateBasics({ ...ok, [field]: value })[field]).toBe(expected);
  });

  it.each(['', '   ', 'abc', 'NaN', 'Infinity'])('rejects %j', value => {
    expect(validateBasics({ age: value, heightCm: value, weightKg: value })).toEqual({ age: false, heightCm: false, weightKg: false });
  });

  it('rejects a fractional age but accepts decimal height and weight', () => {
    expect(validateBasics({ age: '18.5', heightCm: '170.5', weightKg: '65.2' })).toEqual({ age: false, heightCm: true, weightKg: true });
  });
});
