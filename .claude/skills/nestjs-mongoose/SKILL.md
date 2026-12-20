---
name: nestjs-mongoose
description: How this project uses MongoDB with Mongoose in NestJS (connection, schemas, models, queries, errors). Use when adding or changing a Mongo collection, schema or query.
---

# Mongoose in NestJS (project conventions)

- Connection: `MongooseModule.forRootAsync({ inject: [ConfigService], useFactory: (c) => ({ uri: c.getOrThrow('MONGO_URI') }) })` in `AppModule` only.
- Schema: a class with `@Schema({ timestamps: true, collection: '<name>' })`, fields with `@Prop({ required, index, ... })`,
  then `export const XSchema = SchemaFactory.createForClass(X)` and `export type XDocument = HydratedDocument<X>`.
- Indexes live in the schema: `@Prop({ index: true })`, `@Prop({ unique: true })` or `XSchema.index({ a: 1, b: -1 })`.
- Register per feature: `MongooseModule.forFeature([{ name: X.name, schema: XSchema }])` in that feature's module.
- Inject: `constructor(@InjectModel(X.name) private readonly xModel: Model<X>) {}`.
- Reads: `this.xModel.find(filter).sort(...).skip(...).limit(...).lean().exec()` (lean returns plain objects, faster).
- Never pass raw request objects into filters (NoSQL injection); build filters from validated DTO fields.
- ObjectId params: validate with `ParseObjectIdPipe` from `@nestjs/mongoose` (or `isValidObjectId`) and return 400 when invalid.
- Duplicate key: catch `err.code === 11000` and throw `ConflictException` (409).
- Not found: `findById(...).lean()` returns null, so throw `NotFoundException`.
- Unit tests: provide `{ provide: getModelToken(X.name), useValue: mockModel }`; chainable mocks return `{ lean, exec }`.
- Mongo has no migrations here; keep schema changes backward compatible (optional new fields, defaults).
