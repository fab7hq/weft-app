import { describe, expect, it } from 'vitest';
import { parseAppearance, resolveTheme } from '../src/theme';

describe('per-device appearance', () => {
  it('defaults to system for missing or invalid stored values', () => {
    expect(parseAppearance(null)).toBe('system');
    expect(parseAppearance(undefined)).toBe('system');
    expect(parseAppearance('')).toBe('system');
    expect(parseAppearance('sepia')).toBe('system');
    expect(parseAppearance('system')).toBe('system');
    expect(parseAppearance('light')).toBe('light');
    expect(parseAppearance('dark')).toBe('dark');
  });

  it('resolves system from OS preference and honors explicit overrides', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
  });
});
