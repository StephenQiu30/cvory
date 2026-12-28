import 'dotenv/config';
import { PrismaService } from '../../core';

async function provision(): Promise<void> {
  const [, , operation, id, identity] = process.argv;
  if (
    !process.env.DATABASE_URL ||
    !id ||
    !identity ||
    !/^(github:[1-9]\d*|google:[a-zA-Z0-9_-]{1,245}|password:[a-f0-9]{32})$/.test(
      identity
    ) ||
    (operation === 'link' && identity.startsWith('password:')) ||
    !['bootstrap', 'link'].includes(operation)
  ) {
    throw new Error(
      '需要指定 DATABASE_URL、bootstrap 或 link、用户 ID 和已核验的账号身份'
    );
  }
  const db = new PrismaService();
  try {
    await db.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({ where: { id } });
        if (!user || user.disabled || user.role !== 'user')
          throw new Error('账号不存在、已停用或角色不匹配');
        if (operation === 'link') {
          if (user.identity !== null) throw new Error('账号已关联');
          await tx.user.update({
            where: { id },
            data: { identity, session_version: { increment: 1 } },
          });
        } else {
          if (
            user.identity !== identity ||
            (await tx.user.count({ where: { role: 'admin' } }))
          )
            throw new Error('身份不匹配或已有管理员');
          await tx.user.update({
            where: { id },
            data: { role: 'admin', session_version: { increment: 1 } },
          });
        }
        await tx.adminEvent.create({
          data: {
            actor: 'CLI',
            target: user.email,
            action: operation === 'link' ? 'link' : 'promote',
          },
        });
      },
      { isolationLevel: 'Serializable' }
    );
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  provision().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : '账号配置失败');
    process.exitCode = 1;
  });
}
