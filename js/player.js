import * as THREE from 'three';

export class Player {
  constructor(camera, colliders) {
    this.camera = camera;
    this.colliders = colliders;
    this.pos = new THREE.Vector3(0, 1.7, 2);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.sens = 1.0;
    this.radius = 0.45;
    this.standHeight = 1.7;
    this.crouchHeight = 0.85;
    this.height = this.standHeight;
    this.onGround = true;
    this.bobTimer = 0;

    this.keys = {};
    addEventListener('keydown', (e) => {
      if (['Space', 'KeyC', 'KeyE', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys[e.code] = true;
    });
    addEventListener('keyup', (e) => (this.keys[e.code] = false));
  }

  onMouseMove(dx, dy) {
    this.yaw -= dx * 0.0022 * this.sens;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0022 * this.sens));
  }

  canStandUp() {
    const feetY = this.pos.y - this.height;
    const targetHeadY = feetY + this.standHeight;
    for (const box of this.colliders) {
      if (box.isEmpty() || box.max.y <= feetY + 0.15) continue;

      if (
        targetHeadY > box.min.y &&
        feetY + 0.25 < box.max.y &&
        this.pos.x + this.radius > box.min.x &&
        this.pos.x - this.radius < box.max.x &&
        this.pos.z + this.radius > box.min.z &&
        this.pos.z - this.radius < box.max.z
      ) {
        return false;
      }
    }
    return true;
  }

  update(dt, isPlaying) {
    if (!isPlaying) return;

    // Smooth Crouch (Hold C)
    const wantsCrouch = !!this.keys['KeyC'];
    const targetHeight = wantsCrouch || !this.canStandUp() ? this.crouchHeight : this.standHeight;
    const prevHeight = this.height;
    this.height = THREE.MathUtils.lerp(this.height, targetHeight, Math.min(1, dt * 15));
    this.pos.y += this.height - prevHeight;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wishDir = new THREE.Vector3();

    if (this.keys['KeyW']) wishDir.add(forward);
    if (this.keys['KeyS']) wishDir.sub(forward);
    if (this.keys['KeyD']) wishDir.add(right);
    if (this.keys['KeyA']) wishDir.sub(right);
    if (wishDir.lengthSq() > 0) wishDir.normalize();

    const isCrouching = this.height < 1.2;
    const holdingJump = !!this.keys['Space'] && !isCrouching;
    const sprinting = !isCrouching && this.keys['ShiftLeft'] && this.keys['KeyW'];
    const baseMaxSpeed = isCrouching ? 2.6 : sprinting ? 8.2 : 5.4;
    const bhopMaxSpeed = 16.5; // Max bhop velocity cap

    if (this.onGround && !holdingJump) {
      // Normal ground movement & friction when not bhopping
      const accel = 45.0;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, wishDir.x * baseMaxSpeed, Math.min(1, accel * dt * 0.25));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, wishDir.z * baseMaxSpeed, Math.min(1, accel * dt * 0.25));
    } else if (!this.onGround && wishDir.lengthSq() > 0) {
      // Air-strafe steering: preserves high bhop speed while letting you curve mid-air
      const currentSpeed = Math.hypot(this.vel.x, this.vel.z);
      const targetSpeed = Math.max(currentSpeed, baseMaxSpeed);
      const airTurnRate = 6.5;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, wishDir.x * targetSpeed, Math.min(1, airTurnRate * dt));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, wishDir.z * targetSpeed, Math.min(1, airTurnRate * dt));
    }

    // Auto-Bhop when holding Spacebar on ground contact
    if (holdingJump && this.onGround) {
      this.vel.y = 6.5;
      this.onGround = false;

      if (wishDir.lengthSq() > 0) {
        const currentSpeed = Math.hypot(this.vel.x, this.vel.z);
        const boostedSpeed = Math.min(bhopMaxSpeed, Math.max(baseMaxSpeed, currentSpeed) + 1.35);
        this.vel.x = wishDir.x * boostedSpeed;
        this.vel.z = wishDir.z * boostedSpeed;
      }
    }

    this.vel.y -= 18.0 * dt;

    // 1. RESOLVE VERTICAL (Y) FIRST
    this.pos.y += this.vel.y * dt;
    this.onGround = false;

    let feetY = this.pos.y - this.height;
    let headY = this.pos.y + 0.08;

    if (feetY <= 0) {
      this.pos.y = this.height;
      this.vel.y = 0;
      this.onGround = true;
      feetY = 0;
    }

    for (const box of this.colliders) {
      if (box.isEmpty()) continue;

      const xzOverlap =
        this.pos.x + this.radius > box.min.x + 0.02 &&
        this.pos.x - this.radius < box.max.x - 0.02 &&
        this.pos.z + this.radius > box.min.z + 0.02 &&
        this.pos.z - this.radius < box.max.z - 0.02;

      if (!xzOverlap) continue;

      if (this.vel.y <= 0 && feetY <= box.max.y && feetY >= box.max.y - 0.35) {
        this.pos.y = box.max.y + this.height;
        this.vel.y = 0;
        this.onGround = true;
        feetY = box.max.y;
      } else if (this.vel.y > 0 && headY >= box.min.y && feetY < box.min.y) {
        this.pos.y = box.min.y - 0.08;
        this.vel.y = 0;
      }
    }

    // 2. RESOLVE HORIZONTAL (X & Z)
    this.pos.x += this.vel.x * dt;
    this.resolveCollisions('x');
    this.pos.z += this.vel.z * dt;
    this.resolveCollisions('z');

    // Subtle headbob while walking on ground
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    let bobOffset = 0;
    if (this.onGround && horizSpeed > 0.5) {
      this.bobTimer += dt * horizSpeed * 1.6;
      bobOffset = Math.sin(this.bobTimer) * (isCrouching ? 0.02 : 0.04);
    }

    this.camera.position.set(this.pos.x, this.pos.y + bobOffset, this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  resolveCollisions(axis) {
    const feetY = this.pos.y - this.height + 0.18;
    const headY = this.pos.y + 0.05;

    for (const box of this.colliders) {
      if (box.isEmpty()) continue;

      if (
        headY > box.min.y &&
        feetY < box.max.y &&
        this.pos.x + this.radius > box.min.x &&
        this.pos.x - this.radius < box.max.x &&
        this.pos.z + this.radius > box.min.z &&
        this.pos.z - this.radius < box.max.z
      ) {
        if (axis === 'x') {
          const pushLeft = Math.abs((this.pos.x + this.radius) - box.min.x);
          const pushRight = Math.abs(box.max.x - (this.pos.x - this.radius));
          this.pos.x = pushLeft < pushRight ? box.min.x - this.radius : box.max.x + this.radius;
          this.vel.x = 0;
        } else {
          const pushBack = Math.abs((this.pos.z + this.radius) - box.min.z);
          const pushFront = Math.abs(box.max.z - (this.pos.z - this.radius));
          this.pos.z = pushBack < pushFront ? box.min.z - this.radius : box.max.z + this.radius;
          this.vel.z = 0;
        }
      }
    }
  }
}