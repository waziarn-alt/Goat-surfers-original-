import * as THREE from 'three';
import { PORTRAIT_URLS, SHOP_ITEMS } from '../data/gameData';
import { CharacterId, IdleReaction } from '../types/game';

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

const FACE_CROP_CONFIG: Record<
  CharacterId | 'cop',
  { sx: number; sy: number; sw: number; sh: number }
> = {
  goat: { sx: 0.24, sy: 0.27, sw: 0.52, sh: 0.54 },
  messi: { sx: 0.25, sy: 0.2, sw: 0.5, sh: 0.52 },
  ronaldo: { sx: 0.27, sy: 0.22, sw: 0.46, sh: 0.52 },
  speed: { sx: 0.29, sy: 0.28, sw: 0.42, sh: 0.44 },
  cop: { sx: 0.18, sy: 0.17, sw: 0.64, sh: 0.65 },
};

function getRealisticFaceTexture(key: CharacterId | 'cop'): THREE.CanvasTexture {
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const half = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const crop = FACE_CROP_CONFIG[key];
    const sx = img.naturalWidth * crop.sx;
    const sy = img.naturalHeight * crop.sy;
    const sw = img.naturalWidth * crop.sw;
    const sh = img.naturalHeight * crop.sh;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);

    // Feathered oval alpha mask so face blends seamlessly onto the 3D sculpted head
    ctx.globalCompositeOperation = 'destination-in';
    const grad = ctx.createRadialGradient(half, half, size * 0.27, half, half, half - 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.88, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    tex.needsUpdate = true;
  };
  img.src = PORTRAIT_URLS[key];

  faceTextureCache.set(key, tex);
  return tex;
}

export type CharAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'slide'
  | 'fall'
  | 'crash'
  | 'coin'
  | 'powerup'
  | 'victory';

export interface CharacterRig {
  charId: CharacterId;
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  mouth: THREE.Mesh;
  tongue?: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  propeller?: THREE.Object3D;
  soccerBall?: THREE.Group;
  sandwichProp?: THREE.Group;
  surfboard: THREE.Group;
  shieldAura: THREE.Mesh;
  magnetRing: THREE.Mesh;
  leftEyePupil: THREE.Mesh;
  rightEyePupil: THREE.Mesh;
  leftEyeWhite: THREE.Mesh;
  rightEyeWhite: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  tail?: THREE.Mesh;
}

export interface CopRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  mouth: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  mustache: THREE.Group;
  baton: THREE.Mesh;
  sandwichProp: THREE.Group;
}

export function buildSandwichMesh(): THREE.Group {
  const g = new THREE.Group();
  const breadMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.78 });
  const lettuceMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });
  const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.28), breadMat);
  const lettuce = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.05, 0.31), lettuceMat);
  lettuce.position.y = 0.06;
  const tomato = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.26), tomatoMat);
  tomato.position.y = 0.1;
  const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.03, 0.29), cheeseMat);
  cheese.position.y = 0.13;
  cheese.rotation.y = 0.15;
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.28), breadMat);
  top.position.y = 0.18;

  g.add(bottom, lettuce, tomato, cheese, top);
  return g;
}

function getColorsForSkin(skinId: string): { primary: number; secondary: number; metalness: number } {
  const item = SHOP_ITEMS.find((s) => s.id === skinId);
  if (!item || skinId === 'skin_default') {
    return { primary: 0xffffff, secondary: 0xf59e0b, metalness: 0.05 };
  }
  return {
    primary: new THREE.Color(item.colorHex).getHex(),
    secondary: new THREE.Color(item.secondaryHex || item.colorHex).getHex(),
    metalness: skinId === 'skin_gold' ? 0.85 : skinId === 'skin_cyber' ? 0.55 : 0.15,
  };
}

function buildHat(hatId: string): { group: THREE.Group; propeller?: THREE.Object3D } {
  const group = new THREE.Group();
  let propeller: THREE.Object3D | undefined;

  if (hatId === 'hat_turban') {
    const base = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.12, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 })
    );
    base.rotation.x = Math.PI / 2;
    base.position.y = 0.05;
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 })
    );
    crown.scale.set(1, 0.72, 1);
    crown.position.y = 0.1;
    const jewel = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075),
      new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.9, roughness: 0.15 })
    );
    jewel.position.set(0, 0.18, 0.25);
    const feather = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.26, 6),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 })
    );
    feather.position.set(0, 0.3, 0.22);
    feather.rotation.x = -0.25;
    group.add(base, crown, jewel, feather);
  } else if (hatId === 'hat_propeller') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 })
    );
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
    );
    brim.position.set(0, 0.02, 0.14);
    brim.scale.set(1, 1, 0.85);
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
    );
    pin.position.y = 0.29;
    const spinGroup = new THREE.Group();
    spinGroup.position.y = 0.35;
    const blade1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.02, 0.07),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
    );
    const blade2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.02, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35 })
    );
    spinGroup.add(blade1, blade2);
    propeller = spinGroup;
    group.add(cap, brim, pin, spinGroup);
  } else if (hatId === 'hat_crown') {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.22, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18 })
    );
    band.position.y = 0.07;
    group.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.18, 6),
        new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.9, roughness: 0.18 })
      );
      spike.position.set(Math.sin(a) * 0.21, 0.2, Math.cos(a) * 0.21);
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.15, metalness: 0.2 })
      );
      gem.position.set(Math.sin(a) * 0.24, 0.08, Math.cos(a) * 0.24);
      group.add(spike, gem);
    }
  } else if (hatId === 'hat_cone') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.54, 14),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
    );
    cone.position.y = 0.27;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    stripe.position.y = 0.25;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.04, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 })
    );
    base.position.y = 0.02;
    group.add(cone, stripe, base);
  }
  return { group, propeller };
}

function buildSurfboard(boardId: string): THREE.Group {
  const item = SHOP_ITEMS.find((b) => b.id === boardId);
  const c1 = new THREE.Color(item?.colorHex || '#dc2626').getHex();
  const c2 = new THREE.Color(item?.secondaryHex || '#fbbf24').getHex();

  const board = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.09, 1.85),
    new THREE.MeshStandardMaterial({ color: c1, roughness: 0.32, metalness: 0.25 })
  );
  deck.position.y = 0.12;
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.37, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: c2, roughness: 0.25, metalness: 0.5 })
  );
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(1, 1, 0.24);
  nose.position.set(0, 0.12, 1.1);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.1, 1.65),
    new THREE.MeshStandardMaterial({ color: c2, roughness: 0.3, metalness: 0.4 })
  );
  stripe.position.y = 0.125;

  const thrusterL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.11, 0.24, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 })
  );
  thrusterL.rotation.x = Math.PI / 2;
  thrusterL.position.set(-0.22, 0.1, -0.95);
  const thrusterR = thrusterL.clone();
  thrusterR.position.x = 0.22;

  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.04, 1.6),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  glow.position.y = 0.06;

  board.add(deck, nose, stripe, thrusterL, thrusterR, glow);
  board.visible = false;
  return board;
}

export function buildCharacterRig(
  charId: CharacterId,
  skinId: string,
  hatId: string,
  boardId: string
): CharacterRig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.72;
  root.add(hips);

  const skin = getColorsForSkin(skinId);
  const isCustomSkin = skinId !== 'skin_default';

  const torso = new THREE.Group();
  hips.add(torso);

  const head = new THREE.Group();
  torso.add(head);

  let bodyColor = 0xf3ead8;
  let accentColor = 0xf59e0b;
  let skinTone = 0xf3ead8;
  let hairColor = 0x1e1b18;

  if (charId === 'messi') {
    bodyColor = isCustomSkin ? skin.primary : 0x38bdf8;
    accentColor = isCustomSkin ? skin.secondary : 0xffffff;
    skinTone = 0xd9a178;
    hairColor = 0x3b2618;
  } else if (charId === 'ronaldo') {
    bodyColor = isCustomSkin ? skin.primary : 0xdc2626;
    accentColor = isCustomSkin ? skin.secondary : 0xfacc15;
    skinTone = 0xb97b50;
    hairColor = 0x141416;
  } else if (charId === 'speed') {
    bodyColor = isCustomSkin ? skin.primary : 0xef4444;
    accentColor = isCustomSkin ? skin.secondary : 0x0f172a;
    skinTone = 0x6b3e26;
    hairColor = 0x09090b;
  } else if (isCustomSkin) {
    bodyColor = skin.primary;
    accentColor = skin.secondary;
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: skin.metalness > 0.4 ? 0.28 : 0.66,
    metalness: skin.metalness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.38,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.56 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  const eyelidMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.55 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.1 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: getRealisticFaceTexture(charId),
    transparent: true,
    roughness: 0.54,
    metalness: 0.02,
    depthWrite: false,
  });

  let leftEyePupil: THREE.Mesh;
  let rightEyePupil: THREE.Mesh;
  let leftEyeWhite: THREE.Mesh;
  let rightEyeWhite: THREE.Mesh;
  let leftBrow: THREE.Mesh;
  let rightBrow: THREE.Mesh;
  let mouth: THREE.Mesh;
  let tongue: THREE.Mesh | undefined;
  let tail: THREE.Mesh | undefined;
  let soccerBall: THREE.Group | undefined;
  let sandwichProp: THREE.Group | undefined;

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();

  if (charId === 'goat') {
    // Detailed stylized 3D Goat with sculpted torso, realistic face wrap, curved horns & hooves
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.42, 10, 16), bodyMat);
    belly.position.y = 0.35;
    belly.castShadow = true;

    const chestFluff = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.9 })
    );
    chestFluff.scale.set(0.95, 1.05, 0.75);
    chestFluff.position.set(0, 0.48, 0.18);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 8, 18), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.66, 0.03);

    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.15 })
    );
    bell.position.set(0, 0.55, 0.28);

    const patch = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
    );
    patch.position.set(-0.18, 0.34, -0.16);

    tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 8), bodyMat);
    tail.position.set(0, 0.14, -0.35);
    tail.rotation.x = -0.8;

    torso.add(belly, chestFluff, collar, bell, patch, tail);

    // Sculpted Goat Head with Realistic Generated Face Texture
    head.position.set(0, 0.78, 0.05);
    const goatHeadMat = isCustomSkin ? bodyMat : skinMat;
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.285, 22, 18), goatHeadMat);
    cranium.scale.set(0.95, 1.0, 1.08);
    cranium.position.y = 0.24;
    cranium.castShadow = true;

    const faceMask = new THREE.Mesh(
      new THREE.SphereGeometry(0.292, 26, 20, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.16, Math.PI * 0.66),
      faceMat
    );
    faceMask.scale.set(0.95, 1.0, 1.08);
    faceMask.position.set(0, 0.24, 0.01);

    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0xebe3d3, roughness: 0.88 })
    );
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.05, 0.2);

    // Blink eyelids (flat hidden until blink)
    leftEyeWhite = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), eyelidMat);
    leftEyeWhite.position.set(-0.1, 0.29, 0.275);
    leftEyeWhite.scale.y = 0.001;
    rightEyeWhite = leftEyeWhite.clone();
    rightEyeWhite.position.x = 0.1;

    // Invisible anchor refs for rig compatibility
    leftEyePupil = new THREE.Mesh(new THREE.SphereGeometry(0.01, 4, 4), pupilMat);
    leftEyePupil.visible = false;
    rightEyePupil = leftEyePupil.clone();
    rightEyePupil.visible = false;

    leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.02), darkMat);
    leftBrow.position.set(-0.1, 0.36, 0.26);
    leftBrow.visible = false;
    rightBrow = leftBrow.clone();
    rightBrow.position.x = 0.1;
    rightBrow.visible = false;

    mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.8 })
    );
    mouth.position.set(0, 0.1, 0.295);
    mouth.visible = false;

    tongue = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.025, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.38 })
    );
    tongue.position.set(0.03, 0.08, 0.33);
    tongue.rotation.z = 0.2;
    tongue.visible = false;

    // Segmented curved horns
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x78634a, roughness: 0.55, metalness: 0.12 });
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.44, 10), hornMat);
    hornL.position.set(-0.15, 0.56, -0.05);
    hornL.rotation.set(-0.48, 0, 0.28);
    const hornR = hornL.clone();
    hornR.position.x = 0.15;
    hornR.rotation.z = -0.28;

    const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.18, 6, 8), goatHeadMat);
    earL.position.set(-0.31, 0.34, 0.02);
    earL.rotation.z = 1.15;
    const earR = earL.clone();
    earR.position.x = 0.31;
    earR.rotation.z = -1.15;

    head.add(
      cranium,
      faceMask,
      beard,
      leftEyeWhite,
      rightEyeWhite,
      leftEyePupil,
      rightEyePupil,
      leftBrow,
      rightBrow,
      mouth,
      tongue,
      hornL,
      hornR,
      earL,
      earR
    );

    leftArm.position.set(-0.34, 0.58, 0);
    rightArm.position.set(0.34, 0.58, 0);
    const armGeo = new THREE.CylinderGeometry(0.075, 0.07, 0.44, 10);
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45 });
    const lArmMesh = new THREE.Mesh(armGeo, bodyMat);
    lArmMesh.position.y = -0.2;
    const lHoof = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.12, 10), hoofMat);
    lHoof.position.y = -0.44;
    leftArm.add(lArmMesh, lHoof);

    const rArmMesh = lArmMesh.clone();
    const rHoof = lHoof.clone();
    rightArm.add(rArmMesh, rHoof);
    torso.add(leftArm, rightArm);

    // Stolen sandwich prop in right hand (shown in intro)
    sandwichProp = buildSandwichMesh();
    sandwichProp.position.set(0, -0.48, 0.16);
    sandwichProp.visible = false;
    rightArm.add(sandwichProp);

    leftLeg.position.set(-0.18, 0.05, 0);
    rightLeg.position.set(0.18, 0.05, 0);
    const legGeo = new THREE.CylinderGeometry(0.095, 0.075, 0.55, 10);
    const lLegMesh = new THREE.Mesh(legGeo, bodyMat);
    lLegMesh.position.y = -0.28;
    const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.22), hoofMat);
    lFoot.position.set(0, -0.62, 0.04);
    leftLeg.add(lLegMesh, lFoot);

    const rLegMesh = lLegMesh.clone();
    const rFoot = lFoot.clone();
    rightLeg.add(rLegMesh, rFoot);
    hips.add(leftLeg, rightLeg);
  } else {
    // Realistic Athletic / Streamer 3D Character with Actual Face Mapping, 3D Ears, Neck & Kit
    const jersey = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.4, 10, 16), bodyMat);
    jersey.scale.set(1.05, 1.0, 0.72);
    jersey.position.y = 0.34;
    jersey.castShadow = true;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.42), accentMat);
    stripe.position.y = 0.34;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 6, 14), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.66;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 12), skinMat);
    neck.position.y = 0.7;

    const shorts = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.25, 0.36),
      charId === 'speed' ? bodyMat : darkMat
    );
    shorts.position.y = -0.02;

    torso.add(jersey, stripe, collar, neck, shorts);

    if (charId === 'speed') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.045, 8, 18, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.3, metalness: 0.5 })
      );
      band.position.set(0, 0.32, 0);
      const cupL = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25 })
      );
      cupL.rotation.z = Math.PI / 2;
      cupL.position.set(-0.3, 0.25, 0);
      const cupR = cupL.clone();
      cupR.position.x = 0.3;
      const mic = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
      );
      mic.rotation.x = Math.PI / 2;
      mic.position.set(-0.24, 0.14, 0.18);
      head.add(band, cupL, cupR, mic);
    }

    head.position.set(0, 0.74, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), skinMat);
    skull.scale.set(0.92, 1.04, 0.94);
    skull.position.y = 0.26;
    skull.castShadow = true;

    const faceMask = new THREE.Mesh(
      new THREE.SphereGeometry(0.287, 28, 22, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.18, Math.PI * 0.64),
      faceMat
    );
    faceMask.scale.set(0.92, 1.04, 0.94);
    faceMask.position.set(0, 0.26, 0.008);

    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), skinMat);
    earL.scale.set(0.5, 1.15, 0.75);
    earL.position.set(-0.26, 0.26, -0.02);
    const earR = earL.clone();
    earR.position.x = 0.26;

    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.288, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
      hairMat
    );
    hairTop.scale.set(0.93, 1.02, 0.96);
    hairTop.position.set(0, 0.3, -0.025);

    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.284, 16, 12, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.2, Math.PI * 0.6),
      hairMat
    );
    hairBack.scale.set(0.92, 1.02, 0.94);
    hairBack.position.set(0, 0.26, -0.015);

    if (charId === 'ronaldo') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.26), hairMat);
      crest.position.set(0, 0.54, 0.04);
      crest.rotation.x = 0.16;
      head.add(crest);
    } else if (charId === 'speed') {
      for (let i = 0; i < 6; i++) {
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), hairMat);
        tuft.position.set(((i % 3) - 1) * 0.13, 0.54, i < 3 ? 0.08 : -0.08);
        head.add(tuft);
      }
    }

    // Subtle skin-matched eyelid blink lids (flat unless blinking)
    leftEyeWhite = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.03), eyelidMat);
    leftEyeWhite.position.set(-0.095, 0.31, 0.258);
    leftEyeWhite.scale.y = 0.001;
    rightEyeWhite = leftEyeWhite.clone();
    rightEyeWhite.position.x = 0.095;

    leftEyePupil = new THREE.Mesh(new THREE.SphereGeometry(0.01, 4, 4), pupilMat);
    leftEyePupil.visible = false;
    rightEyePupil = leftEyePupil.clone();
    rightEyePupil.visible = false;

    leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.02), hairMat);
    leftBrow.position.set(-0.095, 0.37, 0.25);
    leftBrow.visible = false;
    rightBrow = leftBrow.clone();
    rightBrow.position.x = 0.095;
    rightBrow.visible = false;

    mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.045, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x5c1111, roughness: 0.65 })
    );
    mouth.position.set(0, 0.13, 0.248);
    mouth.visible = false;

    head.add(
      skull,
      faceMask,
      earL,
      earR,
      hairTop,
      hairBack,
      leftEyeWhite,
      rightEyeWhite,
      leftEyePupil,
      rightEyePupil,
      leftBrow,
      rightBrow,
      mouth
    );

    leftArm.position.set(-0.36, 0.58, 0);
    rightArm.position.set(0.36, 0.58, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.24, 10), bodyMat);
    sleeve.position.y = -0.1;
    const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.32, 10), skinMat);
    foreArm.position.y = -0.34;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
    handL.position.y = -0.5;
    leftArm.add(sleeve, foreArm, handL);

    const sleeveR = sleeve.clone();
    const foreArmR = foreArm.clone();
    const handR = handL.clone();
    rightArm.add(sleeveR, foreArmR, handR);
    torso.add(leftArm, rightArm);

    leftLeg.position.set(-0.15, -0.08, 0);
    rightLeg.position.set(0.15, -0.08, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.3, 10), skinMat);
    thigh.position.y = -0.15;
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.24, 10), accentMat);
    sock.position.y = -0.4;
    const cleatMat = new THREE.MeshStandardMaterial({
      color: charId === 'messi' ? 0xfacc15 : charId === 'ronaldo' ? 0xef4444 : 0xffffff,
      roughness: 0.28,
      metalness: 0.35,
    });
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.32), cleatMat);
    shoe.position.set(0, -0.56, 0.06);
    leftLeg.add(thigh, sock, shoe);

    const thighR = thigh.clone();
    const sockR = sock.clone();
    const shoeR = shoe.clone();
    rightLeg.add(thighR, sockR, shoeR);
    hips.add(leftLeg, rightLeg);

    if (charId === 'messi') {
      soccerBall = new THREE.Group();
      const ballSphere = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.2, 1),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32 })
      );
      const patches = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.204, 0),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, wireframe: true })
      );
      soccerBall.add(ballSphere, patches);
      soccerBall.position.set(0.45, 0.22, 0.55);
      soccerBall.visible = false;
      root.add(soccerBall);
    }
  }

  let propeller: THREE.Object3D | undefined;
  if (hatId && hatId !== 'hat_none') {
    const hatBuilt = buildHat(hatId);
    hatBuilt.group.position.set(0, charId === 'goat' ? 0.48 : 0.58, 0.02);
    head.add(hatBuilt.group);
    propeller = hatBuilt.propeller;
  }

  const surfboard = buildSurfboard(boardId);
  root.add(surfboard);

  const shieldAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
      depthWrite: false,
    })
  );
  shieldAura.position.y = 1.05;
  shieldAura.visible = false;
  root.add(shieldAura);

  const magnetRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.055, 8, 24),
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    })
  );
  magnetRing.rotation.x = Math.PI / 2;
  magnetRing.position.y = 1.1;
  magnetRing.visible = false;
  root.add(magnetRing);

  return {
    charId,
    root,
    hips,
    torso,
    head,
    mouth,
    tongue,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    propeller,
    soccerBall,
    sandwichProp,
    surfboard,
    shieldAura,
    magnetRing,
    leftEyePupil,
    rightEyePupil,
    leftEyeWhite,
    rightEyeWhite,
    leftBrow,
    rightBrow,
    tail,
  };
}

export function buildCopRig(): CopRig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.72;
  root.add(hips);

  const khakiMat = new THREE.MeshStandardMaterial({ color: 0xc2a16b, roughness: 0.72 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc6885b, roughness: 0.58 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.18 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 });
  const copFaceMat = new THREE.MeshStandardMaterial({
    map: getRealisticFaceTexture('cop'),
    transparent: true,
    roughness: 0.55,
    metalness: 0.02,
    depthWrite: false,
  });

  const torso = new THREE.Group();
  hips.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), khakiMat);
  belly.scale.set(1.06, 1.12, 1.16);
  belly.position.y = 0.36;
  belly.castShadow = true;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.12, 16), beltMat);
  belt.position.y = 0.18;

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.08), goldMat);
  buckle.position.set(0, 0.18, 0.46);

  const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), goldMat);
  badge.position.set(0.22, 0.56, 0.37);

  torso.add(belly, belt, buckle, badge);

  const head = new THREE.Group();
  head.position.set(0, 0.84, 0);
  torso.add(head);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.29, 22, 18), skinMat);
  face.scale.set(0.98, 1.0, 0.94);
  face.position.y = 0.24;
  face.castShadow = true;

  const copFaceMask = new THREE.Mesh(
    new THREE.SphereGeometry(0.298, 28, 22, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.18, Math.PI * 0.64),
    copFaceMat
  );
  copFaceMask.scale.set(0.98, 1.0, 0.94);
  copFaceMask.position.set(0, 0.24, 0.009);

  const copEarL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat);
  copEarL.scale.set(0.5, 1.15, 0.75);
  copEarL.position.set(-0.275, 0.24, -0.02);
  const copEarR = copEarL.clone();
  copEarR.position.x = 0.275;

  const copHairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.294, 16, 12, Math.PI * 0.8, Math.PI * 1.4, Math.PI * 0.15, Math.PI * 0.65),
    hairMat
  );
  copHairBack.scale.set(0.98, 1.0, 0.94);
  copHairBack.position.set(0, 0.24, -0.01);

  const mustache = new THREE.Group();
  mustache.position.set(0, 0.15, 0.26);
  mustache.visible = false;

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.045, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.7 })
  );
  mouth.position.set(0, 0.1, 0.258);
  mouth.visible = false;

  const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 8), goldMat);
  whistle.rotation.x = Math.PI / 2;
  whistle.position.set(0.08, 0.06, 0.28);

  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.3, 0.22, 14), navyMat);
  capCrown.position.set(0, 0.56, -0.02);
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.26), hairMat);
  capVisor.position.set(0, 0.46, 0.22);
  const capEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), goldMat);
  capEmblem.rotation.x = Math.PI / 2;
  capEmblem.position.set(0, 0.57, 0.31);

  head.add(
    face,
    copFaceMask,
    copEarL,
    copEarR,
    copHairBack,
    mustache,
    mouth,
    whistle,
    capCrown,
    capVisor,
    capEmblem
  );

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 0.58, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.46, 0.58, 0);

  const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.44, 10), khakiMat);
  armMesh.position.y = -0.22;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skinMat);
  handL.position.y = -0.46;
  leftArm.add(armMesh, handL);

  const armMeshR = armMesh.clone();
  const handR = handL.clone();
  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.55, 8), beltMat);
  baton.position.set(0, -0.46, 0.24);
  baton.rotation.x = Math.PI / 2.2;

  const sandwichProp = buildSandwichMesh();
  sandwichProp.position.set(0, -0.48, 0.22);
  sandwichProp.visible = false;

  rightArm.add(armMeshR, handR, baton, sandwichProp);
  torso.add(leftArm, rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.04, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.04, 0);
  const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.52, 10);
  const bootGeo = new THREE.BoxGeometry(0.24, 0.16, 0.34);

  const lLegMesh = new THREE.Mesh(legGeo, khakiMat);
  lLegMesh.position.y = -0.26;
  const lBoot = new THREE.Mesh(bootGeo, hairMat);
  lBoot.position.set(0, -0.58, 0.06);
  leftLeg.add(lLegMesh, lBoot);

  const rLegMesh = lLegMesh.clone();
  const rBoot = lBoot.clone();
  rightLeg.add(rLegMesh, rBoot);
  hips.add(leftLeg, rightLeg);

  return {
    root,
    hips,
    torso,
    head,
    mouth,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    mustache,
    baton,
    sandwichProp,
  };
}

export function animateCharacterRig(
  rig: CharacterRig,
  state: CharAnimState,
  t: number,
  stateTime: number,
  idleReaction: IdleReaction,
  isSurfing: boolean,
  coinFlash: number,
  mouthOpen = 0
): void {
  if (rig.propeller) rig.propeller.rotation.y += 0.35;
  rig.surfboard.visible = isSurfing;
  if (rig.magnetRing.visible) {
    rig.magnetRing.rotation.z = t * 4;
    rig.magnetRing.scale.setScalar(1 + Math.sin(t * 8) * 0.08);
  }
  if (rig.shieldAura.visible) {
    rig.shieldAura.rotation.y = t * 1.5;
    rig.shieldAura.scale.setScalar(1 + Math.sin(t * 6) * 0.04);
  }

  // Natural eyelid blink every ~3.8s (lids close briefly over realistic face eyes)
  const blinkPhase = t % 3.8;
  const lidScaleY = blinkPhase > 3.68 ? 1.0 : 0.001;
  rig.leftEyeWhite.scale.y = lidScaleY;
  rig.rightEyeWhite.scale.y = lidScaleY;

  rig.hips.position.y = 0.72;
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.head.position.y = rig.charId === 'goat' ? 0.78 : 0.74;
  rig.mouth.visible =
    mouthOpen > 0.18 ||
    state === 'crash' ||
    state === 'fall' ||
    (state === 'idle' && idleReaction === 'scream') ||
    (state === 'jump' && (rig.charId === 'ronaldo' || rig.charId === 'speed'));
  rig.mouth.scale.set(1 + mouthOpen * 0.25, 0.8 + mouthOpen * 1.4, 1);
  rig.leftBrow.rotation.z = 0;
  rig.rightBrow.rotation.z = 0;
  if (rig.soccerBall) rig.soccerBall.visible = false;

  if (state === 'idle') {
    const breathe = Math.sin(t * 2.5) * 0.03;
    rig.hips.position.y = 0.72 + breathe;
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.leftArm.rotation.set(0.1, 0, 0.18);
    rig.rightArm.rotation.set(0.1, 0, -0.18);

    if (rig.charId === 'messi' && rig.soccerBall && idleReaction !== 'scream') {
      rig.soccerBall.visible = true;
      rig.soccerBall.position.y = 0.25 + Math.abs(Math.sin(t * 5.2)) * 0.45;
      rig.soccerBall.rotation.x = t * 5;
      rig.rightLeg.rotation.x = -Math.max(0, Math.sin(t * 5.2)) * 0.6;
    }

    if (idleReaction === 'look') {
      rig.head.rotation.y = Math.sin(t * 2.1) * 0.65;
      rig.head.rotation.z = Math.cos(t * 1.4) * 0.12;
    } else if (idleReaction === 'scratch') {
      rig.rightArm.rotation.set(-2.2, 0, -0.4);
      rig.head.rotation.z = -0.25 + Math.sin(t * 10) * 0.08;
      rig.head.rotation.x = 0.15;
    } else if (idleReaction === 'scream') {
      rig.head.rotation.x = -0.45;
      rig.head.rotation.z = Math.sin(t * 36) * 0.08;
      rig.mouth.scale.set(1.6, 2.8, 1.4);
      rig.leftArm.rotation.set(-2.5, 0, 0.5);
      rig.rightArm.rotation.set(-2.5, 0, -0.5);
      rig.torso.rotation.x = -0.15;
    } else if (idleReaction === 'dance') {
      rig.hips.position.y = 0.72 + Math.abs(Math.sin(t * 8)) * 0.16;
      rig.hips.rotation.y = Math.sin(t * 4) * 0.35;
      rig.torso.rotation.z = Math.sin(t * 8) * 0.18;
      rig.leftArm.rotation.set(-1.6 + Math.sin(t * 8) * 0.7, 0, 0.6);
      rig.rightArm.rotation.set(-1.6 - Math.sin(t * 8) * 0.7, 0, -0.6);
      rig.leftLeg.rotation.x = Math.sin(t * 8) * 0.35;
      rig.rightLeg.rotation.x = -Math.sin(t * 8) * 0.35;
    } else if (idleReaction === 'stare') {
      rig.torso.rotation.x = 0.25;
      rig.head.rotation.x = -0.22;
      rig.head.rotation.y = Math.sin(t * 1.2) * 0.08;
      rig.leftBrow.rotation.z = 0.22;
      rig.rightBrow.rotation.z = -0.22;
    }
    return;
  }

  if (state === 'run') {
    if (isSurfing) {
      rig.hips.position.y = 0.88 + Math.sin(t * 9) * 0.04;
      rig.hips.rotation.y = 0.45;
      rig.torso.rotation.z = Math.sin(t * 6) * 0.08;
      rig.leftLeg.rotation.x = 0.22;
      rig.rightLeg.rotation.x = -0.22;
      rig.leftArm.rotation.set(0, 0, 0.95);
      rig.rightArm.rotation.set(0, 0, -0.95);
      rig.head.rotation.y = -0.35;
      return;
    }

    // Distinct running styles per character!
    const speedFactor = rig.charId === 'speed' ? 17.5 : rig.charId === 'messi' ? 16 : 14;
    const cycle = t * speedFactor;
    const stride = Math.sin(cycle);

    if (rig.charId === 'speed') {
      // Hyperactive aggressive forward lean + wide flailing pump
      rig.hips.position.y = 0.72 + Math.abs(Math.cos(cycle)) * 0.14;
      rig.torso.rotation.x = 0.38;
      rig.torso.rotation.y = stride * 0.22;
      rig.leftLeg.rotation.x = stride * 1.2;
      rig.rightLeg.rotation.x = -stride * 1.2;
      rig.leftArm.rotation.set(-stride * 1.25, 0, 0.45);
      rig.rightArm.rotation.set(stride * 1.25, 0, -0.45);
    } else if (rig.charId === 'ronaldo') {
      // Upright powerful chest-out stride
      rig.hips.position.y = 0.74 + Math.abs(Math.cos(cycle)) * 0.12;
      rig.torso.rotation.x = 0.12;
      rig.torso.rotation.y = stride * 0.1;
      rig.leftLeg.rotation.x = stride * 1.1;
      rig.rightLeg.rotation.x = -stride * 1.1;
      rig.leftArm.rotation.set(-stride * 0.85, 0, 0.18);
      rig.rightArm.rotation.set(stride * 0.85, 0, -0.18);
    } else if (rig.charId === 'messi') {
      // Quick nimble low-center-of-gravity stride
      rig.hips.position.y = 0.7 + Math.abs(Math.cos(cycle)) * 0.08;
      rig.torso.rotation.x = 0.25;
      rig.torso.rotation.y = stride * 0.16;
      rig.leftLeg.rotation.x = stride * 0.95;
      rig.rightLeg.rotation.x = -stride * 0.95;
      rig.leftArm.rotation.set(-stride * 0.7, 0, 0.25);
      rig.rightArm.rotation.set(stride * 0.7, 0, -0.25);
    } else {
      // Chaotic bouncy Goat gallop
      rig.hips.position.y = 0.72 + Math.abs(Math.cos(cycle)) * 0.13;
      rig.torso.rotation.x = 0.22;
      rig.torso.rotation.y = stride * 0.15;
      rig.leftLeg.rotation.x = stride * 1.08;
      rig.rightLeg.rotation.x = -stride * 1.08;
      rig.leftArm.rotation.set(-stride * 0.95, 0, 0.22);
      rig.rightArm.rotation.set(stride * 0.95, 0, -0.22);
    }

    if (rig.tongue) rig.tongue.rotation.y = Math.sin(t * 22) * 0.45;
    if (rig.tail) rig.tail.rotation.y = Math.sin(t * 18) * 0.5;
    if (coinFlash > 0) {
      rig.mouth.scale.set(1.3, 1.8, 1);
      rig.head.rotation.z = Math.sin(t * 25) * 0.12;
    }
    return;
  }

  if (state === 'jump') {
    rig.hips.position.y = 0.78;
    if (rig.charId === 'ronaldo') {
      // Iconic SUIIII 180-degree spin & spread celebration jump!
      rig.hips.rotation.y = Math.min(stateTime * 6, Math.PI);
      rig.torso.rotation.x = -0.15;
      rig.leftArm.rotation.set(-0.6, 0, 1.25);
      rig.rightArm.rotation.set(-0.6, 0, -1.25);
      rig.leftLeg.rotation.set(0.25, 0, 0.25);
      rig.rightLeg.rotation.set(0.25, 0, -0.25);
      rig.mouth.scale.set(1.5, 2.4, 1.2);
    } else if (rig.charId === 'speed') {
      rig.torso.rotation.x = stateTime * 9;
      rig.leftArm.rotation.set(-2.2, 0, 0.5);
      rig.rightArm.rotation.set(-2.2, 0, -0.5);
      rig.mouth.scale.set(1.6, 2.6, 1.2);
    } else if (rig.charId === 'messi') {
      rig.torso.rotation.x = -0.12;
      rig.leftArm.rotation.set(-1.6, 0, 0.6);
      rig.rightArm.rotation.set(-2.5, 0, -0.2);
      rig.leftLeg.rotation.x = -0.55;
      rig.rightLeg.rotation.x = 0.35;
    } else {
      rig.torso.rotation.x = -0.15;
      rig.leftArm.rotation.set(-2.1, 0, 0.35);
      rig.rightArm.rotation.set(-2.1, 0, -0.35);
      rig.leftLeg.rotation.x = -0.65;
      rig.rightLeg.rotation.x = 0.45;
      rig.mouth.scale.set(1.3, 1.9, 1);
    }
    return;
  }

  if (state === 'slide') {
    rig.hips.position.y = 0.32;
    rig.hips.rotation.x = -1.15;
    rig.head.rotation.x = 0.95;
    rig.leftArm.rotation.set(0.4, 0, 0.7);
    rig.rightArm.rotation.set(0.4, 0, -0.7);
    rig.leftLeg.rotation.x = 0.2;
    rig.rightLeg.rotation.x = 0.2;
    return;
  }

  if (state === 'fall') {
    rig.hips.position.y = 0.75;
    rig.torso.rotation.x = 0.3;
    rig.leftArm.rotation.set(-1.5 + Math.sin(t * 24) * 0.8, 0, 0.7);
    rig.rightArm.rotation.set(-1.5 - Math.sin(t * 24) * 0.8, 0, -0.7);
    rig.leftLeg.rotation.x = Math.sin(t * 20) * 0.5;
    rig.rightLeg.rotation.x = -Math.sin(t * 20) * 0.5;
    rig.mouth.scale.set(1.5, 2.2, 1);
    return;
  }

  if (state === 'crash') {
    const fallT = Math.min(stateTime * 4, 1);
    rig.hips.position.y = 0.72 - fallT * 0.45;
    rig.hips.rotation.x = fallT * 1.45;
    rig.hips.rotation.z = Math.sin(stateTime * 16) * 0.25 * (1 - fallT);
    rig.head.rotation.z = Math.sin(t * 14) * 0.35;
    rig.leftArm.rotation.set(-0.5, 0, 1.3);
    rig.rightArm.rotation.set(-0.5, 0, -1.3);
    rig.leftLeg.rotation.x = -0.3;
    rig.rightLeg.rotation.x = 0.3;
    rig.mouth.scale.set(1.4, 2.0, 1);
    return;
  }

  if (state === 'powerup' || state === 'victory') {
    rig.hips.position.y = 0.76 + Math.abs(Math.sin(t * 10)) * 0.18;
    rig.leftArm.rotation.set(-2.5, 0, 0.55);
    rig.rightArm.rotation.set(-2.5, 0, -0.55);
    rig.leftLeg.rotation.x = Math.sin(t * 10) * 0.35;
    rig.rightLeg.rotation.x = -Math.sin(t * 10) * 0.35;
    rig.mouth.scale.set(1.3, 1.7, 1);
  }
}

export function animateCopRig(
  rig: CopRig,
  mode: 'chase' | 'trip' | 'victory' | 'menu' | 'sleep' | 'wake' | 'exhausted',
  t: number,
  tripProgress = 0,
  mouthOpen = 0
): void {
  rig.hips.position.y = 0.72;
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.mouth.scale.set(1 + mouthOpen * 0.35, 1 + mouthOpen * 2.0, 1);

  if (mode === 'sleep') {
    // Sleeping beside road with sandwich in hand!
    rig.hips.position.y = 0.25;
    rig.hips.rotation.x = -1.2;
    rig.head.rotation.x = 0.45 + Math.sin(t * 2) * 0.08;
    rig.leftArm.rotation.set(0.3, 0, 0.4);
    rig.rightArm.rotation.set(-0.5, 0, -0.3);
    rig.mouth.scale.set(1.3, 1.6 + Math.sin(t * 2.5) * 0.4, 1);
    return;
  }

  if (mode === 'wake') {
    rig.hips.position.y = 0.75 + Math.abs(Math.sin(t * 14)) * 0.14;
    rig.leftArm.rotation.set(-2.3, 0, 0.5);
    rig.rightArm.rotation.set(-2.3, 0, -0.5);
    rig.mouth.scale.set(1.6, 2.6, 1);
    return;
  }

  if (mode === 'exhausted') {
    // Bent over gasping for air
    rig.torso.rotation.x = 0.55;
    rig.head.rotation.x = -0.35;
    rig.hips.position.y = 0.68 + Math.sin(t * 7) * 0.03;
    rig.leftArm.rotation.set(0.4, 0, 0.25);
    rig.rightArm.rotation.set(0.4, 0, -0.25);
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    return;
  }

  if (mode === 'menu') {
    const stride = Math.sin(t * 9);
    rig.hips.position.y = 0.72 + Math.abs(Math.cos(t * 9)) * 0.08;
    rig.leftLeg.rotation.x = stride * 0.65;
    rig.rightLeg.rotation.x = -stride * 0.65;
    rig.leftArm.rotation.x = -stride * 0.6;
    rig.rightArm.rotation.set(-1.9 + Math.sin(t * 14) * 0.45, 0, -0.2);
    rig.mustache.rotation.z = Math.sin(t * 18) * 0.08;
    return;
  }

  if (mode === 'chase') {
    const cycle = t * 15;
    const s = Math.sin(cycle);
    rig.hips.position.y = 0.72 + Math.abs(Math.cos(cycle)) * 0.12;
    rig.torso.rotation.x = 0.25;
    rig.leftLeg.rotation.x = s * 1.0;
    rig.rightLeg.rotation.x = -s * 1.0;
    rig.leftArm.rotation.x = -s * 0.9;
    rig.rightArm.rotation.set(-1.35 + s * 0.45, 0, -0.15);
    rig.mustache.rotation.z = Math.sin(t * 22) * 0.1;
    return;
  }

  if (mode === 'trip') {
    const p = Math.min(tripProgress * 2.2, 1);
    rig.hips.position.y = 0.72 - p * 0.48;
    rig.hips.rotation.x = p * 1.55;
    rig.leftArm.rotation.set(-2.2, 0, 0.8);
    rig.rightArm.rotation.set(-2.2, 0, -0.8);
    rig.leftLeg.rotation.x = -0.6;
    rig.rightLeg.rotation.x = 0.4;
    return;
  }

  if (mode === 'victory') {
    rig.hips.position.y = 0.72 + Math.abs(Math.sin(t * 9)) * 0.12;
    rig.torso.rotation.x = -0.2 + Math.sin(t * 18) * 0.08;
    rig.head.rotation.x = -0.25;
    rig.leftArm.rotation.set(-0.4, 0, 0.7);
    rig.rightArm.rotation.set(-1.4, 0, -0.2);
    rig.leftLeg.rotation.x = Math.sin(t * 9) * 0.25;
    rig.rightLeg.rotation.x = -Math.sin(t * 9) * 0.25;
  }
}
