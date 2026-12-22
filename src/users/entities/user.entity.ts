import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  // UUID, not a counter, so ids can't be guessed by enumeration.
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Stored lowercased (the DTOs normalise it), so the unique index is effectively case-insensitive.
  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  // select: false keeps the hash out of every query unless asked for explicitly.
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
