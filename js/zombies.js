import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFriendAsset } from './entities.js';

export class ZombieManager {
  constructor(scene, colliders, worldMeshes, options = {}) {
    this.scene = scene;
    this.colliders = colliders;
    this.worldMeshes = worldMeshes;
    this.hotel = options.hotel || null;
    this.friends = options.friends || [
      { face: './assets/faces/zaid.png', shirt: 0xdc2626 }
    ];
    this.zombies = new Array();
    this.pendingSpawnPositions = [];
    this.wave = 0;
    this.playerHealth = 100;
    this.score = 0;
    this.kills = 0;
    this.spawnTimer = 2.0;
    this.inIntermission = true;
    this.waveActive = false;
    this.shopOpen = false;
    this.ammoDrops = [];
    this.healthDrops = [];
    this.pickupModels = {};
    this.loadPickupModel('ammo', './assets/models/ammo.glb', 0.58);
    this.loadPickupModel('health', './assets/models/heart.glb', 0.55);
    this.upgradeCosts = {
      damage: [125, 250, 450, 750, 1200],
      reload: [100, 200, 375, 600, 950],
      mag: [75, 150, 275, 450, 700]
    };
    this._lastStateSecond = -1;
    this.playerDamageCooldown = 0;

    this.spawnPoints = new Array(
      new THREE.Vector3(-6.2, 0, -40),
      new THREE.Vector3(6.2, 0, -40)
    );

    this.damageFlash = document.createElement('div');
    Object.assign(this.damageFlash.style, {
      position: 'fixed',
      inset: '0',
      background: 'radial-gradient(circle, transparent 40%, rgba(220, 38, 38, 0.55) 100%)',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 0.15s ease',
      zIndex: '20'
    });
    document.body.appendChild(this.damageFlash);
    this.updateArcadeHUD();
  }

  spawnZombie(spawnPos) {
            if (!this._friendBag || this._friendBag.length === 0) {
      this._friendBag = [...this.friends].sort(() => Math.random() - 0.5);
    }
    const chosen = this._friendBag.pop();

    const mesh = createFriendAsset(chosen.face, chosen.shirt);
    mesh.position.copy(spawnPos);
    mesh.position.x += (Math.random() - 0.5) * 1.0;
    // Spawn close to the doorway line so zombies don't start behind a doorframe.
    mesh.position.z += (Math.random() - 0.5) * 0.4;

    const { leftArm, rightArm, head, facePlate } = mesh.userData;
    if (leftArm) leftArm.rotation.x = -Math.PI / 2.2;
    if (rightArm) rightArm.rotation.x = -Math.PI / 2.2;

            const zombie = {
  mesh,
  hp: Math.round(100 * 1.1 ** Math.min(7, Math.max(0, this.wave - 8))),
  alive: true,
  spawnFallVelocity: 0,
  speed: Math.min(5.8, 2.8 + Math.max(0, this.wave - 1) * 0.12) + Math.random() * 0.8,
  attackCooldown: 0,
  walkTimer: Math.random() * 10,
  fallAngle: 0,
  groanTimer: 1.0 + Math.random() * 3.0,
  soundPath: chosen.sound || null,
  deathSoundPath: chosen.deathSound || null
};
    zombie.crouchScale = 1;

    // Choose clear floor near the spawn point, then drop in above furniture.
    const baseX = mesh.position.x;
    const baseZ = mesh.position.z;
    mesh.position.y = 0;
    zombie.nearbyColliders = this.colliders;
    let foundClearSpawn = false;
    for (let ring = 0; ring <= 6 && !foundClearSpawn; ring++) {
      const radius = ring * 0.45;
      const attempts = ring === 0 ? 1 : 12;
      for (let i = 0; i < attempts; i++) {
        const angle = (i / attempts) * Math.PI * 2;
        const x = baseX + Math.cos(angle) * radius;
        const z = baseZ + Math.sin(angle) * radius;
        if (!this.canZombieOccupy(zombie, x, z)) continue;
        mesh.position.x = x;
        mesh.position.z = z;
        foundClearSpawn = true;
        break;
      }
    }
    // Starting above the floor gives the spawn a short fall, without embedding in beds.
    mesh.position.y = 1.15;




    mesh.traverse((child) => {
      if (!child.isMesh) return;
      const isHead = child === head || child === facePlate;
      child.userData.zombie = zombie;
      child.userData.isHead = isHead;
      this.worldMeshes.push(child);
    });

    this.scene.add(mesh);
    this.zombies.push(zombie);
    return zombie;
  }

  spawnWave() {
    this.removeCorpses();
    this.wave += 1;
    // Keep the first three waves as-is, then increase by 4 through round 6
    // and by 8 through round 8. Keep the round 8 count for later rounds.
    const count = this.wave <= 3
      ? 3 + this.wave
      : this.wave <= 6
        ? 6 + (this.wave - 3) * 4
        : this.wave <= 8
          ? 18 + (this.wave - 6) * 8
          : 34;
    this.inIntermission = false;
    this.waveActive = true;
    this.shopOpen = false;
    document.getElementById('upgrade-shop')?.classList.remove('visible');
    this.pendingSpawnPositions = [];
    for (let i = 0; i < count; i++) {
      const sideIndex = i % this.spawnPoints.length;
      const lane = Math.floor(i / this.spawnPoints.length);
      const laneInBlock = lane % 11;
      const lanesInBlock = Math.min(11, Math.ceil(count / this.spawnPoints.length) - Math.floor(lane / 11) * 11);
      const pt = this.spawnPoints[sideIndex].clone();
      pt.z += (laneInBlock - (lanesInBlock - 1) / 2) * 0.65;
      pt.x += Math.sign(pt.x) * Math.floor(lane / 11) * 0.65;
      this.pendingSpawnPositions.push(pt);
    }
    this.updateArcadeHUD();
  }

  processPendingWaveSpawns() {
    // Create only a couple of zombie models per frame so a new wave stays responsive.
    for (let i = 0; i < 2 && this.pendingSpawnPositions.length > 0; i++) {
      this.spawnZombie(this.pendingSpawnPositions.shift());
    }
  }

  removeCorpses() {
    const corpses = this.zombies.filter((zombie) => !zombie.alive);
    if (!corpses.length) return;
    for (const zombie of corpses) this.scene.remove(zombie.mesh);
    const corpseSet = new Set(corpses);
    for (let i = this.worldMeshes.length - 1; i >= 0; i--) {
      if (corpseSet.has(this.worldMeshes[i].userData.zombie)) this.worldMeshes.splice(i, 1);
    }
    this.zombies = this.zombies.filter((zombie) => zombie.alive);
  }

  handleBulletHit(hitObject, player, weapon) {
    const zombie = hitObject && hitObject.userData && hitObject.userData.zombie;
    if (!zombie) return false;
    // Dead zombies still count as zombie hits so follow-up bullets attach marks to the body.
    if (!zombie.alive) return true;

    const isHeadshot = !!hitObject.userData.isHead;
    const dmg = (isHeadshot ? 20 : 10) * (weapon?.damageMultiplier || 1);
    zombie.hp -= dmg;

    if (zombie.hp <= 0) {
      zombie.hp = 0;
      zombie.alive = false;
      this.kills += 1;
      this.score += 25 + (isHeadshot ? 10 : 0);
      const dropRoll = Math.random();
      if (dropRoll < 0.05) this.spawnMaxAmmo(zombie.mesh.position);
      else if (dropRoll < 0.15) this.spawnHealth(zombie.mesh.position);
      const dist = player
        ? Math.hypot(player.pos.x - zombie.mesh.position.x, player.pos.z - zombie.mesh.position.z)
        : 0;
      this.playDeathSound(zombie.deathSoundPath, dist);
      this.updateArcadeHUD();
    }
    return true;
  }

  updateArcadeHUD() {
    const scoreEl = document.getElementById('score-val');
    const roundEl = document.getElementById('round-val');
    const killsEl = document.getElementById('kills-val');
    if (scoreEl) scoreEl.textContent = this.score.toLocaleString();
    if (roundEl) roundEl.textContent = String(this.wave);
    if (killsEl) killsEl.textContent = String(this.kills);
    this.updateUpgradeLevels();
    this.updateArcadeState();
  }

  updateArcadeState() {
    const stateEl = document.getElementById('arcade-state');
    if (!stateEl) return;
    if (this.inIntermission) {
      const seconds = Math.max(0, Math.ceil(this.spawnTimer));
      stateEl.textContent = this.wave === 0
        ? `FIRST ROUND IN ${seconds}`
        : `NEXT ROUND IN ${seconds} · PRESS T TO UPGRADE`;
    } else {
      const alive = this.zombies.filter((z) => z.alive).length + this.pendingSpawnPositions.length;
      stateEl.textContent = `ZOMBIES LEFT · ${alive}`;
    }
  }

  showArcadeToast(text, color = '#86efac') {
    const toast = document.getElementById('arcade-toast');
    if (!toast) return;
    toast.textContent = text;
    toast.style.color = color;
    toast.style.opacity = '1';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (toast.style.opacity = '0'), 2000);
  }

  updateUpgradeLevels() {
    const levels = document.getElementById('upgrade-levels');
    const prices = document.getElementById('upgrade-prices');
    if (!levels || !window.weapon) return;
    const w = window.weapon;
    levels.textContent = `Current upgrades · Damage ${w.damageLevel}/5 · Reload ${w.reloadLevel}/5 · Magazine ${w.magLevel}/5`;
    if (prices) {
      const nextPrice = (type) => this.upgradeCosts[type][w[`${type}Level`]] ?? 'MAX';
      prices.textContent = `F · Damage (${nextPrice('damage')})   G · Faster reload (${nextPrice('reload')})   H · Larger magazine (${nextPrice('mag')})`;
    }
  }

  handleUpgradeInput(code, weapon) {
    if (code === 'KeyT') {
      if (!this.inIntermission) {
        this.showArcadeToast('UPGRADES ARE AVAILABLE BETWEEN ROUNDS', '#facc15');
        return true;
      }
      this.shopOpen = !this.shopOpen;
      document.getElementById('upgrade-shop')?.classList.toggle('visible', this.shopOpen);
      return true;
    }
    if (!this.shopOpen) return false;
    const choices = { KeyF: 'damage', KeyG: 'reload', KeyH: 'mag' };
    const type = choices[code];
    if (!type) return false;
    const level = weapon[`${type}Level`];
    if (level >= this.upgradeCosts[type].length) {
      this.showArcadeToast('THAT UPGRADE IS MAXED OUT', '#facc15');
      return true;
    }
    const cost = this.upgradeCosts[type][level];
    if (this.score < cost) {
      this.showArcadeToast(`NEED ${cost - this.score} MORE POINTS`, '#fca5a5');
      return true;
    }
    if (!weapon.buyUpgrade(type)) return true;
    this.score -= cost;
    this.updateArcadeHUD();
    this.showArcadeToast(`${type.toUpperCase()} UPGRADED`);
    return true;
  }

  spawnMaxAmmo(position) {
    const pickup = this.createPickupVisual('ammo', position);
    this.ammoDrops.push({ mesh: pickup, life: 20, age: 0 });
  }

  spawnHealth(position) {
    const pickup = this.createPickupVisual('health', position);
    this.healthDrops.push({ mesh: pickup, life: 20, age: 0 });
  }

  loadPickupModel(type, path, targetSize) {
    const loader = new GLTFLoader();
    loader.load(path, (gltf) => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      let bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const largestSide = Math.max(size.x, size.y, size.z) || 1;
      model.scale.setScalar(targetSize / largestSide);
      model.updateMatrixWorld(true);
      bounds = new THREE.Box3().setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.x -= center.x;
      model.position.y -= bounds.min.y;
      model.position.z -= center.z;
      model.updateMatrixWorld(true);
      this.pickupModels[type] = model;
    }, undefined, (err) => console.warn(`Pickup model failed to load (${type}):`, err));
  }

  createPickupVisual(type, position) {
    const model = this.pickupModels[type];
    let pickup;
    if (model) {
      pickup = model.clone(true);
    } else {
      pickup = new THREE.Group();
      if (type === 'ammo') {
        pickup.add(new THREE.Mesh(
          new THREE.OctahedronGeometry(0.22, 0),
          new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 2.2 })
        ));
      } else {
        pickup.add(new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.22, 0),
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 1.8 })
        ));
      }
    }
    pickup.position.set(position.x, 0.75, position.z);
    this.scene.add(pickup);
    return pickup;
  }

  updateAmmoDrops(dt, player, weapon) {
    for (let i = this.ammoDrops.length - 1; i >= 0; i--) {
      const drop = this.ammoDrops[i];
      drop.life -= dt;
      drop.age += dt;
      drop.mesh.rotation.y += dt * 1.7;
      drop.mesh.position.y = 0.75 + Math.sin(drop.age * 4) * 0.08;
      const dist = Math.hypot(player.pos.x - drop.mesh.position.x, player.pos.z - drop.mesh.position.z);
      if (dist < 1.15) {
        weapon?.giveMaxAmmo();
        this.showArcadeToast('MAX AMMO');
        this.scene.remove(drop.mesh);
        this.ammoDrops.splice(i, 1);
      } else if (drop.life <= 0) {
        this.scene.remove(drop.mesh);
        this.ammoDrops.splice(i, 1);
      }
    }
  }

  updateHealthDrops(dt, player) {
    for (let i = this.healthDrops.length - 1; i >= 0; i--) {
      const drop = this.healthDrops[i];
      drop.life -= dt;
      drop.age += dt;
      drop.mesh.rotation.y -= dt * 1.5;
      drop.mesh.position.y = 0.75 + Math.sin(drop.age * 4) * 0.08;
      const dist = Math.hypot(player.pos.x - drop.mesh.position.x, player.pos.z - drop.mesh.position.z);
      if (dist < 1.15 && this.playerHealth < 100) {
        this.playerHealth = Math.min(100, this.playerHealth + 20);
        this.updateHealthHUD();
        this.showArcadeToast('+20 HEALTH', '#fca5a5');
        this.scene.remove(drop.mesh);
        this.healthDrops.splice(i, 1);
      } else if (drop.life <= 0) {
        this.scene.remove(drop.mesh);
        this.healthDrops.splice(i, 1);
      }
    }
  }

    updateHealthHUD() {
    // Checks common IDs first, then scans any HUD element containing "HEALTH"
    const directEl =
      document.getElementById('health') ||
      document.getElementById('hp') ||
      document.getElementById('health-val') ||
      document.getElementById('hp-val');

    if (directEl) {
      directEl.textContent = String(this.playerHealth);
      return;
    }

    for (const el of document.querySelectorAll('div, span, p')) {
      if (el.children.length === 0 && /HEALTH\s*\d+/i.test(el.textContent)) {
        el.textContent = el.textContent.replace(/\d+/, String(this.playerHealth));
        break;
      }
    }
  }

  showDeathScreen() {
    if (document.getElementById('death-screen')) return;
    if (document.pointerLockElement) document.exitPointerLock();

    const screen = document.createElement('div');
    screen.id = 'death-screen';
    Object.assign(screen.style, {
      position: 'fixed',
      inset: '0',
      background: 'rgba(10, 0, 0, 0.88)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#ef4444',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      zIndex: '9999'
    });

    screen.innerHTML = `
      <h1 style="font-size: 64px; margin: 0 0 12px; letter-spacing: 4px;">YOU DIED</h1>
      <p style="color: #fca5a5; font-size: 18px; margin: 0 0 28px;">Survived to Wave ${this.wave}</p>
      <button id="restart-btn" style="padding: 14px 32px; font-size: 18px; font-weight: 700; background: #dc2626; color: white; border: none; border-radius: 8px; cursor: pointer;">PLAY AGAIN</button>
    `;

    document.body.appendChild(screen);
    document.getElementById('restart-btn').onclick = () => location.reload();
     this._soundCache = {};
 for (const f of this.friends) {
   if (f.sound) this._soundCache[f.sound] = new Audio(f.sound);
 }

  }

  damagePlayer(amount) {
    if (this.playerHealth <= 0) return;
    this.playerHealth = Math.max(0, this.playerHealth - amount);
    this.updateHealthHUD();

    this.damageFlash.style.opacity = '1';
    clearTimeout(this._flashT);
    this._flashT = setTimeout(() => (this.damageFlash.style.opacity = '0'), 180);

    if (this.playerHealth <= 0) {
      this.showDeathScreen();
    }
  }
  playProximityGroan(dist, soundPath, zombie) {
    if (!soundPath) return;

    // Keep the sound audible at any distance, with a strong fade as it gets farther away.
    const volume = this.getProximityVolume(dist) * 0.5;

    const clip = new Audio(soundPath);
    clip.preload = 'auto';
    clip.volume = volume;
    zombie.proximityClips ||= new Set();
    zombie.proximityClips.add(clip);
    clip.addEventListener('ended', () => zombie.proximityClips.delete(clip), { once: true });
    clip.play().catch((err) => {
      zombie.proximityClips.delete(clip);
      console.warn('Proximity sound failed:', soundPath, err);
    });
  }

  getProximityVolume(dist) {
    // Update this while clips play so their volume follows the player's movement.
    return Math.min(1, Math.max(0.03, 0.95 * Math.exp(-dist / 8)));
  }

  canZombieOccupy(zombie, x, z) {
    const radius = 0.2;
    const feetY = zombie.mesh.position.y;
    const height = 1.84 * zombie.mesh.scale.y;
    for (const box of zombie.nearbyColliders || this.colliders) {
      if (box.isEmpty() || box.max.y <= feetY + 0.05 || box.min.y >= feetY + height) continue;
      if (
        x + radius > box.min.x && x - radius < box.max.x &&
        z + radius > box.min.z && z - radius < box.max.z
      ) return false;
    }
    return true;
  }

  getNearbyColliders(zombie) {
    const reach = 1.1;
    const x = zombie.mesh.position.x;
    const z = zombie.mesh.position.z;
    const feetY = zombie.mesh.position.y;
    const height = 1.84 * zombie.mesh.scale.y;
    return this.colliders.filter((box) =>
      !box.isEmpty() &&
      box.max.y > feetY + 0.05 && box.min.y < feetY + height &&
      box.max.x > x - reach && box.min.x < x + reach &&
      box.max.z > z - reach && box.min.z < z + reach
    );
  }

  moveZombieAxis(zombie, axis, amount) {
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.12));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      const x = zombie.mesh.position.x + (axis === 'x' ? step : 0);
      const z = zombie.mesh.position.z + (axis === 'z' ? step : 0);
      if (!this.canZombieOccupy(zombie, x, z)) break;
      if (axis === 'x') zombie.mesh.position.x = x;
      else zombie.mesh.position.z = z;
    }
  }

  buildZombieGrid() {
    const cellSize = 1.1;
    const cells = new Map();
    for (const zombie of this.zombies) {
      if (!zombie.alive) continue;
      const x = Math.floor(zombie.mesh.position.x / cellSize);
      const z = Math.floor(zombie.mesh.position.z / cellSize);
      const key = `${x},${z}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(zombie);
    }
    return { cells, cellSize };
  }

  getZombieSeparation(zombie, spatialGrid) {
    const { cells, cellSize } = spatialGrid;
    const pos = zombie.mesh.position;
    const cx = Math.floor(pos.x / cellSize);
    const cz = Math.floor(pos.z / cellSize);
    const separation = new THREE.Vector2();
    const minDistance = 0.9;
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        for (const other of cells.get(`${x},${z}`) || []) {
          if (other === zombie) continue;
          let dx = pos.x - other.mesh.position.x;
          let dz = pos.z - other.mesh.position.z;
          let distance = Math.hypot(dx, dz);
          if (distance >= minDistance) continue;
          if (distance < 0.001) {
            const angle = (zombie.mesh.id - other.mesh.id) * 2.399;
            dx = Math.cos(angle);
            dz = Math.sin(angle);
            distance = 1;
          }
          const strength = (minDistance - distance) / minDistance;
          separation.x += (dx / distance) * strength;
          separation.y += (dz / distance) * strength;
        }
      }
    }
    return separation;
  }

  playDeathSound(soundPath, dist) {
    if (!soundPath) return;
    const clip = new Audio(soundPath);
    clip.preload = 'auto';
    clip.volume = this.getProximityVolume(dist) * 0.5;
    clip.play().catch((err) => console.warn('Death sound failed:', soundPath, err));
  }

  update(dt, isPlaying, player, weapon) {
    if (!isPlaying || !player) return;
    this.processPendingWaveSpawns();
    this.updateAmmoDrops(dt, player, weapon);
    this.updateHealthDrops(dt, player);
    this.playerDamageCooldown = Math.max(0, this.playerDamageCooldown - dt);

    const aliveCount = this.zombies.filter((z) => z.alive).length;
    if (aliveCount === 0 && this.pendingSpawnPositions.length === 0 && this.waveActive) {
      this.waveActive = false;
      this.inIntermission = true;
      this.spawnTimer = 8;
      this.shopOpen = false;
      document.getElementById('upgrade-shop')?.classList.remove('visible');
      this._lastStateSecond = -1;
      this.updateArcadeHUD();
    }
    if (this.inIntermission) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnWave();
      } else {
        const second = Math.ceil(this.spawnTimer);
        if (second !== this._lastStateSecond) {
          this._lastStateSecond = second;
          this.updateArcadeState();
        }
      }
    }

    const zombieSpatialGrid = this.buildZombieGrid();
    for (const z of this.zombies) {
      if (!z.alive) {
        if (z.fallAngle < Math.PI / 2) {
          z.fallAngle = Math.min(Math.PI / 2, z.fallAngle + dt * 6.5);
          z.mesh.rotation.x = -z.fallAngle;
          z.mesh.position.y = Math.sin(z.fallAngle) * 0.18;
        }
        continue;
      }

      // Let newly spawned zombies fall through furniture and land on the room floor.
      if (z.mesh.position.y > 0 || z.spawnFallVelocity !== undefined) {
        z.spawnFallVelocity = (z.spawnFallVelocity ?? 0) - 18 * dt;
        z.mesh.position.y += z.spawnFallVelocity * dt;
        if (z.mesh.position.y <= 0) {
          z.mesh.position.y = 0;
          delete z.spawnFallVelocity;
        } else {
          continue;
        }
      }

      if (z.attackCooldown > 0) z.attackCooldown -= dt;

      let targetX = player.pos.x;
      let targetZ = player.pos.z;
      if (this.hotel) {
        const zombieSide = z.mesh.position.x < -2.7 ? -1 : z.mesh.position.x > 2.7 ? 1 : 0;
        const playerSide = player.pos.x < -2.7 ? -1 : player.pos.x > 2.7 ? 1 : 0;

        if (zombieSide !== 0) {
          const exitZ = this.hotel.getNearestDoorZ(zombieSide, z.mesh.position.z);
          const playerDoorZ = playerSide === zombieSide
            ? this.hotel.getNearestDoorZ(playerSide, player.pos.z)
            : null;
          const sameRoom = playerSide === zombieSide && Math.abs(exitZ - playerDoorZ) < 1;

          if (!sameRoom) {
            targetZ = exitZ;
            // Line up with the room's doorway before crossing its wall.
            targetX = Math.abs(z.mesh.position.z - exitZ) > 0.3 ? z.mesh.position.x : 0;
          }
        } else if (playerSide !== 0) {
          const entryZ = this.hotel.getNearestDoorZ(playerSide, player.pos.z);
          targetZ = entryZ;
          // Line up with the target room's doorway before entering it.
          targetX = Math.abs(z.mesh.position.z - entryZ) > 0.3 ? 0 : player.pos.x;
        }
      }

      const dx = targetX - z.mesh.position.x;
      const dz = targetZ - z.mesh.position.z;
      const distToWaypoint = Math.hypot(dx, dz);
      const distToPlayer = Math.hypot(player.pos.x - z.mesh.position.x, player.pos.z - z.mesh.position.z);
      const separation = this.getZombieSeparation(z, zombieSpatialGrid);
      const needsToCrouch = this.hotel?.openDoorForZombie(z.mesh.position) || false;
      z.crouchScale = THREE.MathUtils.lerp(z.crouchScale, needsToCrouch ? 0.58 : 1, Math.min(1, dt * 8));
      z.mesh.scale.y = z.crouchScale;
      z.nearbyColliders = this.getNearbyColliders(z);
      for (const clip of z.proximityClips || []) {
        if (!clip.paused && !clip.ended) clip.volume = this.getProximityVolume(distToPlayer);
      }
z.groanTimer -= dt;
if (z.groanTimer <= 0) {
  this.playProximityGroan(distToPlayer, z.soundPath, z);
  z.groanTimer = 3.0 + Math.random() * 3.5;
}
      z.mesh.rotation.y = Math.atan2(dx, dz);

      if (distToPlayer > 1.35 && distToWaypoint > 0.1) {
        const moveX = dx + separation.x * 1.4;
        const moveZ = dz + separation.y * 1.4;
        const moveLength = Math.hypot(moveX, moveZ) || 1;
        this.moveZombieAxis(z, 'x', (moveX / moveLength) * z.speed * dt);
        this.moveZombieAxis(z, 'z', (moveZ / moveLength) * z.speed * dt);

        z.walkTimer += dt * z.speed * 4.5;
        const { leftLeg, rightLeg, leftArm, rightArm } = z.mesh.userData;
        if (leftLeg && rightLeg) {
          leftLeg.rotation.x = Math.sin(z.walkTimer) * 0.55;
          rightLeg.rotation.x = -Math.sin(z.walkTimer) * 0.55;
        }
        if (leftArm && rightArm) {
          leftArm.rotation.x = -Math.PI / 2.2 + Math.sin(z.walkTimer) * 0.15;
          rightArm.rotation.x = -Math.PI / 2.2 - Math.sin(z.walkTimer) * 0.15;
        }
      } else if (distToPlayer <= 1.35) {
        if (separation.lengthSq() > 0.01) {
          const separationLength = Math.sqrt(separation.lengthSq());
          this.moveZombieAxis(z, 'x', (separation.x / separationLength) * z.speed * 0.45 * dt);
          this.moveZombieAxis(z, 'z', (separation.y / separationLength) * z.speed * 0.45 * dt);
        }
        if (z.attackCooldown <= 0 && this.playerDamageCooldown <= 0) {
          this.damagePlayer(10);
          z.attackCooldown = 1.1;
          this.playerDamageCooldown = 0.2;
        }
      }
    }
  }
}
