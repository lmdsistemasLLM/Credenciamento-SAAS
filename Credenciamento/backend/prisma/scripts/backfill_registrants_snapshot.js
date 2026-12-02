const prisma = require('../../src/shared/database/prisma');
const { buildRegistrantStorage } = require('../../src/saas/utils/registrantData');

const BATCH_SIZE = Number(process.env.REGISTRANT_BACKFILL_BATCH_SIZE || 100);

async function main() {
  let processed = 0;
  let updated = 0;
  let cursorId = null;

  while (true) {
    const registrants = await prisma.registrant.findMany({
      take: BATCH_SIZE,
      skip: cursorId ? 1 : 0,
      ...(cursorId ? { cursor: { id: cursorId } } : {}),
      orderBy: {
        id: 'asc'
      },
      include: {
        form: true
      }
    });

    if (!registrants.length) {
      break;
    }

    for (const registrant of registrants) {
      processed += 1;

      const snapshot = buildRegistrantStorage({
        rawData: registrant.dataJson,
        form: registrant.form
      });

      await prisma.registrant.update({
        where: {
          id: registrant.id
        },
        data: {
          dataJson: snapshot.dataJson,
          normalizedJson: snapshot.normalizedJson,
          document: snapshot.document,
          documentType: snapshot.documentType,
          cpf: snapshot.cpf,
          cnpj: snapshot.cnpj,
          phone: snapshot.phone,
          email: snapshot.email,
          name: snapshot.participantName,
          company: snapshot.company,
          city: snapshot.city,
          state: snapshot.state
        }
      });

      updated += 1;
    }

    cursorId = registrants[registrants.length - 1].id;
  }

  console.log(
    JSON.stringify({
      processed,
      updated,
      batchSize: BATCH_SIZE
    }, null, 2)
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
