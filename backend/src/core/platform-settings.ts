import { type ApiSchemas, throwHttpError } from '../common';
import type { Prisma } from '../generated/prisma/client';

type Setting = ApiSchemas['PlatformSetting']['key'];
export const platformFeatures: Record<Setting, string> = {
  registration: '新用户注册已暂停',
  sharing: '公开分享已暂停',
  exports: '成品导出已暂停',
};

export async function requireFeature(
  db: Pick<Prisma.TransactionClient, 'platformSetting'>,
  key: Setting
): Promise<void> {
  const setting = await db.platformSetting.findUnique({ where: { key } });
  if (setting && !setting.enabled) {
    throwHttpError(503, platformFeatures[key]);
  }
}
