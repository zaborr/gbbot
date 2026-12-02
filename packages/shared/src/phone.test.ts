import { describe, expect, it } from 'vitest';
import { fullPhone, mergeDelivery, splitPhone, type DeliveryAddress } from './shop.js';

describe('phone country code', () => {
  it('uses the code given apart', () => {
    expect(splitPhone({ phoneCode: '+34', phone: '600 123 456' })).toEqual({ code: '+34', number: '600 123 456' });
    expect(fullPhone({ phoneCode: '44', phone: '7700 900123' })).toBe('+44 7700 900123');
  });

  it('splits a number typed with its code (older orders)', () => {
    expect(splitPhone({ phone: '+34 600 123 456' })).toEqual({ code: '+34', number: '600123456' });
    expect(splitPhone({ phone: '0044 7700 900123' })).toEqual({ code: '+44', number: '7700900123' });
    expect(splitPhone({ phone: '+351912345678' })).toEqual({ code: '+351', number: '912345678' });
    expect(splitPhone({ phone: '+1 (212) 555-0100' })).toEqual({ code: '+1', number: '2125550100' });
    expect(splitPhone({ phone: '+852 9123 4567' })).toEqual({ code: '+852', number: '91234567' });
  });

  it('leaves alone a number with no code', () => {
    expect(splitPhone({ phone: '600 123 456' })).toEqual({ code: '', number: '600 123 456' });
    expect(fullPhone({ phone: '' })).toBe('');
  });

  it('a phone added later brings its code', () => {
    const address: DeliveryAddress = {
      name: 'A', line1: 'x', line2: '', postalCode: '1', city: 'c', region: '', country: 'ES', phone: '', notes: '',
    };
    expect(mergeDelivery(address, [{ phoneCode: '+34', phone: '600' }])).toMatchObject({ phoneCode: '+34', phone: '600' });
  });
});

describe('countries list', () => {
  it('main country first for shared codes; every code splits back', async () => {
    const { PHONE_COUNTRIES, countryForCode, codeForCountry } = await import('./countries.js');
    expect(countryForCode('+1')).toBe('US');
    expect(countryForCode('+44')).toBe('GB');
    expect(codeForCountry('ES')).toBe('+34');
    expect(new Set(PHONE_COUNTRIES.map((c) => c.iso)).size).toBe(PHONE_COUNTRIES.length);
    for (const c of PHONE_COUNTRIES) expect(splitPhone({ phone: `${c.code} 600` }).code).toBe(c.code);
  });
});
