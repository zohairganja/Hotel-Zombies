import * as THREE from 'three';
import { Player } from './player.js';
import { Weapon } from './weapon.js?v=2';
import { buildHotel } from './hotel.js?v=3';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createFriendAsset, loadGoatAsset } from './entities.js';
import { ZombieManager } from './zombies.js?v=16';


const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0e12);
scene.fog = new THREE.FogExp2(0x0c0e12, 0.022);

const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.1, 100);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
document.body.appendChild(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// Lighting
scene.add(new THREE.AmbientLight(0x94a3b8, 0.65));

const colliders = [];
const worldMeshes = [];
const roomTriggers = [];

const hotel = buildHotel(scene, colliders, worldMeshes, roomTriggers);
const zaid = createFriendAsset('./assets/faces/zaid.png', 0xdc2626);
const zombieManager = new ZombieManager(scene, colliders, worldMeshes, {
  hotel,
  friends: [
    // Solid color shirt + Zaid proximity audio
    { face: './assets/faces/zaid.png', shirt: 0xdc2626, sound: './assets/audio/zaid.mp3' },

    // Front chest image + matching sleeve/back color + Xtergo proximity audio
    {
      face: './assets/faces/xtergo.png',
      shirt: { front: './assets/shirts/xtergo_shirt.png', baseColor: 0x1d4ed8 },
      sound: './assets/audio/xtergo.mp3',
      deathSound: './assets/audio/xtergo2.mp3'
    }
  ]
});
window.zombieManager = zombieManager;
window.zombieManager = zombieManager;
zaid.position.set(-8.1, 0.62, -10.0);
zaid.rotation.y = Math.PI / 2;
scene.add(zaid);
// Move Zaid slightly toward the headboard (-8.45) to give the goat room on the foot of the bed (-7.35)
zaid.position.set(-8.45, 0.62, -10.0);

loadGoatAsset('./assets/models/goat.glb', 1.25, (goat) => {
  goat.position.set(-7.85, 0.62, -10.0);
  goat.rotation.y = Math.PI / 2;
  scene.add(goat);
  window.goat = goat;
});


const player = new Player(camera, colliders);
window.player = player;
window.scene = scene;
const weapon = new Weapon(camera, scene);
window.weapon = weapon;
zombieManager.updateArcadeHUD();

const lobbyMusic = new Audio('./assets/audio/lobby.mp3');
lobbyMusic.loop = true;
lobbyMusic.preload = 'auto';
const lobbyVolumeSlider = document.getElementById('lobby-volume');
const lobbyMuteButton = document.getElementById('lobby-mute');
let lobbyMusicMaster = null;
let lobbyMusicMuted = false;

function setLobbyMusicVolume() {
  if (!lobbyMusicMaster) return;
  const volume = (Number(lobbyVolumeSlider.value) / 100) * 0.012;
  lobbyMusicMaster.gain.setTargetAtTime(lobbyMusicMuted ? 0 : volume, weapon.audioCtx.currentTime, 0.12);
  lobbyMuteButton.textContent = lobbyMusicMuted ? 'UNMUTE' : 'MUTE';
}

function startLobbyMusic() {
  const ctx = weapon.audioCtx;
  if (!lobbyMusicMaster) {
    const source = ctx.createMediaElementSource(lobbyMusic);
    const mellowFilter = ctx.createBiquadFilter();
    mellowFilter.type = 'lowpass';
    mellowFilter.frequency.value = 2800;
    mellowFilter.Q.value = 0.6;

    const dry = ctx.createGain();
    dry.gain.value = 0.55;
    const convolver = ctx.createConvolver();
    convolver.normalize = false;
    const reverbSeconds = 2.4;
    const impulseLength = Math.floor(ctx.sampleRate * reverbSeconds);
    const impulse = ctx.createBuffer(2, impulseLength, ctx.sampleRate);
    for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let i = 0; i < impulseLength; i++) {
        const fade = Math.pow(1 - i / impulseLength, 2.6);
        samples[i] = (Math.random() * 2 - 1) * fade;
      }
    }
    convolver.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    lobbyMusicMaster = ctx.createGain();

    source.connect(mellowFilter);
    mellowFilter.connect(dry);
    dry.connect(lobbyMusicMaster);
    mellowFilter.connect(convolver);
    convolver.connect(wet);
    wet.connect(lobbyMusicMaster);
    lobbyMusicMaster.connect(ctx.destination);
    setLobbyMusicVolume();
  }

  if (ctx.state === 'suspended') ctx.resume();
  lobbyMusic.play().catch((err) => console.warn('Lobby music failed:', err));
}

lobbyVolumeSlider.addEventListener('input', setLobbyMusicVolume);
lobbyMuteButton.addEventListener('click', () => {
  lobbyMusicMuted = !lobbyMusicMuted;
  setLobbyMusicVolume();
});

let isPlaying = false;
const overlay = document.getElementById('overlay');
const playBtn = document.getElementById('play-btn');
const interactPrompt = document.createElement('div');
interactPrompt.textContent = 'Press E';
Object.assign(interactPrompt.style, {
  position: 'fixed',
  top: '56%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  padding: '6px 14px',
  background: 'rgba(15, 12, 10, 0.85)',
  border: '1px solid #d97706',
  borderRadius: '6px',
  color: '#fef3c7',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: '14px',
  fontWeight: '600',
  pointerEvents: 'none',
  opacity: '0',
  transition: 'opacity 0.12s ease',
  zIndex: '15'
});
document.body.appendChild(interactPrompt);;

document.getElementById('sens').oninput = (e) => {
  player.sens = +e.target.value;
  document.getElementById('sens-val').textContent = player.sens.toFixed(1);
};

playBtn.onclick = () => {
  isPlaying = true;
  overlay.style.display = 'none';
  hotel.startTVs();
  startLobbyMusic();
  renderer.domElement.requestPointerLock();
};

renderer.domElement.onclick = () => {
  if (!document.pointerLockElement) {
    isPlaying = true;
    overlay.style.display = 'none';
    startLobbyMusic();
    renderer.domElement.requestPointerLock();
  }
};

addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    lobbyMusicMuted = !lobbyMusicMuted;
    setLobbyMusicVolume();
    e.preventDefault();
  }
  if (e.code === 'KeyE') {
    hotel.toggleNearestDoor(player.pos, camera);
  }
  if (isPlaying && zombieManager.handleUpgradeInput(e.code, weapon)) {
    e.preventDefault();
  }
});

document.addEventListener('pointerlockchange', () => {
  const hasGamePointerLock = document.pointerLockElement === renderer.domElement;
  document.body.classList.toggle('game-pointer-locked', hasGamePointerLock);
  if (hasGamePointerLock) return;

  isPlaying = false;
  playBtn.textContent = 'RESUME';
  overlay.style.display = 'flex';
});

document.addEventListener('pointerlockerror', () => {
  document.body.classList.remove('game-pointer-locked');
  isPlaying = false;
  playBtn.textContent = 'RESUME';
  overlay.style.display = 'flex';
});

document.onmousemove = (e) => {
  if (isPlaying && document.pointerLockElement === renderer.domElement) {
    // Ignore extreme one-frame deltas from browser/focus hiccups that snap the view.
    const maxMouseStep = 100;
    const dx = THREE.MathUtils.clamp(e.movementX, -maxMouseStep, maxMouseStep);
    const dy = THREE.MathUtils.clamp(e.movementY, -maxMouseStep, maxMouseStep);
    player.onMouseMove(dx, dy);
  }
};

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  // The Zaid by the goat gently rocks forward and backward along his facing direction.
  zaid.position.x = -8.45 + Math.sin(now * 0.0028) * 0.12;

    hotel.updateDoors(dt, player);
      const hoveredDoor = isPlaying ? hotel.getTargetedDoor(player.pos, camera) : null;
  interactPrompt.style.opacity = hoveredDoor ? '1' : '0';

player.update(dt, isPlaying);
  weapon.update(dt, isPlaying, player, worldMeshes, zombieManager);
  zombieManager.update(dt, isPlaying, player, weapon);


  // Check if player walked into a hotel room
  for (const trig of roomTriggers) {
    if (!trig.triggered && trig.bounds.containsPoint(player.pos)) {
      trig.triggered = true;
    }
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
