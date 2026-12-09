import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  MAX_FILE_BYTES,
  createUploadSchema,
  downloadQuerySchema,
  type FileDto,
  type UploadIntentDto,
} from '@flux/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { AppException } from '../../common/errors/app.exception';
import { RawResponse } from '../../common/decorators/raw-response.decorator';
import { readBody } from '../../common/http/read-body';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import type { AuthUser, TenantContext } from '../auth/auth.types';
import { CurrentTenant, CurrentUser, Public } from '../auth/decorators';
import { FilesService } from './files.service';

/** The upload's bytes, refused as soon as they pass the size limit. */
function readUpload(req: Request): Promise<Buffer> {
  return readBody(req, MAX_FILE_BYTES + 1, () =>
    AppException.badRequest(`Files can be at most ${MAX_FILE_BYTES / 1024 / 1024} MB`),
  );
}

/**
 * Staged uploads and signed downloads. Any signed-in tenant user may upload (a file is only
 * useful once a feature with its own permission check attaches it); download links are issued
 * by those features (lab reports, sample attachments).
 */
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  createUpload(
    @CurrentTenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Body(new ZodValidationPipe(createUploadSchema)) input: z.output<typeof createUploadSchema>,
  ): Promise<UploadIntentDto> {
    return this.files.createUpload(t, u, input);
  }

  @Put(':id/content')
  async upload(
    @CurrentTenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<FileDto> {
    return this.files.upload(t, u, id, await readUpload(req));
  }

  @Get(':id/download')
  @Public()
  @RawResponse()
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(downloadQuerySchema)) q: z.output<typeof downloadQuerySchema>,
    @Res() res: Response,
  ): Promise<void> {
    const { file, stream } = await this.files.open(id, q.expires, q.token);
    res.setHeader('Content-Type', file.contentType ?? 'application/octet-stream');
    res.setHeader('Content-Length', String(file.size));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  }
}
