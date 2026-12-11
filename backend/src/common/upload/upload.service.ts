import { BadRequestException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { randomUUID } from 'node:crypto';

export interface UploadedImageResult {
  url: string;
}

interface ErrorWithMessage {
  message: unknown;
}

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  async uploadImage(file: Express.Multer.File): Promise<UploadedImageResult> {
    if (!this.hasAllowedImageContent(file)) {
      throw new BadRequestException('Only valid JPG and PNG image files are allowed');
    }

    this.ensureConfigured();

    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'travel-booking/images',
          public_id: randomUUID(),
          resource_type: 'image',
          allowed_formats: ['jpg', 'png'],
        },
        (error, uploadResult) => {
          if (error) {
            reject(error);
          } else if (uploadResult) {
            resolve(uploadResult);
          } else {
            reject(new Error('Cloudinary returned no upload result'));
          }
        },
      );

      stream.end(file.buffer);
    }).catch((error: unknown) => {
      let message: string;
      let details: string | undefined;
      if (error instanceof Error) {
        message = error.message;
        details = error.stack;
      } else {
        if (typeof error === 'object' && error !== null && 'message' in error) {
          message = String((error as ErrorWithMessage).message);
        } else {
          message = String(error);
        }
        details = JSON.stringify(error);
      }
      this.logger.error(`Image upload to Cloudinary failed: ${message}`, details);
      throw new InternalServerErrorException('Image upload to Cloudinary failed');
    });

    return { url: result.secure_url };
  }

  private ensureConfigured(): void {
    if (!process.env.CLOUDINARY_URL) {
      this.logger.error('CLOUDINARY_URL environment variable is not set');
      throw new InternalServerErrorException('Cloudinary is not configured');
    }

    const current = cloudinary.config();
    if (current.cloud_name && current.api_key && current.api_secret) {
      return;
    }

    let refreshed: ReturnType<typeof cloudinary.config>;
    try {
      refreshed = cloudinary.config(true);
    } catch (error: unknown) {
      let message: string;
      let stack: string | undefined;
      if (error instanceof Error) {
        message = error.message;
        stack = error.stack;
      } else {
        message = String(error);
      }
      this.logger.error(`Invalid Cloudinary configuration: ${message}`, stack);
      throw new InternalServerErrorException('Cloudinary is not configured');
    }

    if (!refreshed.cloud_name || !refreshed.api_key || !refreshed.api_secret) {
      this.logger.error('CLOUDINARY_URL is missing required credentials (cloud_name, api_key, or api_secret)');
      throw new InternalServerErrorException('Cloudinary is not configured');
    }
  }

  private hasAllowedImageContent(file: Express.Multer.File): boolean {
    if (!file.buffer) {
      return false;
    }

    const isJpeg =
      file.mimetype === 'image/jpeg' &&
      file.buffer.length >= 3 &&
      file.buffer[0] === 0xff &&
      file.buffer[1] === 0xd8 &&
      file.buffer[2] === 0xff;
    const isPng =
      file.mimetype === 'image/png' &&
      file.buffer.length >= 8 &&
      file.buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    return isJpeg || isPng;
  }
}
