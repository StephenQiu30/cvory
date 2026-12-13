import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { resolveDatabaseUrl } from './src/config/env.config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: resolveDatabaseUrl() },
});
