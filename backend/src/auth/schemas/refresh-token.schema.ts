import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { User } from '../../database/schemas/user.schema.js';

@Schema({
  collection: 'refresh_tokens',
  timestamps: true,
  strict: 'throw',
  minimize: true,
})
export class RefreshToken {
  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    unique: true,
    minlength: 64,
    maxlength: 64,
    match: /^[a-f0-9]{64}$/,
  })
  tokenHash: string;

  @Prop({
    type: Date,
    required: true,
  })
  expiresAt: Date;
}

type RefreshTokenDocument = HydratedDocument<RefreshToken>;
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
