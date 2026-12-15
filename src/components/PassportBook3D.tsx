import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createBackCoverCanvas,
  createFrontCoverCanvases,
  isInsideGeometricG,
} from '../lib/coverArtwork';

interface PassportBook3DProps {
  isOpening: boolean;
  side?: 'front' | 'back';
  holderName?: string;
  onBookClick: () => void;
  onOpenAnimationComplete?: () => void;
  onDragProgressChange?: (progress: number) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRoundedBookShape(width: number, height: number, outerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const r = outerRadius;
  const y0 = -height / 2;
  const y1 = height / 2;

  shape.moveTo(0, y0);
  shape.lineTo(width - r, y0);
  shape.quadraticCurveTo(width, y0, width, y0 + r);
  shape.lineTo(width, y1 - r);
  shape.quadraticCurveTo(width, y1, width - r, y1);
  shape.lineTo(0, y1);
  shape.closePath();
  return shape;
}

function createFrontCoverPbrMaps(
  maxAnisotropy: number,
  holderName: string,
): {
  map: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const { albedoCanvas, foilCanvas, roughCanvas, bumpCanvas } =
    createFrontCoverCanvases(holderName);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const metalnessMap = new THREE.CanvasTexture(foilCanvas);
  metalnessMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, metalnessMap, roughnessMap, bumpMap };
}

function createBackCoverTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = createBackCoverCanvas();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPageEdgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ece5d6';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 512; i += 4) {
    const shade = i % 12 === 0 ? '#bfb49f' : i % 8 === 0 ? '#d9d0be' : '#f3eee3';
    ctx.fillStyle = shade;
    ctx.fillRect(0, i, 512, 1.8);
    ctx.fillStyle = i % 8 === 0 ? 'rgba(95, 84, 66, 0.26)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(i, 0, 1.8, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 36, 256, 256, 205);
  grad.addColorStop(0, 'rgba(4, 24, 14, 0.72)');
  grad.addColorStop(0.5, 'rgba(4, 24, 14, 0.36)');
  grad.addColorStop(0.78, 'rgba(4, 24, 14, 0.1)');
  grad.addColorStop(1, 'rgba(4, 24, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Renders authentic Page 01 ("№ 01 YOUR PASSPORT") for the inside of the front cover,
 * so hinging the 3D front cover open reveals real passport details instead of a blank card.
 */
function createInsidePage01Texture(
  maxAnisotropy: number,
  holderName: string,
): THREE.CanvasTexture {
  const w = 768;
  const h = 1056;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Archival cream paper base with subtle spine shadow on the right edge
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, w, h);
  const spineGrad = ctx.createLinearGradient(w - 90, 0, w, 0);
  spineGrad.addColorStop(0, 'rgba(18, 28, 60, 0)');
  spineGrad.addColorStop(1, 'rgba(18, 28, 60, 0.16)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(w - 90, 0, 90, h);

  // Top Pill Badge: № 01  YOUR PASSPORT
  ctx.fillStyle = '#171717';
  ctx.beginPath();
  ctx.roundRect(64, 62, 82, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#f5f2ea';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('№ 01', 105, 80);

  ctx.fillStyle = '#5c5850';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('YOUR PASSPORT', 162, 80);

  // Deep royal-indigo halftone G square stamp (top-left)
  ctx.fillStyle = '#2d44c8';
  ctx.beginPath();
  ctx.roundRect(64, 134, 240, 240, 12);
  ctx.fill();

  const gGrid = 11;
  const gPad = 36;
  const gSpan = 240 - gPad * 2;
  const gStep = gSpan / (gGrid - 1);
  ctx.fillStyle = '#eef2ff';
  for (let r = 0; r < gGrid; r++) {
    for (let c = 0; c < gGrid; c++) {
      if (!isInsideGeometricG(c / (gGrid - 1), r / (gGrid - 1))) continue;
      ctx.beginPath();
      ctx.arc(64 + gPad + c * gStep, 134 + gPad + r * gStep, gStep * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Right metadata column next to G square
  const mx = 336;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#736d62';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('PASSPORT EDITION', mx, 162);
  ctx.fillStyle = '#3147d1';
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('2026', mx, 214);

  ctx.fillStyle = '#736d62';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('PROTECTION LAYER', mx, 274);
  ctx.fillStyle = '#171717';
  ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Google + PIN', mx, 310);

  ctx.fillStyle = '#736d62';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('HOLDER', mx, 354);
  ctx.fillStyle = '#171717';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText((holderName || 'GIGBOUNTY REWARDS').toUpperCase().slice(0, 18), mx, 384);

  // Large editorial GIGBOUNTY display wordmark
  ctx.fillStyle = '#2d44c8';
  ctx.font = '800 84px "Barlow Condensed", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GIGBOUNTY', 64, 492);

  // Editorial serif body copy
  ctx.fillStyle = '#33302b';
  ctx.font = '400 23px "Newsreader", Georgia, serif';
  ctx.fillText('Official GigBounty Reward Passport. Sign in and', 64, 558);
  ctx.fillText('verify your 6-digit PIN to unseal assigned gift card', 64, 592);
  ctx.fillText('rewards.', 64, 626);

  // Bottom passport MRZ strip
  ctx.strokeStyle = 'rgba(23, 23, 23, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 886);
  ctx.lineTo(w - 76, 886);
  ctx.stroke();

  ctx.fillStyle = '#5c5850';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('P<GB<<GIGBOUNTY<<<<<<<<<<<REWARD<2026<<<<<<<', 64, 926);
  ctx.fillText('GB2026<<PINVAULT<<VERIFIED<<<<<<<<<<<<<<<26', 64, 956);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Renders authentic Page 02 ("WELCOME TO GIGBOUNTY" + Continue with Google + stamps + HELLO sticker)
 * right onto the top inner leaf under the front cover so dragging the cover halfway reveals real page details!
 */
function createInsidePage02Texture(
  maxAnisotropy: number,
  holderName: string,
): THREE.CanvasTexture {
  const w = 768;
  const h = 1056;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm archival cream base + left spine valley shading
  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(0, 0, w, h);
  const spineGrad = ctx.createLinearGradient(0, 0, 96, 0);
  spineGrad.addColorStop(0, 'rgba(14, 22, 48, 0.22)');
  spineGrad.addColorStop(0.45, 'rgba(14, 22, 48, 0.06)');
  spineGrad.addColorStop(1, 'rgba(14, 22, 48, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 96, h);

  // Subtle right-edge perforated GIGBOUNTY vertical punch
  ctx.save();
  ctx.fillStyle = 'rgba(23, 23, 23, 0.26)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const punchWord = 'GIGBOUNTY';
  for (let i = 0; i < punchWord.length; i++) {
    ctx.fillText(punchWord[i], w - 34, 152 + i * 34);
  }
  ctx.restore();

  // Top brand eyebrow
  ctx.fillStyle = '#344ad1';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GIGBOUNTY REWARD PASSPORT', 86, 118);

  // Stacked editorial display heading
  ctx.fillStyle = '#171717';
  ctx.font = '800 72px "Barlow Condensed", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('WELCOME TO', 86, 204);
  ctx.fillText('GIGBOUNTY', 86, 274);

  // Subtitle
  ctx.fillStyle = '#47433c';
  ctx.font = '400 26px "Newsreader", Georgia, serif';
  ctx.fillText('Your rewards journey starts here.', 86, 336);

  // Dark Continue with Google button
  ctx.fillStyle = '#171717';
  ctx.beginPath();
  ctx.roundRect(86, 404, 530, 88, 14);
  ctx.fill();

  // Crisp Google white badge + multi-color G inside button
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(116, 424, 48, 48, 8);
  ctx.fill();
  ctx.fillStyle = '#4285F4';
  ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('G', 140, 450);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Continue with Google', 190, 449);

  // Helper copy beneath button
  ctx.fillStyle = '#4f4a42';
  ctx.font = '400 21px "Newsreader", Georgia, serif';
  ctx.fillText('Authenticate with your Google account to verify your', 86, 538);
  ctx.fillText('identity and enter your six-digit security PIN.', 86, 568);

  // 4 circular passport step stamps
  const stamps = [
    { top: 'GOOGLE', sub: 'STEP 1' },
    { top: '6-PIN', sub: 'STEP 2' },
    { top: 'REDEEM', sub: 'STEP 3' },
    { top: 'VAULT', sub: '2026' },
  ];
  stamps.forEach((st, idx) => {
    const cx = 148 + idx * 136;
    const cy = 690;
    ctx.save();
    ctx.strokeStyle = 'rgba(23, 23, 23, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#5c5850';
    ctx.textAlign = 'center';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(st.top, cx, cy - 8);
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#827c72';
    ctx.fillText(st.sub, cx, cy + 14);
    ctx.restore();
  });

  // Footer ENTRY · P.02
  ctx.fillStyle = '#6f6a61';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ENTRY · P.02', 86, 932);

  // Signature tilted red HELLO my name is sticker (bottom-right)
  ctx.save();
  ctx.translate(520, 888);
  ctx.rotate(-0.12);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.roundRect(-130, -76, 268, 162, 16);
  ctx.fill();

  ctx.fillStyle = '#d94848';
  ctx.beginPath();
  ctx.roundRect(-134, -80, 268, 162, 16);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('HELLO', 0, -50);
  ctx.font = 'italic 15px "Newsreader", Georgia, serif';
  ctx.fillText('my name is', 0, -28);

  ctx.fillStyle = '#fbfaf6';
  ctx.beginPath();
  ctx.roundRect(-118, -14, 236, 68, 8);
  ctx.fill();

  const stickerName =
    holderName && holderName !== 'GIGBOUNTY REWARDS'
      ? holderName.trim().split(/\s+/)[0].toUpperCase().slice(0, 12)
      : 'MEMBER';
  ctx.fillStyle = '#171717';
  ctx.font = '700 32px "Permanent Marker", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(stickerName, 0, 22);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('GIGBOUNTY · CLASS OF 2026', 0, 68);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Renders authentic Page 07-08 Archive details for the inside back cover when reopening from Spread 5.
 */
function createBackInnerPageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 768;
  const h = 1056;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#171717';
  ctx.beginPath();
  ctx.roundRect(74, 72, 118, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#f5f2ea';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT · 2026', 133, 90);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#171717';
  ctx.font = '800 68px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PASSPORT', 74, 210);
  ctx.fillText('ARCHIVE', 74, 276);

  ctx.fillStyle = '#47433c';
  ctx.font = '400 25px "Newsreader", Georgia, serif';
  ctx.fillText('Thank you for being a part of GigBounty.', 74, 342);
  ctx.fillText('Your verified gift card redemptions are logged here.', 74, 378);

  ctx.strokeStyle = 'rgba(23, 23, 23, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(74, 444, w - 148, 220, 14);
  ctx.stroke();

  ctx.fillStyle = '#3147d1';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText('REWARD VAULT · VERIFIED', 106, 514);
  ctx.fillStyle = '#5c5850';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('EDITION: 2026 GIGBOUNTY PASSPORT', 106, 566);
  ctx.fillText('SECURITY: GOOGLE AUTH + 6-DIGIT PIN', 106, 604);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function PassportBook3D({
  isOpening,
  side = 'front',
  holderName = 'GIGBOUNTY REWARDS',
  onBookClick,
  onOpenAnimationComplete,
  onDragProgressChange,
}: PassportBook3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isOpeningRef = useRef(isOpening);
  const onBookClickRef = useRef(onBookClick);
  const onOpenDoneRef = useRef(onOpenAnimationComplete);
  const onDragProgressRef = useRef(onDragProgressChange);
  const triggerRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isOpeningRef.current = isOpening;
    triggerRenderRef.current?.();
  }, [isOpening]);

  useEffect(() => {
    onBookClickRef.current = onBookClick;
    onOpenDoneRef.current = onOpenAnimationComplete;
    onDragProgressRef.current = onDragProgressChange;
  }, [onBookClick, onOpenAnimationComplete, onDragProgressChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 520;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Overhead flat-lay studio camera with full 180-degree cover-swing headroom (zero corner clipping)
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
    camera.position.set(0.08, 0.16, 12.2);
    camera.lookAt(0, 0, 0);

    // Balanced daylight studio lighting matching sunlit cutting-mat photography
    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x16442a, 0.56);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.45);
    keyLight.position.set(3.8, 5.5, 6.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbcd4ff, 0.65);
    rimLight.position.set(-4.8, 2.8, 2.2);
    scene.add(rimLight);

    // Physical Passport Dimensions (exact 1:1 single-page aspect ratio matching open passport spread)
    const bookW = 3.28;
    const bookH = 4.18;
    const coverT = 0.068;
    const pagesT = 0.28;
    const totalT = coverT * 2 + pagesT;
    const cornerR = 0.2;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const frontPbr = createFrontCoverPbrMaps(maxAniso, holderName);
    const backCoverTex = createBackCoverTexture(maxAniso);
    const insidePage01Tex = createInsidePage01Texture(maxAniso, holderName);
    const insidePage02Tex = createInsidePage02Texture(maxAniso, holderName);
    const backInnerPageTex = createBackInnerPageTexture(maxAniso);
    const pageEdgeTex = createPageEdgeTexture(maxAniso);
    const shadowTex = createContactShadowTexture();

    const leatherMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x22367c,
      roughness: 0.78,
      metalness: 0.05,
      bumpMap: frontPbr.bumpMap,
      bumpScale: 0.035,
      clearcoat: 0.04,
      clearcoatRoughness: 0.65,
    });

    const frontFaceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: frontPbr.map,
      metalnessMap: frontPbr.metalnessMap,
      roughnessMap: frontPbr.roughnessMap,
      bumpMap: frontPbr.bumpMap,
      bumpScale: 0.042,
      metalness: 0.88,
      roughness: 0.92,
      envMapIntensity: 1.12,
      clearcoat: 0.06,
      clearcoatRoughness: 0.52,
    });

    const backFaceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: backCoverTex,
      bumpMap: frontPbr.bumpMap,
      bumpScale: 0.036,
      roughness: 0.82,
      metalness: 0.04,
    });

    const insideFrontPageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: insidePage01Tex,
      roughness: 0.9,
      metalness: 0.0,
    });

    const backInsidePageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: backInnerPageTex,
      roughness: 0.9,
      metalness: 0.0,
    });

    const paperTopMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4f0e7,
      roughness: 0.9,
      metalness: 0.0,
    });

    const paperEdgeMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pageEdgeTex,
      roughness: 0.84,
      metalness: 0.02,
    });

    const bookRoot = new THREE.Group();
    scene.add(bookRoot);

    const bookPivot = new THREE.Group();
    bookPivot.position.set(-bookW / 2, 0, 0);
    bookRoot.add(bookPivot);

    // Grounded soft desk shadow directly beneath book
    const shadowPlaneGeo = new THREE.PlaneGeometry(4.95, 5.5);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.position.set(bookW / 2 + 0.12, -0.14, -totalT / 2 - 0.16);
    bookPivot.add(shadowPlane);

    const coverShape = createRoundedBookShape(bookW, bookH, cornerR);
    const artworkPlaneGeo = new THREE.ShapeGeometry(coverShape, 18);
    const posAttr = artworkPlaneGeo.attributes.position;
    const uvArray = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvArray[i * 2] = posAttr.getX(i) / bookW;
      uvArray[i * 2 + 1] = (posAttr.getY(i) + bookH / 2) / bookH;
    }
    artworkPlaneGeo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));

    // Back leather cover slab + Image 9 back cover artwork inside spine-anchored Back Hinge Group
    const coverGeo = new THREE.ExtrudeGeometry(coverShape, {
      depth: coverT,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 4,
      curveSegments: 18,
    });
    const backHinge = new THREE.Group();
    backHinge.position.set(0, 0, -pagesT / 2);
    bookPivot.add(backHinge);

    const backCoverMesh = new THREE.Mesh(coverGeo, leatherMaterial);
    backCoverMesh.position.set(0, 0, -coverT);
    backHinge.add(backCoverMesh);

    backFaceMaterial.polygonOffset = true;
    backFaceMaterial.polygonOffsetFactor = -1;
    backFaceMaterial.polygonOffsetUnits = -1;
    const backArtworkPlate = new THREE.Mesh(artworkPlaneGeo, backFaceMaterial);
    backArtworkPlate.rotation.y = Math.PI;
    backArtworkPlate.position.set(bookW, 0, -coverT - 0.02);
    backHinge.add(backArtworkPlate);

    const backInsideLining = new THREE.Mesh(artworkPlaneGeo, backInsidePageMat);
    backInsideLining.position.set(0, 0, 0.018);
    backHinge.add(backInsideLining);

    // Inset ivory pages block
    const pagesW = bookW - 0.09;
    const pagesH = bookH - 0.12;
    const pagesShape = createRoundedBookShape(pagesW, pagesH, cornerR - 0.04);
    const pagesGeo = new THREE.ExtrudeGeometry(pagesShape, {
      depth: pagesT,
      bevelEnabled: false,
      curveSegments: 16,
    });
    const pagesMesh = new THREE.Mesh(pagesGeo, [paperTopMaterial, paperEdgeMaterial]);
    pagesMesh.position.set(0.02, 0, -pagesT / 2);
    bookPivot.add(pagesMesh);

    // Smooth curved pebble leather spine wrapping left edge
    const spineRadius = totalT / 2 + 0.018;
    const spineGeo = new THREE.CylinderGeometry(
      spineRadius,
      spineRadius,
      bookH + 0.025,
      24,
      1,
      false,
      Math.PI,
      Math.PI,
    );
    const spineMesh = new THREE.Mesh(spineGeo, leatherMaterial);
    spineMesh.position.set(0.01, 0, 0);
    bookPivot.add(spineMesh);

    // Properly UV-mapped Page 02 plate right on top of the inner paper stack
    const firstLeafGeo = new THREE.ShapeGeometry(pagesShape, 16);
    const leafPos = firstLeafGeo.attributes.position;
    const leafUv = new Float32Array(leafPos.count * 2);
    for (let i = 0; i < leafPos.count; i++) {
      leafUv[i * 2] = leafPos.getX(i) / pagesW;
      leafUv[i * 2 + 1] = (leafPos.getY(i) + pagesH / 2) / pagesH;
    }
    firstLeafGeo.setAttribute('uv', new THREE.BufferAttribute(leafUv, 2));

    const firstLeafPivot = new THREE.Group();
    firstLeafPivot.position.set(0.025, 0, pagesT / 2 + 0.006);
    bookPivot.add(firstLeafPivot);

    const firstLeafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: insidePage02Tex,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const firstLeafMesh = new THREE.Mesh(firstLeafGeo, firstLeafMat);
    firstLeafPivot.add(firstLeafMesh);

    // Back-side inner archive page plate (visible when opening back cover on Spread 5)
    const backPagePlate = new THREE.Mesh(firstLeafGeo, backInsidePageMat);
    backPagePlate.rotation.y = Math.PI;
    backPagePlate.position.set(0.025 + pagesW, 0, -pagesT / 2 - 0.006);
    bookPivot.add(backPagePlate);

    // Front Cover Hinge Group
    const frontHinge = new THREE.Group();
    frontHinge.position.set(0, 0, pagesT / 2);
    bookPivot.add(frontHinge);

    const frontCoverSlab = new THREE.Mesh(coverGeo, leatherMaterial);
    frontHinge.add(frontCoverSlab);

    frontFaceMaterial.polygonOffset = true;
    frontFaceMaterial.polygonOffsetFactor = -1;
    frontFaceMaterial.polygonOffsetUnits = -1;
    const frontArtworkPlate = new THREE.Mesh(artworkPlaneGeo, frontFaceMaterial);
    frontArtworkPlate.position.set(0, 0, coverT + 0.02);
    frontHinge.add(frontArtworkPlate);

    const insideLining = new THREE.Mesh(artworkPlaneGeo, insideFrontPageMat);
    insideLining.rotation.y = Math.PI;
    insideLining.position.set(bookW, 0, -0.02);
    frontHinge.add(insideLining);

    // Grounded flat-lay book: NO full-book 360 spinning! Dragging left (front) or right (back)
    // physically hinges the hard cover open in lockstep with the user's cursor arrow.
    const isBack = side === 'back';
    let pointerHoverX = 0;
    let pointerHoverY = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragMovedDist = 0;
    let dragOpenTarget = 0;

    const restRotX = -0.025;
    const baseRotY = isBack ? Math.PI : 0;
    const restRotY = baseRotY + (isBack ? 0.025 : -0.025);
    let currentRotX = restRotX;
    let currentRotY = restRotY;
    let currentPosY = -0.18;
    let openProgress = 0;
    let notifiedOpenComplete = false;
    let lastReportedDrag = 0;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      currentPosY = 0;
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepAndRender() {
      if (disposed) return;
      renderDirty = false;

      const now = performance.now();
      const rawDt = Math.max(0.016, (now - lastTime) / 1000);
      const dt = Math.min(rawDt, 0.05);
      lastTime = now;

      const opening = isOpeningRef.current;

      // Subtle foil glint on hover only — book stays firmly grounded, never spins around
      const hoverScale = isDragging || opening ? 0 : 1;
      const targetRotX = restRotX + pointerHoverY * 0.035 * hoverScale;
      const targetRotY = restRotY + pointerHoverX * 0.045 * hoverScale;
      const targetPosY = 0;

      const dampFactor = 1 - Math.exp(-9.0 * dt);
      currentRotX += (targetRotX - currentRotX) * dampFactor;
      currentRotY += (targetRotY - currentRotY) * dampFactor;
      currentPosY += (targetPosY - currentPosY) * dampFactor;

      if (opening) {
        const openDt = isSoftwareGl ? Math.min(rawDt, 0.25) : dt;
        openProgress = Math.min(1, openProgress + openDt * (reducedMotion ? 6 : 2.3));
      } else if (isDragging) {
        // Track cursor arrow smoothly 1:1 while user pulls the cover open
        const dragDamp = 1 - Math.exp(-18.0 * dt);
        openProgress += (dragOpenTarget - openProgress) * dragDamp;
        notifiedOpenComplete = false;
      } else {
        // Spring gently shut if released before commit threshold
        openProgress = Math.max(0, openProgress - dt * 3.8);
        notifiedOpenComplete = false;
      }

      if (Math.abs(openProgress - lastReportedDrag) > 0.02) {
        lastReportedDrag = openProgress;
        onDragProgressRef.current?.(openProgress);
      }

      const easedOpen = isDragging
        ? openProgress
        : 1 - Math.pow(1 - openProgress, 3);
      const leafEased = Math.max(0, (openProgress - 0.16) / 0.84);
      const smoothLeaf = leafEased * leafEased * (3 - 2 * leafEased);

      if (!isBack) {
        frontHinge.rotation.y = -easedOpen * Math.PI * 0.92;
        backHinge.rotation.y = 0;
        firstLeafPivot.rotation.y = -smoothLeaf * Math.PI * 0.18;
        bookRoot.position.x = easedOpen * 1.6;
      } else {
        frontHinge.rotation.y = 0;
        backHinge.rotation.y = easedOpen * Math.PI * 0.92;
        firstLeafPivot.rotation.y = 0;
        bookRoot.position.x = -easedOpen * 1.6;
      }

      bookRoot.position.y = currentPosY;
      bookRoot.rotation.x = currentRotX;
      bookRoot.rotation.y = currentRotY;

      camera.position.z = 12.2 + easedOpen * 0.45;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      if (opening && openProgress >= 1 && !notifiedOpenComplete) {
        notifiedOpenComplete = true;
        onOpenDoneRef.current?.();
      }

      const stillSettling =
        isDragging ||
        Math.abs(targetRotX - currentRotX) > 0.0015 ||
        Math.abs(targetRotY - currentRotY) > 0.0015 ||
        Math.abs(targetPosY - currentPosY) > 0.002 ||
        (opening && openProgress < 1) ||
        (!opening && openProgress > 0.001);

      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (renderDirty || stillSettling) {
          requestRender();
        }
      };

      if (isSoftwareGl) afterDraw(done);
      else done();
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(stepAndRender);
    }

    triggerRenderRef.current = requestRender;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const handlePointerDown = (e: PointerEvent) => {
      if (isOpeningRef.current) return;
      isDragging = true;
      dragMovedDist = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragOpenTarget = 0;
      renderer.domElement.style.cursor = 'grabbing';
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      requestRender();
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (isDragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        dragMovedDist = Math.max(dragMovedDist, Math.hypot(dx, dy));
        const dragSpan = Math.min(300, Math.max(190, rect.width * 0.42));
        // Front cover opens as you pull LEFT (dx < 0); Back cover reopens as you pull RIGHT (dx > 0)
        const rawProgress = isBack ? dx / dragSpan : -dx / dragSpan;
        dragOpenTarget = THREE.MathUtils.clamp(rawProgress, 0, 0.94);
      } else {
        pointerHoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerHoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }
      requestRender();
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const committedDrag = dragOpenTarget >= 0.22;
      const simpleClick = dragMovedDist < 8;
      if ((committedDrag || simpleClick) && !isOpeningRef.current) {
        onBookClickRef.current();
      } else {
        dragOpenTarget = 0;
      }
      requestRender();
    };

    const handlePointerLeave = () => {
      if (!isDragging) {
        pointerHoverX = 0;
        pointerHoverY = 0;
        requestRender();
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };

    const handleContextRestored = () => {
      setWebglFailed(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      triggerRenderRef.current = null;
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      coverGeo.dispose();
      pagesGeo.dispose();
      spineGeo.dispose();
      firstLeafGeo.dispose();
      artworkPlaneGeo.dispose();
      shadowPlaneGeo.dispose();

      leatherMaterial.dispose();
      frontFaceMaterial.dispose();
      backFaceMaterial.dispose();
      insideFrontPageMat.dispose();
      backInsidePageMat.dispose();
      paperTopMaterial.dispose();
      paperEdgeMaterial.dispose();
      firstLeafMat.dispose();
      shadowPlaneMat.dispose();

      frontPbr.map.dispose();
      frontPbr.metalnessMap.dispose();
      frontPbr.roughnessMap.dispose();
      frontPbr.bumpMap.dispose();
      backCoverTex.dispose();
      insidePage01Tex.dispose();
      insidePage02Tex.dispose();
      backInnerPageTex.dispose();
      pageEdgeTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [holderName, side]);

  if (webglFailed) {
    return (
      <div
        onClick={onBookClick}
        className="relative mx-auto w-[310px] sm:w-[360px] aspect-[3/4.1] rounded-r-2xl rounded-l-sm bg-[#23377e] p-7 flex flex-col items-center justify-between text-[#dde4f8] cursor-pointer select-none shadow-2xl"
        data-testid="passport-cover-fallback"
      >
        {side === 'back' ? (
          <>
            <div />
            <div className="w-24 h-24 flex items-center justify-center opacity-75">
              <svg viewBox="0 0 100 100" className="w-full h-full" fill="#111d4d">
                <path d="M16 14 H84 V32 H35 V68 H65 V56 H49 V40 H84 V86 H16 Z" />
              </svg>
            </div>
            <div className="text-[11px] font-semibold tracking-[0.16em] uppercase">
              GIGBOUNTY REWARD PASSPORT
            </div>
          </>
        ) : (
          <>
            <div className="w-full flex items-start justify-between text-[11px] font-bold tracking-widest">
              <span>GIGBOUNTY</span>
              <span className="font-mono">2026</span>
            </div>
            <div className="text-center font-sans text-3xl font-extrabold leading-none tracking-tight">
              <div>REWARD</div>
              <div>PASSPORT</div>
            </div>
            <div className="w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full" fill="#dce3f8">
                <path d="M16 14 H84 V32 H35 V68 H65 V56 H49 V40 H84 V86 H16 Z" />
              </svg>
            </div>
            <div className="text-base sm:text-lg font-extrabold tracking-[0.18em] uppercase text-center leading-tight">
              {holderName}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid={side === 'back' ? 'passport-3d-back-canvas' : 'passport-3d-canvas'}
      className="relative z-10 w-full max-w-[1120px] h-[560px] sm:h-[740px] lg:h-[880px] -my-12 sm:-my-[115px] lg:-my-[146px] mx-auto"
      aria-label={
        side === 'back'
          ? 'GigBounty 2026 Reward Passport Back Cover — drag right or click to reopen last page'
          : 'Interactive 3D GigBounty 2026 Reward Passport Cover — drag left or click to open'
      }
    />
  );
}
