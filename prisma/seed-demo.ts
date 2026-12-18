import { PrismaClient } from '@prisma/client';

/**
 * Demo seed (I1) — dados 100% fictícios para homologação/demonstração.
 *
 * Segurança:
 * - Nunca roda automaticamente: exige SYSADV_ALLOW_DEMO_SEED=true explícito.
 * - Cria uma organização separada (sysadv-demo-org), sem tocar na
 *   organização real nem em usuários/senhas.
 * - Idempotente: ids fixos com upsert; rodar de novo não duplica.
 *
 * Uso: SYSADV_ALLOW_DEMO_SEED=true npx tsx prisma/seed-demo.ts
 */
if (process.env.SYSADV_ALLOW_DEMO_SEED !== 'true') {
  throw new Error('DEMO_SEED_BLOCKED: defina SYSADV_ALLOW_DEMO_SEED=true para popular dados fictícios de demonstração');
}

const prisma = new PrismaClient();
const ORG = 'sysadv-demo-org';

async function main() {
  await prisma.organization.upsert({
    where: { id: ORG },
    update: {},
    create: { id: ORG, name: 'Escritório Demonstração (dados fictícios)' },
  });

  const people = [
    { id: 'demo-person-1', name: 'Maria Exemplo da Silva', taxId: '000.000.000-00' },
    { id: 'demo-person-2', name: 'Empresa Fictícia LTDA', taxId: '00.000.000/0001-00' },
    { id: 'demo-person-3', name: 'João Demonstração Souza', taxId: '111.111.111-11' },
  ];
  for (const person of people) {
    await prisma.person.upsert({
      where: { id: person.id },
      update: {},
      create: { ...person, organizationId: ORG },
    });
  }

  const processes = [
    {
      id: 'demo-process-1',
      npu: '1000001-11.2026.8.26.0100',
      claimant: 'Maria Exemplo da Silva',
      defendant: 'Empresa Fictícia LTDA',
      court: 'TJSP',
      tribunalCode: 'TJSP',
      proceduralPhase: 'Conhecimento',
    },
    {
      id: 'demo-process-2',
      npu: '1000002-22.2026.5.02.0001',
      claimant: 'João Demonstração Souza',
      defendant: 'Empresa Fictícia LTDA',
      court: 'TRT2',
      tribunalCode: 'TRT2',
      proceduralPhase: 'Execução',
    },
  ];
  for (const process of processes) {
    await prisma.legalProcess.upsert({
      where: { id: process.id },
      update: {},
      create: { ...process, organizationId: ORG },
    });
  }

  const tags = [
    { id: 'demo-tag-urgente', name: 'Urgente', color: '#dc2626' },
    { id: 'demo-tag-acordo', name: 'Acordo', color: '#16a34a' },
  ];
  for (const tag of tags) {
    await prisma.processTag.upsert({
      where: { id: tag.id },
      update: {},
      create: { ...tag, organizationId: ORG },
    });
  }
  await prisma.legalProcessTag.upsert({
    where: { processId_tagId: { processId: 'demo-process-1', tagId: 'demo-tag-urgente' } },
    update: {},
    create: { processId: 'demo-process-1', tagId: 'demo-tag-urgente', organizationId: ORG },
  });

  const opportunities = [
    {
      id: 'demo-crm-1',
      title: 'Consulta trabalhista — Maria Exemplo',
      stage: 'QUALIFIED' as const,
      temperature: 'HOT' as const,
      origin: 'WHATSAPP' as const,
      estimatedCents: 500000,
      clientId: 'demo-person-1',
    },
    {
      id: 'demo-crm-2',
      title: 'Contrato empresarial — Empresa Fictícia',
      stage: 'PROPOSAL' as const,
      temperature: 'WARM' as const,
      origin: 'REFERRAL' as const,
      estimatedCents: 1200000,
      clientId: 'demo-person-2',
    },
  ];
  for (const opportunity of opportunities) {
    await prisma.crmOpportunity.upsert({
      where: { id: opportunity.id },
      update: {},
      create: { ...opportunity, organizationId: ORG },
    });
  }

  console.log('DEMO_SEED_OK: organização sysadv-demo-org com 3 pessoas, 2 processos, 2 etiquetas e 2 oportunidades fictícias.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
