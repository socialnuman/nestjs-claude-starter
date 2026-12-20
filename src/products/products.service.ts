import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import {
  Paginated,
  PaginationQueryDto,
} from '../common/dto/pagination-query.dto.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { Product } from './entities/product.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productsRepo: Repository<Product>,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async create(dto: CreateProductDto): Promise<Product> {
    let product: Product;
    try {
      // Rely on the unique constraint instead of check-then-insert (avoids a race condition).
      product = await this.productsRepo.save(this.productsRepo.create(dto));
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        (err.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`Product "${dto.name}" already exists`);
      }
      throw err;
    }

    // Postgres and Mongo can't share a transaction: the audit log is best-effort and must not fail the request.
    try {
      await this.auditLogs.record('product.created', String(product.id), {
        name: dto.name,
        priceCents: dto.priceCents,
      });
    } catch (err) {
      this.logger.warn(
        `Audit log failed for product ${product.id}: ${(err as Error).message}`,
      );
    }
    return product;
  }

  async findAll({
    page,
    limit,
  }: PaginationQueryDto): Promise<Paginated<Product>> {
    const [items, total] = await this.productsRepo.findAndCount({
      order: { id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async findOne(id: number): Promise<Product> {
    const product = await this.productsRepo.findOneBy({ id });
    if (!product) throw new NotFoundException(`Product ${id} not found`);
    return product;
  }
}
