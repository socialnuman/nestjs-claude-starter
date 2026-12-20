import { Controller, Get, Param } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { AuditLogsService } from './audit-logs.service.js';

@ApiTags('audit-logs')
@ApiSecurity('api-key')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  findRecent() {
    return this.auditLogsService.findRecent();
  }

  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return this.auditLogsService.findOne(id);
  }
}
