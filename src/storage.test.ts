import { describe, expect, it } from 'vitest';
import { rappelNecessaire } from './storage';

describe('rappel de sauvegarde', () => {
  const maintenant = new Date('2026-12-20T12:00:00Z');
  it('ne rappelle rien quand tout est sauvegardé', () => {
    expect(rappelNecessaire({ derniere: '2026-01-01', modifieDepuis: null }, maintenant)).toBe(false);
  });
  it('attend 7 jours après le premier changement non sauvegardé', () => {
    expect(rappelNecessaire({ derniere: null, modifieDepuis: '2026-12-14T12:00:00Z' }, maintenant)).toBe(false);
    expect(rappelNecessaire({ derniere: null, modifieDepuis: '2026-12-13T12:00:00Z' }, maintenant)).toBe(true);
  });
});
