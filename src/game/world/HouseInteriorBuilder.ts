import * as THREE from 'three';
import { FURNITURE_CATALOG } from '../../data/phase3WorldContent';
import { HouseInfo } from '../../types/game';
import { createArchitectureTextures, createInteriorTextures } from './ProceduralNature';

export interface BuiltHouseInterior {
  root: THREE.Group;
  updateInterior: (params: {
    house: HouseInfo;
    placedFurnitureIds: string[];
    wins: number;
    podiums: number;
    suitColor?: string;
  }) => void;
  dispose: () => void;
}

export function buildHouseInterior(): BuiltHouseInterior {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const intTex = createInteriorTextures();
  track(intTex.woodMap);
  track(intTex.woodBump);
  track(intTex.rugMap);

  const archTex = createArchitectureTextures(4);
  track(archTex.stuccoMap);
  track(archTex.stuccoBump);
  track(archTex.brickMap);
  track(archTex.brickBump);

  // Room dimensions: 12m x 12m
  const floorGeo = track(new THREE.PlaneGeometry(12, 12));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#B58D6B',
      map: intTex.woodMap,
      bumpMap: intTex.woodBump,
      bumpScale: 0.018,
      roughness: 0.42,
      metalness: 0.06,
    }),
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  root.add(floor);

  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: '#252C38',
      map: archTex.stuccoMap,
      bumpMap: archTex.stuccoBump,
      bumpScale: 0.012,
      roughness: 0.78,
    }),
  );
  const accentWallMat = track(
    new THREE.MeshStandardMaterial({
      color: '#475569',
      map: archTex.brickMap,
      bumpMap: archTex.brickBump,
      bumpScale: 0.02,
      roughness: 0.85,
    }),
  );
  const baseboardMat = track(
    new THREE.MeshStandardMaterial({ color: '#0F131A', roughness: 0.55, metalness: 0.12 }),
  );
  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#FF3B30',
      roughness: 0.32,
      metalness: 0.4,
    }),
  );

  // Back, Left, Right walls + Recessed Architectural Baseboard Molding + Ceiling
  const backWallGeo = track(new THREE.BoxGeometry(12, 4.4, 0.3));
  const backWall = new THREE.Mesh(backWallGeo, accentWallMat);
  backWall.position.set(0, 2.2, -6);
  backWall.receiveShadow = true;

  const sideWallGeo = track(new THREE.BoxGeometry(0.3, 4.4, 12));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-6, 2.2, 0);
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(6, 2.2, 0);
  rightWall.receiveShadow = true;

  const ceilingGeo = track(new THREE.PlaneGeometry(12, 12));
  ceilingGeo.rotateX(Math.PI / 2);
  const ceilingMat = track(new THREE.MeshStandardMaterial({ color: '#161B24', roughness: 0.85 }));
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.position.y = 4.4;

  // Baseboards
  const bbBackGeo = track(new THREE.BoxGeometry(11.8, 0.16, 0.08));
  const bbBack = new THREE.Mesh(bbBackGeo, baseboardMat);
  bbBack.position.set(0, 0.08, -5.82);
  const bbSideGeo = track(new THREE.BoxGeometry(0.08, 0.16, 11.8));
  const bbLeft = new THREE.Mesh(bbSideGeo, baseboardMat);
  bbLeft.position.set(-5.82, 0.08, 0);
  const bbRight = new THREE.Mesh(bbSideGeo, baseboardMat);
  bbRight.position.set(5.82, 0.08, 0);

  // Panoramic Window Mullions + Night City Glass on right wall
  const bayFrameGeo = track(new THREE.BoxGeometry(0.18, 2.9, 6.2));
  const bayGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0C1729',
      roughness: 0.05,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.48,
    }),
  );
  const bayGlass = new THREE.Mesh(bayFrameGeo, bayGlassMat);
  bayGlass.position.set(5.84, 2.0, 0.5);

  const mullionGeo = track(new THREE.BoxGeometry(0.24, 2.95, 0.12));
  for (const mz of [-2.55, -0.5, 1.55, 3.55]) {
    const mul = new THREE.Mesh(mullionGeo, baseboardMat);
    mul.position.set(5.84, 2.0, mz);
    root.add(mul);
  }
  const winHeaderGeo = track(new THREE.BoxGeometry(0.26, 0.14, 6.3));
  const winTop = new THREE.Mesh(winHeaderGeo, baseboardMat);
  winTop.position.set(5.84, 3.45, 0.5);
  const winBot = new THREE.Mesh(winHeaderGeo, baseboardMat);
  winBot.position.set(5.84, 0.55, 0.5);
  root.add(winTop, winBot);

  // Framed Automotive Art Prints on Left Wall
  const artFrameGeo = track(new THREE.BoxGeometry(0.06, 1.25, 0.92));
  const artCanvasGeo = track(new THREE.BoxGeometry(0.07, 1.08, 0.76));
  const artCanvasMat = track(new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45 }));
  for (const az of [-2.4, -0.8, 0.8]) {
    const af = new THREE.Mesh(artFrameGeo, baseboardMat);
    af.position.set(-5.82, 2.15, az);
    const ac = new THREE.Mesh(artCanvasGeo, artCanvasMat);
    ac.position.set(-5.81, 2.15, az);
    root.add(af, ac);
  }

  // Sculpted Wardrobe Valet Rack (Back-Left)
  const wardrobeGroup = new THREE.Group();
  wardrobeGroup.position.set(-1.5, 0, -5.2);
  const rackBaseGeo = track(new THREE.BoxGeometry(1.75, 0.14, 0.65));
  const rackMat = track(new THREE.MeshStandardMaterial({ color: '#181E29', roughness: 0.42, metalness: 0.65 }));
  const rackBase = new THREE.Mesh(rackBaseGeo, rackMat);
  rackBase.position.y = 0.07;
  const rackPostGeo = track(new THREE.CylinderGeometry(0.03, 0.03, 2.05, 10));
  for (const rx of [-0.78, 0.78]) {
    const post = new THREE.Mesh(rackPostGeo, rackMat);
    post.position.set(rx, 1.05, 0);
    wardrobeGroup.add(post);
  }
  const rackBarGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 1.64, 10));
  rackBarGeo.rotateZ(Math.PI / 2);
  const rackBar = new THREE.Mesh(rackBarGeo, rackMat);
  rackBar.position.y = 2.02;

  // Tailored Racing Jacket Hanging on Rack (lathed torso bust instead of raw box)
  const suitProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.04),
    new THREE.Vector2(0.22, 0.45),
    new THREE.Vector2(0.25, 0.72),
    new THREE.Vector2(0.11, 0.88),
    new THREE.Vector2(0.0, 0.9),
  ];
  const suitGeo = track(new THREE.LatheGeometry(suitProfile, 16));
  suitGeo.scale(1.15, 1.0, 0.55);
  const suitMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#FF3B30', roughness: 0.55, sheen: 0.4 }),
  );
  const suitMesh = new THREE.Mesh(suitGeo, suitMat);
  suitMesh.position.set(-0.25, 1.05, 0.05);
  wardrobeGroup.add(rackBase, rackBar, suitMesh);

  // Trophy Credenza & Floating Display Shelf (Back-Right)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(2.2, 0, -5.3);
  const shelfGeo = track(new THREE.BoxGeometry(3.2, 0.1, 0.58));
  const shelfMesh = new THREE.Mesh(shelfGeo, rackMat);
  shelfMesh.position.y = 1.45;
  const pedestalGeo = track(new THREE.BoxGeometry(3.2, 1.15, 0.62));
  const pedestalMesh = new THREE.Mesh(pedestalGeo, wallMat);
  pedestalMesh.position.y = 0.58;
  shelfGroup.add(pedestalMesh, shelfMesh);

  const trophyContainer = new THREE.Group();
  shelfGroup.add(trophyContainer);

  // Warm Interior Architectural Downlights + Accent Wash
  const roomKeyLight = new THREE.PointLight('#FFE8C8', 16, 18, 1.4);
  roomKeyLight.position.set(-0.6, 3.85, 0.4);
  const roomFillLight = new THREE.PointLight('#BAE6FD', 7, 16, 1.5);
  roomFillLight.position.set(3.8, 3.2, 1.6);

  root.add(
    floor,
    backWall,
    leftWall,
    rightWall,
    ceiling,
    bbBack,
    bbLeft,
    bbRight,
    bayGlass,
    wardrobeGroup,
    shelfGroup,
    roomKeyLight,
    roomFillLight,
  );

  // Sculpted Realistic Furniture Catalog
  const furnitureMeshes = new Map<string, THREE.Group>();
  const darkLeatherMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#1C212B',
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.16,
      clearcoatRoughness: 0.42,
    }),
  );
  const cushionMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#2B3240',
      roughness: 0.72,
      sheen: 0.5,
      sheenColor: new THREE.Color('#64748B'),
    }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8C6446',
      map: intTex.woodMap,
      bumpMap: intTex.woodBump,
      bumpScale: 0.015,
      roughness: 0.48,
    }),
  );
  const rugMat = track(
    new THREE.MeshStandardMaterial({
      map: intTex.rugMap,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const glassTopMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0F172A',
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
      clearcoat: 1.0,
    }),
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.88, roughness: 0.22 }),
  );
  const plantMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#2E6F3E',
      roughness: 0.56,
      sheen: 0.3,
      sheenColor: new THREE.Color('#86EFAC'),
      side: THREE.DoubleSide,
    }),
  );
  const ceramicPotMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#E2E8F0', roughness: 0.28, clearcoat: 0.65 }),
  );
  const speakerConeMat = track(
    new THREE.MeshStandardMaterial({ color: '#090D14', roughness: 0.35, metalness: 0.3 }),
  );
  const neonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#FF3B30',
      emissive: '#FF3B30',
      emissiveIntensity: 2.0,
      roughness: 0.18,
    }),
  );

  // Reusable leaf shape for realistic indoor tropical fiddle-leaf fig plant (no cone!)
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.16, 0.15, 0.14, 0.36);
  leafShape.quadraticCurveTo(0.05, 0.52, 0, 0.56);
  leafShape.quadraticCurveTo(-0.05, 0.52, -0.14, 0.36);
  leafShape.quadraticCurveTo(-0.16, 0.15, 0, 0);
  const leafGeo = track(new THREE.ShapeGeometry(leafShape, 6));
  const leafPos = leafGeo.attributes.position;
  for (let i = 0; i < leafPos.count; i++) {
    const lx = leafPos.getX(i);
    const ly = leafPos.getY(i);
    const t = ly / 0.56;
    leafPos.setZ(i, Math.sin(t * Math.PI) * 0.08 - Math.abs(lx) * 0.18);
  }
  leafGeo.computeVertexNormals();

  // Soft beveled cushion block helper
  const makeCushionGeo = (w: number, h: number, d: number) => {
    const s = new THREE.Shape();
    const hw = w * 0.5;
    const hh = h * 0.5;
    s.moveTo(-hw, -hh);
    s.lineTo(hw, -hh);
    s.lineTo(hw, hh);
    s.lineTo(-hw, hh);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -d * 0.5);
    return track(geo);
  };

  for (const item of FURNITURE_CATALOG) {
    const g = new THREE.Group();
    g.position.set(item.pos[0], item.pos[1], item.pos[2]);
    g.rotation.y = item.rotY;

    if (item.id === 'furn-sofa') {
      const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(2.48, 0.14, 0.96)), woodMat);
      plinth.position.y = 0.09;
      const seatGeo = makeCushionGeo(0.76, 0.16, 0.82);
      for (const sx of [-0.79, 0, 0.79]) {
        const seat = new THREE.Mesh(seatGeo, darkLeatherMat);
        seat.position.set(sx, 0.27, 0.05);
        g.add(seat);
      }
      const back = new THREE.Mesh(makeCushionGeo(2.38, 0.44, 0.18), darkLeatherMat);
      back.position.set(0, 0.56, -0.35);
      const armGeo = makeCushionGeo(0.16, 0.42, 0.88);
      const armL = new THREE.Mesh(armGeo, darkLeatherMat);
      armL.position.set(-1.18, 0.42, 0);
      const armR = new THREE.Mesh(armGeo, darkLeatherMat);
      armR.position.set(1.18, 0.42, 0);
      const pillowGeo = makeCushionGeo(0.32, 0.28, 0.12);
      const pilL = new THREE.Mesh(pillowGeo, cushionMat);
      pilL.position.set(-0.92, 0.52, -0.14);
      pilL.rotation.set(-0.22, 0.3, 0.1);
      g.add(plinth, back, armL, armR, pilL);
    } else if (item.id === 'furn-table') {
      const top = new THREE.Mesh(makeCushionGeo(1.38, 0.035, 0.78), glassTopMat);
      top.position.y = 0.42;
      const frame = new THREE.Mesh(track(new THREE.BoxGeometry(1.32, 0.04, 0.72)), woodMat);
      frame.position.y = 0.38;
      const legGeo = track(new THREE.CylinderGeometry(0.022, 0.015, 0.38, 10));
      for (const [lx, lz] of [
        [-0.6, -0.3],
        [0.6, -0.3],
        [-0.6, 0.3],
        [0.6, 0.3],
      ]) {
        const leg = new THREE.Mesh(legGeo, metalMat);
        leg.position.set(lx, 0.19, lz);
        g.add(leg);
      }
      g.add(top, frame);
    } else if (item.id === 'furn-simrig') {
      const railGeo = track(new THREE.BoxGeometry(0.08, 0.1, 1.8));
      for (const rx of [-0.36, 0.36]) {
        const rail = new THREE.Mesh(railGeo, metalMat);
        rail.position.set(rx, 0.08, 0);
        g.add(rail);
      }
      const seatBase = new THREE.Mesh(makeCushionGeo(0.52, 0.12, 0.52), trimMat);
      seatBase.position.set(0, 0.24, 0.46);
      const seatBack = new THREE.Mesh(makeCushionGeo(0.5, 0.78, 0.12), trimMat);
      seatBack.position.set(0, 0.64, 0.68);
      seatBack.rotation.x = -0.18;
      const wheelStand = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.68, 0.12)), darkLeatherMat);
      wheelStand.position.set(0, 0.46, -0.45);
      const simWheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.02, 8, 18)), metalMat);
      simWheel.position.set(0, 0.74, -0.34);
      simWheel.rotation.x = -0.3;
      const screenFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.28, 0.56, 0.06)), darkLeatherMat);
      screenFrame.position.set(0, 1.05, -0.78);
      const screenDisplay = new THREE.Mesh(track(new THREE.PlaneGeometry(1.2, 0.48)), neonMat);
      screenDisplay.position.set(0, 1.05, -0.748);
      g.add(seatBase, seatBack, wheelStand, simWheel, screenFrame, screenDisplay);
    } else if (item.id === 'furn-neon') {
      const tubeGeo = track(new THREE.TorusGeometry(0.58, 0.032, 10, 28, Math.PI));
      const arc = new THREE.Mesh(tubeGeo, neonMat);
      arc.position.y = -0.1;
      const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, 2.2, 10)), neonMat);
      bar.rotation.z = Math.PI / 2;
      g.add(arc, bar);
    } else if (item.id === 'furn-plant') {
      const potProfile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.22, 0.0),
        new THREE.Vector2(0.32, 0.25),
        new THREE.Vector2(0.29, 0.48),
        new THREE.Vector2(0.25, 0.48),
      ];
      const potGeo = track(new THREE.LatheGeometry(potProfile, 18));
      const pot = new THREE.Mesh(potGeo, ceramicPotMat);
      const soilGeo = track(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14));
      const soil = new THREE.Mesh(soilGeo, speakerConeMat);
      soil.position.y = 0.44;
      const stemGeo = track(new THREE.CylinderGeometry(0.022, 0.035, 1.05, 8));
      const stem = new THREE.Mesh(stemGeo, woodMat);
      stem.position.y = 0.9;
      g.add(pot, soil, stem);

      // Multi-tiered arching tropical Fiddle-Leaf Fig foliage (replaces toy cone)
      for (let lf = 0; lf < 14; lf++) {
        const yaw = lf * 2.39996;
        const height = 0.65 + (lf / 14) * 0.78;
        const tilt = 0.55 + (1 - lf / 14) * 0.45;
        const leaf = new THREE.Mesh(leafGeo, plantMat);
        leaf.position.set(Math.cos(yaw) * 0.04, height, Math.sin(yaw) * 0.04);
        leaf.rotation.y = yaw;
        leaf.rotation.x = tilt;
        const sc = 0.72 + (1 - Math.abs(lf / 14 - 0.45)) * 0.45;
        leaf.scale.setScalar(sc);
        g.add(leaf);
      }
    } else if (item.id === 'furn-toolrack') {
      const chest = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 1.05, 0.62)), trimMat);
      chest.position.y = 0.58;
      const worktop = new THREE.Mesh(track(new THREE.BoxGeometry(1.54, 0.06, 0.66)), metalMat);
      worktop.position.y = 1.13;
      const drawerStripGeo = track(new THREE.BoxGeometry(1.36, 0.04, 0.04));
      for (const dy of [0.35, 0.55, 0.75, 0.95]) {
        const ds = new THREE.Mesh(drawerStripGeo, metalMat);
        ds.position.set(0, dy, 0.31);
        g.add(ds);
      }
      const tire = new THREE.Mesh(track(new THREE.TorusGeometry(0.28, 0.11, 10, 20)), speakerConeMat);
      tire.rotation.y = Math.PI / 2;
      tire.position.set(0, 1.44, 0);
      g.add(chest, worktop, tire);
    } else if (item.id === 'furn-speakers') {
      const cabGeo = track(new THREE.BoxGeometry(0.38, 1.38, 0.4));
      const coneGeo = track(new THREE.CylinderGeometry(0.11, 0.06, 0.04, 14));
      coneGeo.rotateX(Math.PI / 2);
      const tweeterGeo = track(new THREE.CylinderGeometry(0.05, 0.04, 0.03, 12));
      tweeterGeo.rotateX(Math.PI / 2);
      for (const sx of [-0.36, 0.36]) {
        const sp = new THREE.Mesh(cabGeo, woodMat);
        sp.position.set(sx, 0.7, 0);
        const w1 = new THREE.Mesh(coneGeo, speakerConeMat);
        w1.position.set(sx, 0.52, 0.21);
        const w2 = new THREE.Mesh(coneGeo, speakerConeMat);
        w2.position.set(sx, 0.84, 0.21);
        const tw = new THREE.Mesh(tweeterGeo, metalMat);
        tw.position.set(sx, 1.14, 0.21);
        g.add(sp, w1, w2, tw);
      }
    } else {
      const rug = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.025, 2.5)), rugMat);
      rug.position.y = 0.012;
      g.add(rug);
    }

    g.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    root.add(g);
    furnitureMeshes.set(item.id, g);
  }

  // Sculpted Lathe Trophy Cups
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.92, roughness: 0.14 }),
  );
  const silverMat = track(
    new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.92, roughness: 0.16 }),
  );
  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.09, 0.0),
    new THREE.Vector2(0.08, 0.05),
    new THREE.Vector2(0.03, 0.1),
    new THREE.Vector2(0.03, 0.18),
    new THREE.Vector2(0.11, 0.24),
    new THREE.Vector2(0.13, 0.36),
    new THREE.Vector2(0.10, 0.36),
    new THREE.Vector2(0.0, 0.24),
  ];
  const cupGeo = track(new THREE.LatheGeometry(cupProfile, 16));

  let lastTrophySig = '';

  return {
    root,
    updateInterior: ({ house, placedFurnitureIds, wins, podiums, suitColor }) => {
      floorMat.color.set(
        house.zoneId === 'neon-city'
          ? '#6E5A4B'
          : house.zoneId === 'desert'
            ? '#B08562'
            : house.zoneId === 'snow-peaks'
              ? '#8C7A6B'
              : '#A67C58',
      );
      suitMat.color.set(suitColor || house.themeColor);
      trimMat.color.set(house.themeColor);

      const placedSet = new Set(placedFurnitureIds);
      for (const [id, mesh] of furnitureMeshes.entries()) {
        mesh.visible = placedSet.has(id);
      }

      const trophySig = `${wins}-${podiums}`;
      if (trophySig !== lastTrophySig) {
        lastTrophySig = trophySig;
        while (trophyContainer.children.length > 0) {
          trophyContainer.remove(trophyContainer.children[0]);
        }
        const totalShow = Math.min(7, Math.max(1, podiums));
        for (let i = 0; i < totalShow; i++) {
          const isWin = i < wins;
          const tMesh = new THREE.Mesh(cupGeo, isWin ? goldMat : silverMat);
          tMesh.position.set(-1.1 + i * 0.36, 1.5, 0);
          trophyContainer.add(tMesh);
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
