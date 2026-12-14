import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function createCarpetTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#4a151b';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 28000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,220,180,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 472, 472);

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 428, 428);

  ctx.beginPath();
  ctx.moveTo(256, 64);
  ctx.lineTo(448, 256);
  ctx.lineTo(256, 448);
  ctx.lineTo(64, 256);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 65, 0, Math.PI * 2);
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 22);
  map.anisotropy = 8;

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d');
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const v = Math.floor(Math.random() * 255);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(40, 80);

  return { map, bumpMap };
}

function createPlaqueTexture(label, wide = false) {
  const c = document.createElement('canvas');
  c.width = wide ? 256 : 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, c.width, 64);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, c.width - 8, 56);
  ctx.fillStyle = '#fbbf24';
  ctx.font = wide ? 'bold 28px Georgia, serif' : 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label), c.width / 2, 34);
  return new THREE.CanvasTexture(c);
}

export function buildHotel(scene, colliders, worldMeshes, roomTriggers) {
  const { map: carpetTex, bumpMap: carpetBump } = createCarpetTextures();

  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    bumpMap: carpetBump,
    bumpScale: 0.03,
    roughness: 0.92,
    metalness: 0.03
  });
  const woodFloorMat = new THREE.MeshStandardMaterial({ color: 0x2e1d14, roughness: 0.65 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2d8c8, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.45 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x29211c, roughness: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.7 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.85,
    roughness: 0.4
  });

  const doors = new Array();
  const tvVideos = new Array();

  function createVideoScreen(src) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 288;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 288);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let y = 0; y < 288; y += 4) ctx.fillRect(0, y, 512, 2);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 480, 256);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOTEL CHANNEL 01', 256, 128);
    ctx.font = '16px monospace';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('READY FOR VIDEO FEED', 256, 168);

    const fallbackTex = new THREE.CanvasTexture(c);
    fallbackTex.colorSpace = THREE.SRGBColorSpace;

    const screenMat = new THREE.MeshBasicMaterial({
      map: fallbackTex,
      toneMapped: false
    });

    const vid = document.createElement('video');
    vid.src = src;
    vid.loop = true;
    vid.muted = true;
    vid.autoplay = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.crossOrigin = 'anonymous';

    vid.addEventListener('playing', () => {
      const videoTex = new THREE.VideoTexture(vid);
      videoTex.colorSpace = THREE.SRGBColorSpace;
      videoTex.minFilter = THREE.LinearFilter;
      videoTex.magFilter = THREE.LinearFilter;
      screenMat.map = videoTex;
      screenMat.needsUpdate = true;
    });

    window.addEventListener('click', () => {
      if (vid.paused) vid.play().catch(() => {});
    });

    tvVideos.push(vid);
    return { video: vid, mat: screenMat };
  }

  const defaultTV = createVideoScreen('./assets/video/tv.mp4');

  function addMesh(geo, x, y, z, mat, solid = true) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    worldMeshes.push(mesh);
    if (solid) {
      mesh.updateMatrixWorld();
      colliders.push(new THREE.Box3().setFromObject(mesh));
    }
    return mesh;
  }

  function addBox(w, h, d, x, y, z, mat, solid = true) {
    return addMesh(new THREE.BoxGeometry(w, h, d), x, y, z, mat, solid);
  }

  function createDoor(w, h, hingeX, hingeZ, swingDir) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, hingeZ);

        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, w), darkWoodMat);
    leaf.position.set(0, h / 2, swingDir * (w / 2));
    pivot.add(leaf);

    const knobY = Math.min(1.0, h * 0.55);
    const knobZ = swingDir * (w - 0.22);
    new Array(-0.06, 0.06).forEach((kx) => {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), brassMat);
      knob.position.set(kx, knobY, knobZ);
      pivot.add(knob);
    });

    scene.add(pivot);
    worldMeshes.push(leaf);

    pivot.updateMatrixWorld(true);
    const closedBox = new THREE.Box3().setFromObject(leaf);
    const activeBox = closedBox.clone();
    colliders.push(activeBox);

    const doorObj = {
      pivot,
      leaf,
      width: w,
      height: h,
      swingDir,
      requiresCrouch: h < 1.5,
      closedBox,
      activeBox,
      isOpen: false,
      currentAngle: 0,
      targetAngle: 0
    };
    doors.push(doorObj);
    return doorObj;
  }

  function addTableLamp(x, y, z) {
    addMesh(new THREE.CylinderGeometry(0.1, 0.13, 0.04, 20), x, y + 0.02, z, brassMat, false);
    addMesh(new THREE.CylinderGeometry(0.03, 0.05, 0.22, 16), x, y + 0.15, z, brassMat, false);
    addMesh(new THREE.CylinderGeometry(0.12, 0.2, 0.24, 24, 1, true), x, y + 0.34, z, lampGlowMat, false);
  }

  function addPottedPlant(x, z) {
    addMesh(new THREE.CylinderGeometry(0.26, 0.2, 0.48, 20), x, 0.24, z, brassMat, true);
    addMesh(new THREE.SphereGeometry(0.34, 16, 12), x, 0.64, z, plantMat, false);
    addMesh(new THREE.SphereGeometry(0.28, 16, 12), x + 0.14, 0.82, z - 0.08, plantMat, false);
  }

  // ==========================================
  // 1. MAIN HALLWAY CORRIDOR (z = 4 to z = -52)
  // ==========================================
  const zStart = 4;
  const zEnd = -52;
  const totalLen = zStart - zEnd;
  const zMid = (zStart + zEnd) / 2;

  addBox(24, 0.2, totalLen + 2, 0, -0.1, zMid, carpetMat, false);
  addBox(24, 0.2, totalLen + 2, 0, 3.6, zMid, ceilingMat, false);
  addBox(6, 3.6, 0.5, 0, 1.8, zStart, wallMat);
  addBox(6, 3.6, 0.5, 0, 1.8, zEnd, wallMat);

  addBox(5.2, 0.95, 0.54, 0, 0.475, zStart, darkWoodMat, false);
  addBox(5.2, 0.95, 0.54, 0, 0.475, zEnd, darkWoodMat, false);

  addBox(1.8, 0.75, 0.55, 0, 0.375, zEnd + 0.6, darkWoodMat);
  addTableLamp(0, 0.75, zEnd + 0.6);
  addPottedPlant(-1.8, zEnd + 0.8);
  addPottedPlant(1.8, zEnd + 0.8);

  const roomCentersZ = new Array(-8, -24, -40);
  const doorWidth = 2.4;
  let currentZ = zStart;

  for (const rz of roomCentersZ) {
    const doorNorth = rz + doorWidth / 2;
    const doorSouth = rz - doorWidth / 2;
    const segLen = currentZ - doorNorth;
    const segCenterZ = (currentZ + doorNorth) / 2;

    new Array(-2.5, 2.5).forEach((wx) => {
      const inward = wx < 0 ? 0.21 : -0.21;
      addBox(0.4, 3.6, segLen, wx, 1.8, segCenterZ, wallMat);
      addBox(0.04, 0.95, segLen, wx + inward, 0.475, segCenterZ, darkWoodMat, false);
      addBox(0.08, 0.08, segLen, wx + inward, 0.96, segCenterZ, darkWoodMat, false);

      if (segLen > 3) {
        addBox(0.05, 0.85, 1.2, wx + inward, 1.85, segCenterZ, darkWoodMat, false);
        const artMat = new THREE.MeshStandardMaterial({ color: wx < 0 ? 0x7c2d12 : 0x1e3a8a, roughness: 0.6 });
        addBox(0.06, 0.68, 1.02, wx + inward, 1.85, segCenterZ, artMat, false);
      }

      const isZaidDoor = rz === -8 && wx < 0;

      if (isZaidDoor) {
        const zaidDoorH = 1.2;
        const zaidDoorW = 1.3;
        const sideFillW = (doorWidth - zaidDoorW) / 2;

        const topWallY = zaidDoorH + 0.14;
        addBox(0.4, 3.6 - topWallY, doorWidth, wx, topWallY + (3.6 - topWallY) / 2, rz, wallMat, true);
        addBox(0.4, zaidDoorH, sideFillW - 0.02, wx, zaidDoorH / 2, doorNorth - (sideFillW - 0.02) / 2, wallMat, true);
        addBox(0.4, zaidDoorH, sideFillW - 0.02, wx, zaidDoorH / 2, doorSouth + (sideFillW - 0.02) / 2, wallMat, true);

        addBox(0.48, 0.14, zaidDoorW + 0.28, wx, zaidDoorH + 0.07, rz, darkWoodMat, false);
        addBox(0.48, zaidDoorH, 0.14, wx, zaidDoorH / 2, rz + zaidDoorW / 2 + 0.07, darkWoodMat, false);
        addBox(0.48, zaidDoorH, 0.14, wx, zaidDoorH / 2, rz - zaidDoorW / 2 - 0.07, darkWoodMat, false);

        createDoor(zaidDoorW, zaidDoorH, wx, rz - zaidDoorW / 2, 1);

        const zaidPlaqueMat = new THREE.MeshBasicMaterial({ map: createPlaqueTexture('ZAID ROOM', true) });
        addBox(0.05, 0.26, 0.95, wx + inward, zaidDoorH + 0.34, rz, zaidPlaqueMat, false);
      } else {
        addBox(0.4, 3.6 - 2.54, doorWidth, wx, 2.54 + (3.6 - 2.54) / 2, rz, wallMat, true);

        const stdDoorW = doorWidth - 0.28;
        addBox(0.48, 0.14, doorWidth, wx, 2.47, rz, darkWoodMat, false);
        addBox(0.48, 2.4, 0.14, wx, 1.2, doorNorth - 0.07, darkWoodMat, true);
        addBox(0.48, 2.4, 0.14, wx, 1.2, doorSouth + 0.07, darkWoodMat, true);

        createDoor(stdDoorW, 2.4, wx, doorSouth + 0.14, 1);
      }
    });

    addMesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 24), 0, 3.48, rz, brassMat, false);
    addMesh(
      new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      0, 3.47, rz, lampGlowMat, false
    );
    const hallLight = new THREE.PointLight(0xffedd5, 14, 18);
    hallLight.position.set(0, 3.2, rz);
    scene.add(hallLight);

    currentZ = doorSouth;
  }

  const finalLen = currentZ - zEnd;
  const finalCenterZ = (currentZ + zEnd) / 2;
  new Array(-2.5, 2.5).forEach((wx) => {
    const inward = wx < 0 ? 0.21 : -0.21;
    addBox(0.4, 3.6, finalLen, wx, 1.8, finalCenterZ, wallMat);
    addBox(0.04, 0.95, finalLen, wx + inward, 0.475, finalCenterZ, darkWoodMat, false);
    addBox(0.08, 0.08, finalLen, wx + inward, 0.96, finalCenterZ, darkWoodMat, false);
  });

  // ==========================================
  // 2. HOTEL ROOMS (101 - 106) + .GLB FURNITURE
  // ==========================================
  const roomPlacements = new Array();

  roomCentersZ.forEach((rz, i) => {
    new Array(-1, 1).forEach((side, idx) => {
      const roomNum = 101 + i * 2 + idx;
      const isZaidRoom = rz === -8 && side < 0;
      const roomWidth = 7.0;
      const roomDepth = 10.0;
      const innerWallX = side * 2.7;
      const outerWallX = side * (2.7 + roomWidth);
      const roomCenterX = (innerWallX + outerWallX) / 2;

      if (Array.isArray(roomTriggers)) {
        roomTriggers.push({
          room: isZaidRoom ? 'ZAID ROOM' : roomNum,
          triggered: false,
          bounds: new THREE.Box3(
            new THREE.Vector3(Math.min(innerWallX, outerWallX), 0, rz - roomDepth / 2),
            new THREE.Vector3(Math.max(innerWallX, outerWallX), 3.6, rz + roomDepth / 2)
          )
        });
      }

      if (!isZaidRoom) {
        const plaqueMat = new THREE.MeshBasicMaterial({ map: createPlaqueTexture(roomNum) });
        addBox(0.04, 0.22, 0.42, side * 2.28, 1.75, rz + 1.55, plaqueMat, false);
      }

      addBox(roomWidth, 0.02, roomDepth, roomCenterX, 0.01, rz, woodFloorMat, false);
      addBox(3.6, 0.03, 4.4, roomCenterX - side * 0.4, 0.018, rz - 1.5, carpetMat, false);

      addBox(0.4, 3.6, roomDepth + 0.4, outerWallX, 1.8, rz, wallMat);
      addBox(roomWidth + 0.4, 3.6, 0.4, roomCenterX, 1.8, rz + roomDepth / 2, wallMat);
      addBox(roomWidth + 0.4, 3.6, 0.4, roomCenterX, 1.8, rz - roomDepth / 2, wallMat);

      addMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 20), roomCenterX, 3.47, rz, brassMat, false);
      addMesh(
        new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        roomCenterX, 3.46, rz, lampGlowMat, false
      );
      const bedZ = rz - 2.0;
      const dresserX = side * 4.2;

      addBox(0.08, 0.74, 1.34, dresserX, 1.22, bedZ, ceilingMat, false);
      const bedSideX = dresserX + side * 0.045;
      const screen = addBox(0.01, 0.66, 1.24, bedSideX, 1.22, bedZ, defaultTV.mat, false);
      screen.userData.tvVideo = defaultTV.video;

      roomPlacements.push({ rz, side, bedZ, dresserX });
    });
  });

  const loader = new GLTFLoader();
  function loadFurnitureProp(path, targetMaxSize, onReady) {
    loader.load(
      path,
      (gltf) => {
        const raw = gltf.scene;
        const box = new THREE.Box3().setFromObject(raw);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = targetMaxSize / maxDim;
        raw.scale.setScalar(scale);

        raw.updateMatrixWorld(true);
        const sBox = new THREE.Box3().setFromObject(raw);
        const center = new THREE.Vector3();
        sBox.getCenter(center);
        raw.position.set(-center.x, -sBox.min.y + 0.02, -center.z);

        const pivot = new THREE.Group();
        pivot.add(raw);
        onReady(pivot);
      },
      undefined,
      (err) => console.error('Failed to load ' + path, err)
    );
  }

  function placeProp(template, x, z, rotY) {
    const clone = template.clone();
    clone.position.set(x, 0, z);
    clone.rotation.y = rotY;
    scene.add(clone);
    clone.updateMatrixWorld(true);
    clone.traverse((c) => {
      if (c.isMesh) worldMeshes.push(c);
    });
    colliders.push(new THREE.Box3().setFromObject(clone));
  }

  loadFurnitureProp('./assets/models/bedsingle.glb', 2.35, (bedTemplate) => {
    roomPlacements.forEach(({ side, bedZ }) => {
      placeProp(bedTemplate, side * 8.1, bedZ, side > 0 ? -Math.PI / 2 : Math.PI / 2);
    });
  });

  loadFurnitureProp('./assets/models/desk.glb', 1.75, (deskTemplate) => {
    roomPlacements.forEach(({ side, bedZ, dresserX }) => {
      placeProp(deskTemplate, dresserX, bedZ, side > 0 ? Math.PI / 2 : -Math.PI / 2);
    });
  });

  loadFurnitureProp('./assets/models/chaircushion.glb', 1.05, (chairTemplate) => {
    roomPlacements.forEach(({ rz, side }) => {
      placeProp(chairTemplate, side * 8.2, rz + 3.1, side > 0 ? -2.35 : 2.35);
    });
  });

  const doorRaycaster = new THREE.Raycaster();

  function doorTouchesPlayer(d, angle, player) {
    if (!player) return false;
    const feetY = player.pos.y - player.height + 0.15;
    if (feetY >= d.height) return false;

    const hx = d.pivot.position.x;
    const hz = d.pivot.position.z;
    const len = d.width * d.swingDir;
    const tx = hx + Math.sin(angle) * len;
    const tz = hz + Math.cos(angle) * len;

    const dx = tx - hx;
    const dz = tz - hz;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((player.pos.x - hx) * dx + (player.pos.z - hz) * dz) / lenSq));
    const cx = hx + t * dx;
    const cz = hz + t * dz;

    const dist = Math.hypot(player.pos.x - cx, player.pos.z - cz);
    return dist < player.radius + 0.06;
  }

  function findTargetDoor(playerPos, camera) {
    let targetDoor = null;

    if (camera) {
      doorRaycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      doorRaycaster.far = 2.6;
      const doorMeshes = doors.map((d) => d.leaf);
      const hits = doorRaycaster.intersectObjects(doorMeshes, false);
      if (hits.length > 0) {
        targetDoor = doors.find((d) => d.leaf === hits.object) || null;
      }
    }

    if (!targetDoor) {
      let bestDist = 2.0;
      const doorCenter = new THREE.Vector3();
      for (const d of doors) {
        d.closedBox.getCenter(doorCenter);
        const dist = Math.hypot(doorCenter.x - playerPos.x, doorCenter.z - playerPos.z);
        if (dist < bestDist) {
          bestDist = dist;
          targetDoor = d;
        }
      }
    }

    return targetDoor;
  }

  return {
    startTVs() {
      for (const vid of tvVideos) {
        vid.play().catch(() => {});
      }
    },
    getTargetedDoor(playerPos, camera) {
      return findTargetDoor(playerPos, camera);
    },
    getNearestDoorZ(side, z) {
      let nearestZ = z;
      let nearestDistance = Infinity;
      for (const d of doors) {
        if (Math.sign(d.pivot.position.x) !== Math.sign(side)) continue;
        const center = d.closedBox.getCenter(new THREE.Vector3());
        const distance = Math.abs(z - center.z);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestZ = center.z;
        }
      }
      return nearestZ;
    },
    openDoorForZombie(position) {
      let crouchForDoor = false;
      const center = new THREE.Vector3();
      for (const d of doors) {
        d.closedBox.getCenter(center);
        const dist = Math.hypot(position.x - center.x, position.z - center.z);
        if (dist > d.width * 0.5 + 0.65) continue;

        if (!d.isOpen || Math.abs(d.targetAngle) < 0.1) {
          d.isOpen = true;
          const roomSide = d.pivot.position.x < 0 ? -1 : 1;
          d.targetAngle = roomSide * (Math.PI / 2);
        }
        if (d.requiresCrouch) crouchForDoor = true;
      }
      return crouchForDoor;
    },
    toggleNearestDoor(playerPos, camera) {
      const targetDoor = findTargetDoor(playerPos, camera);
      if (targetDoor) {
        targetDoor.isOpen = !targetDoor.isOpen;
        const roomSide = targetDoor.pivot.position.x < 0 ? -1 : 1;
        targetDoor.targetAngle = targetDoor.isOpen ? roomSide * (Math.PI / 2) : 0;
      }
    },
    updateDoors(dt, player) {
      for (const vid of tvVideos) {
        vid.muted = true;
        vid.volume = 0;
      }

      for (const d of doors) {
        if (Math.abs(d.currentAngle - d.targetAngle) > 0.005) {
          const nextAngle = THREE.MathUtils.lerp(d.currentAngle, d.targetAngle, Math.min(1, dt * 10));

          if (doorTouchesPlayer(d, nextAngle, player)) {
            continue;
          }d.currentAngle = nextAngle;
d.pivot.rotation.y = d.currentAngle;
d.pivot.updateMatrixWorld(true);
}
if (Math.abs(d.currentAngle) < 0.08) {
  d.activeBox.copy(d.closedBox);
} else if (Math.abs(d.currentAngle) < 1.2) {
  d.activeBox.setFromObject(d.leaf);
} else {
  d.activeBox.makeEmpty();
}
}
}
};
}
