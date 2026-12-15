import { Prisma } from '@prisma/client';

type SampleMake = { make_id: number; name: string };
type SampleModel = { make_id: number; name: string };

export async function copySampleVehicleCatalog(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<void> {
  const sampleMakes = await tx.$queryRaw<SampleMake[]>`
    SELECT make_id, name
    FROM make_sample
    WHERE TRIM(COALESCE(name, '')) <> ''
    ORDER BY make_id
  `;

  const makeNameById = new Map<number, string>();
  const makeNames = new Set<string>();
  for (const row of sampleMakes) {
    const name = row.name.trim();
    makeNameById.set(row.make_id, name);
    makeNames.add(name);
  }

  if (makeNames.size === 0) return;

  await tx.vehicleMake.createMany({
    data: Array.from(makeNames, (name) => ({ organizationId, name })),
    skipDuplicates: true,
  });

  const createdMakes = await tx.vehicleMake.findMany({
    where: { organizationId, name: { in: Array.from(makeNames) } },
    select: { id: true, name: true },
  });
  const makeIdByName = new Map(createdMakes.map((make) => [make.name, make.id]));
  const targetMakeIdBySampleId = new Map<number, string>();
  for (const [sampleMakeId, name] of makeNameById) {
    const targetMakeId = makeIdByName.get(name);
    if (targetMakeId) targetMakeIdBySampleId.set(sampleMakeId, targetMakeId);
  }

  const sampleModels = await tx.$queryRaw<SampleModel[]>`
    SELECT make_id, name
    FROM model_sample
    WHERE TRIM(COALESCE(name, '')) <> ''
    ORDER BY model_id
  `;

  const models = new Map<string, { vehicleMakeId: string; name: string }>();
  for (const row of sampleModels) {
    const vehicleMakeId = targetMakeIdBySampleId.get(row.make_id);
    const name = row.name.trim();
    if (!vehicleMakeId || !name) continue;
    models.set(`${vehicleMakeId}\u0000${name}`, { vehicleMakeId, name });
  }

  if (models.size > 0) {
    await tx.vehicleModel.createMany({
      data: Array.from(models.values()),
      skipDuplicates: true,
    });
  }
}
