import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLog } from './schemas/audit-log.schema.js';

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectModel(AuditLog.name) private readonly auditLogModel: Model<AuditLog>,
  ) {}

  async record(
    action: string,
    entityId: string,
    payload: Record<string, unknown> = {},
  ) {
    await this.auditLogModel.create({ action, entityId, payload });
  }

  findRecent(limit = 50) {
    return this.auditLogModel
      .find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
      .exec();
  }

  async findOne(id: Types.ObjectId) {
    const log = await this.auditLogModel.findById(id).lean().exec();
    if (!log)
      throw new NotFoundException(`Audit log ${id.toString()} not found`);
    return log;
  }
}
