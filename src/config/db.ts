import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './env';

const adapter = new PrismaPg({ connectionString: config.databaseUrl, max: config.dbPoolMax });

export const prisma = new PrismaClient({ adapter });

export async function closeDb(): Promise<void> {
  await prisma.$disconnect();
}
