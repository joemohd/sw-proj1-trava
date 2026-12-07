import { BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadService } from './upload.service.js';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

function makePngFile(): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'hotel.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: PNG_HEADER.length,
    buffer: PNG_HEADER,
    stream: new PassThrough(),
    destination: '',
    filename: '',
    path: '',
  };
}

describe('UploadService', () => {
  const originalCloudinaryUrl = process.env.CLOUDINARY_URL;
  let service: UploadService;

  beforeEach(() => {
    service = new UploadService();
    delete process.env.CLOUDINARY_URL;
    cloudinary.config(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalCloudinaryUrl === undefined) {
      delete process.env.CLOUDINARY_URL;
    } else {
      process.env.CLOUDINARY_URL = originalCloudinaryUrl;
    }
    cloudinary.config(true);
  });

  it('rejects files that are not valid JPG or PNG images', async () => {
    const file = { ...makePngFile(), buffer: Buffer.from('not-an-image') };
    await expect(service.uploadImage(file)).rejects.toThrow(BadRequestException);
  });

  it('logs and throws when CLOUDINARY_URL is missing', async () => {
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    await expect(service.uploadImage(makePngFile())).rejects.toThrow(
      new InternalServerErrorException('Cloudinary is not configured'),
    );
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('CLOUDINARY_URL'));
  });

  it('reloads Cloudinary config when CLOUDINARY_URL is populated after module load', async () => {
    expect(cloudinary.config().cloud_name).toBeUndefined();
    process.env.CLOUDINARY_URL = 'cloudinary://test_key:test_secret@test_cloud';

    vi.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation((_options, callback) => {
      const stream = new PassThrough();
      stream.on('finish', () => {
        callback?.(undefined, {
          secure_url: 'https://res.cloudinary.com/test_cloud/image/upload/v1/travel-booking/images/test.png',
        } as never);
      });
      return stream as never;
    });

    const result = await service.uploadImage(makePngFile());

    expect(cloudinary.config().cloud_name).toBe('test_cloud');
    expect(cloudinary.config().api_key).toBe('test_key');
    expect(cloudinary.config().api_secret).toBe('test_secret');
    expect(result).toEqual({
      url: 'https://res.cloudinary.com/test_cloud/image/upload/v1/travel-booking/images/test.png',
    });
  });

  it('logs the underlying Cloudinary error when upload fails', async () => {
    process.env.CLOUDINARY_URL = 'cloudinary://test_key:test_secret@test_cloud';
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    vi.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation((_options, callback) => {
      const stream = new PassThrough();
      stream.on('finish', () => {
        callback?.(
          { message: 'Invalid credentials', name: 'Error', http_code: 401 } as never,
          undefined,
        );
      });
      return stream as never;
    });

    await expect(service.uploadImage(makePngFile())).rejects.toThrow(
      new InternalServerErrorException('Image upload to Cloudinary failed'),
    );
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Invalid credentials'),
      expect.stringContaining('401'),
    );
  });
});
