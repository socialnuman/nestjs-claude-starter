import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { Product } from './entities/product.entity.js';
import { ProductsService } from './products.service.js';

describe('ProductsService', () => {
  let service: ProductsService;
  const repo = {
    create: jest.fn((dto: Partial<Product>) => dto as Product),
    save: jest.fn<(p: Product) => Promise<Product>>(),
    findAndCount: jest.fn<() => Promise<[Product[], number]>>(),
    findOneBy: jest.fn<() => Promise<Product | null>>(),
  };
  const auditLogs = { record: jest.fn<AuditLogsService['record']>() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: getRepositoryToken(Product), useValue: repo },
        { provide: AuditLogsService, useValue: auditLogs },
      ],
    }).compile();
    service = moduleRef.get(ProductsService);
  });

  describe('create', () => {
    const dto = { name: 'Keyboard', priceCents: 4999 };

    it('saves the product and writes an audit log', async () => {
      repo.save.mockResolvedValue({ id: 1, ...dto } as Product);
      auditLogs.record.mockResolvedValue(undefined);

      await expect(service.create(dto)).resolves.toMatchObject({
        id: 1,
        name: 'Keyboard',
      });
      expect(auditLogs.record).toHaveBeenCalledWith(
        'product.created',
        '1',
        dto,
      );
    });

    it('throws 409 when the name already exists', async () => {
      repo.save.mockRejectedValue(
        new QueryFailedError(
          'INSERT',
          [],
          Object.assign(new Error('dup'), { code: '23505' }),
        ),
      );
      await expect(service.create(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(auditLogs.record).not.toHaveBeenCalled();
    });

    it('still returns the product when the audit log fails', async () => {
      repo.save.mockResolvedValue({ id: 2, ...dto } as Product);
      auditLogs.record.mockRejectedValue(new Error('mongo down'));
      await expect(service.create(dto)).resolves.toMatchObject({ id: 2 });
    });
  });

  it('findAll paginates with skip/take', async () => {
    repo.findAndCount.mockResolvedValue([[{ id: 3 } as Product], 21]);
    await expect(service.findAll({ page: 2, limit: 10 })).resolves.toEqual({
      items: [{ id: 3 }],
      total: 21,
      page: 2,
      limit: 10,
    });
    expect(repo.findAndCount).toHaveBeenCalledWith({
      order: { id: 'DESC' },
      skip: 10,
      take: 10,
    });
  });

  describe('findOne', () => {
    it('returns the product', async () => {
      repo.findOneBy.mockResolvedValue({ id: 5 } as Product);
      await expect(service.findOne(5)).resolves.toEqual({ id: 5 });
    });

    it('throws 404 when missing', async () => {
      repo.findOneBy.mockResolvedValue(null);
      await expect(service.findOne(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
