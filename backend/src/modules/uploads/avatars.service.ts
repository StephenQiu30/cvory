import {
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import sharp from 'sharp';
import {
  type ApiSchemas,
  generateId,
  MAX_UPLOAD_BYTES,
  throwHttpError,
} from '../../common';
import { readEnv } from '../../config';

const DEFAULT_S3_BUCKET = 'cvory-avatars';
const DEFAULT_S3_REGION = 'us-east-1';
const DEFAULT_S3_ENDPOINT = 'http://127.0.0.1:9000';
const MAX_INPUT_PIXELS = 40_000_000;
const AVATAR_MAX_DIMENSION = 512;
const AVATAR_WEBP_QUALITY = 85;
const PRINT_FETCH_TIMEOUT_MS = 6000;
const ALLOWED_IMAGE_FORMATS = new Set(['png', 'jpeg', 'webp']);
const AVATAR_OBJECT_KEY_PATTERN = /^avatars\/[\w-]+\/[a-f\d]{32}\.webp$/;
const DATA_JPEG_PREFIX = 'data:image/jpeg;base64,';

/**
 * Validates, normalizes, uploads, and resolves resume avatar images stored in S3/MinIO.
 */
@Injectable()
export class AvatarsService implements OnModuleDestroy {
  private readonly bucket = readEnv('S3_BUCKET', DEFAULT_S3_BUCKET);
  private readonly publicBaseUrl = readEnv(
    'S3_PUBLIC_BASE_URL',
    `${DEFAULT_S3_ENDPOINT}/${this.bucket}`
  ).replace(/\/+$/, '');
  private readonly client = new S3Client({
    region: readEnv('S3_REGION', DEFAULT_S3_REGION),
    endpoint: readEnv('S3_ENDPOINT_URL', DEFAULT_S3_ENDPOINT),
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
    },
  });

  onModuleDestroy(): void {
    this.client.destroy();
  }

  async checkStorage(): Promise<void> {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }), {
      abortSignal: AbortSignal.timeout(3000),
    });
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }

  async verifyAvatar(userId: string, key: string): Promise<void> {
    if (
      !AVATAR_OBJECT_KEY_PATTERN.test(key) ||
      !key.startsWith(`avatars/${userId}/`)
    )
      throwHttpError(422, '请选择本人上传的头像');
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
        { abortSignal: AbortSignal.timeout(5000) }
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFound')
        throwHttpError(422, '头像不存在，请重新上传');
      throwHttpError(503, '头像存储暂不可用');
    }
  }

  async upload(
    userId: string,
    data: Buffer
  ): Promise<ApiSchemas['AvatarUploadResponse']> {
    if (!data.length || data.length > MAX_UPLOAD_BYTES) {
      throwHttpError(400, '头像文件为空或超过 5 MiB');
    }

    const source = sharp(data, { limitInputPixels: MAX_INPUT_PIXELS });
    let encoded: Buffer;
    try {
      const metadata = await source.metadata();
      if (!ALLOWED_IMAGE_FORMATS.has(metadata.format)) {
        throw new Error('Unsupported image format');
      }
      encoded = await source
        .rotate()
        .resize(AVATAR_MAX_DIMENSION, AVATAR_MAX_DIMENSION, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: AVATAR_WEBP_QUALITY })
        .toBuffer();
    } catch {
      throwHttpError(400, '请上传有效的 PNG、JPEG 或 WebP 图片');
    }

    const key = `avatars/${userId}/${generateId()}.webp`;
    if (!process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
      throwHttpError(503, '头像存储未配置');
    }

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: encoded,
          ContentType: 'image/webp',
        })
      );
    } catch {
      throwHttpError(503, '头像存储暂不可用');
    }

    return {
      key,
      url: this.publicUrl(key),
      content_type: 'image/webp',
      size_bytes: encoded.length,
    };
  }

  /**
   * Resolves a stored avatar URL via the internal S3 endpoint and returns a data URL.
   * Chromium runs in the backend container, where a browser's localhost URL is not routable.
   */
  async resolveForPrint(url: string): Promise<string> {
    if (!url || url.startsWith(DATA_JPEG_PREFIX)) {
      return url;
    }
    const prefix = `${this.publicBaseUrl}/`;
    const key = url.slice(prefix.length);
    if (!url.startsWith(prefix) || !AVATAR_OBJECT_KEY_PATTERN.test(key)) {
      throwHttpError(424, '头像加载失败');
    }
    try {
      const object = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        { abortSignal: AbortSignal.timeout(PRINT_FETCH_TIMEOUT_MS) }
      );
      if (
        !object.Body ||
        !object.ContentLength ||
        object.ContentLength > MAX_UPLOAD_BYTES
      ) {
        throw new Error('Invalid avatar object size');
      }
      const base64 = await object.Body.transformToString('base64');
      return `data:image/webp;base64,${base64}`;
    } catch {
      throwHttpError(424, '头像加载失败');
    }
  }
}
