import mongoose, { Schema, Document } from 'mongoose';

export type AdminRole = 'admin' | 'superadmin';

export interface IAdminUser {
  username: string;
  passwordHash: string;
  name: string;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IAdminUserDocument extends IAdminUser, Document {}

const AdminUserSchema = new Schema<IAdminUserDocument>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    name: {
      type: String,
      trim: true,
      default: 'Administrator',
    },
    role: {
      type: String,
      enum: ['admin', 'superadmin'],
      default: 'admin',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

export default (mongoose.models.AdminUser as mongoose.Model<IAdminUserDocument>) ||
  mongoose.model<IAdminUserDocument>('AdminUser', AdminUserSchema);

