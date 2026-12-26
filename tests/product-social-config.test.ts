import {test} from 'node:test';
import assert from 'node:assert/strict';
import {configured, platformEnabled} from '../src/lib/product-social/config.ts';

test('only Facebook and TikTok enabled by default; Instagram is explicit opt-in',()=>{
 const previous={...process.env};
 try{
  delete process.env.PRODUCT_SOCIAL_ENABLED_PLATFORMS;
  process.env.BUFFER_ACCESS_TOKEN='test-not-real';
  assert.equal(configured('facebook'),true);
  assert.equal(configured('tiktok'),true);
  assert.equal(configured('instagram'),false);
  process.env.PRODUCT_SOCIAL_ENABLED_PLATFORMS='facebook, tiktok, instagram';
  assert.equal(configured('instagram'),true);
  process.env.PRODUCT_SOCIAL_ENABLED_PLATFORMS='';
  for(const p of ['facebook','instagram','tiktok'] as const) assert.equal(platformEnabled(p),false);
 }finally{
  for(const k of Object.keys(process.env)) if(!(k in previous)) delete process.env[k];
  Object.assign(process.env,previous);
 }
});
