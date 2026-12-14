import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class Weapon {
  constructor(camera, scene) {
    this.camera = camera;
    this.scene = scene;
    this.slot = 'rifle';
    this.magSize = 30;
    this.ammo = 30;
    this.reserve = 180;
    this.maxReserve = 180;
    this.damageLevel = 0;
    this.reloadLevel = 0;
    this.magLevel = 0;
    this.damageMultiplier = 1;
    this.reloadDuration = 1.35;
    this.fireRate = 0.09;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.shoveCooldown = 0;
    this.shoveAnim = 0;
    this.slashAnim = 0;
    this.isAiming = false;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.isMouseDown = false;
    this.tracers = [];
    this.shells = [];

    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    this.sounds = {
      shoot: new Audio('assets/audio/shoot.mp3'),
      reload: new Audio('assets/audio/reload.mp3'),
      shove: new Audio('assets/audio/shove.mp3'),
      empty: new Audio('assets/audio/empty.mp3'),
      knife: new Audio('assets/audio/knife.mp3')
    };

    this.buildViewmodel();
    this.bindInputs();
  }

  bindInputs() {
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousedown', (e) => {
      if (e.button === 0) this.isMouseDown = true;
      if (e.button === 2) this.triggerShove();
      if (e.button === 1 && this.slot === 'rifle') this.isAiming = !this.isAiming;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isMouseDown = false;
    });
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyR' && this.slot === 'rifle') this.startReload();
      if (e.code === 'KeyV' && this.slot === 'rifle') this.isAiming = !this.isAiming;
      if (e.code === 'Digit1') this.switchWeapon('rifle');
      if (e.code === 'Digit2') this.switchWeapon('pistol');
      if (e.code === 'Digit3') this.switchWeapon('knife');
    });
  }

  switchWeapon(slot) {
    if (this.slot === slot) return;
    this.slot = slot;
    this.reloading = false;
    this.isAiming = false;
    this.cooldown = 0.15;
    this.gunGroup.visible = slot === 'rifle';
    this.pistolGroup.visible = slot === 'pistol';
    this.knifeGroup.visible = slot === 'knife';
    this.playSound('shove', slot === 'knife' ? 520 : 280);
  }

  buildViewmodel() {
    const viewLight = new THREE.PointLight(0xffffff, 1.8, 3);
    viewLight.position.set(-0.2, 0.4, 0.3);
    this.camera.add(viewLight);

    const loader = new GLTFLoader();
    this.hipPos = new THREE.Vector3(0.22, -0.22, -0.42);
    this.adsPos = new THREE.Vector3(0.0, -0.14, -0.32);

    // 1. RIFLE (KEY 1)
    this.gunGroup = new THREE.Group();
    this.flashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      new THREE.MeshBasicMaterial({ color: 0xffcc44, transparent: true, opacity: 0 })
    );
    this.flashMesh.position.set(0, 0.02, -0.65);
    this.flashLight = new THREE.PointLight(0xffaa33, 0, 8);
    this.flashLight.position.set(0, 0.02, -0.65);
    this.gunGroup.add(this.flashMesh, this.flashLight);

    loader.load('assets/models/akm2.glb', (gltf) => {
      const m = gltf.scene;
      window.akm = m;
      m.scale.setScalar(0.07);
      m.position.set(0.05, -0.16, -0.14);
      m.rotation.set(0.02, Math.PI / 2 + 0.08, 0);
      this.gunGroup.add(m);
    });
    this.gunGroup.position.copy(this.hipPos);
    this.camera.add(this.gunGroup);

    // 2. PISTOL (KEY 2)
    this.pistolGroup = new THREE.Group();
    this.pistolGroup.visible = false;
    loader.load('assets/models/pistol.glb', (gltf) => {
      const m = gltf.scene;
      window.pistol = m;
      m.scale.setScalar(0.07);
      m.position.set(0.05, -0.16, -0.14);
      m.rotation.set(0.02, Math.PI / 2 + 0.08, 0);
      this.pistolGroup.add(m);
    });
    this.pistolGroup.position.copy(this.hipPos);
    this.camera.add(this.pistolGroup);

    // 3. KNIFE + MATCHING HANDS (KEY 3)
    this.knifeGroup = new THREE.Group();
    this.knifeGroup.visible = false;
    loader.load('assets/models/hands.glb', (gltf) => {
      const h = gltf.scene;
      window.knifeHands = h;
      h.scale.setScalar(0.07);
      h.position.set(0.05, -0.16, -0.14);
      h.rotation.set(0.02, Math.PI / 2 + 0.08, 0);
      this.knifeGroup.add(h);
    });
    loader.load('assets/models/', (gltf) => {
      const k = gltf.scene;
      window.knife = k;
      k.scale.setScalar(0.18);
      k.position.set(0.22, -0.18, -0.42);
      k.rotation.set(-0.35, 0, 0);
      this.knifeGroup.add(k);
    });
    this.knifeBasePos = new THREE.Vector3(0, 0, 0);
    this.knifeGroup.position.copy(this.knifeBasePos);
    this.camera.add(this.knifeGroup);
  }

  playSound(name, freq = 150) {
    const a = this.sounds[name];
    if (a && a.readyState >= 2) {
      const c = a.cloneNode();
      c.volume = name === 'shoot' ? 0.20625 : 0.7;
      c.play().catch(() => {});
      return;
    }
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = name === 'shoot' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.09);
    gain.gain.setValueAtTime(name === 'shoot' ? 0.09375 : 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  triggerShove() {
    if (this.shoveCooldown > 0) return false;
    this.shoveCooldown = 0.65;
    this.shoveAnim = 1.0;
    this.isAiming = false;
    this.playSound('shove', 95);
    return true;
  }

  startReload() {
    if (this.reloading || this.ammo === this.magSize || this.reserve <= 0) return;
    this.reloading = true;
    this.isAiming = false;
    this.reloadTimer = this.reloadDuration;
    this.playSound('reload', 220);
  }

  buyUpgrade(type) {
    if (type === 'damage' && this.damageLevel < 5) {
      this.damageLevel++;
      this.damageMultiplier = [1, 1.25, 1.50, 1.80, 2.15, 2.50][this.damageLevel];
      return true;
    }
    if (type === 'reload' && this.reloadLevel < 5) {
      this.reloadLevel++;
      this.reloadDuration = [1.35, 1.20, 1.05, 0.88, 0.70, 0.55][this.reloadLevel];
      return true;
    }
    if (type === 'mag' && this.magLevel < 5) {
      this.magLevel++;
      const extraRounds = 3 + this.magLevel * 2;
      this.magSize += extraRounds;
      this.ammo += extraRounds;
      this.maxReserve += 30;
      this.reserve = Math.min(this.maxReserve, this.reserve + 30);
      return true;
    }
    return false;
  }

  giveMaxAmmo() {
    this.ammo = this.magSize;
    this.reserve = this.maxReserve;
    this.reloading = false;
    this.reloadTimer = 0;
  }

  update(dt, isPlaying, player, worldMeshes, zombieManager) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.shoveCooldown = Math.max(0, this.shoveCooldown - dt);
    this.shoveAnim = Math.max(0, this.shoveAnim - dt * 3.2);
    this.slashAnim = Math.max(0, this.slashAnim - dt * 4.2);
    this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 75);
    this.flashMesh.material.opacity = Math.max(0, this.flashMesh.material.opacity - dt * 18);

    const targetFov = this.slot === 'rifle' && this.isAiming && !this.reloading ? 58 : 78;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 14));
      this.camera.updateProjectionMatrix();
    }

    if (this.slot === 'rifle') {
      if (this.reloading) {
        this.reloadTimer -= dt;
        this.gunGroup.rotation.z = Math.sin((this.reloadDuration - this.reloadTimer) * 2.3) * 0.7;
        this.gunGroup.position.y = this.hipPos.y - 0.08;
        if (this.reloadTimer <= 0) {
          const load = Math.min(this.magSize - this.ammo, this.reserve);
          this.ammo += load;
          this.reserve -= load;
          this.reloading = false;
          this.gunGroup.rotation.set(0, 0, 0);
        }
      } else if (isPlaying && this.isMouseDown && this.cooldown <= 0) {
        if (this.ammo > 0) this.shoot(player, worldMeshes, zombieManager);
        else { this.cooldown = 0.25; this.playSound('empty', 400); this.startReload(); }
      }
    } else if (this.slot === 'pistol') {
      if (isPlaying && this.isMouseDown && this.cooldown <= 0) {
        this.isMouseDown = false;
        this.shoot(player, worldMeshes, zombieManager);
        this.cooldown = 0.16;
        this.ammo++;
      }
    } else if (isPlaying && this.isMouseDown && this.cooldown <= 0) {
      this.slashKnife(worldMeshes, zombieManager, player);
    }

    this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 18));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 15));

    const shovePush = Math.sin(this.shoveAnim * Math.PI);
    if (this.slot === 'rifle' && !this.reloading) {
      const tp = this.isAiming ? this.adsPos : this.hipPos;
      this.gunGroup.position.lerp(new THREE.Vector3(tp.x - shovePush * 0.06, tp.y + shovePush * 0.03, tp.z + this.recoilZ - shovePush * 0.14), Math.min(1, dt * 18));
      this.gunGroup.rotation.set(this.recoilPitch, shovePush * 0.45, 0);
    } else if (this.slot === 'pistol') {
      this.pistolGroup.position.lerp(new THREE.Vector3(this.hipPos.x - shovePush * 0.06, this.hipPos.y + shovePush * 0.03, this.hipPos.z + this.recoilZ * 1.3 - shovePush * 0.14), Math.min(1, dt * 18));
      this.pistolGroup.rotation.set(this.recoilPitch * 1.4, shovePush * 0.45, 0);
    } else if (this.slot === 'knife') {
      const slash = Math.sin(this.slashAnim * Math.PI);
      this.knifeGroup.position.set(-slash * 0.24 - shovePush * 0.06, -slash * 0.04, -slash * 0.16 - shovePush * 0.14);
      this.knifeGroup.rotation.set(-slash * 0.35, slash * 0.65 + shovePush * 0.45, slash * 0.45);
    }

    this.updateEffects(dt);

    document.getElementById('ammo-val').textContent =
      this.slot === 'knife' ? 'KNIFE' : (this.slot === 'pistol' ? 'PISTOL (∞)' : (this.reloading ? 'RELOADING...' : this.ammo + ' / ' + this.reserve));
  }

  slashKnife(worldMeshes, zombieManager, player) {
    this.cooldown = 0.38;
    this.slashAnim = 1.0;
    this.playSound('knife', 440);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    ray.far = 2.2;
    const hits = ray.intersectObjects(worldMeshes, false);
    if (hits.length > 0) {
      const hit = hits[0];
      if (zombieManager) zombieManager.handleBulletHit(hit.object, player, this);
      this.spawnBulletHole(hit.point, hit.face.normal, hit.object);
    }
  }

  shoot(player, worldMeshes, zombieManager) {
    this.ammo--;
    this.cooldown = this.fireRate;
    this.recoilZ = 0.075;
    this.recoilPitch = 0.095;
    this.flashLight.intensity = 6;
    this.flashMesh.material.opacity = 0.95;
    player.pitch = Math.min(1.45, player.pitch + (this.isAiming ? 0.008 : 0.014));
    this.playSound('shoot', 165);
    this.ejectShell();
    

    const ray = new THREE.Raycaster();
ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
const muzzle = new THREE.Vector3();
this.flashMesh.getWorldPosition(muzzle);
const hits = ray.intersectObjects(worldMeshes, false);
const end = hits.length > 0 ? hits[0].point : ray.ray.origin.clone().addScaledVector(ray.ray.direction, 40);
this.spawnTracer(muzzle, end);
if (hits.length > 0) {
      const hit = hits[0];
      if (zombieManager) zombieManager.handleBulletHit(hit.object, player, this);
      this.spawnBulletHole(hit.point, hit.face.normal, hit.object);
    }
if (this.ammo === 0 && this.slot === 'rifle') this.startReload();
}
spawnTracer(start, end) {
const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75 }));
this.scene.add(line);
this.tracers.push({ mesh: line, life: 0.05 });
}
ejectShell() {
const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.025, 6), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 }));
const pos = new THREE.Vector3(0.05, 0.02, -0.02);
this.gunGroup.localToWorld(pos);
shell.position.copy(pos);
const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
this.scene.add(shell);
this.shells.push({ mesh: shell, vel: right.multiplyScalar(2.1).add(new THREE.Vector3(0, 1.5, 0)), life: 1.2 });
}
spawnBulletHole(point, normal, parent = null) {
const hole = new THREE.Mesh(new THREE.CircleGeometry(0.032, 8), new THREE.MeshBasicMaterial({ color: 0x09090b, depthWrite: false }));
if (parent) {
  const localNormal = normal.clone().normalize();
  hole.position.copy(parent.worldToLocal(point.clone())).addScaledVector(localNormal, 0.005);
  hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal);
  parent.add(hole);
} else {
  const worldNormal = normal.clone().normalize();
  hole.position.copy(point).addScaledVector(worldNormal, 0.005);
  hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldNormal);
  this.scene.add(hole);
}
setTimeout(() => hole.parent?.remove(hole), 15000);
}
updateEffects(dt) {
for (let i = this.tracers.length - 1; i >= 0; i--) {
const t = this.tracers[i];
t.life -= dt;
t.mesh.material.opacity = Math.max(0, t.life * 15);
if (t.life <= 0) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); this.tracers.splice(i, 1); }
}
for (let i = this.shells.length - 1; i >= 0; i--) {
const s = this.shells[i];
s.life -= dt;
s.vel.y -= 9.8 * dt;
s.mesh.position.addScaledVector(s.vel, dt);
s.mesh.rotation.x += 18 * dt;
if (s.mesh.position.y < 0.02) { s.mesh.position.y = 0.02; s.vel.y *= -0.4; }
if (s.life <= 0) { this.scene.remove(s.mesh); this.shells.splice(i, 1); }
}
}
}
