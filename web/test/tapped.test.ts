// A tapped notification opens what its tag names: an agent, or an Eval that finished.
import { describe, expect, it } from 'vitest';
import { tapped } from '../src/tapped';

describe('a tapped notification', () => {
  it('opens the agent its tag names', () => {
    expect(tapped('3f9a1c07b2de-4')).toEqual({ open: 'agent', agent: '3f9a1c07b2de-4' });
  });

  it('opens the Eval that finished, in its project, whatever the project is called', () => {
    expect(tapped('eval:evl_1:weft')).toEqual({ open: 'eval', eval: 'evl_1', project: 'weft' });
    expect(tapped('eval:evl_1:a:b')).toEqual({ open: 'eval', eval: 'evl_1', project: 'a:b' });
  });
});
