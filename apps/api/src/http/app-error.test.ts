import { describe, expect, it } from 'vitest';
import { AppError, sendError } from './app-error.js';
import { parsePagination } from './pagination.js';

function fakeReply() {
  const state: { status?: number; body?: unknown } = {};
  const reply = {
    code(status: number) {
      state.status = status;
      return reply;
    },
    send(body: unknown) {
      state.body = body;
      return state;
    },
  };
  return { reply: reply as never, state };
}

describe('sendError', () => {
  it('expõe código seguro conhecido com status mapeado', () => {
    const { reply, state } = fakeReply();
    sendError(reply, new Error('VERSION_NOT_FOUND'));
    expect(state).toEqual({ status: 404, body: { error: 'VERSION_NOT_FOUND' } });
  });

  it('não vaza mensagem interna desconhecida', () => {
    const { reply, state } = fakeReply();
    sendError(reply, new Error('connect ECONNREFUSED db.internal:5432 senha=segredo'));
    expect(state).toEqual({ status: 500, body: { error: 'INTERNAL_ERROR' } });
  });

  it('respeita AppError com status e extra', () => {
    const { reply, state } = fakeReply();
    sendError(reply, new AppError('MISSING_VARIABLES', 422, { unresolved: ['nome'] }));
    expect(state).toEqual({
      status: 422,
      body: { error: 'MISSING_VARIABLES', unresolved: ['nome'] },
    });
  });
});

describe('parsePagination', () => {
  it('aplica padrões e tetos', () => {
    expect(parsePagination(undefined)).toEqual({ page: 1, pageSize: 50, skip: 0, take: 50 });
    expect(parsePagination({ page: '3', pageSize: '500' })).toEqual({
      page: 3,
      pageSize: 100,
      skip: 200,
      take: 100,
    });
    expect(parsePagination({ page: '-2', pageSize: '0' })).toEqual({
      page: 1,
      pageSize: 50,
      skip: 0,
      take: 50,
    });
  });
});
