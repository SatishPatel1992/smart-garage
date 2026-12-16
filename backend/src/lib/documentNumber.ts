import { prisma } from './prisma.js';

function maxSuffix(values: string[], prefix: string): number {
  let max = 0;
  for (const value of values) {
    if (!value.startsWith(prefix)) continue;
    const n = Number(value.slice(prefix.length));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return max;
}

/** Allocate the next EST/INV number, skipping numbers that already exist. */
export async function getNextDocumentNumber(name: string, prefix: string): Promise<string> {
  const year = new Date().getFullYear();
  const key = `${prefix}-${year}-`;

  let floor = 0;
  if (name === 'estimate_number') {
    const rows = await prisma.estimate.findMany({
      where: { estimateNumber: { startsWith: key } },
      select: { estimateNumber: true },
    });
    floor = maxSuffix(rows.map((row) => row.estimateNumber), key);
  } else if (name === 'invoice_number') {
    const rows = await prisma.invoice.findMany({
      where: { invoiceNumber: { startsWith: key } },
      select: { invoiceNumber: true },
    });
    floor = maxSuffix(rows.map((row) => row.invoiceNumber), key);
  }

  // INSERT assigns 1. A duplicate key increments and returns the new value
  // on this connection via LAST_INSERT_ID, so two saves cannot take the same number.
  const affected = await prisma.$executeRaw`
    INSERT INTO document_number_sequences (id, name, year, value, updated_at)
    VALUES (UUID(), ${name}, ${year}, 1, NOW(3))
    ON DUPLICATE KEY UPDATE value = LAST_INSERT_ID(value + 1), updated_at = NOW(3)
  `;
  let value = 1;
  if (Number(affected) !== 1) {
    const rows = await prisma.$queryRaw<Array<{ value: bigint | number }>>`SELECT LAST_INSERT_ID() AS value`;
    value = Number(rows[0]?.value ?? 1);
  }

  if (value <= floor) {
    await prisma.$executeRaw`
      UPDATE document_number_sequences
      SET value = ${floor}, updated_at = NOW(3)
      WHERE name = ${name} AND year = ${year} AND value <= ${floor}
    `;
    await prisma.$executeRaw`
      UPDATE document_number_sequences
      SET value = LAST_INSERT_ID(value + 1), updated_at = NOW(3)
      WHERE name = ${name} AND year = ${year}
    `;
    const rows = await prisma.$queryRaw<Array<{ value: bigint | number }>>`SELECT LAST_INSERT_ID() AS value`;
    value = Number(rows[0]?.value ?? floor + 1);
  }

  return `${prefix}-${year}-${String(value).padStart(4, '0')}`;
}
