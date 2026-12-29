import * as THREE from 'three';

export function clipChanges(clip: THREE.AnimationClip): boolean {
  return clip.tracks.some(track => {
    if (track.times.length < 2) return false;
    const factory = (track as THREE.KeyframeTrack & {
      createInterpolant?: { isInterpolantFactoryMethodGLTFCubicSpline?: boolean };
    }).createInterpolant;
    // Spline tangents can move a pose even when its sampled key values match.
    if (factory?.isInterpolantFactoryMethodGLTFCubicSpline) return true;
    const stride = track.getValueSize();
    if (!Number.isInteger(stride) || stride <= 0) return true;
    for (let i = stride; i < track.values.length; i++) {
      if (track.values[i] !== track.values[i % stride]) return true;
    }
    return false;
  });
}

export interface CharacterAnimation {
  mixer: THREE.AnimationMixer;
  animated: boolean;
  dispose(): void;
}

export function createCharacterAnimation(
  root: THREE.Object3D,
  clips: readonly THREE.AnimationClip[],
): CharacterAnimation | null {
  const idle = clips[0];
  const blink = clips.find(clip => clip.name === 'Sato_Blink');
  const selected = [...new Set([idle, blink].filter((clip): clip is THREE.AnimationClip => Boolean(clip)))];
  if (!selected.length) return null;
  const mixer = new THREE.AnimationMixer(root);
  for (const clip of selected) mixer.clipAction(clip).play();
  // Apply the authored pose once even for constant clips. Only changing clips need a ticking mixer.
  mixer.update(0);
  return {
    mixer,
    animated: selected.some(clipChanges),
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}
