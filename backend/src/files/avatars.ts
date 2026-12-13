import { Injectable } from "@nestjs/common";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { fail, id } from "../core";
import { limit } from "./import";

@Injectable()
export class Avatars {
  private readonly bucket = process.env.S3_BUCKET || "cvory-avatars";
  private readonly base = (
    process.env.S3_PUBLIC_BASE_URL || "http://127.0.0.1:9000/" + this.bucket
  ).replace(/\/+$/, "");
  private readonly client = new S3Client({
    region: process.env.S3_REGION || "us-east-1",
    endpoint: process.env.S3_ENDPOINT_URL || "http://127.0.0.1:9000",
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    },
  });
  onModuleDestroy() {
    this.client.destroy();
  }
  async upload(user: string, data: Buffer) {
    if (!data.length || data.length > limit) fail(400, "头像文件为空或超过 5 MiB");
    const source = sharp(data, { limitInputPixels: 40000000 });
    let bytes: Buffer;
    try {
      const meta = await source.metadata();
      if (!["png", "jpeg", "webp"].includes(meta.format)) throw new Error();
      bytes = await source
        .rotate()
        .resize(512, 512, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      fail(400, "请上传有效的 PNG、JPEG 或 WebP 图片");
    }
    const key = "avatars/" + user + "/" + id() + ".webp";
    if (!process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY)
      fail(503, "头像存储未配置");
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: bytes,
          ContentType: "image/webp",
        })
      );
    } catch {
      fail(503, "头像存储暂不可用");
    }
    return {
      key,
      url: this.base + "/" + key,
      content_type: "image/webp",
      size_bytes: bytes.length,
    };
  }
  // Chromium runs in the backend container, where a browser's localhost URL is not routable.
  async forPrint(url: string) {
    if (!url || url.startsWith("data:image/jpeg;base64,")) return url;
    const key = url.slice(this.base.length + 1);
    if (!url.startsWith(this.base + "/") || !/^avatars\/[\w-]+\/[a-f\d]{32}\.webp$/.test(key))
      fail(424, "头像加载失败");
    try {
      const obj = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(6000),
      });
      if (!obj.Body || !obj.ContentLength || obj.ContentLength > limit) throw new Error();
      return "data:image/webp;base64," + (await obj.Body.transformToString("base64"));
    } catch {
      fail(424, "头像加载失败");
    }
  }
}
