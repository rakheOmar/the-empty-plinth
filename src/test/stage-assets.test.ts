import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { clipChanges, createCharacterAnimation } from '@/lib/stage-animations';
import { ANCHOR_NAMES, assetURL, parseAnchorName } from '@/lib/stage-assets';
import { discard } from '@/lib/stage-resources';

interface GLB {
  accessors: {bufferView:number; byteOffset?:number; count:number; type:string; componentType:number}[];
  bufferViews: {byteOffset?:number; byteStride?:number}[];
  animations?: {name:string; channels:{sampler:number}[]; samplers:{input:number;output:number;interpolation?:string}[]}[];
  nodes?: {name?:string;camera?:number}[];
}
function readGlb(path: string) {
  const bytes=readFileSync(resolve('public',path));
  const jsonLength=bytes.readUInt32LE(12);
  const json:GLB=JSON.parse(bytes.toString('utf8',20,20+jsonLength));
  const binary=bytes.subarray(20+jsonLength+8);
  const components:Record<string,number>={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
  const values=(id:number)=>{
    const a=json.accessors[id],v=json.bufferViews[a.bufferView];
    expect(a.componentType).toBe(5126);
    const n=components[a.type],stride=v.byteStride??n*4,offset=(v.byteOffset??0)+(a.byteOffset??0);
    return Float32Array.from(Array.from({length:a.count*n},(_,i)=>binary.readFloatLE(offset+Math.floor(i/n)*stride+(i%n)*4)));
  };
  return {bytes,json,values};
}

describe('stage asset contract',()=>{
  it('matches every authored GLB to its manifest hash and classifies the actual primary animation keys',()=>{
    const manifest=JSON.parse(readFileSync(resolve('public/cast/manifest.json'),'utf8')) as {
      characterAssets:{character:string;tier:string;path:string;sha256:string;bytes:number}[];
      separateProp:{path:string;sha256:string;bytes:number};
    };
    const staticCast=new Set(['clerk','daria','edna','mara','reporter','runner','tom']);
    const witnesses=new Set(['arthur','june','sato']);
    expect(manifest.characterAssets).toHaveLength(13);
    expect(new Set(manifest.characterAssets.map(x=>x.character)).size).toBe(10);
    for(const asset of manifest.characterAssets){
      const {bytes,json,values}=readGlb(assetURL(asset.path).slice(1));
      expect(bytes.length).toBe(asset.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
      const first=json.animations?.[0];
      expect(first).toBeDefined();
      if(!first)throw new Error('Missing runtime idle clip');
      const tracks=first.channels.map((channel,i)=>{
        const sample=first.samplers[channel.sampler];
        const track=new THREE.KeyframeTrack(String(i),values(sample.input),values(sample.output));
        if(sample.interpolation==='CUBICSPLINE') {
          const factory=(track as THREE.KeyframeTrack & {createInterpolant:object}).createInterpolant;
          Object.assign(factory,{isInterpolantFactoryMethodGLTFCubicSpline:true});
        }
        return track;
      });
      expect(clipChanges(new THREE.AnimationClip(first.name,-1,tracks))).toBe(witnesses.has(asset.character));
      if(staticCast.has(asset.character))expect(tracks).toHaveLength(156);
      if(asset.tier==='mobile')expect(witnesses.has(asset.character)).toBe(true);
    }
    const mug=readGlb(assetURL(manifest.separateProp.path).slice(1)).bytes;
    expect(mug.length).toBe(manifest.separateProp.bytes);
    expect(createHash('sha256').update(mug).digest('hex')).toBe(manifest.separateProp.sha256);
  });

  it('both room tiers contain every camera, seat and board token template and cover every authored fallback anchor',()=>{
    const anchors=JSON.parse(readFileSync(resolve('public/assets/anchors.json'),'utf8'));
    const expected=[...ANCHOR_NAMES].sort();
    expect(Object.keys(anchors).sort()).toEqual(expected);
    for(const tier of ['mobile','desktop']){
      const {json}=readGlb(`assets/desk-${tier}.glb`);
      const cameras=(json.nodes??[]).filter(n=>n.camera!==undefined).map(n=>n.name?.replace(/^Camera_/,'')).sort();
      expect(cameras).toEqual(expected);
      const names=new Set(json.nodes?.map(n=>n.name));
      for(const name of ['witness_seat_anchor','Token_Arthur','Token_Carton','Token_Operator','anchor_board'])expect(names.has(name)).toBe(true);
    }
    for(const id of ANCHOR_NAMES)expect(readFileSync(resolve('public/fallback',`${id}.webp`)).length).toBeGreaterThan(0);
    expect(parseAnchorName('anchor_plunger')).toBe('timeline');
    expect(parseAnchorName('anchor_witness_chair')).toBe('witness');
    expect(parseAnchorName('original_anchor_evidence')).toBeNull();
  });
});

describe('scene animation resources',()=>{
  it('applies the static authored pose once and keeps genuinely changing tracks eligible to animate',()=>{
    const root=new THREE.Object3D();
    const still=new THREE.AnimationClip('Still',2,[new THREE.NumberKeyframeTrack('.position[x]',[0,1,2],[3,3,3])]);
    const animated=new THREE.AnimationClip('Moving',2,[new THREE.NumberKeyframeTrack('.position[x]',[0,1,2],[3,3.1,3])]);
    const staticAnimation=createCharacterAnimation(root,[still]);
    expect(staticAnimation?.animated).toBe(false);
    expect(root.position.x).toBe(3);
    staticAnimation?.dispose();
    const moving=createCharacterAnimation(root,[animated]);
    expect(moving?.animated).toBe(true);
    moving?.mixer.update(1);
    expect(root.position.x).toBeCloseTo(3.1);
    moving?.dispose();
  });

  it('disposes shared geometry, material, texture once per owning tree',()=>{
    const box=new THREE.BoxGeometry(),texture=new THREE.Texture();
    const meshMaterial=new THREE.MeshBasicMaterial({map:texture});
    const group=new THREE.Group();
    group.add(new THREE.Mesh(box,meshMaterial),new THREE.Mesh(box,meshMaterial));
    const spies=[vi.spyOn(box,'dispose'),vi.spyOn(texture,'dispose'),vi.spyOn(meshMaterial,'dispose')];
    discard(group);
    for(const spy of spies)expect(spy).toHaveBeenCalledTimes(1);
  });
});
