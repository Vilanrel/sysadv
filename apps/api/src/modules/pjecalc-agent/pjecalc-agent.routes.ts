import { randomBytes } from 'node:crypto';
import { sendError } from '../../http/app-error.js';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { hashAgentToken, verifyAgentToken } from './agent-token.js';
import { PjeCalcService } from '../calculations/pjecalc.service.js';
const pjeCalc = new PjeCalcService();
async function agentFrom(req: any) {
  const token = String(req.headers['x-agent-token'] ?? '');
  if (!token) return null;
  const agents = await prisma.pjeCalcAgent.findMany({ where: { status: 'ACTIVE' } });
  return agents.find((a) => verifyAgentToken(token, a.tokenHash)) ?? null;
}
export async function pjeCalcAgentRoutes(app: FastifyInstance) {
  app.post(
    '/pjecalc-agent/register',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      const token = randomBytes(32).toString('hex');
      const agent = await prisma.pjeCalcAgent.create({
        data: {
          organizationId: req.auth.organizationId,
          name: String(req.body?.name ?? 'PJe-Calc Agent'),
          version: req.body?.version ? String(req.body.version) : null,
          capabilities: req.body?.capabilities ?? {},
          tokenHash: hashAgentToken(token),
        },
      });
      return reply.code(201).send({
        id: agent.id,
        name: agent.name,
        token,
        warning: 'O token é exibido somente neste momento.',
      });
    },
  );
  app.post('/pjecalc-agent/heartbeat', async (req: any, reply) => {
    const agent = await agentFrom(req);
    if (!agent) return reply.code(401).send({ error: 'INVALID_AGENT_TOKEN' });
    await prisma.pjeCalcAgent.update({
      where: { id: agent.id },
      data: {
        lastHeartbeatAt: new Date(),
        version: req.body?.version ? String(req.body.version) : agent.version,
      },
    });
    return { ok: true, agentId: agent.id };
  });
  app.get('/pjecalc-agent/jobs/next', async (req: any, reply) => {
    const agent = await agentFrom(req);
    if (!agent) return reply.code(401).send({ error: 'INVALID_AGENT_TOKEN' });
    const job = await prisma.pjeCalcExecution.findFirst({
      where: { agentId: agent.id, status: 'QUEUED' },
      orderBy: { createdAt: 'asc' },
      include: {
        calculation: {
          include: { process: true, packages: { orderBy: { createdAt: 'desc' }, take: 1 } },
        },
      },
    });
    return job ?? reply.code(204).send();
  });
  app.post('/pjecalc-agent/jobs/:id/result', async (req: any, reply) => {
    const agent = await agentFrom(req);
    if (!agent) return reply.code(401).send({ error: 'INVALID_AGENT_TOKEN' });
    const job = await prisma.pjeCalcExecution.findFirst({
      where: { id: req.params.id, agentId: agent.id },
    });
    if (!job) return reply.code(404).send({ error: 'NOT_FOUND' });
    if (req.body?.fileName && req.body?.contentBase64) {
      try {
        await pjeCalc.importPjc(
          job.calculationId,
          agent.organizationId,
          String(req.body.fileName),
          Buffer.from(String(req.body.contentBase64), 'base64'),
        );
      } catch (e: any) {
        return sendError(reply, e);
      }
    }
    await prisma.$transaction([
      prisma.pjeCalcExecution.update({
        where: { id: job.id },
        data: { status: 'COMPLETED', finishedAt: new Date() },
      }),
      prisma.calculation.update({
        where: { id: job.calculationId },
        data: { status: 'COMPLETED' },
      }),
    ]);
    return { ok: true };
  });
  app.post('/pjecalc-agent/jobs/:id/failure', async (req: any, reply) => {
    const agent = await agentFrom(req);
    if (!agent) return reply.code(401).send({ error: 'INVALID_AGENT_TOKEN' });
    const job = await prisma.pjeCalcExecution.findFirst({
      where: { id: req.params.id, agentId: agent.id },
    });
    if (!job) return reply.code(404).send({ error: 'NOT_FOUND' });
    await prisma.$transaction([
      prisma.pjeCalcExecution.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          finishedAt: new Date(),
          errorCode: String(req.body?.errorCode ?? 'AGENT_FAILURE'),
          errorMessage: String(req.body?.errorMessage ?? 'Falha no agente'),
        },
      }),
      prisma.calculation.update({ where: { id: job.calculationId }, data: { status: 'FAILED' } }),
    ]);
    return { ok: true };
  });
}
