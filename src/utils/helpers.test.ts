import { describe, expect, it } from 'vitest';
import { validateKenyanPlate, validatePhoneNumber } from './helpers';

describe('Kenyan gate input validation', () => {
  it('normalizes supported old and current registration plate formats', () => {
    expect(validateKenyanPlate('kaa123a')).toEqual({
      isValid: true,
      normalized: 'KAA 123A',
      format: 'old',
    });
    expect(validateKenyanPlate('KCAA 123')).toEqual({
      isValid: true,
      normalized: 'KCAA 123',
      format: 'new',
    });
  });

  it('rejects malformed registration plates', () => {
    expect(validateKenyanPlate('ABC 123')).toEqual({
      isValid: false,
      normalized: 'ABC123',
    });
  });

  it('normalizes local Kenyan phone numbers to the database format', () => {
    expect(validatePhoneNumber('0712 345 678')).toEqual({
      isValid: true,
      normalized: '+254712345678',
    });
  });
});
