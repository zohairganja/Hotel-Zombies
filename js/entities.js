import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const textureLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();

export function createFriendAsset(faceImagePath, shirtOption = 0xdc2626) {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.7 });

  let torsoMaterials;
    let sleeveMat;
  let frontChestPath = null;

  if (typeof shirtOption === 'string' || (typeof shirtOption === 'object' && shirtOption !== null)) {
    frontChestPath = typeof shirtOption === 'string' ? shirtOption : shirtOption.front;
    const baseHex = typeof shirtOption === 'object' && shirtOption.baseColor ? shirtOption.baseColor : 0x1e293b;
    sleeveMat = new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.8 });
  } else {
    sleeveMat = new THREE.MeshStandardMaterial({ color: shirtOption, roughness: 0.8 });
  }

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  // Torso (solid baseColor)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.28), sleeveMat);
  torso.position.y = 1.08;
  group.add(torso);

  // Front Chest Graphic Overlay
  if (frontChestPath) {
    const chestTex = textureLoader.load(frontChestPath);
    chestTex.colorSpace = THREE.SRGBColorSpace;
    const chestMat = new THREE.MeshStandardMaterial({
      map: chestTex,
      transparent: true,
      alphaTest: 0.05,
      roughness: 0.75
    });
    const chestDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.62), chestMat);
    chestDecal.position.set(0, 1.08, 0.145);
    group.add(chestDecal);
  }
  // Legs
  const legGeo = new THREE.BoxGeometry(0.2, 0.74, 0.22);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.14, 0.37, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.14, 0.37, 0);
  group.add(leftLeg, rightLeg);

  // Arms (clean solid sleeves matching baseColor)
  const armGeo = new THREE.BoxGeometry(0.16, 0.62, 0.18);
  const leftArm = new THREE.Mesh(armGeo, sleeveMat);
  leftArm.position.set(-0.36, 1.08, 0);
  const rightArm = new THREE.Mesh(armGeo, sleeveMat);
  rightArm.position.set(0.36, 1.08, 0);
  group.add(leftArm, rightArm);

  // Base Head Block
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.36), skinMat);
  head.position.y = 1.64;
  group.add(head);

  // Transparent Cutout Face Plate
  const faceTex = textureLoader.load(faceImagePath);
  faceTex.colorSpace = THREE.SRGBColorSpace;

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
    roughness: 0.6
  });

  const facePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.52), faceMat);
  facePlate.position.set(0, 1.66, 0.19);
  group.add(facePlate);

  group.userData = { leftLeg, rightLeg, leftArm, rightArm, head, facePlate };
  return group;
}
export function loadGoatAsset(path, targetLength = 1.05, onLoaded) {
  gltfLoader.load(
    path,
    (gltf) => {
      const raw = gltf.scene;
      const box = new THREE.Box3().setFromObject(raw);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      raw.scale.setScalar(targetLength / maxDim);

      raw.updateMatrixWorld(true);
      const sBox = new THREE.Box3().setFromObject(raw);
      const center = new THREE.Vector3();
      sBox.getCenter(center);

      // Center X/Z and snap hooves cleanly to Y = 0
      raw.position.set(-center.x, -sBox.min.y, -center.z);

      const pivot = new THREE.Group();
      pivot.add(raw);
      if (onLoaded) onLoaded(pivot);
    },
    undefined,
    (err) => console.error('Failed to load goat model:', err)
  );
}