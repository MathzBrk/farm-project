import { describe, expect, it, vi } from 'vitest';

import { createLogger } from './logger';

describe('web logger', () => {
  it('drops messages below the configured level', () => {
    const sink = vi.fn();
    const logger = createLogger('warn');
    logger.setSink(sink);

    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');

    expect(sink.mock.calls.map(([level]: unknown[]) => level)).toEqual(['warn', 'error']);
  });

  it('passes level, message and context to a custom sink', () => {
    const sink = vi.fn();
    const logger = createLogger('debug');
    logger.setSink(sink);

    logger.info('saved', { id: 1 });

    expect(sink).toHaveBeenCalledWith('info', 'saved', { id: 1 });
  });

  it('writes to the matching console method by default', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    createLogger('debug').error('boom', { code: 'X' });

    expect(spy).toHaveBeenCalledWith('boom', { code: 'X' });
    spy.mockRestore();
  });
});
