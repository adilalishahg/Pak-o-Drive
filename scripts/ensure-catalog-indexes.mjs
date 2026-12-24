import mongoose from 'mongoose';

export async function ensureCatalogIndexes(collection) {
  for (const keys of [{createdAt:-1,_id:-1},{category:1,createdAt:-1,_id:-1}]) {
    await collection.createIndex(keys);
  }
}

if (process.argv[1]?.endsWith('ensure-catalog-indexes.mjs')) {
  try {
    if (!process.env.MONGODB_URI) throw Error();
    await mongoose.connect(process.env.MONGODB_URI,{autoIndex:false,serverSelectionTimeoutMS:10000});
    const products = mongoose.connection.db.collection('products');
    if (!(await products.findOne({}, {projection:{_id:1}}))) throw Error();
    await ensureCatalogIndexes(products);
    console.log('Catalog indexes verified');
  } catch (e) {
    console.error('Index check failed',e.code || e.name);
    process.exitCode=1;
  } finally { await mongoose.disconnect(); }
}
