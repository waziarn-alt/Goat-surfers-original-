import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import {
  CHARACTER_COP_REPLIES,
  OFFICER_LINES,
  PRIZE_10K_SCRIPTS,
} from '../data/gameData';
import {
  CharacterId,
  Event10kStage,
  GamePhase,
  HudSnapshot,
  IdleReaction,
  IntroStage,
  PowerupType,
  SaveData,
} from '../types/game';
import {
  animateCharacterRig,
  animateCopRig,
  buildCharacterRig,
  buildCopRig,
  CharacterRig,
  CharAnimState,
  CopRig,
} from './characters';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  AmbientTrafficCar,
  buildCoinMesh,
  buildMoneyStackMesh,
  buildMountainsBackdrop,
  buildObstacleMesh,
  buildPowerupMesh,
  buildPrizeStageSet,
  buildSkyDome,
  CHUNK_LENGTH,
  CoinInstance,
  createRoadChunk,
  LANE_WIDTH,
  ObstacleInstance,
  ObstacleKind,
  PowerupInstance,
  PrizeStageSet,
} from './world';

const _vec3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface RunSummary {
  distance: number;
  score: number;
  coins: number;
  jumps: number;
  escapes: number;
  reached10k: boolean;
  crashReason: string;
  canReviveWithAd: boolean;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private dirLight!: THREE.DirectionalLight;
  private textures!: ProceduralTextures;
  private isSoftwareGl = false;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private totalTime = 0;

  // Callbacks to React
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onRunEnd: (summary: RunSummary) => void;
  private on10kReached: () => void;
  private onIntroComplete: () => void;

  private save: SaveData;

  // Scene Actors
  private skyDome!: THREE.Mesh;
  private roadChunks: THREE.Group[] = [];
  private mountains!: THREE.Group;
  private playerRig!: CharacterRig;
  private playerShadow!: THREE.Mesh;
  private copRig!: CopRig;
  private copShadow!: THREE.Mesh;

  // Intro-only actors
  private introGoat!: CharacterRig;
  private introTrain!: THREE.Group;
  private introBus!: THREE.Group;

  // 10,000m PS5 & GTA 6 Prize Vault Stage
  private prizeStage!: PrizeStageSet;

  // Menu ambient traffic (includes moving train + rickshaw + truck)
  private ambientCars: AmbientTrafficCar[] = [];

  // Gameplay Pools
  private obstacles: ObstacleInstance[] = [];
  private coins: CoinInstance[] = [];
  private powerups: PowerupInstance[] = [];
  private particles: Particle[] = [];
  private trailTimer = 0;

  // Game State
  private phase: GamePhase = 'menu';
  private previewCharId: CharacterId | null = null;
  private previewSpecialMode = false;

  // Intro State
  private introStage: IntroStage = 'sleeping';
  private introTimer = 0;
  private introShowLogo = false;
  private introSpokenStages = new Set<string>();

  // Idle comedy timer
  private idleReaction: IdleReaction = 'look';
  private idleTimer = 0;

  // Player Physics
  private targetLane = 0;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private isGrounded = true;
  private wasGrounded = true;
  private groundY = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private slideTimer = 0;
  private animState: CharAnimState = 'idle';
  private animStateTime = 0;
  private coinFlashTimer = 0;

  // Run Metrics
  private distance = 0;
  private score = 0;
  private runCoins = 0;
  private speed = 18;
  private runJumps = 0;
  private runEscapes = 0;
  private nextSpawnZ = -38;
  private lastSafeLane = 0;
  private camRoll = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private crashReason = '';
  private newHighScore = false;
  private usedAdReviveThisRun = false;

  // Powerups
  private magnetTimer = 0;
  private magnetMax = 8;
  private shieldTimer = 0;
  private shieldMax = 10;
  private boostTimer = 0;
  private boostMax = 5;
  private surfboardTimer = 0;
  private surfboardMax = 14;
  private invulnTimer = 0;

  // Officer Chase State
  private copProximity = 0.8;
  private copSpeech: string | null = null;
  private copSpeechTimer = 0;
  private charReplySpeech: string | null = null;
  private charReplyTimer = 0;
  private pendingReplyText: string | null = null;
  private pendingReplyTimer = 0;
  private copTripTimer = 0;
  private stumbleActive = false;
  private stumbleRecoveryTimer = 0;
  private nextCopLineTimer = 4.2;

  // 10,000m Event State
  private triggered10kThisRun = false;
  private event10kStage: Event10kStage = 'inactive';
  private event10kTimer = 0;
  private event10kSpeaker: string | null = null;
  private event10kSubtitle: string | null = null;
  private showPrizeSignup = false;
  private eventStageTriggered = new Set<string>();

  private hudEmitAccum = 0;

  constructor(
    container: HTMLElement,
    initialSave: SaveData,
    callbacks: {
      onHudUpdate: (hud: HudSnapshot) => void;
      onRunEnd: (summary: RunSummary) => void;
      on10kReached: () => void;
      onIntroComplete: () => void;
    }
  ) {
    this.container = container;
    this.save = initialSave;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onRunEnd = callbacks.onRunEnd;
    this.on10kReached = callbacks.on10kReached;
    this.onIntroComplete = callbacks.onIntroComplete;

    this.initRenderer();
    this.initScene();
    this.buildPlayerRig();
    this.initParticles();
    this.initAmbientMenuTraffic();
    this.syncSettings(initialSave);

    window.addEventListener('resize', this.handleResize);

    if (!initialSave.settings.skipIntro) {
      this.startIntro(false);
    } else {
      this.phase = 'menu';
    }

    this.emitHud();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRenderer(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    const isMobileViewport = Math.min(window.innerWidth, window.innerHeight) < 768;
    const maxDpr = isMobileViewport ? 1.5 : 2;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.save.settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.container.appendChild(canvas);

    this.textures = createProceduralTextures(
      Math.min(4, this.renderer.capabilities.getMaxAnisotropy())
    );
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x93c5fd);
    this.scene.fog = new THREE.Fog(0xcbe4f9, 55, 195);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 260);
    this.camera.position.set(0, 4.2, 8.2);

    this.skyDome = buildSkyDome(this.textures);
    this.scene.add(this.skyDome);

    const hemi = new THREE.HemisphereLight(0xbfdbfe, 0x78553a, 0.92);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfff2d6, 1.7);
    this.dirLight.position.set(16, 28, 14);
    this.dirLight.castShadow = !this.isSoftwareGl && this.save.settings.shadowsEnabled;
    const shadowRes = Math.min(window.innerWidth, window.innerHeight) < 768 ? 512 : 1024;
    this.dirLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 90;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-12, 10, -18);
    this.scene.add(rimLight);

    for (let i = 0; i < 6; i++) {
      const chunk = createRoadChunk(this.textures, i);
      chunk.position.z = 20 - i * CHUNK_LENGTH;
      this.roadChunks.push(chunk);
      this.scene.add(chunk);
    }

    this.mountains = buildMountainsBackdrop();
    this.scene.add(this.mountains);

    this.copRig = buildCopRig();
    this.copRig.root.position.set(1.2, 0, -14);
    this.scene.add(this.copRig.root);

    this.copShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
      })
    );
    this.copShadow.rotation.x = -Math.PI / 2;
    this.copShadow.position.y = 0.03;
    this.scene.add(this.copShadow);

    // Intro-only Goat, Train & City Bus
    this.introGoat = buildCharacterRig('goat', 'skin_default', 'hat_none', 'board_carpet');
    this.introGoat.root.visible = false;
    this.scene.add(this.introGoat.root);

    const trainBuilt = buildObstacleMesh('train', this.textures);
    this.introTrain = trainBuilt.group;
    this.introTrain.visible = false;
    this.scene.add(this.introTrain);

    const busBuilt = buildObstacleMesh('bus', this.textures);
    this.introBus = busBuilt.group;
    this.introBus.visible = false;
    this.scene.add(this.introBus);

    // 10,000m PS5 & GTA 6 Prize Stage Set
    this.prizeStage = buildPrizeStageSet(this.textures);
    this.prizeStage.group.visible = false;
    this.scene.add(this.prizeStage.group);

    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      })
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.y = 0.03;
    this.scene.add(this.playerShadow);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public buildPlayerRig(): void {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    const charId = this.previewCharId || this.save.equippedCharacter;
    this.playerRig = buildCharacterRig(
      charId,
      this.save.equippedSkin,
      this.save.equippedHat,
      this.save.equippedSurfboard
    );
    this.playerRig.root.position.set(this.playerX, this.playerY, 0);
    this.scene.add(this.playerRig.root);
  }

  private initParticles(): void {
    const geo = new THREE.OctahedronGeometry(0.14);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 });
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 8): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life <= 0) {
        p.life = 0.45 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.vx = (Math.random() - 0.5) * 6;
        p.vy = 2 + Math.random() * 4.5;
        p.vz = (Math.random() - 0.5) * 6;
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(1);
        p.mesh.visible = true;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  private initAmbientMenuTraffic(): void {
    const kinds: ObstacleKind[] = ['rickshaw', 'car', 'bus', 'train'];
    kinds.forEach((k, idx) => {
      const built = buildObstacleMesh(k, this.textures);
      const laneX =
        idx === 0
          ? -LANE_WIDTH
          : idx === 1
          ? 0
          : idx === 2
          ? LANE_WIDTH
          : -LANE_WIDTH * 1.15;
      const z = -22 - idx * 28;
      built.group.position.set(laneX, 0, z);
      built.group.rotation.y = laneX > 0 ? Math.PI : 0;
      this.scene.add(built.group);
      this.ambientCars.push({
        group: built.group,
        laneX,
        z,
        speed: idx === 3 ? 15 : laneX > 0 ? 11 : -10,
      });
    });
  }

  public syncSettings(nextSave: SaveData): void {
    const needRebuild =
      this.save.equippedCharacter !== nextSave.equippedCharacter ||
      this.save.equippedSkin !== nextSave.equippedSkin ||
      this.save.equippedHat !== nextSave.equippedHat ||
      this.save.equippedSurfboard !== nextSave.equippedSurfboard;

    this.save = nextSave;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && nextSave.settings.shadowsEnabled;
    this.dirLight.castShadow = !this.isSoftwareGl && nextSave.settings.shadowsEnabled;

    soundEngine.setSettings(
      nextSave.settings.sfxEnabled,
      nextSave.settings.musicEnabled,
      nextSave.settings.sfxVolume ?? 0.85,
      nextSave.settings.musicVolume ?? 0.7
    );
    voiceEngine.setSettings(
      nextSave.settings.voiceEnabled ?? true,
      nextSave.settings.voiceVolume ?? 0.95
    );

    if (needRebuild && !this.previewCharId) {
      this.buildPlayerRig();
    }
  }

  public startIntro(unlockAudio = true): void {
    if (unlockAudio) soundEngine.unlock();
    this.phase = 'intro';
    this.introStage = 'sleeping';
    this.introTimer = 0;
    this.introShowLogo = false;
    this.introSpokenStages.clear();

    this.clearGameplayEntities();
    this.prizeStage.group.visible = false;
    this.skyDome.visible = true;
    (this.scene.background as THREE.Color).setHex(0x93c5fd);
    (this.scene.fog as THREE.Fog).color.setHex(0xcbe4f9);
    this.playerRig.root.visible = false;
    this.playerShadow.visible = false;
    this.ambientCars.forEach((c) => (c.group.visible = false));

    this.introGoat.root.visible = true;
    if (this.introGoat.sandwichProp) this.introGoat.sandwichProp.visible = false;
    this.introTrain.visible = true;
    this.introTrain.position.set(-22, 0, -21);
    this.introTrain.rotation.y = Math.PI / 2;
    this.introBus.visible = true;
    this.introBus.position.set(22, 0, -17);
    this.introBus.rotation.y = -Math.PI / 2;

    this.copRig.root.visible = true;
    this.copShadow.visible = true;
    this.copRig.sandwichProp.visible = true;
    this.copRig.root.position.set(3.6, 0, -4);
    this.copRig.root.rotation.y = -0.35;

    soundEngine.setMusicMode('intro');
    voiceEngine.prefetchLine('cop', 'HEY! MY EXTRA-CHEESE SANDWICH! STOP THAT GOAT!');
    voiceEngine.prefetchLine('goat', 'Maaaa! Goat Surfers!');
    this.emitHud();
  }

  public skipIntro(): void {
    if (this.phase !== 'intro') return;
    voiceEngine.stopAll();
    this.introGoat.root.visible = false;
    this.introTrain.visible = false;
    this.introBus.visible = false;
    this.copRig.sandwichProp.visible = false;
    this.playerRig.root.visible = true;
    this.playerShadow.visible = true;
    this.returnToMenu();
    this.onIntroComplete();
  }

  public setPreviewCharacter(charId: CharacterId | null, specialMode = false): void {
    this.previewCharId = charId;
    this.previewSpecialMode = specialMode;
    this.idleReaction = specialMode ? 'dance' : 'look';
    this.buildPlayerRig();
  }

  public startRun(): void {
    soundEngine.unlock();
    voiceEngine.stopAll();
    this.previewCharId = null;
    this.previewSpecialMode = false;
    this.introGoat.root.visible = false;
    this.introTrain.visible = false;
    this.introBus.visible = false;
    this.copRig.sandwichProp.visible = false;
    this.buildPlayerRig();
    this.playerRig.root.visible = true;
    this.playerShadow.visible = true;
    if (this.playerRig.sandwichProp) this.playerRig.sandwichProp.visible = false;

    this.ambientCars.forEach((c) => (c.group.visible = false));
    this.prizeStage.group.visible = false;

    this.roadChunks.forEach((c, i) => {
      c.visible = true;
      c.position.z = 20 - i * CHUNK_LENGTH;
    });
    this.mountains.visible = true;
    this.skyDome.visible = true;
    (this.scene.background as THREE.Color).setHex(0x93c5fd);
    (this.scene.fog as THREE.Fog).color.setHex(0xcbe4f9);

    this.clearGameplayEntities();

    this.phase = 'playing';
    this.targetLane = 0;
    this.lastSafeLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.wasGrounded = true;
    this.groundY = 0;
    this.slideTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.camRoll = 0;
    this.animState = 'run';
    this.animStateTime = 0;
    this.playerRig.root.rotation.set(0, Math.PI, 0);

    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.speed = 18;
    this.runJumps = 0;
    this.runEscapes = 0;
    this.nextSpawnZ = -36;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.crashReason = '';
    this.newHighScore = false;
    this.usedAdReviveThisRun = false;

    this.magnetTimer = 0;
    this.shieldTimer = 0;
    this.boostTimer = 0;
    this.surfboardTimer = 0;
    this.invulnTimer = 0;

    this.copProximity = 0.88;
    this.copSpeech = 'STOP! THAT SANDWICH HAD EXTRA CHEESE!';
    this.copSpeechTimer = 2.8;
    this.charReplySpeech = null;
    this.charReplyTimer = 0;
    this.pendingReplyText = null;
    this.pendingReplyTimer = 0;
    this.copTripTimer = 0;
    this.stumbleActive = false;
    this.stumbleRecoveryTimer = 0;
    this.nextCopLineTimer = 4.2;

    this.triggered10kThisRun = false;
    this.event10kStage = 'inactive';
    this.event10kSpeaker = null;
    this.event10kSubtitle = null;
    this.showPrizeSignup = false;

    // Spawn an immediate welcome trail of gold coins + cash stack right ahead!
    for (let i = 0; i < 6; i++) {
      this.createCoin(0, 0.88, -10 - i * 2.1);
    }
    this.createCashStack(0, 1.05, -24);

    // Pre-populate the horizon immediately with endless patterns including oncoming buses!
    while (this.nextSpawnZ > -140) {
      this.spawnPattern(this.nextSpawnZ);
    }

    soundEngine.playPoliceWhistle();
    voiceEngine.unlock();
    voiceEngine.warmUpRunLines(this.save.equippedCharacter);
    voiceEngine.speak('cop', 'STOP! THAT SANDWICH HAD EXTRA CHEESE!', {
      priority: 'high',
      tag: 'cop_start',
    });
    soundEngine.setMusicMode('run');
    this.emitHud();
  }

  public reviveAfterAd(): void {
    if (this.phase !== 'gameover') return;
    this.usedAdReviveThisRun = true;
    this.phase = 'playing';
    this.animState = 'run';
    this.animStateTime = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.invulnTimer = 3.2;
    this.shieldTimer = 3.2;
    this.stumbleActive = false;
    this.copProximity = 0.45;
    this.copSpeech = 'WAIT! HOW DID YOU REVIVE?!';
    this.copSpeechTimer = 2.6;

    // Clear nearby obstacles so revival is completely safe!
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      if (this.obstacles[i].z > -28 && this.obstacles[i].z < 12) {
        this.scene.remove(this.obstacles[i].group);
        this.obstacles.splice(i, 1);
      }
    }

    soundEngine.playPowerup();
    voiceEngine.speakPowerup(this.save.equippedCharacter);
    soundEngine.setMusicMode('run');
    this.emitHud();
  }

  public returnToMenu(): void {
    voiceEngine.stopAll();
    this.clearGameplayEntities();
    this.phase = 'menu';
    this.previewCharId = null;
    this.previewSpecialMode = false;
    this.introGoat.root.visible = false;
    this.introTrain.visible = false;
    this.copRig.sandwichProp.visible = false;
    this.prizeStage.group.visible = false;

    this.roadChunks.forEach((c, i) => {
      c.visible = true;
      c.position.z = 20 - i * CHUNK_LENGTH;
    });
    this.mountains.visible = true;
    this.skyDome.visible = true;
    (this.scene.background as THREE.Color).setHex(0x93c5fd);
    (this.scene.fog as THREE.Fog).color.setHex(0xcbe4f9);
    this.ambientCars.forEach((c) => (c.group.visible = true));

    this.playerX = 0;
    this.playerY = 0;
    this.playerRig.root.visible = true;
    this.playerShadow.visible = true;
    this.playerRig.root.position.set(0, 0, 0);
    this.playerRig.root.rotation.set(0, 0, 0);
    this.animState = 'idle';
    this.buildPlayerRig();

    soundEngine.setMusicMode('menu');
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      voiceEngine.stopAll();
      soundEngine.setMusicMode('menu');
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      soundEngine.setMusicMode('run');
      this.emitHud();
    }
  }

  public continueAfter10k(bonusCoins = 250): void {
    if (this.phase !== 'event10k') return;
    voiceEngine.stopAll();
    this.prizeStage.group.visible = false;
    if (this.playerRig.sandwichProp) this.playerRig.sandwichProp.visible = false;

    this.roadChunks.forEach((c, i) => {
      c.visible = true;
      c.position.z = 20 - i * CHUNK_LENGTH;
    });
    this.mountains.visible = true;
    this.skyDome.visible = true;
    (this.scene.background as THREE.Color).setHex(0x93c5fd);
    (this.scene.fog as THREE.Fog).color.setHex(0xcbe4f9);

    this.clearGameplayEntities();
    this.distance = 10050;
    this.runCoins += bonusCoins;
    this.lastSafeLane = 0;
    this.nextSpawnZ = -48;
    while (this.nextSpawnZ > -140) {
      this.spawnPattern(this.nextSpawnZ);
    }
    this.playerX = 0;
    this.targetLane = 0;
    this.playerY = 0;
    this.playerRig.root.position.set(0, 0, 0);
    this.playerRig.root.rotation.set(0, Math.PI, 0);
    this.invulnTimer = 3.0;
    this.shieldTimer = Math.max(this.shieldTimer, 5.0);
    this.phase = 'playing';
    this.animState = 'run';
    this.event10kStage = 'inactive';
    this.showPrizeSignup = false;
    this.event10kSubtitle = null;
    this.event10kSpeaker = null;
    soundEngine.setMusicMode('run');
    this.emitHud();
  }

  public finishAfter10k(bonusCoins = 0): void {
    this.runCoins += bonusCoins;
    this.endRun('Unlocked the 10,000m PS5 & GTA 6 Prize Vault! 🏆');
  }

  public moveLeft(): void {
    if (this.phase !== 'playing') return;
    if (this.targetLane > -1) {
      this.targetLane -= 1;
      soundEngine.playLaneSwap();
    }
  }

  public moveRight(): void {
    if (this.phase !== 'playing') return;
    if (this.targetLane < 1) {
      this.targetLane += 1;
      soundEngine.playLaneSwap();
    }
  }

  public jump(): void {
    if (this.phase !== 'playing') return;
    this.jumpBufferTimer = 0.14;
  }

  public slide(): void {
    if (this.phase !== 'playing') return;
    if (!this.isGrounded) {
      this.playerVy = Math.min(this.playerVy, -28);
    }
    this.slideTimer = 0.68;
    this.animState = 'slide';
    this.animStateTime = 0;
    soundEngine.playSlide();
  }

  public activateSurfboard(): boolean {
    if (this.phase !== 'playing' || this.surfboardTimer > 0 || this.save.surfboardStock <= 0) {
      return false;
    }
    this.surfboardMax = 14;
    this.surfboardTimer = this.surfboardMax;
    soundEngine.playSurfboard();
    voiceEngine.speakPowerup(this.save.equippedCharacter);
    this.spawnBurst(this.playerX, this.playerY + 0.6, 0, 0x06b6d4, 12);
    this.emitHud();
    return true;
  }

  private clearGameplayEntities(): void {
    this.obstacles.forEach((o) => this.scene.remove(o.group));
    this.coins.forEach((c) => this.scene.remove(c.mesh));
    this.powerups.forEach((p) => this.scene.remove(p.group));
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];
  }

  private spawnPattern(baseZ: number): void {
    const laneChoices = [-1, 0, 1];
    // Guarantee safe lane is at most 1 lane-switch away from previous wave's safe lane
    const reachableSafeLanes = laneChoices.filter((l) => Math.abs(l - this.lastSafeLane) <= 1);
    const pickSafeLane = () =>
      reachableSafeLanes[Math.floor(Math.random() * reachableSafeLanes.length)];

    // Dynamic spacing scales with player speed so every pattern has clean reaction time
    const minGap = Math.max(28, this.speed * 1.18);
    const roll = Math.random();

    if (roll < 0.26) {
      // Fair Oncoming Moving Traffic (Bus + Taxi/Car) with Guaranteed Safe Money Lane!
      const safeLane = pickSafeLane();
      this.lastSafeLane = safeLane;
      let playedHorn = false;
      for (const l of laneChoices) {
        if (l !== safeLane) {
          const kind: ObstacleKind = Math.random() > 0.4 ? 'bus' : 'car';
          const movingVeh = this.createObstacle(kind, l, baseZ - Math.random() * 2.5);
          movingVeh.speedZ = 6 + Math.random() * 3.5;
          if (!playedHorn) {
            soundEngine.playBusHorn();
            playedHorn = true;
          }
        }
      }
      for (let i = 0; i < 7; i++) {
        this.createCoin(safeLane, 0.88 + Math.sin(i * 0.7) * 0.35, baseZ + 5 - i * 2.2);
      }
      this.createCashStack(safeLane, 1.08, baseZ - 11);
      this.nextSpawnZ = baseZ - (minGap + 6);
    } else if (roll < 0.48) {
      // Ramp Bus (Climb onto roof to surf above traffic!) + Balanced Oncoming Car/Bus + Clear Lane!
      const clearLane = pickSafeLane();
      this.lastSafeLane = clearLane;
      const remaining = laneChoices.filter((l) => l !== clearLane);
      const busLane = remaining[Math.floor(Math.random() * remaining.length)];
      const otherLane = remaining.find((l) => l !== busLane) ?? 0;

      this.createObstacle('ramp_bus', busLane, baseZ);
      for (let i = 0; i < 5; i++) {
        this.createCoin(busLane, 3.72, baseZ + 1.4 - i * 1.9);
      }
      this.createCashStack(busLane, 3.85, baseZ - 8.5);

      const oncomingVeh = this.createObstacle(
        Math.random() > 0.4 ? 'car' : 'bus',
        otherLane,
        baseZ - 4
      );
      oncomingVeh.speedZ = 6.5 + Math.random() * 3;

      for (let i = 0; i < 6; i++) {
        this.createCoin(clearLane, 0.88, baseZ + 4 - i * 2.2);
      }
      this.nextSpawnZ = baseZ - (minGap + 5);
    } else if (roll < 0.66) {
      // Ramp Train + Stationary Crate/Sign + Roof Money & Clear Lane Coins!
      const clearLane = pickSafeLane();
      this.lastSafeLane = clearLane;
      const remaining = laneChoices.filter((l) => l !== clearLane);
      const trainLane = remaining[Math.floor(Math.random() * remaining.length)];
      const otherLane = remaining.find((l) => l !== trainLane) ?? 0;

      this.createObstacle('ramp_train', trainLane, baseZ);
      for (let i = 0; i < 5; i++) {
        this.createCoin(trainLane, 3.65, baseZ + 1.5 - i * 2.0);
      }
      this.createCashStack(trainLane, 3.8, baseZ - 9);

      this.createObstacle(Math.random() > 0.5 ? 'crates' : 'road_sign', otherLane, baseZ - 2);
      for (let i = 0; i < 6; i++) {
        this.createCoin(clearLane, 0.88, baseZ + 3 - i * 2.2);
      }
      this.createCashStack(clearLane, 1.08, baseZ - 11);
      this.nextSpawnZ = baseZ - (minGap + 3);
    } else if (roll < 0.83) {
      // Jump & Slide Skill Course + Money Stacks in all 3 lanes!
      const l3 = pickSafeLane();
      this.lastSafeLane = l3;
      const remaining = laneChoices.filter((l) => l !== l3);
      const l1 = remaining[0];
      const l2 = remaining[1];
      const lowPool: ObstacleKind[] = ['barrier_low', 'barrels', 'crates', 'road_sign'];
      this.createObstacle(lowPool[Math.floor(Math.random() * lowPool.length)], l1, baseZ);
      this.createObstacle('barrier_high', l2, baseZ);
      for (let i = -2; i <= 2; i++) {
        if (i === 0) this.createCashStack(l1, 2.55, baseZ);
        else this.createCoin(l1, 2.45 - Math.abs(i) * 0.42, baseZ + i * 1.45);
      }
      for (let i = -2; i <= 2; i++) {
        this.createCoin(l2, 0.65, baseZ + i * 1.55);
      }
      for (let i = 0; i < 4; i++) {
        this.createCoin(l3, 0.9, baseZ + 3 - i * 2.1);
      }
      this.createCashStack(l3, 1.08, baseZ - 6);
      this.nextSpawnZ = baseZ - Math.max(24, minGap - 3);
    } else {
      // Realistic City Traffic: Moving Bus + Taxi/Rickshaw/Truck + Clear Money Escape Lane!
      const l3 = pickSafeLane();
      this.lastSafeLane = l3;
      const remaining = laneChoices.filter((l) => l !== l3);
      const l1 = remaining[0];
      const l2 = remaining[1];
      const movingBus = this.createObstacle(
        Math.random() > 0.35 ? 'bus' : 'car',
        l1,
        baseZ - 5
      );
      movingBus.speedZ = 7 + Math.random() * 2.5;
      soundEngine.playBusHorn();
      const sideChoices: ObstacleKind[] = ['car', 'rickshaw', 'truck'];
      const sideVeh = this.createObstacle(
        sideChoices[Math.floor(Math.random() * sideChoices.length)],
        l2,
        baseZ
      );
      sideVeh.speedZ = 6 + Math.random() * 2.5;
      for (let i = 0; i < 6; i++) {
        this.createCoin(l3, 0.88 + (i % 2) * 0.4, baseZ + 4 - i * 2.1);
      }
      this.createCashStack(l3, 1.1, baseZ - 9);
      this.nextSpawnZ = baseZ - (minGap + 5);
    }

    if (Math.random() < 0.28) {
      const types: PowerupType[] = ['magnet', 'shield', 'boost'];
      const type = types[Math.floor(Math.random() * types.length)];
      const pLane = this.lastSafeLane;
      const mesh = buildPowerupMesh(type);
      mesh.position.set(pLane * LANE_WIDTH, 1.1, baseZ - 12);
      this.scene.add(mesh);
      this.powerups.push({ group: mesh, type, lane: pLane, z: baseZ - 12, collected: false });
    }
  }

  private createObstacle(kind: ObstacleKind, lane: number, z: number): ObstacleInstance {
    const built = buildObstacleMesh(kind, this.textures);
    built.group.position.set(lane * LANE_WIDTH, 0, z);
    this.scene.add(built.group);
    const obs: ObstacleInstance = {
      group: built.group,
      kind,
      lane,
      z,
      width: built.width,
      height: built.height,
      length: built.length,
      minY: built.minY,
      roofY: built.roofY,
      hasRamp: built.hasRamp,
      speedZ: 0,
      hit: false,
      jumpedScored: false,
    };
    this.obstacles.push(obs);
    return obs;
  }

  private createCoin(lane: number, y: number, z: number): void {
    const mesh = buildCoinMesh();
    mesh.position.set(lane * LANE_WIDTH, y, z);
    this.scene.add(mesh);
    this.coins.push({ mesh, lane, baseY: y, z, value: 1, isCash: false, collected: false });
  }

  private createCashStack(lane: number, y: number, z: number): void {
    const mesh = buildMoneyStackMesh();
    mesh.position.set(lane * LANE_WIDTH, y, z);
    this.scene.add(mesh);
    this.coins.push({ mesh, lane, baseY: y, z, value: 5, isCash: true, collected: false });
  }

  private begin10kEvent(): void {
    const charId = this.save.equippedCharacter;

    this.triggered10kThisRun = true;
    this.phase = 'event10k';
    this.event10kStage = 'slowdown';
    this.event10kTimer = 0;
    this.eventStageTriggered.clear();
    this.showPrizeSignup = false;
    this.event10kSpeaker = 'ANNOUNCER';
    this.event10kSubtitle = '10,000 METERS! GRAND PRIZE VAULT UNLOCKED!';
    this.on10kReached();

    this.clearGameplayEntities();
    this.roadChunks.forEach((c) => (c.visible = false));
    this.mountains.visible = false;
    this.skyDome.visible = false;
    this.prizeStage.group.visible = true;
    this.copRig.root.visible = false;
    this.copShadow.visible = false;
    this.playerRig.magnetRing.visible = false;
    this.playerRig.shieldAura.visible = false;
    this.playerRig.surfboard.visible = false;

    (this.scene.background as THREE.Color).setHex(0x0f172a);
    (this.scene.fog as THREE.Fog).color.setHex(0x1e1b4b);

    this.playerX = 0;
    this.playerY = 0.04;
    this.playerRig.root.position.set(0, 0.04, -3);
    this.playerRig.root.rotation.set(0, Math.PI, 0);

    voiceEngine.stopAll();
    voiceEngine.warmUp10kEvent(charId);
    soundEngine.playIntroFanfare();
    soundEngine.setMusicMode('beach');
    this.emitHud();
  }

  private endRun(reason: string): void {
    this.phase = 'gameover';
    this.crashReason = reason;
    this.animState = 'crash';
    this.animStateTime = 0;
    this.shakeIntensity = 0.65;
    this.hitstopTimer = 0.06;

    this.copRig.root.visible = true;
    this.copShadow.visible = true;
    this.copProximity = 1.0;
    this.copSpeech = 'GOTCHA! YOU OWE ME A NEW UNIFORM!';
    soundEngine.playPoliceWhistle();
    soundEngine.playCrash();
    voiceEngine.speakCrash(this.save.equippedCharacter);
    soundEngine.setMusicMode('menu');

    const finalScore = Math.floor(this.score);
    this.newHighScore = finalScore > this.save.highScore;
    this.emitHud();

    this.onRunEnd({
      distance: Math.floor(this.distance),
      score: finalScore,
      coins: this.runCoins,
      jumps: this.runJumps,
      escapes: this.runEscapes,
      reached10k: this.triggered10kThisRun,
      crashReason: reason,
      canReviveWithAd: !this.usedAdReviveThisRun && !this.triggered10kThisRun,
    });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.totalTime += dt;
    this.animStateTime += dt;
    if (this.coinFlashTimer > 0) this.coinFlashTimer -= dt;

    if (this.phase === 'intro') {
      this.updateIntro(dt);
    } else if (this.phase === 'menu') {
      this.updateMenuScene(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else if (this.phase === 'event10k') {
      this.update10kEvent(dt);
    } else if (this.phase === 'gameover') {
      this.updateGameOver(dt);
    }

    this.updateParticles(dt);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      if (this.phase === 'playing' || this.phase === 'event10k' || this.phase === 'intro') {
        this.emitHud();
      }
    }
  }

  private updateIntro(dt: number): void {
    this.introTimer += dt;
    const t = this.introTimer;

    // 5-beat 7.6s Cool Action-Comedy Opening Cutscene!
    if (t < 1.55) {
      this.introStage = 'sleeping';
      const p = t / 1.55;
      if (!this.introSpokenStages.has('sleeping')) {
        this.introSpokenStages.add('sleeping');
        soundEngine.playSnore();
      }
      this.copRig.root.position.set(3.4, 0, -4);
      this.copRig.root.rotation.y = -0.5;
      animateCopRig(this.copRig, 'sleep', this.totalTime);

      // Background express bus glides past Bazaar Road
      this.introBus.visible = true;
      this.introBus.position.set(THREE.MathUtils.lerp(-18, 18, p), 0, -24);
      this.introBus.rotation.y = Math.PI / 2;

      this.introGoat.root.position.set(-2.5, 0, -14);
      this.introGoat.root.rotation.y = 0.25;
      animateCharacterRig(this.introGoat, 'run', this.totalTime, t, 'look', false, 0);

      // Swooping crane shot down onto sleeping officer
      this.camera.position.set(THREE.MathUtils.lerp(7.5, 5.2, p), THREE.MathUtils.lerp(4.4, 2.0, p), 1.8);
      _camTarget.set(2.5, 0.95, -4);
      this.camera.lookAt(_camTarget);
    } else if (t < 2.85) {
      this.introStage = 'steal';
      const p = (t - 1.55) / 1.3;
      if (!this.introSpokenStages.has('steal')) {
        this.introSpokenStages.add('steal');
        soundEngine.playGoatScream();
      }
      if (p > 0.48 && this.copRig.sandwichProp.visible) {
        this.copRig.sandwichProp.visible = false;
        if (this.introGoat.sandwichProp) this.introGoat.sandwichProp.visible = true;
        this.spawnBurst(3.1, 1.3, -3.8, 0xfacc15, 12);
      }
      const gx = THREE.MathUtils.lerp(-1.2, 3.0, Math.min(1, p * 1.45));
      const gz = THREE.MathUtils.lerp(-12, -3.5, Math.min(1, p * 1.45));
      this.introGoat.root.position.set(gx, 0, gz);
      this.introGoat.root.rotation.y = 0.55;
      animateCharacterRig(this.introGoat, 'run', this.totalTime * 1.25, t, 'look', false, 0);
      animateCopRig(this.copRig, p > 0.52 ? 'wake' : 'sleep', this.totalTime);

      this.camera.position.set(4.3, 2.15, 2.0);
      _camTarget.set(gx * 0.5 + 1.5, 1.15, -4);
      this.camera.lookAt(_camTarget);
    } else if (t < 4.45) {
      this.introStage = 'chase';
      const p = (t - 2.85) / 1.6;
      if (!this.introSpokenStages.has('chase')) {
        this.introSpokenStages.add('chase');
        soundEngine.playPoliceWhistle();
        voiceEngine.speak('cop', 'HEY! MY EXTRA-CHEESE SANDWICH! STOP THAT GOAT!', {
          priority: 'high',
          tag: 'intro_cop',
        });
      }
      const gz = THREE.MathUtils.lerp(-3.5, -14, p);
      this.introGoat.root.position.set(0, 0, gz);
      this.introGoat.root.rotation.y = Math.PI;
      animateCharacterRig(this.introGoat, 'run', this.totalTime * 1.35, t, 'look', false, 0);

      this.copRig.root.position.set(0.45, 0, gz + 3.2);
      this.copRig.root.rotation.y = Math.PI;
      animateCopRig(this.copRig, 'chase', this.totalTime, 0, voiceEngine.getMouthActivity('cop', this.totalTime));

      // Speed burst trail behind goat
      if (Math.random() < 0.35) this.spawnBurst(0, 0.3, gz + 0.6, 0xfacc15, 1);

      this.camera.position.set(2.9, 2.1, gz + 6.2);
      _camTarget.set(0, 1.2, gz);
      this.camera.lookAt(_camTarget);
    } else if (t < 6.05) {
      this.introStage = 'train_jump';
      const p = (t - 4.45) / 1.6;
      if (!this.introSpokenStages.has('train_jump')) {
        this.introSpokenStages.add('train_jump');
        soundEngine.playBusHorn();
        soundEngine.playTrainHorn();
        soundEngine.playJump('goat');
        this.spawnBurst(0, 1.6, -15, 0x38bdf8, 12);
      }
      // Express Bus + Express Train roar across intersection in opposite directions!
      this.introBus.visible = true;
      this.introBus.position.set(THREE.MathUtils.lerp(15, -15, p), 0, -17.5);
      this.introBus.rotation.y = -Math.PI / 2;

      this.introTrain.visible = true;
      this.introTrain.position.set(THREE.MathUtils.lerp(-16, 16, p), 0, -21.5);
      this.introTrain.rotation.y = Math.PI / 2;

      const jumpY = Math.sin(p * Math.PI) * 5.0;
      const gz = THREE.MathUtils.lerp(-14, -24, p);
      this.introGoat.root.position.set(0, jumpY, gz);
      this.introGoat.root.rotation.set(p * Math.PI * 2, 0, 0); // 360° mid-air flip!
      animateCharacterRig(this.introGoat, 'jump', this.totalTime, t - 4.45, 'look', false, 0);

      this.copRig.root.position.set(0.3, 0, -13.5);
      animateCopRig(this.copRig, 'trip', this.totalTime, p);

      this.camera.position.set(1.6, 2.5, -11.5);
      _camTarget.set(0, 2.2, -19.5);
      this.camera.lookAt(_camTarget);
    } else if (t < 7.6) {
      this.introStage = 'logo_pose';
      this.introShowLogo = true;
      if (!this.introSpokenStages.has('logo_pose')) {
        this.introSpokenStages.add('logo_pose');
        soundEngine.playIntroFanfare();
        voiceEngine.speak('goat', 'Maaaa! Goat Surfers!', { priority: 'high', tag: 'intro_goat' });
        this.spawnBurst(0, 2.2, -2.5, 0xfacc15, 20);
        this.spawnBurst(0, 2.0, -2.5, 0x22c55e, 14);
      }
      this.introTrain.visible = false;
      this.introBus.visible = false;
      this.introGoat.root.position.set(0, 0, -2.2);
      this.introGoat.root.rotation.set(0, 0, 0);
      animateCharacterRig(
        this.introGoat,
        'idle',
        this.totalTime,
        t - 6.05,
        'stare',
        false,
        0,
        voiceEngine.getMouthActivity('goat', this.totalTime)
      );

      this.camera.position.set(0, 1.65, 2.5);
      _camTarget.set(0, 1.35, -2.2);
      this.camera.lookAt(_camTarget);
    } else {
      this.skipIntro();
    }
  }

  private updateMenuScene(dt: number): void {
    this.idleTimer += dt;
    if (this.idleTimer > 3.2) {
      this.idleTimer = 0;
      const reactions: IdleReaction[] = this.previewSpecialMode
        ? ['dance', 'scream', 'stare']
        : ['look', 'scratch', 'scream', 'dance', 'stare'];
      this.idleReaction = reactions[Math.floor(Math.random() * reactions.length)];
      if (this.idleReaction === 'scream' && !this.previewCharId) {
        soundEngine.playCharacterReaction(this.save.equippedCharacter);
      }
    }

    this.playerRig.root.position.set(0, 0, 0);
    if (this.previewCharId) {
      this.playerRig.root.rotation.y = Math.sin(this.totalTime * 0.9) * 0.45;
    } else {
      this.playerRig.root.rotation.y = Math.sin(this.totalTime * 0.5) * 0.14;
    }

    const mouthOpen = voiceEngine.getMouthActivity(this.save.equippedCharacter, this.totalTime);
    animateCharacterRig(
      this.playerRig,
      'idle',
      this.totalTime,
      this.animStateTime,
      this.idleReaction,
      false,
      0,
      mouthOpen
    );
    this.playerShadow.position.set(0, 0.03, 0);

    // Police officer chasing/pacing in background
    this.copRig.root.visible = !this.previewCharId;
    this.copShadow.visible = !this.previewCharId;
    const copX = Math.sin(this.totalTime * 1.1) * 3.0;
    this.copRig.root.position.set(copX, 0, -14);
    this.copRig.root.rotation.y = Math.cos(this.totalTime * 1.1) > 0 ? 0.5 : -0.5;
    animateCopRig(this.copRig, 'menu', this.totalTime);
    this.copShadow.position.set(copX, 0.03, -14);

    for (const car of this.ambientCars) {
      car.z += car.speed * dt;
      if (car.z > 25) car.z = -110;
      if (car.z < -115) car.z = 22;
      car.group.position.z = car.z;
      const wheels = car.group.userData.wheels as THREE.Mesh[] | undefined;
      if (wheels) {
        for (const w of wheels) w.rotation.x += car.speed * dt * 0.8;
      }
    }

    const targetZ = this.previewCharId ? 4.8 : 5.4;
    const targetY = this.idleReaction === 'stare' ? 1.65 : 2.15;
    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      Math.sin(this.totalTime * 0.35) * 0.6,
      4,
      dt
    );
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 4, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 4, dt);
    _camTarget.set(0, 1.15, 0);
    this.camera.lookAt(_camTarget);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 55, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private updatePlaying(dt: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.surfboardTimer > 0) this.surfboardTimer = Math.max(0, this.surfboardTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    this.playerRig.magnetRing.visible = this.magnetTimer > 0;
    this.playerRig.shieldAura.visible = this.shieldTimer > 0 || this.invulnTimer > 0;

    const baseSpeed = 18 + Math.min(18, this.distance * 0.002);
    const boostMult = this.boostTimer > 0 ? 1.75 : 1.0;
    this.speed = baseSpeed * boostMult;

    const moveDist = this.speed * dt;
    this.distance += moveDist;
    const mult = this.save.powerupLevels.multiplier + (this.boostTimer > 0 ? 2 : 0);
    this.score += moveDist * mult;

    if (!this.triggered10kThisRun && this.distance >= 9650 && this.distance < 9675) {
      voiceEngine.warmUp10kEvent(this.save.equippedCharacter);
    }

    if (!this.triggered10kThisRun && this.distance >= 10000) {
      this.distance = 10000;
      this.begin10kEvent();
      return;
    }

    for (const chunk of this.roadChunks) {
      chunk.position.z += moveDist;
      if (chunk.position.z > 40) {
        chunk.position.z -= CHUNK_LENGTH * this.roadChunks.length;
      }
    }

    this.trailTimer += dt;
    if (this.trailTimer > 0.055 && (this.isGrounded || this.surfboardTimer > 0 || this.boostTimer > 0)) {
      this.trailTimer = 0;
      const trailId = this.save.equippedTrail;
      let col = 0xcbd5e1;
      if (this.boostTimer > 0 || trailId === 'trail_fire') col = 0xf97316;
      else if (trailId === 'trail_gold') col = 0xfacc15;
      else if (trailId === 'trail_rainbow') {
        const cols = [0xec4899, 0x06b6d4, 0xfacc15, 0x22c55e];
        col = cols[Math.floor(Math.random() * cols.length)];
      }
      this.spawnBurst(this.playerX, this.playerY + 0.15, 0.35, col, 1);
    }

    const targetX = this.targetLane * LANE_WIDTH;
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 18, dt);
    const vx = (this.playerX - prevX) / Math.max(dt, 0.001);
    this.playerRig.root.rotation.z = THREE.MathUtils.damp(
      this.playerRig.root.rotation.z,
      -vx * 0.025,
      14,
      dt
    );

    this.groundY = 0;
    for (const obs of this.obstacles) {
      const obsX = obs.lane * LANE_WIDTH;
      if (Math.abs(this.playerX - obsX) < obs.width * 0.6) {
        if (obs.hasRamp) {
          const carHalf = (obs.length - 4.4) / 2;
          const rampStartZ = obs.z + carHalf + 4.4;
          const rampEndZ = obs.z + carHalf;
          if (0 <= rampStartZ && 0 >= rampEndZ) {
            const frac = rampStartZ / 4.4;
            this.groundY = Math.max(this.groundY, frac * obs.roofY);
          } else if (0 < rampEndZ && 0 >= obs.z - carHalf) {
            this.groundY = Math.max(this.groundY, obs.roofY);
          }
        } else if (obs.roofY > 0 && Math.abs(obs.z) < obs.length * 0.52) {
          if (this.playerY >= obs.roofY - 0.55) {
            this.groundY = Math.max(this.groundY, obs.roofY);
          }
        }
      }
    }

    if (this.isGrounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      if (this.coyoteTimer > 0) {
        this.playerVy = 15.8;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.slideTimer = 0;
        this.animState = 'jump';
        this.animStateTime = 0;
        this.runJumps++;
        soundEngine.playJump(this.save.equippedCharacter);
        voiceEngine.speakJump(this.save.equippedCharacter);
      }
    }

    if (!this.isGrounded || this.playerY > this.groundY) {
      this.playerVy -= 42 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= this.groundY) {
        this.playerY = this.groundY;
        this.playerVy = 0;
        this.isGrounded = true;
        if (this.slideTimer <= 0) {
          this.animState = 'run';
          this.animStateTime = 0;
        }
      } else if (this.playerVy < -3 && this.slideTimer <= 0) {
        this.animState = 'fall';
      }
    } else {
      this.playerY = this.groundY;
      this.isGrounded = true;
    }

    if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0 && this.isGrounded) {
        this.animState = 'run';
        this.animStateTime = 0;
      }
    }

    if (!this.wasGrounded && this.isGrounded) {
      this.spawnBurst(this.playerX, this.playerY + 0.08, 0.15, 0xd6d3d1, 5);
    }
    this.wasGrounded = this.isGrounded;

    this.playerRig.root.position.set(this.playerX, this.playerY, 0);
    const charMouth = voiceEngine.getMouthActivity(this.save.equippedCharacter, this.totalTime);
    animateCharacterRig(
      this.playerRig,
      this.animState,
      this.totalTime,
      this.animStateTime,
      'look',
      this.surfboardTimer > 0 || this.boostTimer > 0,
      this.coinFlashTimer,
      charMouth
    );
    this.playerShadow.position.set(this.playerX, this.groundY + 0.03, 0);
    const shadowScale = Math.max(0.4, 1 - (this.playerY - this.groundY) * 0.16);
    this.playerShadow.scale.setScalar(shadowScale);

    this.nextSpawnZ += moveDist;
    while (this.nextSpawnZ > -140) {
      this.spawnPattern(this.nextSpawnZ);
    }

    const playerBottom = this.playerY;
    const playerTop = this.playerY + (this.slideTimer > 0 ? 0.72 : 1.68);
    const playerHalfW = 0.38;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      let effectiveSpeedZ = obs.speedZ;
      if (effectiveSpeedZ > 0) {
        // 1) Prevent oncoming vehicles from clipping through an obstacle directly ahead in same lane
        // 2) Anti-wall traffic brake: never let a moving vehicle slide beside two other blocked lanes
        const blockedOtherLanes = new Set<number>();
        for (let j = 0; j < this.obstacles.length; j++) {
          if (i === j) continue;
          const other = this.obstacles[j];
          if (other.lane === obs.lane && other.z > obs.z) {
            const minGap = (obs.length + other.length) * 0.5 + 2.8;
            if (other.z - obs.z < minGap) {
              effectiveSpeedZ = Math.min(effectiveSpeedZ, other.speedZ);
            }
          } else if (other.lane !== obs.lane) {
            const nextZ = obs.z + moveDist + effectiveSpeedZ * dt;
            const overlapBand = (obs.length + other.length) * 0.5 + 4.2;
            if (Math.abs(nextZ - (other.z + moveDist)) < overlapBand) {
              blockedOtherLanes.add(other.lane);
            }
          }
        }
        if (blockedOtherLanes.size >= 2) {
          effectiveSpeedZ = 0;
        }
      }
      obs.z += moveDist + effectiveSpeedZ * dt;
      obs.group.position.z = obs.z;

      // Spin wheels on moving buses, cars, trains & traffic
      if (effectiveSpeedZ > 0 && obs.group.userData.wheels) {
        const wheels = obs.group.userData.wheels as THREE.Mesh[];
        for (const w of wheels) w.rotation.x += effectiveSpeedZ * dt * 1.4;
      }

      if (obs.z > 22) {
        this.scene.remove(obs.group);
        this.obstacles.splice(i, 1);
        continue;
      }

      if (
        !obs.jumpedScored &&
        obs.z > 1.2 &&
        !this.isGrounded &&
        Math.abs(this.playerX - obs.lane * LANE_WIDTH) < 1.3
      ) {
        obs.jumpedScored = true;
        this.runJumps++;
      }

      if (obs.hit || this.invulnTimer > 0 || this.boostTimer > 0) continue;

      const obsX = obs.lane * LANE_WIDTH;
      const dx = Math.abs(this.playerX - obsX);
      const dz = Math.abs(obs.z);

      if (dx < obs.width * 0.5 + playerHalfW - 0.16 && dz < obs.length * 0.5 + 0.35) {
        const overlapsY = playerTop > obs.minY + 0.1 && playerBottom < obs.height - 0.18;

        if (obs.hasRamp && dx < obs.width * 0.56) {
          const carHalf = (obs.length - 4.4) / 2;
          if (obs.z + carHalf + 4.4 > 0 && obs.z + carHalf - 0.5 < 0) {
            continue;
          }
        }

        if (overlapsY) {
          obs.hit = true;
          if (this.shieldTimer > 0 || this.surfboardTimer > 0) {
            if (this.shieldTimer > 0) this.shieldTimer = 0;
            else this.surfboardTimer = 0;
            this.invulnTimer = 1.6;
            this.hitstopTimer = 0.05;
            this.shakeIntensity = 0.45;
            soundEngine.playShieldBreak();
            this.spawnBurst(this.playerX, this.playerY + 1, 0, 0x38bdf8, 16);
            this.scene.remove(obs.group);
            this.obstacles.splice(i, 1);
            continue;
          }

          if (dx > obs.width * 0.34 && !this.stumbleActive) {
            this.stumbleActive = true;
            this.stumbleRecoveryTimer = 6.5;
            this.copProximity = 0.94;
            this.shakeIntensity = 0.35;
            const line = OFFICER_LINES[Math.floor(Math.random() * OFFICER_LINES.length)];
            this.triggerCopLineWithReply(line);
            soundEngine.playPoliceWhistle();
          } else {
            const labelMap: Record<ObstacleKind, string> = {
              barrier_low: 'Tripped over a street barricade!',
              barrier_high: 'Clotheslined by a bazaar signboard!',
              barrels: 'Smashed into stacked oil barrels!',
              crates: 'Crashed into wooden construction crates!',
              road_sign: 'Clotheslined a caution road sign!',
              rickshaw: 'Rear-ended a speeding Auto-Rickshaw!',
              car: 'T-boned a speeding City Taxi!',
              truck: 'Stopped by a Jingle Truck ("HORN OK PLEASE")!',
              bus: 'Smashed straight into a City Express Bus!',
              ramp_bus: 'Clipped the side of a Ramp Bus!',
              train: 'Blocked by an Express Metro Train!',
              ramp_train: 'Slammed into the side of a Metro Train!',
              street_goat: 'Headbutted by a stubborn street goat!',
            };
            this.endRun(labelMap[obs.kind]);
            return;
          }
        }
      }
    }

    const magnetRange = this.magnetTimer > 0 ? 9.5 : 1.45;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += moveDist;
      c.mesh.rotation.y += 4.5 * dt;

      if (this.magnetTimer > 0 && c.z > -20 && c.z < 5) {
        _vec3.set(this.playerX, this.playerY + 0.9, 0);
        c.mesh.position.lerp(_vec3, Math.min(1, dt * 13));
        c.z = c.mesh.position.z;
      } else {
        c.mesh.position.set(
          c.lane * LANE_WIDTH,
          c.baseY + Math.sin(this.totalTime * 4 + i) * 0.12,
          c.z
        );
      }

      const distSq =
        Math.pow(c.mesh.position.x - this.playerX, 2) +
        Math.pow(c.mesh.position.y - (this.playerY + 0.85), 2) +
        Math.pow(c.mesh.position.z, 2);

      if (distSq < Math.pow(Math.min(magnetRange, 1.55), 2)) {
        this.runCoins += c.value;
        this.score += c.value * 15;
        this.coinFlashTimer = 0.25;
        if (c.isCash) {
          soundEngine.playPowerup();
          voiceEngine.speakCoin(this.save.equippedCharacter, true);
          this.spawnBurst(c.mesh.position.x, c.mesh.position.y, c.mesh.position.z, 0x22c55e, 10);
        } else {
          soundEngine.playCoin();
          if (this.runCoins % 12 === 0) {
            voiceEngine.speakCoin(this.save.equippedCharacter, false);
          }
          this.spawnBurst(c.mesh.position.x, c.mesh.position.y, c.mesh.position.z, 0xfacc15, 5);
        }
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
        continue;
      }

      if (c.z > 12) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.z += moveDist;
      p.group.position.z = p.z;
      p.group.position.y = 1.15 + Math.sin(this.totalTime * 5 + i) * 0.2;
      p.group.rotation.y += 3 * dt;

      const distSq =
        Math.pow(p.group.position.x - this.playerX, 2) +
        Math.pow(p.group.position.y - (this.playerY + 0.85), 2) +
        Math.pow(p.group.position.z, 2);

      if (distSq < 2.2) {
        if (p.type === 'magnet') {
          this.magnetMax = 6 + this.save.powerupLevels.magnet * 2;
          this.magnetTimer = this.magnetMax;
        } else if (p.type === 'shield') {
          this.shieldMax = 7.5 + this.save.powerupLevels.shield * 2.5;
          this.shieldTimer = this.shieldMax;
        } else {
          this.boostMax = 3.5 + this.save.powerupLevels.boost * 1.5;
          this.boostTimer = this.boostMax;
        }
        soundEngine.playPowerup();
        voiceEngine.speakPowerup(this.save.equippedCharacter);
        this.spawnBurst(p.group.position.x, p.group.position.y, 0, 0xf43f5e, 12);
        this.scene.remove(p.group);
        this.powerups.splice(i, 1);
        continue;
      }

      if (p.z > 12) {
        this.scene.remove(p.group);
        this.powerups.splice(i, 1);
      }
    }

    // Officer Chase + Character-Specific Voice Replies
    if (this.stumbleActive) {
      this.stumbleRecoveryTimer -= dt;
      if (this.stumbleRecoveryTimer <= 0) {
        this.stumbleActive = false;
        this.runEscapes++;
        this.copTripTimer = 1.8;
        this.triggerCopLineWithReply('MY KNEES ARE FINISHED!');
      }
    } else {
      this.copProximity = Math.max(0.12, this.copProximity - dt * 0.08);
    }

    if (this.copSpeechTimer > 0) {
      this.copSpeechTimer -= dt;
      if (this.copSpeechTimer <= 0) this.copSpeech = null;
    }

    if (this.pendingReplyTimer > 0) {
      this.pendingReplyTimer -= dt;
      if (this.pendingReplyTimer <= 0 && this.pendingReplyText) {
        this.charReplySpeech = this.pendingReplyText;
        this.charReplyTimer = 2.4;
        voiceEngine.speak(this.save.equippedCharacter, this.pendingReplyText, {
          priority: 'normal',
          cooldownMs: 2000,
          tag: 'char_reply',
        });
        this.pendingReplyText = null;
      }
    }

    if (this.charReplyTimer > 0) {
      this.charReplyTimer -= dt;
      if (this.charReplyTimer <= 0) this.charReplySpeech = null;
    }

    this.nextCopLineTimer -= dt;
    if (this.nextCopLineTimer <= 0) {
      this.nextCopLineTimer = 6.5 + Math.random() * 4.5;
      if (!this.copSpeech && !this.charReplySpeech) {
        const line = OFFICER_LINES[Math.floor(Math.random() * OFFICER_LINES.length)];
        this.triggerCopLineWithReply(line);
      }
    }

    const copZ = 2.2 + (1 - this.copProximity) * 5.8;
    const copX = THREE.MathUtils.damp(this.copRig.root.position.x, this.playerX, 5, dt);
    this.copRig.root.visible = copZ < 7.8;
    this.copShadow.visible = this.copRig.root.visible;
    this.copRig.root.position.set(copX, 0, copZ);
    this.copRig.root.rotation.y = Math.PI;
    this.copShadow.position.set(copX, 0.03, copZ);

    const copMouth = voiceEngine.getMouthActivity('cop', this.totalTime);
    if (this.copTripTimer > 0) {
      this.copTripTimer -= dt;
      animateCopRig(this.copRig, 'trip', this.totalTime, 1.8 - this.copTripTimer, copMouth);
    } else {
      animateCopRig(this.copRig, 'chase', this.totalTime, 0, copMouth);
    }

    if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;

    const strideBob =
      this.isGrounded && this.slideTimer <= 0 && this.surfboardTimer <= 0
        ? Math.sin(this.totalTime * 15) * 0.045
        : 0;
    const targetCamX = this.playerX * 0.58 + sx;
    const targetCamY = 3.85 + this.playerY * 0.55 + strideBob + sy;
    const targetCamZ = 7.4 + (this.boostTimer > 0 ? 1.1 : 0);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 10, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 10, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 8, dt);

    const targetFov = 58 + (this.speed - 18) * 0.5 + (this.boostTimer > 0 ? 8 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, Math.min(82, targetFov), 6, dt);
    this.camera.updateProjectionMatrix();

    _camTarget.set(this.playerX * 0.35, this.playerY + 1.45, -8);
    this.camera.lookAt(_camTarget);
    this.camRoll = THREE.MathUtils.damp(this.camRoll, -vx * 0.012, 10, dt);
    this.camera.rotation.z += this.camRoll;
  }

  private triggerCopLineWithReply(line: string): void {
    this.copSpeech = line;
    this.copSpeechTimer = 2.6;
    voiceEngine.speak('cop', line, { priority: 'normal', cooldownMs: 2500, tag: 'cop_line' });

    const charReplies = CHARACTER_COP_REPLIES[this.save.equippedCharacter];
    const pool = charReplies[line] || charReplies.default;
    this.pendingReplyText = pool[Math.floor(Math.random() * pool.length)];
    this.pendingReplyTimer = 1.85;
  }

  private update10kEvent(dt: number): void {
    this.event10kTimer += dt;
    const t = this.event10kTimer;
    const charId = this.save.equippedCharacter;
    const script = PRIZE_10K_SCRIPTS[charId];
    const charLabel =
      charId === 'goat'
        ? 'BAKRA BHAI'
        : charId === 'ronaldo'
        ? 'SIUUU-PERSTAR'
        : charId === 'messi'
        ? 'EL CABRA'
        : 'ISHOWZOOM';

    const fireOnce = (key: string, fn: () => void) => {
      if (!this.eventStageTriggered.has(key)) {
        this.eventStageTriggered.add(key);
        fn();
      }
    };

    // Animate spinning floating PS5 & GTA 6 collector prizes on their pedestals
    this.prizeStage.ps5Model.rotation.y = this.totalTime * 1.15;
    this.prizeStage.ps5Model.position.y = 2.35 + Math.sin(this.totalTime * 2.8) * 0.14;
    this.prizeStage.gta6Box.rotation.y = -this.totalTime * 1.25;
    this.prizeStage.gta6Box.position.y = 2.4 + Math.cos(this.totalTime * 2.8) * 0.14;
    this.prizeStage.spotlightRing.rotation.z = this.totalTime * 1.5;

    if (t < 1.5) {
      this.event10kStage = 'slowdown';
      this.event10kSpeaker = 'PRIZE VAULT';
      this.event10kSubtitle = '10,000 METERS! Entering the PS5 & GTA 6 Prize Stage...';
      fireOnce('firework1', () => {
        this.spawnBurst(-2.7, 3.2, -19.2, 0x38bdf8, 16);
        this.spawnBurst(2.7, 3.2, -19.2, 0xec4899, 16);
      });
    } else if (t < 3.6) {
      this.event10kStage = 'reveal';
      fireOnce('reveal', () => {
        this.event10kSpeaker = charLabel;
        this.event10kSubtitle = script.revealLine;
        voiceEngine.speak(charId, script.revealLine, { priority: 'high', tag: '10k_reveal' });
        soundEngine.playCharacterReaction(charId);
        this.spawnBurst(0, 3.5, -19.5, 0xfacc15, 22);
      });
    } else if (t < 5.4) {
      this.event10kStage = 'cop_cameo';
      fireOnce('cop_cameo', () => {
        this.copRig.root.visible = true;
        this.copShadow.visible = true;
        this.copRig.root.position.set(-2.3, 0.04, -15.4);
        this.copRig.root.rotation.y = Math.PI - 0.25;
        this.event10kSpeaker = 'INSPECTOR CHACHA';
        this.event10kSubtitle = script.copLine;
        soundEngine.playPoliceWhistle();
        voiceEngine.speak('cop', script.copLine, { priority: 'high', tag: '10k_cop_prize' });
      });
    } else if (t < 6.8) {
      this.event10kStage = 'celebrate';
      fireOnce('celebrate', () => {
        this.event10kSpeaker = charLabel;
        this.event10kSubtitle = script.celebrateLine;
        voiceEngine.speak(charId, script.celebrateLine, { priority: 'high', tag: '10k_celeb' });
        this.spawnBurst(-2.7, 3.4, -19.2, 0x38bdf8, 18);
        this.spawnBurst(2.7, 3.4, -19.2, 0xfacc15, 18);
      });
    } else {
      this.event10kStage = 'signup';
      this.showPrizeSignup = true;
    }

    const charMouth = voiceEngine.getMouthActivity(charId, this.totalTime);
    const copMouth = voiceEngine.getMouthActivity('cop', this.totalTime);

    if (this.event10kStage === 'slowdown') {
      const p = t / 1.5;
      const z = THREE.MathUtils.lerp(-3, -18.5, p);
      this.playerRig.root.position.set(0, 0.38, z);
      this.playerRig.root.rotation.set(0, Math.PI, 0);
      animateCharacterRig(this.playerRig, 'run', this.totalTime * 0.9, t, 'look', false, 0, charMouth);
    } else if (this.event10kStage === 'reveal') {
      const p = (t - 1.5) / 2.1;
      const jumpY = Math.sin(Math.min(1, p * 1.4) * Math.PI) * 1.4;
      this.playerRig.root.position.set(0, 0.38 + jumpY, -18.5);
      this.playerRig.root.rotation.set(0, Math.sin(t * 2.5) * 0.4, 0);
      animateCharacterRig(this.playerRig, 'victory', this.totalTime, t - 1.5, 'dance', false, 0, charMouth);
    } else {
      this.playerRig.root.position.set(0, 0.38, -18.5);
      this.playerRig.root.rotation.set(0, Math.sin(this.totalTime * 0.8) * 0.3, 0);
      animateCharacterRig(
        this.playerRig,
        this.event10kStage === 'celebrate' ? 'victory' : 'idle',
        this.totalTime,
        t,
        'dance',
        false,
        0,
        charMouth
      );
    }

    if (this.copRig.root.visible) {
      if (this.event10kStage === 'cop_cameo') {
        animateCopRig(this.copRig, 'exhausted', this.totalTime, 0, copMouth);
      } else {
        animateCopRig(this.copRig, 'victory', this.totalTime, 0, copMouth);
      }
      this.copShadow.position.set(this.copRig.root.position.x, 0.03, this.copRig.root.position.z);
    }

    // Dynamic Celebratory Camera Choreography framing the character + PS5 + GTA 6 prizes
    let camGoalX = 0;
    let camGoalY = 3.2;
    let camGoalZ = -9.5;
    let lookX = 0;
    let lookY = 1.9;
    let lookZ = -19.2;
    let goalFov = 54;

    if (this.event10kStage === 'slowdown') {
      camGoalX = 3.2;
      camGoalY = 2.6;
      camGoalZ = -6.0;
      lookZ = -17.0;
      goalFov = 56;
    } else if (this.event10kStage === 'reveal') {
      camGoalX = Math.sin((t - 1.5) * 0.8) * 2.2;
      camGoalY = 2.4;
      camGoalZ = -12.6;
      lookY = 2.1;
      goalFov = 52;
    } else if (this.event10kStage === 'cop_cameo') {
      camGoalX = -3.8;
      camGoalY = 2.5;
      camGoalZ = -11.4;
      lookX = -0.8;
      lookY = 1.6;
      lookZ = -17.5;
      goalFov = 52;
    } else {
      camGoalX = Math.sin(this.totalTime * 0.45) * 1.6;
      camGoalY = 2.85;
      camGoalZ = -12.2;
      lookY = 2.05;
      goalFov = 54;
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camGoalX, 3.8, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camGoalY, 3.8, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camGoalZ, 3.8, dt);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, goalFov, 3.8, dt);
    this.camera.updateProjectionMatrix();
    _camTarget.set(lookX, lookY, lookZ);
    this.camera.lookAt(_camTarget);
  }

  private updateGameOver(dt: number): void {
    const charMouth = voiceEngine.getMouthActivity(this.save.equippedCharacter, this.totalTime);
    const copMouth = voiceEngine.getMouthActivity('cop', this.totalTime);
    animateCharacterRig(this.playerRig, 'crash', this.totalTime, this.animStateTime, 'look', false, 0, charMouth);
    this.copRig.root.position.z = THREE.MathUtils.damp(this.copRig.root.position.z, 1.8, 5, dt);
    this.copRig.root.position.x = THREE.MathUtils.damp(this.copRig.root.position.x, this.playerX + 0.8, 5, dt);
    this.copRig.root.rotation.y = Math.PI + 0.3;
    this.copShadow.position.set(this.copRig.root.position.x, 0.03, this.copRig.root.position.z);
    animateCopRig(this.copRig, 'victory', this.totalTime, 0, copMouth);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX + 2.2, 4, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.6, 4, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 5.2, 4, dt);
    _camTarget.set(this.playerX, 0.9, 0.6);
    this.camera.lookAt(_camTarget);
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(Math.max(0.05, p.life / p.maxLife));
      }
    }
  }

  private emitHud(): void {
    this.onHudUpdate({
      phase: this.phase,
      introStage: this.introStage,
      introShowLogo: this.introShowLogo,
      distance: Math.floor(this.distance),
      score: Math.floor(this.score),
      runCoins: this.runCoins,
      multiplier: this.save.powerupLevels.multiplier + (this.boostTimer > 0 ? 2 : 0),
      speed: Math.round(this.speed),
      magnetTime: this.magnetTimer,
      magnetMax: this.magnetMax,
      shieldActive: this.shieldTimer > 0,
      shieldTime: this.shieldTimer,
      shieldMax: this.shieldMax,
      boostTime: this.boostTimer,
      boostMax: this.boostMax,
      surfboardTime: this.surfboardTimer,
      surfboardMax: this.surfboardMax,
      copProximity: this.copProximity,
      copSpeech: this.copSpeech,
      charReplySpeech: this.charReplySpeech,
      stumbleWarning: this.stumbleActive,
      event10kStage: this.event10kStage,
      event10kSpeaker: this.event10kSpeaker,
      event10kSubtitle: this.event10kSubtitle,
      showPrizeSignup: this.showPrizeSignup,
      runJumps: this.runJumps,
      runEscapes: this.runEscapes,
      crashReason: this.crashReason,
      newHighScore: this.newHighScore,
      canReviveWithAd: !this.usedAdReviveThisRun && !this.triggered10kThisRun,
    });
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const maxDpr = Math.min(window.innerWidth, window.innerHeight) < 768 ? 1.5 : 2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr));
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    voiceEngine.stopAll();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
