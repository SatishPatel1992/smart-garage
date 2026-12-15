import { prisma } from './prisma.js';

export async function getNextDocumentNumber(name: string, prefix: string): Promise<string> {
  const year = new Date().getFullYear();
  const sequence = await prisma.documentNumberSequence.upsert({
    where: { name_year: { name, year } },
    create: { name, year, value: 1 },
    update: { value: { increment: 1 } },
  });

  return `${prefix}-${year}-${String(sequence.value).padStart(4, '0')}`;
}
