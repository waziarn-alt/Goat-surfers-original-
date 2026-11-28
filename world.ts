import * as THREE from 'three';
import { PowerupType } from '../types/game';
import { ProceduralTextures } from './textures';

export const LANE_WIDTH = 2.8;
export const CHUNK_LENGTH = 40;

export type ObstacleKind =
  | 'barrier_low'
  | 'barrier_high'
  | 'barrels'
  | 'crates'
  | 'road_sign'
  | 'rickshaw'
  | 'car'
  | 'truck'
  | 'bus'
  | 'ramp_bus'
  | 'train'
  | 'ramp_train'
  | 'street_goat';

export interface ObstacleInstance {
  group: THREE.Group;
  kind: ObstacleKind;
  lane: number; // -1, 0, 1
  z: number;
  width: number;
  height: number;
  length: number;
  minY: number; // > 0 means can slide under!
  roofY: number; // > 0 means player can land/run on top!
  hasRamp: boolean;
  speedZ: number; // > 0 moves toward player
  hit: boolean;
  jumpedScored: boolean;
}

export interface CoinInstance {
  mesh: THREE.Group;
  lane: number;
  baseY: number;
  z: number;
  value: number;
  isCash: boolean;
  collected: boolean;
}

export interface PowerupInstance {
  group: THREE.Group;
  type: PowerupType;
  lane: number;
  z: number;
  collected: boolean;
}

export interface AmbientTrafficCar {
  group: THREE.Group;
  laneX: number;
  z: number;
  speed: number;
}

export function buildSkyDome(textures: ProceduralTextures): THREE.Mesh {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(210, 24, 16),
    new THREE.MeshBasicMaterial({
      map: textures.skyDome,
      side: THREE.BackSide,
      fog: false,
    })
  );
  return sky;
}

export function createRoadChunk(textures: ProceduralTextures, index: number): THREE.Group {
  const chunk = new THREE.Group();

  // Wide outer ground plane (earthy urban/sandy perimeter, never void!)
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(160, CHUNK_LENGTH),
    new THREE.MeshStandardMaterial({ color: 0x8f7a62, roughness: 0.96 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.04;
  outerGround.receiveShadow = true;
  chunk.add(outerGround);

  // Main 3-lane asphalt road
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, CHUNK_LENGTH),
    new THREE.MeshStandardMaterial({
      map: textures.road,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0;
  road.receiveShadow = true;
  chunk.add(road);

  // Raised stone-paver sidewalks + concrete curbstones (left & right)
  const swMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.84,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.78 });

  [-1, 1].forEach((side) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, CHUNK_LENGTH), swMat);
    sw.position.set(side * 7.1, 0.05, 0);
    sw.receiveShadow = true;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, CHUNK_LENGTH), curbMat);
    curb.position.set(side * 4.9, 0.07, 0);
    chunk.add(sw, curb);
  });

  // Realistic Textured Urban Buildings + Vendor Carts + Trees + Pedestrians
  const wallColors = [0xd97706, 0xb91c1c, 0x0f766e, 0xc2410c, 0x475569, 0x0369a1, 0x65a30d];
  const awningColors = [0xb91c1c, 0x15803d, 0xca8a04, 0x1d4ed8, 0x9d174d];

  for (let b = 0; b < 4; b++) {
    const zPos = -CHUNK_LENGTH / 2 + 5 + b * 10;
    [-1, 1].forEach((side, sIdx) => {
      const seed = index * 13 + b * 3 + sIdx;
      const bWidth = 5.4 + (seed % 3) * 0.9;
      const bHeight = 7.2 + (seed % 5) * 2.3;
      const bDepth = 8.4;

      const building = new THREE.Group();
      const wallCol = wallColors[seed % wallColors.length];
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(bWidth, bHeight, bDepth),
        new THREE.MeshStandardMaterial({
          color: wallCol,
          map: textures.buildingFacade,
          roughness: 0.88,
        })
      );
      wall.position.y = bHeight / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      building.add(wall);

      // Rooftop parapet trim & water tank
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(bWidth + 0.3, 0.35, bDepth + 0.3),
        new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.78 })
      );
      trim.position.y = bHeight + 0.15;
      building.add(trim);

      if (seed % 2 === 0) {
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 1.1, 10),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
        );
        tank.position.set(0, bHeight + 0.85, 0);
        building.add(tank);
      }

      // Windows
      const winMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0xfde047,
        emissiveIntensity: 0.25,
        roughness: 0.25,
      });
      for (let wy = 3.6; wy < bHeight - 1; wy += 2.6) {
        for (let wz = -2.2; wz <= 2.2; wz += 2.2) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.1, 0.9), winMat);
          win.position.set(-side * (bWidth / 2 + 0.02), wy, wz);
          building.add(win);
        }
      }

      // Shop Awning + Signboard facing street
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.22, 6.2),
        new THREE.MeshStandardMaterial({
          color: awningColors[(seed + 1) % awningColors.length],
          roughness: 0.7,
        })
      );
      awning.position.set(-side * (bWidth / 2 + 0.7), 2.7, 0);
      awning.rotation.z = side * 0.28;
      building.add(awning);

      const signTex = textures.shopSigns[seed % textures.shopSigns.length];
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.25, 4.4),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
      );
      sign.position.set(-side * (bWidth / 2 + 0.15), 3.45, 0);
      building.add(sign);

      building.position.set(side * (9.8 + bWidth / 2), 0, zPos);
      chunk.add(building);

      // Street vendor cart or tree or pedestrian on sidewalk
      if (b % 2 === 0) {
        const cart = buildVendorCart(awningColors[(seed + 2) % awningColors.length]);
        cart.position.set(side * 7.2, 0.12, zPos + 2.5);
        cart.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        chunk.add(cart);
      } else {
        const tree = buildStreetTree();
        tree.position.set(side * 6.5, 0.12, zPos - 2);
        chunk.add(tree);
      }

      if ((seed + b) % 3 === 0) {
        const ped = buildSidewalkPerson(wallColors[(seed + 3) % wallColors.length]);
        ped.position.set(side * 5.8, 0.12, zPos - 1);
        chunk.add(ped);
      }
    });

    // Overhead festive bazaar bunting / electric pole every 20m
    if (b % 2 === 1) {
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
      [-1, 1].forEach((side) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.2, 8), poleMat);
        pole.position.set(side * 5.2, 3.6, zPos);
        const lampHead = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.18, 0.4),
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfacc15,
            emissiveIntensity: 0.6,
          })
        );
        lampHead.position.set(side * 4.75, 7.1, zPos);
        chunk.add(pole, lampHead);
      });
    }
  }

  return chunk;
}

function buildVendorCart(umbrellaColor: number): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 1.1), wood);
  base.position.y = 0.65;
  base.castShadow = true;

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.5, roughness: 0.4 })
  );
  pole.position.y = 1.6;

  const umbrella = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.65 })
  );
  umbrella.position.y = 2.65;

  const wheelL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12), wheelMat);
  wheelL.rotation.x = Math.PI / 2;
  wheelL.position.set(-0.55, 0.32, 0.58);
  const wheelR = wheelL.clone();
  wheelR.position.x = 0.55;

  // Fruit / chai pots on cart
  const pot = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 })
  );
  pot.position.set(0.35, 1.2, 0);

  g.add(base, pole, umbrella, wheelL, wheelR, pot);
  return g;
}

function buildStreetTree(): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.32, 2.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  trunk.position.y = 1.4;
  trunk.castShadow = true;

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
  const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25), leafMat);
  crown1.position.y = 3.3;
  crown1.castShadow = true;
  const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9), leafMat);
  crown2.position.set(0.55, 3.8, 0.3);
  g.add(trunk, crown1, crown2);
  return g;
}

function buildSidewalkPerson(shirtColor: number): THREE.Group {
  const g = new THREE.Group();
  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.65, 0.28),
    new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 })
  );
  shirt.position.y = 1.05;
  const legs = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.72, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
  );
  legs.position.y = 0.36;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.6 })
  );
  head.position.y = 1.58;
  g.add(legs, shirt, head);
  return g;
}

export function buildMountainsBackdrop(): THREE.Group {
  const g = new THREE.Group();
  const mMat1 = new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.92, flatShading: true });
  const mMat2 = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.92, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });

  for (let i = -5; i <= 5; i++) {
    const h = 28 + Math.abs(i * 7) % 24;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(22, h, 5), i % 2 === 0 ? mMat1 : mMat2);
    peak.position.set(i * 28, h / 2 - 2, -165 - (Math.abs(i) % 3) * 14);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(7.2, h * 0.34, 5), snowMat);
    cap.position.y = h * 0.34;
    peak.add(cap);
    g.add(peak);
  }
  return g;
}

export function buildObstacleMesh(kind: ObstacleKind, textures: ProceduralTextures): {
  group: THREE.Group;
  width: number;
  height: number;
  length: number;
  minY: number;
  roofY: number;
  hasRamp: boolean;
} {
  const group = new THREE.Group();

  if (kind === 'barrier_low') {
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), postMat);
    legL.position.set(-0.95, 0.5, 0);
    const legR = legL.clone();
    legR.position.x = 0.95;

    const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.18), stripeMat);
    board.position.y = 0.85;
    board.castShadow = true;

    const mid = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.43, 0.19), postMat);
    mid.position.y = 0.85;

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.52, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
    );
    cone.position.set(-0.7, 0.26, 0.35);

    group.add(legL, legR, board, mid, cone);
    return { group, width: 2.1, height: 1.15, length: 0.8, minY: 0, roofY: 0, hasRamp: false };
  }

  if (kind === 'barrier_high') {
    // Overhead bazaar archway sign — SLIDE UNDER!
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 8), poleMat);
    poleL.position.set(-1.15, 1.6, 0);
    const poleR = poleL.clone();
    poleR.position.x = 1.15;

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 1.35, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.5 })
    );
    banner.position.y = 2.15;
    banner.castShadow = true;

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.2, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
    );
    trim.position.y = 1.55;

    group.add(poleL, poleR, banner, trim);
    return { group, width: 2.2, height: 3.1, length: 0.9, minY: 1.25, roofY: 0, hasRamp: false };
  }

  if (kind === 'barrels') {
    const barrelColors = [0x0284c7, 0xf97316, 0x16a34a];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 0.95, 12),
        new THREE.MeshStandardMaterial({ color: barrelColors[i], roughness: 0.45, metalness: 0.35 })
      );
      b.position.set((i - 1) * 0.65, 0.48, i === 1 ? -0.15 : 0.15);
      b.castShadow = true;
      group.add(b);
    }
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.46),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 })
    );
    rock.position.set(0, 1.18, 0);
    group.add(rock);
    return { group, width: 2.0, height: 1.4, length: 1.3, minY: 0, roofY: 0, hasRamp: false };
  }

  if (kind === 'crates') {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const positions = [
      [-0.55, 0.45, 0],
      [0.55, 0.45, 0.08],
      [0, 1.3, -0.05],
    ];
    for (const [cx, cy, cz] of positions) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.95), woodMat);
      box.position.set(cx, cy, cz);
      box.castShadow = true;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.98), trimMat);
      brace.position.set(cx, cy, cz);
      group.add(box, brace);
    }
    return { group, width: 2.05, height: 1.75, length: 1.1, minY: 0, roofY: 1.75, hasRamp: false };
  }

  if (kind === 'road_sign') {
    // Construction sign + caution cones (jumpable!)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), poleMat);
    poleL.position.set(-0.7, 0.52, 0);
    const poleR = poleL.clone();
    poleR.position.x = 0.7;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 0.12), signMat);
    panel.position.y = 0.88;
    panel.castShadow = true;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.18, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    bar.position.y = 0.88;
    group.add(poleL, poleR, panel, bar);
    return { group, width: 1.95, height: 1.2, length: 0.7, minY: 0, roofY: 0, hasRamp: false };
  }

  if (kind === 'street_goat') {
    // Funny stubborn street goat blocking a lane
    const fur = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 1.25), fur);
    body.position.y = 0.75;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.55), fur);
    head.position.set(0, 1.15, 0.68);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 6), dark);
    hornL.position.set(-0.14, 1.48, 0.6);
    hornL.rotation.x = -0.3;
    const hornR = hornL.clone();
    hornR.position.x = 0.14;
    for (let lx = -0.22; lx <= 0.22; lx += 0.44) {
      for (let lz = -0.4; lz <= 0.4; lz += 0.8) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.52, 6), dark);
        leg.position.set(lx, 0.26, lz);
        group.add(leg);
      }
    }
    group.add(body, head, hornL, hornR);
    return { group, width: 1.4, height: 1.45, length: 1.6, minY: 0, roofY: 0, hasRamp: false };
  }

  if (kind === 'rickshaw') {
    // Pakistani/Indian CNG Auto-Rickshaw (Green body, Yellow canopy, 3 wheels!)
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35, metalness: 0.25 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, metalness: 0.2 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 2.6), greenMat);
    chassis.position.y = 0.72;
    chassis.castShadow = true;

    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 2.3, 10, 1, false, 0, Math.PI), yellowMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.position.set(0, 1.32, -0.1);
    canopy.castShadow = true;

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 0.12), glassMat);
    windshield.position.set(0, 1.45, 1.08);
    windshield.rotation.x = -0.2;

    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.75), greenMat);
    frontFender.position.set(0, 0.62, 1.35);

    const headlight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 })
    );
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(0, 0.8, 1.72);

    // 3 wheels
    const wFront = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), tireMat);
    wFront.rotation.z = Math.PI / 2;
    wFront.position.set(0, 0.32, 1.35);
    const wRearL = wFront.clone();
    wRearL.position.set(-0.88, 0.32, -0.85);
    const wRearR = wFront.clone();
    wRearR.position.set(0.88, 0.32, -0.85);

    group.add(chassis, canopy, windshield, frontFender, headlight, wFront, wRearL, wRearR);
    return { group, width: 1.9, height: 2.25, length: 3.1, minY: 0, roofY: 2.25, hasRamp: false };
  }

  if (kind === 'car') {
    // Realistic City Sedan / Taxi with sloped cabin, tinted glass, alloy wheels & headlights
    const carColors = [0xfacc15, 0xe2e8f0, 0x2563eb, 0xdc2626, 0x1e293b];
    const paintCol = carColors[Math.floor(Math.random() * carColors.length)];
    const paintMat = new THREE.MeshStandardMaterial({ color: paintCol, roughness: 0.22, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.85 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.82 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 });
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 1.6,
    });
    const tlMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.2,
    });

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.68, 4.35), paintMat);
    lowerBody.position.set(0, 0.68, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.62, 2.15), paintMat);
    cabin.position.set(0, 1.3, -0.15);
    cabin.castShadow = true;

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 0.14), glassMat);
    windshield.position.set(0, 1.26, 0.96);
    windshield.rotation.x = 0.48;

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.52, 0.14), glassMat);
    rearGlass.position.set(0, 1.26, -1.25);
    rearGlass.rotation.x = -0.45;

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.46, 1.75), glassMat);
    sideGlass.position.set(0, 1.3, -0.15);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.1), tireMat);
    grille.position.set(0, 0.62, 2.18);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), hlMat);
    hlL.position.set(-0.68, 0.72, 2.18);
    const hlR = hlL.clone();
    hlR.position.x = 0.68;

    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.1), tlMat);
    tlL.position.set(-0.68, 0.76, -2.18);
    const tlR = tlL.clone();
    tlR.position.x = 0.68;

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const lightPool = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.2), beamMat);
    lightPool.rotation.x = -Math.PI / 2;
    lightPool.position.set(0, 0.03, 4.2);

    const wheels: THREE.Mesh[] = [];
    for (const wz of [-1.32, 1.32]) {
      for (const wx of [-0.94, 0.94]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.36, wz);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), alloyMat);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(wx, 0.36, wz);
        group.add(tire, rim);
        wheels.push(tire);
      }
    }
    group.userData.wheels = wheels;

    group.add(lowerBody, cabin, windshield, rearGlass, sideGlass, grille, hlL, hlR, tlL, tlR, lightPool);
    return { group, width: 2.0, height: 1.65, length: 4.35, minY: 0, roofY: 1.65, hasRamp: false };
  }

  if (kind === 'truck') {
    // Colorful Jingle Truck ("HORN OK PLEASE")
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35, metalness: 0.2 });
    const artMat = new THREE.MeshStandardMaterial({ map: textures.truckArt, roughness: 0.45 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 });

    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.25, 4.2), artMat);
    cargo.position.set(0, 1.75, -0.7);
    cargo.castShadow = true;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.75, 1.6), cabMat);
    cab.position.set(0, 1.4, 2.1);
    cab.castShadow = true;

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.35), chromeMat);
    bumper.position.set(0, 0.55, 2.95);

    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.45, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
    );
    crown.position.set(0, 2.48, 2.25);

    for (const wz of [-1.8, 0.2, 2.0]) {
      for (const wx of [-1.05, 1.05]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.45, wz);
        group.add(wheel);
      }
    }

    group.add(cargo, cab, bumper, crown);
    return { group, width: 2.25, height: 2.9, length: 5.8, minY: 0, roofY: 2.9, hasRamp: false };
  }

  if (kind === 'bus' || kind === 'ramp_bus') {
    const isRampBus = kind === 'ramp_bus';
    const isRedBus = Math.random() > 0.45;
    const bodyColor = isRedBus ? 0xdc2626 : 0xf59e0b;
    const stripeColor = isRedBus ? 0xfef08a : 0x0f172a;
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.32, metalness: 0.22 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.35 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 1.5,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
    });

    const busLen = isRampBus ? 7.6 : 8.6;

    // Lower + main passenger body
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.55, busLen), bodyMat);
    hull.position.set(0, 1.62, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;

    // Signature wrap-around stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.28, busLen + 0.04), stripeMat);
    stripe.position.set(0, 1.32, 0);

    // Rounded roof cap + roof AC units
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.2, busLen - 0.35), roofMat);
    roof.position.set(0, 2.95, 0);
    roof.receiveShadow = true;

    for (const acZ of [-busLen * 0.22, busLen * 0.16]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 1.25), roofMat);
      ac.position.set(0, 3.12, acZ);
      group.add(ac);
    }

    // Large panoramic front windshield + LED destination banner
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.05, 0.12), glassMat);
    windshield.position.set(0, 1.98, busLen / 2 + 0.02);

    const ledBoard = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.12), ledMat);
    ledBoard.position.set(0, 2.68, busLen / 2 + 0.03);

    // Chrome bumper + dual headlights
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.28, 0.24), hubMat);
    bumper.position.set(0, 0.48, busLen / 2 + 0.06);

    const hlL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), headlightMat);
    hlL.rotation.x = Math.PI / 2;
    hlL.position.set(-0.76, 0.85, busLen / 2 + 0.05);
    const hlR = hlL.clone();
    hlR.position.x = 0.76;

    // Side mirrors
    [-1, 1].forEach((side) => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.12), tireMat);
      mirror.position.set(side * 1.28, 2.02, busLen / 2 - 0.15);
      group.add(mirror);
    });

    // Side passenger windows along both sides
    for (let wz = -busLen / 2 + 1.1; wz <= busLen / 2 - 1.1; wz += 1.55) {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.82, 1.1), glassMat);
      sideWin.position.set(0, 2.05, wz);
      group.add(sideWin);
    }

    // Large spinning bus wheels
    const wheels: THREE.Mesh[] = [];
    for (const wz of [-busLen * 0.3, busLen * 0.3]) {
      for (const wx of [-1.05, 1.05]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 14), tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.46, wz);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 10), hubMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(wx, 0.46, wz);
        group.add(tire, hub);
        wheels.push(tire);
      }
    }
    group.userData.wheels = wheels;

    // Ground headlight glow pool ahead of moving bus
    const busLightPool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 5.2),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    busLightPool.rotation.x = -Math.PI / 2;
    busLightPool.position.set(0, 0.03, busLen / 2 + 2.6);

    group.add(hull, stripe, roof, windshield, ledBoard, bumper, hlL, hlR, busLightPool);

    if (isRampBus) {
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.22, 5.2),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
      );
      ramp.position.set(0, 1.48, busLen / 2 + 2.15);
      ramp.rotation.x = 0.58;
      ramp.receiveShadow = true;
      group.add(ramp);
      return {
        group,
        width: 2.32,
        height: 3.1,
        length: busLen + 4.4,
        minY: 0,
        roofY: 3.08,
        hasRamp: true,
      };
    }

    return { group, width: 2.32, height: 3.1, length: busLen, minY: 0, roofY: 3.08, hasRamp: false };
  }

  // Detailed Express Train or Ramp Train with spinning bogie wheels, glowing headlights & side windows
  const isRamp = kind === 'ramp_train';
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.28, metalness: 0.38 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.4 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.75 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.5,
  });

  const carLen = isRamp ? 8.5 : 10.5;
  const car = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.55, carLen), bodyMat);
  car.position.set(0, 1.58, 0);
  car.castShadow = true;
  car.receiveShadow = true;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.38, carLen + 0.05), stripeMat);
  stripe.position.set(0, 1.35, 0);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, carLen - 0.3), roofMat);
  roof.position.set(0, 2.92, 0);
  roof.receiveShadow = true;

  const frontWindow = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.85, 0.12), winMat);
  frontWindow.position.set(0, 2.02, carLen / 2 + 0.02);

  // Dual glowing headlights
  const hlL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), headlightMat);
  hlL.rotation.x = Math.PI / 2;
  hlL.position.set(-0.72, 0.95, carLen / 2 + 0.04);
  const hlR = hlL.clone();
  hlR.position.x = 0.72;

  // Side passenger windows
  for (let wz = -carLen / 2 + 1.4; wz <= carLen / 2 - 1.4; wz += 1.9) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.68, 1.15), winMat);
    sideWin.position.set(0, 2.05, wz);
    group.add(sideWin);
  }

  // Bogie steel wheels
  const wheels: THREE.Mesh[] = [];
  for (const wz of [-carLen * 0.35, -carLen * 0.18, carLen * 0.18, carLen * 0.35]) {
    for (const wx of [-1.06, 1.06]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.34, wz);
      group.add(w);
      wheels.push(w);
    }
  }
  group.userData.wheels = wheels;

  group.add(car, stripe, roof, frontWindow, hlL, hlR);

  if (isRamp) {
    const rampGeo = new THREE.BoxGeometry(2.25, 0.22, 5.2);
    const ramp = new THREE.Mesh(
      rampGeo,
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 })
    );
    ramp.position.set(0, 1.45, carLen / 2 + 2.15);
    ramp.rotation.x = 0.58;
    ramp.receiveShadow = true;
    group.add(ramp);
    return {
      group,
      width: 2.35,
      height: 3.05,
      length: carLen + 4.4,
      minY: 0,
      roofY: 3.05,
      hasRamp: true,
    };
  }

  return { group, width: 2.35, height: 3.05, length: carLen, minY: 0, roofY: 3.05, hasRamp: false };
}

export function buildCoinMesh(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.88,
    roughness: 0.15,
  });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.11, 18), goldMat);
  rim.rotation.x = Math.PI / 2;
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.045, 8, 20),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.12,
    })
  );
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.21),
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfacc15,
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.12,
    })
  );
  star.scale.set(1, 1, 0.45);
  g.add(rim, outerRing, star);
  return g;
}

export function buildMoneyStackMesh(): THREE.Group {
  const g = new THREE.Group();
  const billMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    emissive: 0x15803d,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.15,
  });
  const topPrintMat = new THREE.MeshStandardMaterial({
    color: 0x86efac,
    emissive: 0x22c55e,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.2,
  });

  // Stack of crisp green cash bills tilted dynamically
  const stack = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.38, 0.46), billMat);
  const topSheet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.4, 0.36), topPrintMat);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.49), bandMat);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.035, 8, 20),
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.7,
    })
  );

  stack.rotation.z = 0.22;
  topSheet.rotation.z = 0.22;
  strap.rotation.z = 0.22;
  g.add(stack, topSheet, strap, halo);
  return g;
}

export function buildPowerupMesh(type: PowerupType): THREE.Group {
  const g = new THREE.Group();
  const color = type === 'magnet' ? 0xf43f5e : type === 'shield' ? 0x06b6d4 : 0xf97316;

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.06, 8, 20),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    })
  );
  const core = new THREE.Mesh(
    type === 'magnet'
      ? new THREE.TorusGeometry(0.24, 0.09, 8, 14, Math.PI)
      : type === 'shield'
      ? new THREE.OctahedronGeometry(0.34)
      : new THREE.ConeGeometry(0.24, 0.64, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: color,
      emissiveIntensity: 0.5,
      metalness: 0.65,
      roughness: 0.2,
    })
  );
  g.add(halo, core);
  return g;
}

export interface PrizeStageSet {
  group: THREE.Group;
  ps5Model: THREE.Group;
  gta6Box: THREE.Group;
  spotlightRing: THREE.Mesh;
}

export function buildPrizeStageSet(textures: ProceduralTextures): PrizeStageSet {
  const group = new THREE.Group();

  // Wide glossy obsidian prize arena floor (never floating in void)
  const plazaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 120),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.35 })
  );
  plazaFloor.rotation.x = -Math.PI / 2;
  plazaFloor.position.set(0, 0.01, -20);
  plazaFloor.receiveShadow = true;
  group.add(plazaFloor);

  // Red Carpet VIP Runway leading up to the Grand Prize Stage
  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.04, 24),
    new THREE.MeshStandardMaterial({ map: textures.redCarpet, roughness: 0.72 })
  );
  carpet.position.set(0, 0.03, -11);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Gold Stanchion Posts lining the Red Carpet
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.16 });
  const velvetRopeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  for (let pz = -4; pz >= -15; pz -= 3.6) {
    [-2.1, 2.1].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.0, 10), goldMat);
      post.position.set(px, 0.52, pz);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), goldMat);
      knob.position.set(px, 1.05, pz);
      group.add(post, knob);
    });
    if (pz > -15) {
      [-2.1, 2.1].forEach((px) => {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.6, 8), velvetRopeMat);
        rope.rotation.x = Math.PI / 2;
        rope.position.set(px, 0.85, pz - 1.8);
        group.add(rope);
      });
    }
  }

  // Grand Stepped Golden Podium Platform at z = -19.5
  const stageBase = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.2, 0.36, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.45 })
  );
  stageBase.position.set(0, 0.2, -19.5);
  stageBase.receiveShadow = true;

  const stageTrim = new THREE.Mesh(
    new THREE.TorusGeometry(5.7, 0.1, 10, 36),
    goldMat
  );
  stageTrim.rotation.x = Math.PI / 2;
  stageTrim.position.set(0, 0.38, -19.5);

  // Illuminated Golden Vault Archway behind podium
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(4.8, 0.24, 12, 32, Math.PI),
    goldMat
  );
  arch.position.set(0, 0.35, -22.2);

  const neonArch = new THREE.Mesh(
    new THREE.TorusGeometry(4.45, 0.09, 10, 32, Math.PI),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.4,
    })
  );
  neonArch.position.set(0, 0.35, -22.15);

  const spotlightRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.1, 0.08, 8, 36),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
    })
  );
  spotlightRing.rotation.x = Math.PI / 2;
  spotlightRing.position.set(0, 0.4, -19.5);

  group.add(stageBase, stageTrim, arch, neonArch, spotlightRing);

  // LEFT PEDESTAL: Stylized 3D Next-Gen Console (PS5 + Controller)
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.28 });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
  });

  const ps5Ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 1.1, 18), pedMat);
  ps5Ped.position.set(-2.7, 0.72, -19.2);
  const ps5Ring = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.05, 8, 24), cyanGlowMat);
  ps5Ring.rotation.x = Math.PI / 2;
  ps5Ring.position.set(-2.7, 1.27, -19.2);
  group.add(ps5Ped, ps5Ring);

  const ps5Model = new THREE.Group();
  ps5Model.position.set(-2.7, 2.35, -19.2);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.1 });
  const blackCoreMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.18, metalness: 0.45 });

  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.64, 0.08, 18), blackCoreMat);
  baseDisc.position.y = -0.82;
  const coreTower = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.55, 0.88), blackCoreMat);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.66, 0.96), whiteMat);
  wingL.position.set(-0.22, 0.03, 0);
  wingL.rotation.z = 0.06;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.66, 0.96), whiteMat);
  wingR.position.set(0.22, 0.03, 0);
  wingR.rotation.z = -0.06;
  const ledStripL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.48, 0.06), cyanGlowMat);
  ledStripL.position.set(-0.15, 0.02, 0.43);
  const ledStripR = ledStripL.clone();
  ledStripR.position.x = 0.15;

  // Stylized Dual-Grip Controller resting in front of console
  const ctrlBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.32), whiteMat);
  ctrlBody.position.set(0, -0.62, 0.62);
  ctrlBody.rotation.x = -0.3;
  const gripL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.18, 6, 8), blackCoreMat);
  gripL.position.set(-0.26, -0.7, 0.68);
  gripL.rotation.set(-0.35, 0, 0.28);
  const gripR = gripL.clone();
  gripR.position.x = 0.26;
  gripR.rotation.z = -0.28;
  const touchGlow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.16), cyanGlowMat);
  touchGlow.position.set(0, -0.54, 0.64);
  touchGlow.rotation.x = -0.3;

  ps5Model.add(baseDisc, coreTower, wingL, wingR, ledStripL, ledStripR, ctrlBody, gripL, gripR, touchGlow);
  group.add(ps5Model);

  // RIGHT PEDESTAL: Stylized 3D GTA 6 Collector's Game Case
  const pinkGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.35,
  });
  const gtaPed = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 1.1, 18), pedMat);
  gtaPed.position.set(2.7, 0.72, -19.2);
  const gtaRing = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.05, 8, 24), pinkGlowMat);
  gtaRing.rotation.x = Math.PI / 2;
  gtaRing.position.set(2.7, 1.27, -19.2);
  group.add(gtaPed, gtaRing);

  const gta6Box = new THREE.Group();
  gta6Box.position.set(2.7, 2.4, -19.2);
  const coverMat = new THREE.MeshStandardMaterial({ map: textures.gta6Cover, roughness: 0.24, metalness: 0.25 });
  const caseSpineMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.4 });
  const gameCase = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 1.48, 0.22),
    [caseSpineMat, caseSpineMat, caseSpineMat, caseSpineMat, coverMat, coverMat]
  );
  const caseHalo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 8, 24), pinkGlowMat);
  gta6Box.add(gameCase, caseHalo);
  group.add(gta6Box);

  return { group, ps5Model, gta6Box, spotlightRing };
}
