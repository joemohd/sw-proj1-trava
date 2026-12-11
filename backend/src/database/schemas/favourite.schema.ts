import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { User } from './user.schema.js';

export enum FavouriteType {
  HOTEL = 'hotel',
  ITINERARY = 'itinerary',
}

@Schema({
  collection: 'favourites',
  timestamps: true,
  strict: 'throw',
  minimize: false,
})
export class Favourite {
  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(FavouriteType),
    required: true,
    index: true,
  })
  itemType: FavouriteType;

  @Prop({
    type: Types.ObjectId,
    required: true,
  })
  itemId: Types.ObjectId;
}

type FavouriteDocument = HydratedDocument<Favourite>;
export const FavouriteSchema = SchemaFactory.createForClass(Favourite);

FavouriteSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });
FavouriteSchema.index({ userId: 1, createdAt: -1, _id: -1 });
