import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  _id: {type:String, required:true},
  productId: {type:String, required:true,index:true},
  platform: {type:String, required:true,enum:['facebook','instagram','tiktok']},
  status: {type:String, required:true, default:'pending', enum:['pending','processing','submitted','published','failed','needs_review','skipped']},
  kind: {type:String, enum:['launch','rotation'], default:'launch'},
  rotationSlot: {type:String,index:true},
  rotationExpiresAt: Date,
  attempts: {type:Number,default:0},
  error: {type:String, default:''},
  externalId: {type:String,default:''},
  postUrl: {type:String,default:''},
  provider: {type:String,default:''},
  providerState: {type:String,default:''},
  lockedAt: Date,
}, {timestamps:true});
schema.index({status:1,createdAt:1});
schema.index({status:1,platform:1,createdAt:1});
export default mongoose.models.ProductSocialJob || mongoose.model('ProductSocialJob', schema);
