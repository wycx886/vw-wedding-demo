// Inside the wedding workspace the venue team owns the canonical v29 sources.
// A standalone checkout builds with the same published snapshot.
import { access, copyFile, mkdir, readFile } from 'node:fs/promises';
const project = new URL('../', import.meta.url);
const venue = new URL('../../场地/', project);
try {
  await access(new URL('web/foundation/venue.js', venue));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  process.exit(0);
}
await mkdir(new URL('foundation/', project), {recursive: true});
const files = [
  ...['venue.js','grass.js','environment.js'].map(file => ['web/foundation/'+file,'foundation/'+file]),
  ['web/sky-wifi-v29.glb','venue.glb'],
  ['WiFi草坪/素材/kloppenheim_03_puresky_2k.hdr','foundation/kloppenheim.hdr'],
  ['WiFi草坪/素材/材质-v24-polyhaven/belfast_sunset_puresky_2k.hdr','sky.hdr'],
  ['WiFi草坪/素材/材质-v23/bali_ocean_norm.png','materials/ocean-normal.png']
];
for (const [source, destination] of files) {
  const from = new URL(source, venue), to = new URL(destination, project);
  const original = await readFile(from);
  let existing;
  try { existing = await readFile(to); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!existing || !original.equals(existing)) await copyFile(from, to);
}
