import * as THREE from 'three';

export function discard(root: THREE.Object3D | null): void {
  if (!root) return;
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse(node => {
    const mesh = node as THREE.Mesh & { skeleton?: THREE.Skeleton };
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometry.add(mesh.geometry);
    if (mesh.skeleton) skeletons.add(mesh.skeleton);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if ((value as THREE.Texture | null)?.isTexture) textures.add(value as THREE.Texture);
      }
    }
  });
  // Imported meshes can share geometry, materials and textures; dispose each resource once.
  geometry.forEach(item => item.dispose());
  materials.forEach(item => item.dispose());
  textures.forEach(item => item.dispose());
  skeletons.forEach(item => item.dispose());
}
