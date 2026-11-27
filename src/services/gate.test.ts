import { describe, expect, it } from 'vitest';
import { parsePersonalItemDescriptions } from './gate';

describe('personal item list parsing', () => {
  it('trims entries, ignores blank lines, and preserves repeated items as separate records', () => {
    expect(parsePersonalItemDescriptions(' Phone \r\n\r\nLaptop\nPhone ')).toEqual([
      'Phone',
      'Laptop',
      'Phone',
    ]);
  });

  it('returns no entries when the list is empty or whitespace only', () => {
    expect(parsePersonalItemDescriptions(' \n \r\n')).toEqual([]);
  });
});
