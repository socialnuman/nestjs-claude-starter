import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { AuditLogsService } from './audit-logs.service.js';
import { AuditLog } from './schemas/audit-log.schema.js';

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  const exec = jest.fn<() => Promise<unknown>>();
  // Chainable query mock: find().sort().limit().lean().exec()
  const query = {
    sort: jest.fn(() => query),
    limit: jest.fn(() => query),
    lean: jest.fn(() => query),
    exec,
  };
  const model = {
    create: jest.fn<() => Promise<unknown>>(),
    find: jest.fn(() => query),
    findById: jest.fn(() => query),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        { provide: getModelToken(AuditLog.name), useValue: model },
      ],
    }).compile();
    service = moduleRef.get(AuditLogsService);
  });

  it('record creates a document', async () => {
    model.create.mockResolvedValue({});
    await service.record('product.created', '1', { name: 'x' });
    expect(model.create).toHaveBeenCalledWith({
      action: 'product.created',
      entityId: '1',
      payload: { name: 'x' },
    });
  });

  it('findRecent sorts newest first and uses lean()', async () => {
    exec.mockResolvedValue([{ action: 'a' }]);
    await expect(service.findRecent(10)).resolves.toEqual([{ action: 'a' }]);
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(query.limit).toHaveBeenCalledWith(10);
    expect(query.lean).toHaveBeenCalled();
  });

  it('findOne throws 404 when missing', async () => {
    exec.mockResolvedValue(null);
    await expect(service.findOne(new Types.ObjectId())).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
