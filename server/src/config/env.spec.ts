import { validateEnv } from './env.js';

describe('validateEnv', () => {
  it('defaults to localhost:3000', () => {
    expect(validateEnv({})).toMatchObject({ HOST: '127.0.0.1', PORT: 3000 });
  });

  it('parses PORT from string', () => {
    expect(validateEnv({ PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects invalid PORT', () => {
    expect(() => validateEnv({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => validateEnv({ PORT: '70000' })).toThrow(/PORT/);
  });
});
