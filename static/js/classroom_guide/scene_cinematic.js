// 교실안내 3D 화면의 고화질(시네마틱) 표현 — 방과후 플랫폼 체험 화면(embed) 전용
//
// scene.js 의 GuideScene 이 options.cinematic 일 때만 불러 쓴다. 실제 교실안내(편집기·공유 링크)는 이 파일을 쓰지 않는다.
//  - 물리 기반 재질(PBR) + 영화 톤매핑(ACES) + 하늘/구름 + 환경 반사 + 4K 그림자
//  - 창문·기둥·처마가 달린 외벽, 옥상 설비, 유리 현관
//  - 도로·보도·울타리·가로수·자동차·학생, 운동장 트랙·농구장·놀이터·텃밭·정원
//  - 교실 안쪽: 마루·타일 바닥, 책걸상, 칠판, 문틀과 열린 문, 책장, 책상 등 방 종류별 가구
import * as THREE from '../vendor/three/three.module.js';
import {
    ROOM_TYPES, buildingColor, canHaveDoors, doorSegment, gateSpan, landmarkLabel, topFloor,
} from './model.js';

export const CINE_FH = 1.8;           // 한 층 높이(칸 단위). 한 칸 = 2m 이므로 3.6m
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 18);
const SPH = new THREE.SphereGeometry(1, 16, 12);
const CONE = new THREE.ConeGeometry(1, 1, 14);
const CAPSULE = new THREE.CapsuleGeometry(0.07, 0.3, 4, 8);
const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

function rngOf(seed) {
    let a = seed >>> 0;
    return () => {
        a += 0x6d2b79f5;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function tint(hex, amount) {
    const c = new THREE.Color(hex);
    const hsl = {};
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
    return `#${c.getHexString()}`;
}

function mix(hexA, hexB, t) {
    return `#${new THREE.Color(hexA).lerp(new THREE.Color(hexB), t).getHexString()}`;
}

/** 이 면(건물 바깥 한 변) 위에 놓는 직사각형. a = 변을 따른 시작 위치(절대 격자), off = 벽에서 바깥으로 떨어진 거리. */
function faceRect(b, side, a, len, off, depth) {
    if (side === 's') return { cx: a + len / 2, cz: b.z + b.rows + off + depth / 2, sx: len, sz: depth };
    if (side === 'n') return { cx: a + len / 2, cz: b.z - off - depth / 2, sx: len, sz: depth };
    if (side === 'e') return { cx: b.x + b.cols + off + depth / 2, cz: a + len / 2, sx: depth, sz: len };
    return { cx: b.x - off - depth / 2, cz: a + len / 2, sx: depth, sz: len };
}

// ---------------------------------------------------------------- 무늬(캔버스) 정의
// 모두 이어 붙여도 티가 덜 나도록 가장자리를 맞춰 그린다. tile = 무늬 한 장이 덮는 칸 수.
function speckle(ctx, w, h, rnd, n, colors, size = 2, alpha = 0.5) {
    for (let i = 0; i < n; i += 1) {
        ctx.globalAlpha = alpha * (0.4 + rnd() * 0.6);
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * size, 1 + rnd() * size);
    }
    ctx.globalAlpha = 1;
}

const TEX = {
    stucco: { w: 256, h: 256, tile: 6, draw(ctx, w, h) {
        const r = rngOf(11);
        ctx.fillStyle = '#f7f5f1';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 2600, ['#ffffff', '#d9d5cc', '#ece8df', '#bdb7aa'], 2.5, 0.35);
        for (let i = 0; i < 26; i += 1) {   // 얼룩
            const g = ctx.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 40 + r() * 50);
            g.addColorStop(0, 'rgba(120,110,95,.05)');
            g.addColorStop(1, 'rgba(120,110,95,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
        }
    } },
    grass: { w: 512, h: 512, tile: 14, draw(ctx, w, h) {
        const r = rngOf(5);
        ctx.fillStyle = '#7da957';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 90; i += 1) {   // 큼직한 색 번짐
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 40 + r() * 60);
            g.addColorStop(0, r() > 0.5 ? 'rgba(98,150,70,.35)' : 'rgba(150,185,95,.30)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.save();
            ctx.translate(r() * w, r() * h);
            ctx.fillStyle = g;
            ctx.fillRect(-100, -100, 200, 200);
            ctx.restore();
        }
        speckle(ctx, w, h, r, 9000, ['#5f8f45', '#8dbb63', '#6e9d4d', '#a3c872', '#527f3c'], 2, 0.5);
    } },
    paver: { w: 256, h: 256, tile: 8, draw(ctx, w, h) {
        const r = rngOf(3);
        ctx.fillStyle = '#d6cfc0';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < 4; y += 1) {
            for (let x = 0; x < 4; x += 1) {
                ctx.fillStyle = `rgba(${r() > 0.5 ? '255,250,240' : '120,110,95'},${0.04 + r() * 0.07})`;
                ctx.fillRect(x * 64, y * 64, 64, 64);
            }
        }
        ctx.strokeStyle = 'rgba(110,100,85,.45)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 4; i += 1) {
            ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(w, i * 64); ctx.stroke();
        }
        speckle(ctx, w, h, r, 900, ['#b7af9f', '#ece6d8'], 2, 0.4);
    } },
    asphalt: { w: 256, h: 256, tile: 8, draw(ctx, w, h) {
        const r = rngOf(9);
        ctx.fillStyle = '#464b53';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 5000, ['#5c616a', '#383c43', '#6b7079', '#30343a'], 2, 0.6);
    } },
    wood: { w: 256, h: 256, tile: 3, draw(ctx, w, h) {
        const r = rngOf(21);
        for (let i = 0; i < 8; i += 1) {
            ctx.fillStyle = `hsl(${28 + r() * 8},${46 + r() * 12}%,${58 + r() * 12}%)`;
            ctx.fillRect(0, i * 32, w, 32);
            ctx.strokeStyle = 'rgba(90,55,25,.10)';
            ctx.lineWidth = 1;
            for (let k = 0; k < 7; k += 1) {
                const y = i * 32 + 3 + r() * 26;
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + (r() - 0.5) * 3); ctx.stroke();
            }
            ctx.fillStyle = 'rgba(70,40,15,.38)';
            ctx.fillRect(0, i * 32 + 31, w, 1);
            const seam = r() * w;
            ctx.fillRect(seam, i * 32, 1, 32);
        }
    } },
    terrazzo: { w: 256, h: 256, tile: 6, draw(ctx, w, h) {
        const r = rngOf(31);
        ctx.fillStyle = '#ece8e0';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 1800, ['#b8b3a8', '#d5d0c5', '#ffffff', '#9c978d', '#c9b8a4'], 3, 0.6);
        ctx.strokeStyle = 'rgba(150,143,130,.55)';
        ctx.lineWidth = 2;
        for (const p of [0, 128, 256]) {
            ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
    } },
    tile: { w: 256, h: 256, tile: 3, draw(ctx, w, h) {
        ctx.fillStyle = '#e4eef2';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(150,175,188,.8)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 8; i += 1) {
            ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * 32); ctx.lineTo(w, i * 32); ctx.stroke();
        }
    } },
    lino: { w: 256, h: 256, tile: 5, draw(ctx, w, h) {
        const r = rngOf(41);
        ctx.fillStyle = '#d4dae1';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 1500, ['#c3cad3', '#e6eaee', '#b5bdc7'], 3, 0.5);
        ctx.fillStyle = 'rgba(120,130,145,.35)';
        ctx.fillRect(0, 0, w, 2);
        ctx.fillRect(0, 0, 2, h);
    } },
    carpet: { w: 256, h: 256, tile: 4, draw(ctx, w, h) {
        const r = rngOf(51);
        ctx.fillStyle = '#8d98a6';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 7000, ['#7a8594', '#a1abb8', '#6f7a89'], 2, 0.5);
    } },
    stone: { w: 256, h: 256, tile: 6, draw(ctx, w, h) {
        const r = rngOf(61);
        for (let y = 0; y < 2; y += 1) {
            for (let x = 0; x < 2; x += 1) {
                ctx.fillStyle = (x + y) % 2 ? '#dcd2bf' : '#ebe4d5';
                ctx.fillRect(x * 128, y * 128, 128, 128);
            }
        }
        speckle(ctx, w, h, r, 1200, ['#c8bda8', '#f5efe2', '#b8ad98'], 2, 0.45);
        ctx.strokeStyle = 'rgba(120,108,90,.55)';
        ctx.lineWidth = 3;
        for (const p of [0, 128, 256]) {
            ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
    } },
    concrete: { w: 256, h: 256, tile: 6, draw(ctx, w, h) {
        const r = rngOf(71);
        ctx.fillStyle = '#c8cbd0';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 3000, ['#b3b7be', '#dcdfe3', '#a4a8af'], 2, 0.5);
    } },
    soil: { w: 256, h: 256, tile: 4, draw(ctx, w, h) {
        const r = rngOf(81);
        ctx.fillStyle = '#7a5a3f';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 3500, ['#6a4c34', '#8d6c4c', '#5b402c'], 2, 0.6);
        for (let i = 0; i < 4; i += 1) {   // 이랑
            ctx.fillStyle = 'rgba(55,35,20,.30)';
            ctx.fillRect(0, i * 64 + 4, w, 8);
            ctx.fillStyle = 'rgba(110,160,70,.55)';
            for (let x = 6; x < w; x += 16) {
                ctx.beginPath(); ctx.arc(x + r() * 4, i * 64 + 30, 6 + r() * 3, 0, Math.PI * 2); ctx.fill();
            }
        }
    } },
    flowers: { w: 256, h: 256, tile: 3, draw(ctx, w, h) {
        const r = rngOf(91);
        ctx.fillStyle = '#6f9f58';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 2500, ['#5a8a47', '#86b46c'], 3, 0.5);
        const pal = ['#f472b6', '#facc15', '#fb7185', '#f8fafc', '#a78bfa', '#fb923c'];
        for (let i = 0; i < 220; i += 1) {
            ctx.fillStyle = pal[Math.floor(r() * pal.length)];
            ctx.beginPath(); ctx.arc(r() * w, r() * h, 2 + r() * 3.5, 0, Math.PI * 2); ctx.fill();
        }
    } },
    rubber: { w: 128, h: 128, tile: 3, draw(ctx, w, h) {
        const r = rngOf(101);
        ctx.fillStyle = '#c86f4a';
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, 2400, ['#b05a38', '#d98660', '#9f4f31'], 2, 0.6);
    } },
};

export class Cinematic {
    constructor(scene) {
        this.s = scene;
        this.movers = [];
        this.fb = null;
        const r = scene.renderer;
        const gl = r.getContext();
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
        this.lite = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.12;
        r.shadowMap.type = THREE.PCFSoftShadowMap;
        if (this.lite) r.setPixelRatio(1);
        scene.camera.far = 1800;
        scene.camera.updateProjectionMatrix();
        this._sky();
        this._lights();
        r.domElement.classList.add('cg-canvas--cine');
    }

    // ------------------------------------------------------------ 하늘·빛
    _sky() {
        const s = this.s;
        const uniforms = {
            top: { value: new THREE.Color('#2a68b4') },
            mid: { value: new THREE.Color('#79b0e6') },
            hor: { value: new THREE.Color('#dcebf6') },
            sunDir: { value: new THREE.Vector3(-0.55, 0.6, 0.55).normalize() },
            time: { value: 0 },
        };
        const material = new THREE.ShaderMaterial({
            uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
            vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `
                uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; uniform float time;
                varying vec3 vDir;
                float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
                float fbm(vec2 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
                void main(){
                    vec3 d = normalize(vDir);
                    float h = clamp(d.y, 0.0, 1.0);
                    vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, h));
                    col = mix(col, top, smoothstep(0.18, 0.85, h));
                    float sd = max(dot(d, normalize(sunDir)), 0.0);
                    col += vec3(1.0, 0.86, 0.62) * (pow(sd, 500.0) * 2.5 + pow(sd, 10.0) * 0.16);
                    vec2 uv = d.xz / (d.y + 0.32) * 1.7 + vec2(time * 0.012, 0.0);
                    float c = smoothstep(0.5, 0.86, fbm(uv));
                    c *= smoothstep(0.02, 0.22, d.y);
                    col = mix(col, vec3(1.0), c * 0.82);
                    gl_FragColor = vec4(col, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        });
        this.skyUniforms = uniforms;
        const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
        sky.frustumCulled = false;
        sky.renderOrder = -10;
        s.scene.add(sky);
        s.scene.background = new THREE.Color('#dcebf6');
        s.scene.fog = new THREE.Fog('#dcebf6', 170, 520);
        try {
            const pm = new THREE.PMREMGenerator(s.renderer);
            const envScene = new THREE.Scene();
            envScene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material.clone()));
            s.scene.environment = pm.fromScene(envScene, 0, 1, 3000).texture;
            pm.dispose();
        } catch (e) { /* 환경 반사를 못 만들면 빛만으로 그린다 */ }
    }

    _lights() {
        const s = this.s;
        s.hemi.color.set('#cfe3ff');
        s.hemi.groundColor.set('#8a9a6e');
        s.hemi.intensity = 0.7;
        s.sun.color.set('#ffe6c4');
        s.sun.intensity = 3.2;
        const size = this.lite ? 2048 : Math.min(4096, s.renderer.capabilities.maxTextureSize);
        s.sun.shadow.mapSize.set(size, size);
        s.sun.shadow.bias = -0.0004;
        s.sun.shadow.normalBias = 0.035;
        this.fill = new THREE.DirectionalLight('#b9d2ff', 0.55);
        s.scene.add(this.fill, this.fill.target);
    }

    /** 부지 크기가 정해진 뒤 해 방향(그림자 길이)과 하늘의 해 위치를 맞춘다. */
    afterWorld(span) {
        const s = this.s;
        s.sun.position.set(-span * 0.62, span * 0.55, span * 0.5);
        this.skyUniforms.sunDir.value.copy(s.sun.position).normalize();
        this.fill.position.set(span * 0.6, span * 0.3, -span * 0.5);
        const cam = s.sun.shadow.camera;
        cam.left = -span * 0.78; cam.right = span * 0.78; cam.top = span * 0.78; cam.bottom = -span * 0.78;
        cam.near = 1; cam.far = span * 3;
        cam.updateProjectionMatrix();
    }

    // ------------------------------------------------------------ 재질
    makeMaterial(color, opts = {}) {
        const params = {
            color, map: opts.map || null,
            roughness: opts.rough ?? 0.86, metalness: opts.metal ?? 0, envMapIntensity: opts.env ?? 0.5,
        };
        if ((opts.opacity ?? 1) < 1) Object.assign(params, { transparent: true, opacity: opts.opacity, depthWrite: false });
        if (opts.emissive) { params.emissive = new THREE.Color(opts.emissive); params.emissiveIntensity = opts.emissiveIntensity ?? 1; }
        return new THREE.MeshStandardMaterial(params);
    }

    /** 이름 붙은 무늬를 w×d 칸에 맞게 반복해 입힌 재질. */
    tex(name, w, d, color = '#ffffff', extra = {}) {
        const spec = TEX[name];
        const map = this.s._canvasTexture(`cine-${name}`, spec.w, spec.h, spec.draw, [Math.max(0.2, w / spec.tile), Math.max(0.2, d / spec.tile)]);
        return this.s._mat(color, { map, ...extra });
    }

    glass() { return this.s._mat('#8fbbe0', { rough: 0.06, metal: 0.9, env: 1.7 }); }

    // ------------------------------------------------------------ 반복 배치(InstancedMesh)
    /** items: {cx, cz, y(바닥), sx, sy, sz, ry?, rot?, col?} — 모두 같은 도형·재질. col 은 전부 있거나 전부 없어야 한다. */
    instanced(group, geo, mat, items, { cast = true, receive = true } = {}) {
        if (!items.length) return null;
        const s = this.s;
        const mesh = new THREE.InstancedMesh(geo, mat, items.length);
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const sc = new THREE.Vector3();
        const c = new THREE.Color();
        items.forEach((it, i) => {
            p.set(it.cx - s.half.x, it.y + it.sy / 2, it.cz - s.half.z);
            if (it.rot) e.set(it.rot[0], it.rot[1], it.rot[2], 'YXZ'); else e.set(0, it.ry || 0, 0);
            q.setFromEuler(e);
            sc.set(it.sx, it.sy, it.sz);
            m.compose(p, q, sc);
            mesh.setMatrixAt(i, m);
            if (it.col) mesh.setColorAt(i, c.set(it.col));
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        mesh.frustumCulled = false;
        mesh.userData.sharedGeometry = true;
        group.add(mesh);
        return mesh;
    }

    // 가구 모음: 건물 한 번 짓는 동안 쌓아 두었다가 flush() 에서 한꺼번에 그린다.
    begin() { this.fb = { box: [], cyl: [], sph: [], cone: [] }; }

    flush() {
        if (!this.fb) return;
        const g = this.s.buildingGroup;
        const white = this.s._mat('#ffffff', { rough: 0.7 });
        this.instanced(g, BOX, white, this.fb.box);
        this.instanced(g, CYL, white, this.fb.cyl);
        this.instanced(g, SPH, white, this.fb.sph);
        this.instanced(g, CONE, white, this.fb.cone);
        this.fb = null;
    }

    _box(cx, cz, y, sx, sy, sz, col, extra = {}) { this.fb.box.push({ cx, cz, y, sx, sy, sz, col, ...extra }); }

    _cyl(cx, cz, y, r, h, col) { this.fb.cyl.push({ cx, cz, y, sx: r, sy: h, sz: r, col }); }

    _sph(cx, cz, y, r, col, sy = r) { this.fb.sph.push({ cx, cz, y, sx: r, sy: sy * 2, sz: r, col }); }

    // ------------------------------------------------------------ 바깥 세상
    buildWorld() {
        const s = this.s;
        const g = s.worldGroup;
        const { cols, rows } = s.layout.site;
        this.movers = [];

        // 바깥 풀밭
        const grassMap = s._canvasTexture('cine-grass', TEX.grass.w, TEX.grass.h, TEX.grass.draw, [(cols + 400) / TEX.grass.tile, (rows + 400) / TEX.grass.tile]);
        const grass = new THREE.Mesh(new THREE.PlaneGeometry(cols + 400, rows + 400), s._mat('#ffffff', { map: grassMap, rough: 1 }));
        grass.rotation.x = -Math.PI / 2;
        grass.position.y = -0.07;
        grass.receiveShadow = true;
        g.add(grass);

        // 학교 부지(포장 광장)
        s._box(g, 0, 0, cols, rows, -0.05, 0.06, this.tex('paver', cols, rows, '#ffffff', { rough: 0.9 }), { cast: false });

        this._roadAndFence();
        for (const b of s.layout.buildings) this._buildingGround(b);
        const treeSpots = [];
        for (const lm of s.layout.landmarks) this.landmark(lm, treeSpots);
        for (const gate of s.layout.gates) s._buildGate(gate);
        this._trees(treeSpots);
        this._people();
    }

    _buildingGround(b) {
        const s = this.s;
        const g = s.worldGroup;
        // 건물 둘레 콘크리트 포장 + 맞닿은 곳의 부드러운 그늘
        s._box(g, b.x - 1.4, b.z - 1.4, b.cols + 2.8, b.rows + 2.8, -0.04, 0.05, this.tex('concrete', b.cols + 2.8, b.rows + 2.8, '#ffffff', { rough: 0.9 }), { cast: false });
        const ao = s._canvasTexture('cine-ao', 8, 64, (ctx, w, h) => {
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, 'rgba(20,18,12,.55)');
            grad.addColorStop(1, 'rgba(20,18,12,0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
        }, [1, 1]);
        const mat = new THREE.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false, toneMapped: false });
        const width = 1.6;
        for (const side of ['s', 'n', 'e', 'w']) {
            const horizontal = side === 's' || side === 'n';
            const len = horizontal ? b.cols : b.rows;
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, width), mat);
            mesh.rotation.order = 'YXZ';
            mesh.rotation.x = -Math.PI / 2;
            mesh.rotation.y = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[side];
            const cx = horizontal ? b.x + b.cols / 2 : (side === 'e' ? b.x + b.cols + width / 2 : b.x - width / 2);
            const cz = horizontal ? (side === 's' ? b.z + b.rows + width / 2 : b.z - width / 2) : b.z + b.rows / 2;
            mesh.position.set(cx - s.half.x, 0.03, cz - s.half.z);
            mesh.renderOrder = 1;
            g.add(mesh);
        }
    }

    _mainSide() {
        const gate = this.s.layout.gates.find(x => x.kind === 'main') || this.s.layout.gates[0];
        return gate ? gateSpan(gate, this.s.layout.site).side : 's';
    }

    /** 부지 밖 변 하나를 따라 놓는 긴 띠. off = 담장에서 떨어진 거리, width = 띠 폭. */
    _strip(side, off, width, ext = 60) {
        const { cols, rows } = this.s.layout.site;
        if (side === 's') return { gx: -ext, gz: rows + off, w: cols + ext * 2, d: width, along: 'x' };
        if (side === 'n') return { gx: -ext, gz: -off - width, w: cols + ext * 2, d: width, along: 'x' };
        if (side === 'e') return { gx: cols + off, gz: -ext, w: width, d: rows + ext * 2, along: 'z' };
        return { gx: -off - width, gz: -ext, w: width, d: rows + ext * 2, along: 'z' };
    }

    _roadAndFence() {
        const s = this.s;
        const g = s.worldGroup;
        const { cols, rows } = s.layout.site;
        const side = this._mainSide();
        const pave = this._strip(side, 0, 2.4);
        s._box(g, pave.gx, pave.gz, pave.w, pave.d, -0.05, 0.07, this.tex('paver', pave.w, pave.d, '#ffffff', { rough: 0.9 }), { cast: false });
        const curb = this._strip(side, 2.4, 0.22);
        s._box(g, curb.gx, curb.gz, curb.w, curb.d, -0.05, 0.14, s._mat('#b9bcc2', { rough: 0.8 }), { cast: false });
        const road = this._strip(side, 2.62, 7);
        s._box(g, road.gx, road.gz, road.w, road.d, -0.06, 0.07, this.tex('asphalt', road.w, road.d, '#ffffff', { rough: 0.95 }), { cast: false });
        // 가운데 노란 점선
        const dashes = [];
        const length = road.along === 'x' ? road.w : road.d;
        for (let a = 0; a < length - 2; a += 4) {
            const cx = road.along === 'x' ? road.gx + a + 1 : road.gx + road.w / 2;
            const cz = road.along === 'x' ? road.gz + road.d / 2 : road.gz + a + 1;
            dashes.push({ cx, cz, y: 0.02, sx: road.along === 'x' ? 2 : 0.14, sy: 0.02, sz: road.along === 'x' ? 0.14 : 2, col: '#f2c744' });
        }
        this.instanced(g, BOX, s._mat('#ffffff', { rough: 0.7 }), dashes, { cast: false });
        // 오가는 자동차
        const lane = road.along === 'x' ? [road.gz + road.d * 0.28, road.gz + road.d * 0.72] : [road.gx + road.w * 0.28, road.gx + road.w * 0.72];
        const paints = ['#e2e8f0', '#1e293b', '#b91c1c', '#1d4ed8', '#f59e0b', '#475569'];
        for (let i = 0; i < 5; i += 1) {
            const dir = i % 2 ? 1 : -1;
            const car = this._car(paints[i % paints.length]);
            const mover = { car, along: road.along, lane: lane[i % 2], dir, speed: 1.1 + (i % 3) * 0.45, pos: -40 + i * 38, min: -ext60(), max: length - ext60() };
            this.movers.push(mover);
            g.add(car);
            this._placeMover(mover, 0);
        }

        // 담장: 낮은 콘크리트 벽 + 초록 철제 울타리(교문·후문 폭은 비움)
        const spans = s.layout.gates.map(gt => gateSpan(gt, s.layout.site));
        const open = (sd, i) => spans.some(sp => sp.side === sd && i >= sp.at && i < sp.at + sp.w);
        const wallMat = s._mat('#d6d2c8', { rough: 0.9 });
        const railMat = s._mat('#3f6b55', { rough: 0.5, metal: 0.4 });
        const posts = [];
        const run = (sd, len, place) => {
            let start = null;
            for (let i = 0; i <= len; i += 1) {
                const solid = i < len && !open(sd, i);
                if (solid && start === null) start = i;
                if (!solid && start !== null) { place(start, i - start); start = null; }
            }
        };
        const t = 0.16;
        const piece = (gx, gz, w, d) => {
            s._box(g, gx, gz, w, d, 0, 0.3, wallMat, { receive: false });
            s._box(g, gx + (w > d ? 0 : d * 0 + 0.05), gz + (w > d ? 0.05 : 0), w > d ? w : 0.06, w > d ? 0.06 : d, 0.78, 0.04, railMat, { receive: false });
            s._box(g, gx + (w > d ? 0 : 0.05), gz + (w > d ? 0.05 : 0), w > d ? w : 0.06, w > d ? 0.06 : d, 0.42, 0.04, railMat, { receive: false });
            const n = Math.max(1, Math.round((w > d ? w : d) / 1.6));
            for (let k = 0; k <= n; k += 1) {
                const a = (w > d ? w : d) * k / n;
                posts.push({ cx: w > d ? gx + a : gx + 0.08, cz: w > d ? gz + 0.08 : gz + a, y: 0.3, sx: 0.07, sy: 0.62, sz: 0.07, col: '#3f6b55' });
            }
        };
        run('n', cols, (a, n) => piece(a, 0, n, t));
        run('s', cols, (a, n) => piece(a, rows - t, n, t));
        run('w', rows, (a, n) => piece(0, a, t, n));
        run('e', rows, (a, n) => piece(cols - t, a, t, n));
        this.instanced(g, BOX, s._mat('#ffffff', { rough: 0.5, metal: 0.4 }), posts, { receive: false });
    }

    /** 자동차 한 대(그룹). 길이는 +x 방향, 길이 2.2 · 폭 0.95 · 높이 0.7 칸. */
    _car(paint) {
        const group = new THREE.Group();
        const bodyMat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1 });
        const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2733', metalness: 0.9, roughness: 0.08, envMapIntensity: 1.6 });
        const tireMat = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.9 });
        const part = (geo, mat, sx, sy, sz, x, y, z) => {
            const m = new THREE.Mesh(geo, mat);
            m.scale.set(sx, sy, sz);
            m.position.set(x, y, z);
            m.castShadow = true;
            m.receiveShadow = true;
            group.add(m);
            return m;
        };
        part(BOX, bodyMat, 2.2, 0.34, 0.95, 0, 0.3, 0);
        part(BOX, glassMat, 1.1, 0.3, 0.86, -0.05, 0.62, 0);
        part(BOX, bodyMat, 1.0, 0.05, 0.84, -0.05, 0.79, 0);
        part(BOX, bodyMat, 0.5, 0.1, 0.9, 0.78, 0.5, 0);   // 보닛
        for (const [x, z] of [[0.7, 0.42], [0.7, -0.42], [-0.7, 0.42], [-0.7, -0.42]]) {
            const wheel = part(CYL, tireMat, 0.17, 0.14, 0.17, x, 0.17, z);
            wheel.rotation.x = Math.PI / 2;
        }
        const lamp = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fff1b0', emissiveIntensity: 1.2 });
        part(BOX, lamp, 0.04, 0.07, 0.2, 1.1, 0.36, 0.3);
        part(BOX, lamp, 0.04, 0.07, 0.2, 1.1, 0.36, -0.3);
        return group;
    }

    _placeMover(m, dt) {
        m.pos += m.speed * m.dir * dt;
        if (m.pos > m.max) m.pos = m.min;
        if (m.pos < m.min) m.pos = m.max;
        const s = this.s;
        if (m.along === 'x') {
            m.car.position.set(m.pos - s.half.x, 0, m.lane - s.half.z);
            m.car.rotation.y = m.dir > 0 ? 0 : Math.PI;
        } else {
            m.car.position.set(m.lane - s.half.x, 0, m.pos - s.half.z);
            m.car.rotation.y = m.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        }
    }

    // ------------------------------------------------------------ 표지물(운동장·주차장·놀이터 …)
    landmark(lm, treeSpots) {
        const s = this.s;
        const g = s.worldGroup;
        const label = lm.label || '';
        const r = rngOf(lm.x * 131 + lm.z * 17 + lm.w);
        const cx = lm.x + lm.w / 2;
        const cz = lm.z + lm.d / 2;
        const slab = (mat, h = 0.04) => s._box(g, lm.x, lm.z, lm.w, lm.d, 0, h, mat, { cast: false });
        const addLabel = () => {
            if (lm.label) s._label(`<span>${escapeLabel(landmarkLabel(lm))}</span>`, 'cg-label--landmark', s._world(cx, cz, 1, 0.3), { world: true });
        };

        if (lm.type === 'field') {
            const tex = s._canvasTexture('cine-field', 1024, 512, drawField, [1, 1]);
            const mesh = slab(s._mat('#ffffff', { map: tex, rough: 0.95 }));
            if (lm.d > lm.w) { mesh.scale.set(lm.d, 0.04, lm.w); mesh.rotation.y = Math.PI / 2; }
            this._soccerGoals(lm);
        } else if (lm.type === 'parking') {
            slab(this.tex('asphalt', lm.w, lm.d, '#ffffff', { rough: 0.95 }));
            this._parking(lm, r);
        } else if (lm.type === 'playground') {
            slab(this.tex('rubber', lm.w, lm.d, '#ffffff', { rough: 0.95 }));
            this._playground(lm);
        } else if (lm.type === 'garden' && /텃밭/.test(label)) {
            slab(this.tex('soil', lm.w, lm.d, '#ffffff', { rough: 1 }), 0.06);
        } else if (lm.type === 'garden' && /숲/.test(label)) {
            slab(s._mat('#6f9d55', { rough: 1 }), 0.04);
            const count = Math.round(lm.w * lm.d / 5);
            for (let i = 0; i < count; i += 1) treeSpots.push([lm.x + 0.8 + r() * (lm.w - 1.6), lm.z + 0.8 + r() * (lm.d - 1.6), 0.9 + r() * 0.7, 'forest']);
        } else if (lm.type === 'garden') {
            slab(this.tex('flowers', lm.w, lm.d, '#ffffff', { rough: 1 }), 0.07);
            const count = Math.max(2, Math.round(lm.w * lm.d / 14));
            for (let i = 0; i < count; i += 1) treeSpots.push([lm.x + 0.8 + r() * (lm.w - 1.6), lm.z + 0.8 + r() * (lm.d - 1.6), 0.55 + r() * 0.4, 'garden']);
        } else if (/농구/.test(label)) {
            slab(s._mat('#ffffff', { map: s._canvasTexture('cine-court', 512, 300, drawCourt, [1, 1]), rough: 0.7 }));
            this._hoops(lm);
        } else if (/스탠드/.test(label)) {
            this._bleachers(lm);
        } else if (/국기/.test(label)) {
            slab(s._mat('#d8d3c6', { rough: 0.9 }), 0.06);
            this._flagPole(lm);
        } else if (/자전거/.test(label)) {
            slab(this.tex('concrete', lm.w, lm.d, '#ffffff'), 0.04);
            this._bikeRack(lm, r);
        } else {
            slab(s._mat(({ field: '#d9b98a' }[lm.type]) || '#cbd5e1', { rough: 0.9 }));
        }
        addLabel();
    }

    _soccerGoals(lm) {
        const g = this.s.worldGroup;
        const s = this.s;
        const frame = s._mat('#f4f4f4', { rough: 0.4, metal: 0.3 });
        const horizontal = lm.w >= lm.d;
        const cz = lm.z + lm.d / 2;
        const cx = lm.x + lm.w / 2;
        const ends = horizontal ? [[lm.x + 4.6, cz, 0], [lm.x + lm.w - 4.6, cz, 1]] : [[cx, lm.z + 4.6, 0], [cx, lm.z + lm.d - 4.6, 1]];
        for (const [x, z] of ends) {
            const w = 3.6;
            const px = horizontal ? x - 0.05 : x - w / 2;
            const pz = horizontal ? z - w / 2 : z - 0.05;
            s._box(g, px, pz, horizontal ? 0.1 : w, horizontal ? w : 0.1, 0, 0.1, frame, { cast: false });
            for (const o of [0, w - 0.1]) s._box(g, horizontal ? px : px + o, horizontal ? pz + o : pz, 0.1, 0.1, 0.04, 1.2, frame);
            s._box(g, px, pz, horizontal ? 0.1 : w, horizontal ? w : 0.1, 1.16, 0.1, frame);
        }
    }

    _hoops(lm) {
        const g = this.s.worldGroup;
        const s = this.s;
        const pole = s._mat('#555b63', { rough: 0.5, metal: 0.6 });
        const board = s._mat('#f8fafc', { rough: 0.3 });
        const rim = s._mat('#ea580c', { rough: 0.4, metal: 0.4 });
        const horizontal = lm.w >= lm.d;
        const cx = lm.x + lm.w / 2;
        const cz = lm.z + lm.d / 2;
        for (const end of [0, 1]) {
            const x = horizontal ? (end ? lm.x + lm.w - 0.3 : lm.x + 0.3) : cx;
            const z = horizontal ? cz : (end ? lm.z + lm.d - 0.3 : lm.z + 0.3);
            const inward = end ? -1 : 1;
            const post = new THREE.Mesh(CYL, pole);
            post.scale.set(0.06, 1.6, 0.06);
            post.position.set(x - s.half.x, 0.8, z - s.half.z);
            post.castShadow = true;
            g.add(post);
            const bb = new THREE.Mesh(BOX, board);
            bb.scale.set(horizontal ? 0.04 : 1.0, 0.6, horizontal ? 1.0 : 0.04);
            bb.position.set(x - s.half.x + (horizontal ? inward * 0.08 : 0), 1.5, z - s.half.z + (horizontal ? 0 : inward * 0.08));
            bb.castShadow = true;
            g.add(bb);
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 16), rim);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(x - s.half.x + (horizontal ? inward * 0.32 : 0), 1.32, z - s.half.z + (horizontal ? 0 : inward * 0.32));
            g.add(ring);
        }
    }

    _bleachers(lm) {
        const s = this.s;
        const g = s.worldGroup;
        const concrete = this.tex('concrete', lm.w, 2, '#ffffff');
        const seat = s._mat('#3b6fb6', { rough: 0.6 });
        for (let i = 0; i < 3; i += 1) {      // 운동장(북쪽)을 보도록 북쪽이 낮고 남쪽이 높다
            s._box(g, lm.x, lm.z + i * (lm.d / 3), lm.w, lm.d / 3, 0, 0.16 + i * 0.16, concrete);
            s._box(g, lm.x, lm.z + i * (lm.d / 3) + 0.1, lm.w, 0.14, 0.16 + i * 0.16, 0.03, seat, { cast: false });
        }
    }

    _flagPole(lm) {
        const s = this.s;
        const g = s.worldGroup;
        const cx = lm.x + lm.w / 2 - s.half.x;
        const cz = lm.z + lm.d / 2 - s.half.z;
        const pole = new THREE.Mesh(CYL, s._mat('#d9dde2', { rough: 0.25, metal: 0.9, env: 1.2 }));
        pole.scale.set(0.04, 5, 0.04);
        pole.position.set(cx, 2.5, cz);
        pole.castShadow = true;
        g.add(pole);
        const flagTex = s._canvasTexture('cine-flag', 128, 80, (ctx, w, h) => {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
            ctx.beginPath(); ctx.arc(w / 2, h / 2, 17, 0, Math.PI); ctx.fillStyle = '#d6293e'; ctx.fill();
            ctx.beginPath(); ctx.arc(w / 2, h / 2, 17, Math.PI, Math.PI * 2); ctx.fillStyle = '#1d4a9d'; ctx.fill();
            ctx.fillStyle = '#111';
            for (const [x, y] of [[14, 12], [w - 14, 12], [14, h - 12], [w - 14, h - 12]]) ctx.fillRect(x - 7, y - 4, 14, 8);
        }, [1, 1]);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 }));
        flag.position.set(cx + 0.58, 4.4, cz);
        flag.castShadow = true;
        g.add(flag);
        this.flag = flag;
    }

    _bikeRack(lm, r) {
        const s = this.s;
        const g = s.worldGroup;
        const roof = s._mat('#4a6fa5', { rough: 0.5, metal: 0.3 });
        s._box(g, lm.x - 0.2, lm.z - 0.2, lm.w + 0.4, lm.d + 0.4, 1.0, 0.06, roof);
        for (const [x, z] of [[lm.x, lm.z], [lm.x + lm.w - 0.08, lm.z], [lm.x, lm.z + lm.d - 0.08], [lm.x + lm.w - 0.08, lm.z + lm.d - 0.08]]) {
            s._box(g, x, z, 0.08, 0.08, 0, 1.0, s._mat('#9aa4b0', { rough: 0.4, metal: 0.6 }));
        }
        const items = [];
        const colors = ['#ef4444', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed'];
        for (let i = 0; i < Math.floor(lm.w / 0.7); i += 1) {
            items.push({ cx: lm.x + 0.5 + i * 0.7, cz: lm.z + lm.d / 2, y: 0.05, sx: 0.06, sy: 0.4, sz: lm.d * 0.7, col: colors[Math.floor(r() * colors.length)] });
        }
        this.instanced(g, BOX, s._mat('#ffffff', { rough: 0.4, metal: 0.5 }), items);
    }

    _parking(lm, r) {
        const s = this.s;
        const g = s.worldGroup;
        const stallW = 1.25;
        const stallD = Math.min(2.6, (lm.d - 1) / 2);
        const lines = [];
        const n = Math.floor(lm.w / stallW);
        for (const rowZ of [lm.z + 0.1, lm.z + lm.d - 0.1 - stallD]) {
            for (let i = 0; i <= n; i += 1) lines.push({ cx: lm.x + 0.3 + i * stallW, cz: rowZ + stallD / 2, y: 0.045, sx: 0.07, sy: 0.01, sz: stallD, col: '#f4f4f4' });
        }
        this.instanced(g, BOX, s._mat('#ffffff', { rough: 0.8 }), lines, { cast: false });
        const paints = ['#e2e8f0', '#1e293b', '#b91c1c', '#1d4ed8', '#f59e0b', '#475569', '#0f766e'];
        const rowsZ = [[lm.z + 0.1, 1], [lm.z + lm.d - 0.1 - stallD, -1]];
        for (const [rowZ] of rowsZ) {
            for (let i = 0; i < n; i += 1) {
                if (r() > 0.5) continue;
                const car = this._car(paints[Math.floor(r() * paints.length)]);
                car.rotation.y = Math.PI / 2;
                car.scale.setScalar(0.96);
                car.position.set(lm.x + 0.3 + (i + 0.5) * stallW - s.half.x, 0.04, rowZ + stallD / 2 - s.half.z);
                g.add(car);
            }
        }
    }

    _playground(lm) {
        const s = this.s;
        const g = s.worldGroup;
        const steel = s._mat('#e11d48', { rough: 0.4, metal: 0.5 });
        const yellow = s._mat('#facc15', { rough: 0.5 });
        const blue = s._mat('#2563eb', { rough: 0.35 });
        // 미끄럼틀: 기둥 4개 + 발판 + 지붕 + 비스듬한 미끄럼판
        const bx = lm.x + 2.2;
        const bz = lm.z + 2.0;
        for (const [dx, dz] of [[0, 0], [1.1, 0], [0, 1.1], [1.1, 1.1]]) s._box(g, bx + dx, bz + dz, 0.08, 0.08, 0.04, 1.1, steel);
        s._box(g, bx - 0.05, bz - 0.05, 1.3, 1.3, 0.6, 0.07, yellow);
        s._box(g, bx - 0.15, bz - 0.15, 1.5, 1.5, 1.15, 0.07, blue);
        const slide = new THREE.Mesh(BOX, s._mat('#38bdf8', { rough: 0.25, env: 1 }));
        slide.scale.set(0.5, 0.05, 1.7);
        slide.rotation.x = -0.36;
        slide.position.set(bx + 0.55 - s.half.x, 0.34, bz + 2.05 - s.half.z);
        slide.castShadow = true;
        g.add(slide);
        // 그네
        const sx = lm.x + lm.w - 4.2;
        const sz = lm.z + lm.d / 2 - 1;
        const frame = s._mat('#475569', { rough: 0.4, metal: 0.6 });
        for (const dx of [0, 2.6]) {
            for (const dz of [-0.4, 0.4]) {
                const leg = new THREE.Mesh(CYL, frame);
                leg.scale.set(0.045, 1.5, 0.045);
                leg.rotation.z = dz > 0 ? 0.0 : 0.0;
                leg.position.set(sx + dx - s.half.x, 0.75, sz + dz - s.half.z);
                leg.castShadow = true;
                g.add(leg);
            }
        }
        s._box(g, sx - 0.05, sz - 0.05, 2.75, 0.1, 1.45, 0.08, frame);
        for (const dx of [0.6, 1.8]) {
            s._box(g, sx + dx, sz - 0.01, 0.02, 0.02, 0.45, 1.0, s._mat('#9ca3af', { metal: 0.7, rough: 0.4 }));
            s._box(g, sx + dx - 0.18, sz - 0.12, 0.38, 0.24, 0.4, 0.05, s._mat(dx < 1 ? '#f97316' : '#22c55e', { rough: 0.6 }));
        }
        // 흔들말 같은 낮은 놀이기구(둥근 모래놀이 틀)
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.08, 6, 24), s._mat('#a16207', { rough: 0.8 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(lm.x + lm.w / 2 - s.half.x + 0.4, 0.1, lm.z + lm.d - 2.2 - s.half.z);
        g.add(ring);
    }

    // ------------------------------------------------------------ 나무·사람
    _trees(spots) {
        const s = this.s;
        const g = s.worldGroup;
        const { cols, rows } = s.layout.site;
        const r = rngOf(cols * 1000 + rows);
        const main = this._mainSide();
        const roadBand = this._strip(main, 0, 11, 0);
        const inRoad = (x, z) => x > roadBand.gx - 1 && x < roadBand.gx + roadBand.w + 1 && z > roadBand.gz - 1 && z < roadBand.gz + roadBand.d + 1;
        const blocked = (x, z, pad = 2.2) => {
            if (s.layout.buildings.some(b => x > b.x - pad && x < b.x + b.cols + pad && z > b.z - pad && z < b.z + b.rows + pad)) return true;
            if (s.layout.landmarks.some(l => l.type !== 'garden' && x > l.x - 0.5 && x < l.x + l.w + 0.5 && z > l.z - 0.5 && z < l.z + l.d + 0.5)) return true;
            return s.layout.gates.some(gt => Math.abs(gt.x - x) < 5 && Math.abs(gt.z - z) < 5);
        };
        const all = spots.slice();
        for (let i = 0; i < 110; i += 1) {       // 담장 바깥 둘레
            const side = Math.floor(r() * 4);
            const t = r();
            const off = 4 + r() * 22;
            const x = side < 2 ? -20 + t * (cols + 40) : (side === 2 ? -off : cols + off);
            const z = side === 0 ? -off : side === 1 ? rows + off : t * rows;
            if (!inRoad(x, z)) all.push([x, z, 1.2 + r() * 0.8, 'out']);
        }
        for (let i = 0; i < 46; i += 1) {         // 담장 안쪽 가장자리
            const side = Math.floor(r() * 4);
            const t = r();
            const off = 1 + r() * 1.6;
            const x = side < 2 ? t * cols : side === 2 ? off : cols - off;
            const z = side === 0 ? off : side === 1 ? rows - off : t * rows;
            if (!blocked(x, z, 1.5)) all.push([x, z, 0.85 + r() * 0.4, 'in']);
        }
        // 정문 앞 보도의 벚나무 가로수
        const strip = this._strip(main, 1.2, 0.1, 0);
        const along = strip.along === 'x' ? cols : rows;
        for (let a = 3; a < along; a += 6) {
            const x = strip.along === 'x' ? a : strip.gx;
            const z = strip.along === 'x' ? strip.gz : a;
            if (!s.layout.gates.some(gt => Math.abs(gt.x - x) < 5 && Math.abs(gt.z - z) < 5)) all.push([x, z, 0.8, 'blossom']);
        }
        if (!all.length) return;
        const greens = ['#4f8f4c', '#5f9e58', '#6fae5f', '#3f7d46', '#78b365', '#58934f'];
        const trunks = []; const crowns = []; const cones = [];
        for (const [x, z, k, kind] of all) {
            const conifer = kind !== 'blossom' && kind !== 'garden' && r() < 0.2;
            trunks.push({ cx: x, cz: z, y: 0, sx: 0.11 * k, sy: 1.2 * k, sz: 0.11 * k, col: '#6b4c32' });
            if (conifer) {
                const col = mix('#2f6a45', '#3d7d4f', r());
                cones.push({ cx: x, cz: z, y: 0.6 * k, sx: 0.75 * k, sy: 1.7 * k, sz: 0.75 * k, col });
                cones.push({ cx: x, cz: z, y: 1.5 * k, sx: 0.55 * k, sy: 1.4 * k, sz: 0.55 * k, col: tint(col, 0.03) });
                continue;
            }
            const base = kind === 'blossom' ? mix('#f6bccd', '#fbd5df', r()) : greens[Math.floor(r() * greens.length)];
            const lift = kind === 'garden' ? 0.4 * k : 1.35 * k;
            crowns.push({ cx: x, cz: z, y: lift, sx: 0.95 * k, sy: 1.5 * k, sz: 0.95 * k, col: base });
            crowns.push({ cx: x + 0.5 * k, cz: z + 0.2 * k, y: lift + 0.25 * k, sx: 0.65 * k, sy: 1.0 * k, sz: 0.65 * k, col: tint(base, 0.04) });
            crowns.push({ cx: x - 0.35 * k, cz: z - 0.4 * k, y: lift + 0.5 * k, sx: 0.6 * k, sy: 0.95 * k, sz: 0.6 * k, col: tint(base, -0.03) });
        }
        const leaf = s._mat('#ffffff', { rough: 0.92, env: 0.35 });
        this.instanced(g, CYL, s._mat('#ffffff', { rough: 0.95 }), trunks, { receive: false });
        this.instanced(g, SPH, leaf, crowns, { receive: false });
        this.instanced(g, CONE, leaf, cones, { receive: false });
    }

    _people() {
        const s = this.s;
        const g = s.worldGroup;
        const r = rngOf(77);
        const spots = [];
        const field = s.layout.landmarks.find(l => l.type === 'field');
        if (field) for (let i = 0; i < 14; i += 1) spots.push([field.x + 4 + r() * (field.w - 8), field.z + 4 + r() * (field.d - 8)]);
        for (const b of s.layout.buildings) {
            for (const d of b.doors || []) {
                const seg = doorSegment(b, d);
                const hz = seg.side === 's' || seg.side === 'n';
                for (let i = 0; i < 3; i += 1) {
                    const a = hz ? seg.x1 + r() * (seg.x2 - seg.x1) : seg.z1 + r() * (seg.z2 - seg.z1);
                    const o = 2.5 + r() * 3;
                    if (seg.side === 's') spots.push([a, b.z + b.rows + o]);
                    else if (seg.side === 'n') spots.push([a, b.z - o]);
                    else if (seg.side === 'e') spots.push([b.x + b.cols + o, a]);
                    else spots.push([b.x - o, a]);
                }
            }
        }
        const shirts = ['#ef4444', '#2563eb', '#16a34a', '#f59e0b', '#a855f7', '#0ea5e9', '#ec4899', '#f8fafc'];
        const skins = ['#f1c9a5', '#e8b88f', '#d9a27a', '#f5d3b3'];
        const bodies = []; const heads = []; const legs = [];
        spots.forEach(([x, z]) => {
            const k = 0.9 + r() * 0.35;
            bodies.push({ cx: x, cz: z, y: 0.22 * k, sx: k, sy: 0.44 * k, sz: k, col: shirts[Math.floor(r() * shirts.length)] });
            heads.push({ cx: x, cz: z, y: 0.64 * k, sx: 0.075 * k, sy: 0.15 * k, sz: 0.075 * k, col: skins[Math.floor(r() * skins.length)] });
            legs.push({ cx: x, cz: z, y: 0, sx: 0.06 * k, sy: 0.24 * k, sz: 0.06 * k, col: '#273449' });
        });
        this.instanced(g, CAPSULE, s._mat('#ffffff', { rough: 0.8 }), bodies);
        this.instanced(g, SPH, s._mat('#ffffff', { rough: 0.7 }), heads);
        this.instanced(g, CYL, s._mat('#ffffff', { rough: 0.9 }), legs);
    }

    // ------------------------------------------------------------ 건물 겉모습
    shell(b, floor) {
        const s = this.s;
        const FH = s.FH;
        const g = s.buildingGroup;
        const color = buildingColor(b);
        const y0 = (floor - 1) * FH;
        const ghostly = !!s.route && s.view !== 'all';
        const opacity = ghostly ? 0.42 : 1;
        const connector = b.kind === 'connector';
        const stuccoX = s._canvasTexture('cine-stucco', TEX.stucco.w, TEX.stucco.h, TEX.stucco.draw, [Math.max(1, b.rows / TEX.stucco.tile), 0.3]);
        const stuccoZ = s._canvasTexture('cine-stucco', TEX.stucco.w, TEX.stucco.h, TEX.stucco.draw, [Math.max(1, b.cols / TEX.stucco.tile), 0.3]);
        const wall = tex => s._mat(color, { map: tex, opacity, rough: 0.93, env: 0.35 });
        const top = s._mat(tint(color, -0.1), { opacity, rough: 0.95 });
        const mats = [wall(stuccoX), wall(stuccoX), top, top, wall(stuccoZ), wall(stuccoZ)];
        const mesh = s._box(g, b.x, b.z, b.cols, b.rows, y0, FH, mats, { data: { buildingId: b.id, floor }, cast: !ghostly });
        mesh.material = mats;
        if (!ghostly && !connector) {
            this._facade(b, y0, floor);
            // 층 사이 콘크리트 띠(슬래브 끝)와 1층 기단
            const band = s._mat('#f4f1ea', { rough: 0.8 });
            s._box(g, b.x - 0.07, b.z - 0.07, b.cols + 0.14, b.rows + 0.14, y0 + FH - 0.12, 0.12, band);
            if (floor === 1) s._box(g, b.x - 0.05, b.z - 0.05, b.cols + 0.1, b.rows + 0.1, 0, 0.32, s._mat(tint(color, -0.22), { rough: 0.95 }));
        }
        if (floor === 1 && canHaveDoors(b)) this._entrances(b, ghostly);
        if (floor === topFloor(b)) {
            s._buildRoof(b, y0 + FH, opacity, ghostly);
            if (!ghostly && !connector) this._roofExtras(b, y0 + FH);
        }
    }

    _facade(b, y0, floor) {
        const s = this.s;
        const g = s.buildingGroup;
        const color = buildingColor(b);
        const doorSpans = floor === 1 && canHaveDoors(b) ? (b.doors || []).map(d => {
            const sg = doorSegment(b, d);
            const hz = sg.side === 'n' || sg.side === 's';
            return { side: sg.side, a: hz ? sg.x1 : sg.z1, z: hz ? sg.x2 : sg.z2 };
        }) : [];
        const frames = []; const panes = []; const bars = []; const sills = []; const piers = [];
        const r = rngOf(b.cols * 31 + b.rows * 7 + floor * 3);
        for (const side of ['s', 'n', 'e', 'w']) {
            const horizontal = side === 's' || side === 'n';
            const len = horizontal ? b.cols : b.rows;
            const start = horizontal ? b.x : b.z;
            const bays = Math.max(1, Math.round(len / 2));
            const bay = len / bays;
            for (let k = 0; k <= bays; k += 1) {
                if (k % 2 === 0 || k === bays) piers.push({ ...faceRect(b, side, start + k * bay - 0.14, 0.28, 0, 0.1), y: y0, sy: s.FH - 0.12, col: tint(color, 0.08) });
            }
            for (let k = 0; k < bays; k += 1) {
                const a0 = start + k * bay;
                if (doorSpans.some(d => d.side === side && a0 < d.z && a0 + bay > d.a)) continue;
                const pw = (bay - 0.5) / 2;
                for (const j of [0, 1]) {
                    const a = a0 + 0.2 + j * (pw + 0.1);
                    frames.push({ ...faceRect(b, side, a - 0.04, pw + 0.08, 0, 0.05), y: y0 + 0.5, sy: 1.04 });
                    const lit = 0.78 + r() * 0.22;
                    panes.push({ ...faceRect(b, side, a, pw, 0, 0.09), y: y0 + 0.55, sy: 0.94, col: `rgb(${Math.round(255 * lit)},${Math.round(255 * lit)},${Math.round(255 * lit)})` });
                    bars.push({ ...faceRect(b, side, a, pw, 0, 0.11), y: y0 + 1.0, sy: 0.04 });
                }
                sills.push({ ...faceRect(b, side, a0 + 0.12, bay - 0.24, 0, 0.18), y: y0 + 0.46, sy: 0.06 });
            }
        }
        const withSy = list => list.map(i => ({ sy: 0.1, ...i }));
        this.instanced(g, BOX, s._mat('#3c4550', { rough: 0.45, metal: 0.5 }), withSy(frames).map(i => ({ ...i, col: undefined })));
        this.instanced(g, BOX, this.glass(), withSy(panes), { cast: false });
        this.instanced(g, BOX, s._mat('#e7eaee', { rough: 0.5, metal: 0.3 }), withSy(bars).map(i => ({ ...i, col: undefined })), { cast: false });
        this.instanced(g, BOX, s._mat('#e9e5dc', { rough: 0.8 }), withSy(sills).map(i => ({ ...i, col: undefined })));
        this.instanced(g, BOX, s._mat('#ffffff', { rough: 0.9 }), withSy(piers));
    }

    _entrances(b, ghostly) {
        const s = this.s;
        const g = s.buildingGroup;
        const color = buildingColor(b);
        const stone = this.tex('stone', 3, 3, '#ffffff', { rough: 0.8 });
        const band = s._mat(tint(color, -0.28), { rough: 0.7 });
        const white = s._mat('#f6f4ee', { rough: 0.6 });
        const metal = s._mat('#cfd5dc', { rough: 0.3, metal: 0.8, env: 1 });
        for (const door of b.doors || []) {
            const seg = doorSegment(b, door);
            const side = seg.side;
            const horizontal = side === 's' || side === 'n';
            const a = horizontal ? seg.x1 : seg.z1;
            const len = horizontal ? seg.x2 - seg.x1 : seg.z2 - seg.z1;
            const put = (r, y, h, mat, opts = {}) => s._box(g, r.cx - r.sx / 2, r.cz - r.sz / 2, r.sx, r.sz, y, h, mat, opts);
            put(faceRect(b, side, a - 0.4, len + 0.8, 0, 1.8), 0, 0.07, stone, { cast: false });
            if (ghostly) continue;
            put(faceRect(b, side, a, len, 0, 0.1), 0.05, 1.08, this.glass(), { cast: false });
            const posts = Math.max(2, Math.round(len / 1.0));
            for (let i = 0; i <= posts; i += 1) put(faceRect(b, side, a + (len - 0.08) * i / posts, 0.08, 0, 0.14), 0.05, 1.12, metal);
            put(faceRect(b, side, a, len, 0, 0.14), 1.05, 0.08, metal);
            put(faceRect(b, side, a - 0.3, len + 0.6, 0, 0.2), 1.2, 0.34, band);
            put(faceRect(b, side, a - 0.8, len + 1.6, 0, 1.9), 1.62, 0.1, white);
            for (const e of [a - 0.7, a + len + 0.62]) put(faceRect(b, side, e, 0.1, 1.72, 0.1), 0.05, 1.57, white);
        }
    }

    _roofExtras(b, y) {
        const s = this.s;
        const g = s.buildingGroup;
        const r = rngOf(b.cols * 13 + b.rows);
        const units = [];
        for (let i = 0; i < Math.max(3, Math.round(b.cols / 7)); i += 1) {
            units.push({ cx: b.x + 3 + r() * (b.cols - 6), cz: b.z + b.rows - 1.1 - r() * 0.4, y: y + 0.14, sx: 0.7, sy: 0.42, sz: 0.4, col: '#e8ecf0' });
        }
        this.instanced(g, BOX, s._mat('#ffffff', { rough: 0.5, metal: 0.3 }), units);
        const tank = new THREE.Mesh(CYL, s._mat('#9fb4c7', { rough: 0.4, metal: 0.5, env: 0.9 }));
        tank.scale.set(0.5, 0.75, 0.5);
        tank.position.set(b.x + b.cols * 0.62 - s.half.x, y + 0.14 + 0.375, b.z + 1.2 - s.half.z);
        tank.castShadow = true;
        g.add(tank);
    }

    // ------------------------------------------------------------ 층 단면(안쪽)
    corridorFloor(b) {
        return this.tex('terrazzo', b.cols, b.rows, '#ffffff', { rough: 0.45, env: 0.7 });
    }

    roomFloor(room, type) {
        const name = { general: 'wood', afterschool: 'wood', care: 'wood', special: 'lino', office: 'carpet', restroom: 'tile', entrance: 'stone', stairs: 'concrete', etc: 'lino' }[room.type] || 'lino';
        const tintColor = mix(type.color, '#ffffff', room.type === 'stairs' ? 0.7 : 0.62);
        return this.tex(name, room.w, room.d, tintColor, { rough: name === 'wood' ? 0.5 : 0.7, env: 0.6 });
    }

    /** 층 단면의 바깥벽: 아래 벽 + 긴 유리창 띠 + 윗 띠. 한 토막(시작~길이)씩 부른다. */
    outerWall(b, horizontal, start, len, offset, floorY, thickness, color) {
        const s = this.s;
        const g = s.buildingGroup;
        const WALL_H = s.WALL_H;
        const gx = horizontal ? b.x + start : b.x + offset;
        const gz = horizontal ? b.z + offset : b.z + start;
        const w = horizontal ? len : thickness;
        const d = horizontal ? thickness : len;
        s._box(g, gx, gz, w, d, floorY, 0.34, s._mat(color, { rough: 0.9 }));
        const glassTex = s._canvasTexture('cine-winband', 128, 64, (ctx, cw, ch) => {
            ctx.clearRect(0, 0, cw, ch);
            ctx.fillStyle = 'rgba(140,185,225,.55)';
            ctx.fillRect(0, 0, cw, ch);
            ctx.fillStyle = 'rgba(255,255,255,.22)';
            ctx.beginPath(); ctx.moveTo(10, ch); ctx.lineTo(40, 0); ctx.lineTo(56, 0); ctx.lineTo(26, ch); ctx.fill();
            ctx.fillStyle = '#39424d';
            ctx.fillRect(0, 0, 5, ch);
            ctx.fillRect(0, 0, cw, 3);
            ctx.fillRect(0, ch - 3, cw, 3);
        }, [Math.max(1, len / 2), 1]);
        const glassKey = `winband|${glassTex.uuid}`;
        let glassMat = this.mats?.get(glassKey);
        if (!glassMat) {
            glassMat = new THREE.MeshStandardMaterial({ map: glassTex, transparent: true, roughness: 0.1, metalness: 0.3, envMapIntensity: 1.2, depthWrite: false });
            (this.mats ||= new Map()).set(glassKey, glassMat);
        }
        const band = s._box(g, gx + (horizontal ? 0 : thickness * 0.3), gz + (horizontal ? thickness * 0.3 : 0), horizontal ? w : thickness * 0.4, horizontal ? thickness * 0.4 : d,
            floorY + 0.34, WALL_H - 0.34 - 0.08, glassMat, { cast: false });
        band.renderOrder = 2;
        s._box(g, gx, gz, w, d, floorY + WALL_H - 0.08, 0.08, s._mat(color, { rough: 0.9 }));
    }

    // ------------------------------------------------------------ 교실 안쪽
    room(b, room, floorY, door) {
        const s = this.s;
        const g = s.buildingGroup;
        const WALL_H = s.WALL_H;
        const gx = b.x + room.x;
        const gz = b.z + room.z;
        const data = { roomId: room.id, buildingId: b.id, floor: room.floor };
        const inset = 0.04;
        const t = 0.1;
        const dw = 0.64;
        const doorH = 0.8;
        const wall = s._mat('#f7f5ef', { rough: 0.9 });
        const frameMat = s._mat('#6d5039', { rough: 0.6 });
        const makeSide = (name, horizontal, fixed, len) => {
            const placeSeg = (a, bnd) => {
                if (bnd - a < 0.03) return;
                if (horizontal) s._box(g, gx + a, fixed, bnd - a, t, floorY, WALL_H, wall, { data });
                else s._box(g, fixed, gz + a, t, bnd - a, floorY, WALL_H, wall, { data });
            };
            if (door && door.side === name) {
                const c = door.center;
                placeSeg(0, Math.max(0, c - dw / 2));
                placeSeg(Math.min(len, c + dw / 2), len);
                // 문 위 벽 + 문틀
                if (horizontal) {
                    s._box(g, gx + c - dw / 2, fixed, dw, t, floorY + doorH, WALL_H - doorH, wall, { data });
                    for (const o of [c - dw / 2 - 0.035, c + dw / 2]) s._box(g, gx + o, fixed - 0.01, 0.035, t + 0.02, floorY, doorH, frameMat);
                } else {
                    s._box(g, fixed, gz + c - dw / 2, t, dw, floorY + doorH, WALL_H - doorH, wall, { data });
                    for (const o of [c - dw / 2 - 0.035, c + dw / 2]) s._box(g, fixed - 0.01, gz + o, t + 0.02, 0.035, floorY, doorH, frameMat);
                }
                // 열린 문짝(방 안쪽으로 90도 젖힘)
                const L = dw * 0.92;
                const hinge = c - dw / 2 + 0.02;
                const inward = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[name];
                if (horizontal) {
                    const z0 = inward[1] > 0 ? fixed + t : fixed - L;
                    this._leaf(gx + hinge, z0, 0.03, L, floorY, doorH);
                } else {
                    const x0 = inward[0] > 0 ? fixed + t : fixed - L;
                    this._leaf(x0, gz + hinge, L, 0.03, floorY, doorH);
                }
            } else {
                placeSeg(0, len);
            }
        };
        makeSide('n', true, gz + inset, room.w);
        makeSide('s', true, gz + room.d - inset - t, room.w);
        makeSide('w', false, gx + inset, room.d);
        makeSide('e', false, gx + room.w - inset - t, room.d);
        const type = ROOM_TYPES[room.type] || ROOM_TYPES.etc;
        g.add(s._edges(
            new THREE.Vector3(room.w - inset * 2, 0.001, room.d - inset * 2),
            s._world(gx + room.w / 2, gz + room.d / 2, 1, floorY + WALL_H + 0.01),
            s._line(type.edge),
        ));
        this._furnish(b, room, floorY + 0.03, door);
    }

    _leaf(gx, gz, w, d, floorY, h) {
        this._box(gx + w / 2, gz + d / 2, floorY, w, h - 0.02, d, '#b88455');
    }

    /** 방 한 칸 안의 위치를 (칠판 벽 기준) u·v 로 적는 도우미. u = 칠판 벽을 따른 위치, v = 칠판 벽에서 떨어진 거리. */
    _frame(room, gx, gz, back, baseY) {
        const horizontal = back === 'n' || back === 's';
        const U = horizontal ? room.w : room.d;
        const V = horizontal ? room.d : room.w;
        const place = (u, v, su, sv) => {
            if (back === 'n') return { cx: gx + u, cz: gz + v, sx: su, sz: sv };
            if (back === 's') return { cx: gx + u, cz: gz + room.d - v, sx: su, sz: sv };
            if (back === 'w') return { cx: gx + v, cz: gz + u, sx: sv, sz: su };
            return { cx: gx + room.w - v, cz: gz + u, sx: sv, sz: su };
        };
        return {
            U, V,
            box: (u, v, y, su, sv, h, col) => { const p = place(u, v, su, sv); this._box(p.cx, p.cz, baseY + y, p.sx, h, p.sz, col); },
            cyl: (u, v, y, r, h, col) => { const p = place(u, v, r, r); this._cyl(p.cx, p.cz, baseY + y, r, h, col); },
            sph: (u, v, y, r, col, sy) => { const p = place(u, v, r, r); this._sph(p.cx, p.cz, baseY + y, r, col, sy); },
        };
    }

    _kindOf(room) {
        const n = room.name || '';
        if (room.type === 'restroom') return 'restroom';
        if (/도서/.test(n)) return 'library';
        if (/컴퓨터/.test(n)) return 'lab';
        if (/급식|조리/.test(n)) return 'cafeteria';
        if (/교장/.test(n)) return 'principal';
        if (/보건/.test(n)) return 'nurse';
        if (/상담|Wee/.test(n)) return 'lounge';
        if (/회의/.test(n)) return 'meeting';
        if (/교무|행정|사무|교재|방송/.test(n)) return 'office';
        if (/시청각|강당/.test(n)) return 'theater';
        if (/다목적|체육/.test(n)) return 'open';
        if (room.type === 'care' || /돌봄/.test(n)) return 'care';
        if (/교구|창고|준비|자료실|휴게/.test(n)) return 'storage';
        return 'classroom';
    }

    _furnish(b, room, fy, door) {
        const gx = b.x + room.x;
        const gz = b.z + room.z;
        const back = door ? OPPOSITE[door.side] : 'n';
        const f = this._frame(room, gx, gz, back, fy);
        const kind = this._kindOf(room);
        const r = rngOf(gx * 31 + gz * 17 + room.floor);
        const pastel = ['#93c5fd', '#86efac', '#fde68a', '#fca5a5', '#c4b5fd', '#f9a8d4'];
        const woodTop = '#e6d3ae';
        const fnTable = {
            classroom: () => this._classroom(f, room, r, pastel, false),
            library: () => this._library(f, r),
            lab: () => this._lab(f, r),
            office: () => this._office(f, r),
            principal: () => this._principal(f),
            meeting: () => this._meeting(f, pastel, r),
            nurse: () => this._nurse(f),
            lounge: () => this._lounge(f, r),
            care: () => this._care(f, r, pastel),
            cafeteria: () => this._cafeteria(f, r),
            restroom: () => this._restroom(f),
            theater: () => this._theater(f, r, pastel),
            open: () => this._open(f, r, pastel),
            storage: () => this._storage(f, r),
        };
        (fnTable[kind] || fnTable.classroom)();
        void woodTop;
    }

    _classroom(f, room, r, pastel, noDesks) {
        const { U, V } = f;
        const green = room.type === 'general';
        const bw = Math.min(2.6, U * 0.58);
        f.box(U / 2, 0.14, 0.34, bw + 0.1, 0.05, 0.6, '#8d949c');
        f.box(U / 2, 0.16, 0.37, bw, 0.03, 0.54, green ? '#2f5d50' : '#f6f8fb');
        f.box(U / 2, 0.2, 0.31, bw, 0.08, 0.03, '#a6adb5');
        f.box(U * 0.18, 0.75, 0, 0.56, 0.26, 0.31, '#6f573d');
        f.box(U * 0.18, 0.75, 0.31, 0.64, 0.34, 0.03, '#8d6e4b');
        f.box(U * 0.18, 0.7, 0.34, 0.26, 0.03, 0.2, '#111827');
        f.box(U * 0.18, 1.12, 0, 0.1, 0.1, 0.2, '#374151');
        f.box(U * 0.18, 1.12, 0.2, 0.26, 0.26, 0.03, '#374151');
        f.box(U * 0.18, 1.26, 0.22, 0.26, 0.03, 0.2, '#374151');
        const shelfLen = Math.min(2, V * 0.5);
        f.box(0.2, V * 0.6, 0, 0.3, shelfLen, 0.6, '#cbb893');
        for (let i = 0; i < 5; i += 1) f.box(0.2, V * 0.6 - shelfLen / 2 + (i + 0.5) * shelfLen / 5, 0.6, 0.22, 0.22, 0.05 + r() * 0.1, pastel[Math.floor(r() * pastel.length)]);
        if (noDesks) return;
        const cols = Math.max(2, Math.min(8, Math.floor((U - 1.0) / 0.52)));
        const rowsN = Math.max(2, Math.min(6, Math.floor((V - 1.5) / 0.6)));
        const u0 = (U - cols * 0.52) / 2 + 0.26;
        for (let rr = 0; rr < rowsN; rr += 1) {
            for (let c = 0; c < cols; c += 1) {
                const u = u0 + c * 0.52;
                const v = 1.3 + rr * 0.6;
                f.box(u, v, 0.31, 0.38, 0.28, 0.03, '#ead9b6');
                f.box(u, v, 0.0, 0.3, 0.2, 0.31, '#8b95a1');
                f.box(u, v + 0.3, 0.0, 0.1, 0.1, 0.2, '#4b5563');
                f.box(u, v + 0.3, 0.2, 0.22, 0.22, 0.03, pastel[(rr + c) % pastel.length]);
                f.box(u, v + 0.41, 0.23, 0.22, 0.03, 0.17, pastel[(rr + c) % pastel.length]);
            }
        }
    }

    _library(f, r) {
        const { U, V } = f;
        const books = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6', '#14b8a6', '#ec4899', '#64748b', '#f97316'];
        const rowsN = Math.max(2, Math.floor((V - 1.2) / 1.05));
        for (let i = 0; i < rowsN; i += 1) {
            const v = 0.5 + i * 1.05;
            f.box(U / 2, v, 0, U - 1.0, 0.36, 0.06, '#8a6a47');
            f.box(U / 2, v, 0.06, U - 1.0, 0.04, 0.7, '#9a7852');
            const n = Math.floor((U - 1.2) / 0.13);
            for (let k = 0; k < n; k += 1) {
                const h = 0.55 + r() * 0.22;
                const u = 0.6 + (k + 0.5) * (U - 1.2) / n;
                f.box(u, v - 0.1, 0.06, 0.1, 0.12, h, books[Math.floor(r() * books.length)]);
                f.box(u, v + 0.1, 0.06, 0.1, 0.12, h - 0.1, books[Math.floor(r() * books.length)]);
            }
        }
        for (const u of [U * 0.3, U * 0.7]) {
            f.cyl(u, V - 0.9, 0.0, 0.3, 0.34, '#d9c29b');
            for (let k = 0; k < 4; k += 1) {
                const a = k * Math.PI / 2;
                f.box(u + Math.cos(a) * 0.45, V - 0.9 + Math.sin(a) * 0.45, 0.0, 0.18, 0.18, 0.22, '#f59e0b');
            }
        }
    }

    _lab(f, r) {
        const { U, V } = f;
        f.box(U / 2, 0.14, 0.34, Math.min(2.6, U * 0.58), 0.04, 0.5, '#f6f8fb');
        f.box(U * 0.2, 0.75, 0, 0.62, 0.32, 0.34, '#7b8794');
        const rowsN = Math.max(2, Math.min(3, Math.floor((V - 1.4) / 0.95)));
        for (let i = 0; i < rowsN; i += 1) {
            const v = 1.35 + i * 0.95;
            f.box(U / 2, v, 0.3, U - 1.0, 0.4, 0.04, '#e5e7eb');
            f.box(U / 2, v, 0, U - 1.2, 0.3, 0.3, '#6b7280');
            const n = Math.floor((U - 1.2) / 0.7);
            for (let k = 0; k < n; k += 1) {
                const u = 0.8 + (k + 0.5) * (U - 1.2) / n;
                f.box(u, v - 0.05, 0.34, 0.34, 0.03, 0.22, '#111827');
                f.box(u, v - 0.05, 0.34, 0.08, 0.06, 0.04, '#374151');
                f.box(u, v + 0.2, 0.34, 0.3, 0.12, 0.015, '#9ca3af');
                f.box(u, v + 0.45, 0.0, 0.22, 0.22, 0.22, '#1f2937');
            }
        }
    }

    _office(f, r) {
        const { U, V } = f;
        f.box(U / 2, 0.22, 0, U - 0.8, 0.3, 0.72, '#aab4c0');
        for (let i = 0; i < Math.floor((U - 0.8) / 0.5); i += 1) f.box(0.6 + i * 0.5, 0.38, 0.4, 0.02, 0.02, 0.3, '#7b8794');
        const cols = Math.max(1, Math.floor((U - 0.8) / 1.25));
        const rowsN = Math.max(1, Math.min(3, Math.floor((V - 1.0) / 1.0)));
        for (let rr = 0; rr < rowsN; rr += 1) {
            for (let c = 0; c < cols; c += 1) {
                const u = (U - cols * 1.25) / 2 + 0.62 + c * 1.25;
                const v = 1.0 + rr * 1.0;
                f.box(u, v, 0.34, 0.9, 0.5, 0.04, '#d9c7a4');
                f.box(u, v, 0, 0.84, 0.44, 0.34, '#8b95a1');
                f.box(u, v - 0.05, 0.38, 0.3, 0.03, 0.2, '#111827');
                f.box(u + 0.3, v + 0.05, 0.38, 0.16, 0.12, 0.02, '#e5e7eb');
                f.box(u, v + 0.42, 0.0, 0.2, 0.2, 0.22, '#334155');
                f.box(u, v + 0.52, 0.22, 0.22, 0.04, 0.18, '#334155');
            }
        }
        f.cyl(U - 0.3, V - 0.3, 0, 0.12, 0.2, '#92400e');
        f.sph(U - 0.3, V - 0.3, 0.2, 0.2, '#4ade80', 0.3);
    }

    _principal(f) {
        const { U, V } = f;
        f.box(U * 0.5, 0.8, 0.0, 1.5, 0.7, 0.38, '#7c5a3a');
        f.box(U * 0.5, 0.8, 0.38, 1.6, 0.76, 0.04, '#5a3f26');
        f.box(U * 0.5, 0.68, 0.42, 0.34, 0.03, 0.22, '#111827');
        f.box(U * 0.5, 1.45, 0.0, 0.28, 0.28, 0.3, '#1f2937');
        f.box(U * 0.5, 1.6, 0.3, 0.3, 0.05, 0.3, '#1f2937');
        f.box(U * 0.18, V - 1.0, 0.0, 0.5, 1.5, 0.3, '#9a3412');
        f.box(U * 0.18, V - 1.0, 0.3, 0.1, 1.5, 0.28, '#7c2d12');
        f.box(U * 0.18 + 0.7, V - 1.0, 0.0, 0.4, 0.6, 0.2, '#f3ead7');
        f.box(U * 0.82, 0.3, 0, 0.5, 0.35, 0.9, '#6b4f36');
        f.cyl(U - 0.25, V - 0.35, 0, 0.14, 0.24, '#92400e');
        f.sph(U - 0.25, V - 0.35, 0.24, 0.24, '#22c55e', 0.34);
    }

    _meeting(f, pastel, r) {
        const { U, V } = f;
        const tw = Math.min(U - 1.5, 5);
        f.box(U / 2, V / 2, 0.34, tw, 0.8, 0.05, '#c9a679');
        f.box(U / 2, V / 2, 0, tw - 0.3, 0.5, 0.34, '#7a6045');
        const n = Math.floor(tw / 0.6);
        for (let i = 0; i < n; i += 1) {
            const u = U / 2 - tw / 2 + 0.3 + i * (tw - 0.3) / Math.max(1, n - 0.5);
            for (const v of [V / 2 - 0.62, V / 2 + 0.62]) {
                f.box(u, v, 0.0, 0.26, 0.26, 0.22, '#3b4a63');
                f.box(u, v + (v < V / 2 ? -0.14 : 0.14), 0.22, 0.26, 0.04, 0.2, '#3b4a63');
            }
        }
        f.box(U / 2, 0.14, 0.34, 2.2, 0.04, 0.5, '#f6f8fb');
        void pastel; void r;
    }

    _nurse(f) {
        const { U, V } = f;
        for (const u of [U * 0.3, U * 0.62]) {
            f.box(u, V * 0.5, 0.0, 0.7, 1.4, 0.22, '#d1d5db');
            f.box(u, V * 0.5, 0.22, 0.66, 1.34, 0.08, '#ffffff');
            f.box(u, V * 0.5 + 0.35, 0.3, 0.64, 0.8, 0.04, '#7dd3fc');
            f.box(u, V * 0.5 - 0.5, 0.3, 0.3, 0.2, 0.05, '#ffffff');
        }
        f.box(U * 0.84, 0.35, 0, 0.5, 0.5, 0.9, '#e5e7eb');
        f.box(U * 0.84, 0.35, 0.9, 0.2, 0.06, 0.012, '#dc2626');
        f.box(U * 0.84, 0.35, 0.9, 0.06, 0.2, 0.012, '#dc2626');
        f.box(0.5, 0.35, 0, 0.8, 0.4, 0.34, '#9a7b5b');
    }

    _lounge(f, r) {
        const { U, V } = f;
        f.box(U / 2, V * 0.5, 0.0, 2.2, 1.4, 0.02, '#c7d2fe');
        f.box(U / 2, V - 0.55, 0.0, 2.0, 0.55, 0.26, '#a16207');
        f.box(U / 2, V - 0.3, 0.26, 2.0, 0.12, 0.26, '#92400e');
        for (const u of [U * 0.22, U * 0.78]) f.box(u, V * 0.5, 0.0, 0.5, 0.5, 0.28, '#be123c');
        f.cyl(U / 2, V * 0.5, 0.0, 0.3, 0.2, '#e7d9c0');
        f.cyl(0.4, V - 0.4, 0, 0.14, 0.24, '#92400e');
        f.sph(0.4, V - 0.4, 0.24, 0.24, '#22c55e', 0.34);
        void r;
    }

    _care(f, r, pastel) {
        const { U, V } = f;
        f.box(U / 2, V * 0.55, 0.0, U - 1.2, V - 1.8, 0.02, '#fcd34d');
        f.box(U / 2, V * 0.55, 0.02, U - 2.0, V - 2.6, 0.02, '#a7f3d0');
        for (let i = 0; i < 4; i += 1) {
            const u = U * (0.22 + i * 0.19);
            f.box(u, V * 0.5, 0.0, 0.5, 0.5, 0.24, '#f5deb3');
            for (const [du, dv] of [[0.4, 0], [-0.4, 0], [0, 0.4]]) f.cyl(u + du, V * 0.5 + dv, 0, 0.13, 0.16, pastel[Math.floor(r() * pastel.length)]);
        }
        f.box(U / 2, 0.25, 0.0, U - 0.8, 0.3, 0.8, '#d6b98c');
        for (let i = 0; i < 10; i += 1) f.box(0.7 + i * (U - 1.4) / 9, 0.3, 0.8, 0.2, 0.2, 0.12, pastel[Math.floor(r() * pastel.length)]);
        for (const [u, v] of [[0.6, V - 0.5], [U - 0.6, V - 0.5]]) f.sph(u, v, 0.0, 0.3, '#fb7185', 0.18);
    }

    _cafeteria(f, r) {
        const { U, V } = f;
        f.box(U / 2, 0.3, 0.0, U - 0.8, 0.45, 0.45, '#cfd6dd');
        f.box(U / 2, 0.3, 0.45, U - 0.8, 0.45, 0.04, '#e5e9ee');
        const rowsN = Math.max(1, Math.floor((V - 1.4) / 1.0));
        for (let i = 0; i < rowsN; i += 1) {
            const v = 1.25 + i * 1.0;
            f.box(U / 2, v, 0.34, U - 1.2, 0.4, 0.04, '#e8dcc3');
            f.box(U / 2, v, 0.0, U - 1.4, 0.3, 0.34, '#8b95a1');
            for (const dv of [-0.38, 0.38]) f.box(U / 2, v + dv, 0.0, U - 1.2, 0.18, 0.2, '#3b82f6');
        }
        void r;
    }

    _restroom(f) {
        const { U, V } = f;
        const n = Math.max(2, Math.floor((U - 0.2) / 0.55));
        for (let i = 0; i < n; i += 1) {
            const u = 0.15 + (i + 0.5) * (U - 0.3) / n;
            f.box(u - (U - 0.3) / n / 2, 0.7, 0, 0.03, 1.2, 0.62, '#d9e4ea');
            f.box(u, 0.5, 0, 0.18, 0.26, 0.22, '#ffffff');
            f.box(u, 1.3, 0, (U - 0.3) / n - 0.08, 0.03, 0.55, '#c9d7df');
        }
        f.box(U / 2, V - 0.3, 0.3, U - 0.6, 0.28, 0.05, '#eef2f5');
        const m = Math.max(2, Math.floor((U - 0.6) / 0.6));
        for (let i = 0; i < m; i += 1) f.cyl(0.5 + i * (U - 1.0) / Math.max(1, m - 1), V - 0.3, 0.2, 0.09, 0.12, '#ffffff');
    }

    _theater(f, r, pastel) {
        const { U, V } = f;
        f.box(U / 2, 0.14, 0.3, Math.min(U - 1, 4.2), 0.04, 0.6, '#f8fafc');
        f.box(U / 2, 0.5, 0.0, U - 0.8, 0.9, 0.12, '#7c3aed');
        const rowsN = Math.max(2, Math.floor((V - 2.0) / 0.55));
        const cols = Math.max(3, Math.floor((U - 1.2) / 0.5));
        for (let rr = 0; rr < rowsN; rr += 1) {
            for (let c = 0; c < cols; c += 1) {
                const u = (U - cols * 0.5) / 2 + 0.25 + c * 0.5;
                const v = 1.6 + rr * 0.55;
                f.box(u, v, 0.0, 0.24, 0.24, 0.2, '#7c3aed');
                f.box(u, v + 0.12, 0.2, 0.24, 0.04, 0.2, '#6d28d9');
            }
        }
        void r; void pastel;
    }

    _open(f, r, pastel) {
        const { U, V } = f;
        f.box(U / 2, V * 0.55, 0.0, U - 1.2, V - 1.6, 0.025, '#38bdf8');
        for (let i = 0; i < 4; i += 1) f.box(0.8 + i * (U - 1.6) / 3, 0.25, 0.0, 0.5, 0.12, 0.7, pastel[i % pastel.length]);
        f.cyl(U * 0.5, V * 0.55, 0.025, 0.7, 0.01, '#ffffff');
        void r;
    }

    _storage(f, r) {
        const { U, V } = f;
        for (let i = 0; i < Math.floor(U / 0.9); i += 1) {
            f.box(0.5 + i * 0.9, 0.22, 0, 0.7, 0.3, 0.9, '#b79d7a');
            for (let k = 0; k < 3; k += 1) f.box(0.5 + i * 0.9, 0.22, 0.2 + k * 0.28, 0.6, 0.24, 0.06, ['#fca5a5', '#93c5fd', '#fde68a'][k]);
        }
        for (let i = 0; i < 5; i += 1) f.box(0.7 + r() * (U - 1.4), V * 0.55 + r() * 0.6, 0, 0.32, 0.32, 0.26, '#d4b483');
    }

    /** 현관(로비): 화분·벤치·신발장. 벽이 없는 통로 칸이라 바닥 위에 놓기만 한다. */
    lobby(b, room, floorY) {
        const fy = floorY + 0.03;
        const gx = b.x + room.x;
        const gz = b.z + room.z;
        const f = this._frame(room, gx, gz, 'n', fy);
        const { U, V } = f;
        for (const u of [0.5, U - 0.5]) {
            f.cyl(u, V - 0.5, 0, 0.16, 0.28, '#e2e8f0');
            f.sph(u, V - 0.5, 0.28, 0.28, '#3f9a5c', 0.42);
        }
        for (const u of [U * 0.3, U * 0.7]) {
            f.box(u, V * 0.55, 0.0, 1.1, 0.3, 0.2, '#a16207');
            f.box(u, V * 0.55, 0.2, 1.1, 0.06, 0.03, '#7c4a12');
        }
        f.box(U / 2, 0.45, 0.0, 1.2, 0.2, 0.55, '#fde68a');
        f.box(U / 2, 0.45, 0.55, 1.2, 0.02, 0.04, '#f59e0b');
    }

    // ------------------------------------------------------------ 매 프레임
    tick(t, dt) {
        this.skyUniforms.time.value = t;
        for (const m of this.movers) this._placeMover(m, dt);
        if (this.flag) this.flag.rotation.y = Math.sin(t * 2.2) * 0.35;
    }
}

function ext60() { return 60; }

function escapeLabel(text) {
    return String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** 운동장: 초록 잔디 + 붉은 우레탄 트랙(레인 선) + 가운데 원. */
function drawField(ctx, w, h) {
    ctx.fillStyle = '#c9654a';
    ctx.fillRect(0, 0, w, h);
    const r = rngOf(3);
    speckle(ctx, w, h, r, 9000, ['#b9573d', '#d9775a', '#a84e36'], 2, 0.5);
    const lanes = 5;
    const lw = 15;
    const track = (inset) => {
        const rad = (h - inset * 2) / 2;
        ctx.beginPath();
        ctx.moveTo(inset + rad, inset);
        ctx.lineTo(w - inset - rad, inset);
        ctx.arc(w - inset - rad, h / 2, rad, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(inset + rad, h - inset);
        ctx.arc(inset + rad, h / 2, rad, Math.PI / 2, Math.PI * 1.5);
        ctx.closePath();
    };
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= lanes; i += 1) { track(22 + i * lw); ctx.stroke(); }
    const infield = 22 + lanes * lw + 4;
    track(infield);
    ctx.fillStyle = '#6fa650';
    ctx.fill();
    ctx.save();
    track(infield);
    ctx.clip();
    for (let x = -20; x < w + 20; x += 36) {      // 잔디 깎은 줄무늬
        ctx.fillStyle = 'rgba(255,255,255,.07)';
        ctx.fillRect(x, 0, 18, h);
    }
    speckle(ctx, w, h, r, 6000, ['#5c9142', '#86b96a'], 2, 0.5);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 3;
    track(infield);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w / 2, infield); ctx.lineTo(w / 2, h - infield); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(infield + 28, h / 2 - 70, 86, 140);
    ctx.strokeRect(w - infield - 114, h / 2 - 70, 86, 140);
}

/** 농구장: 파란 바깥 + 주황 코트 + 흰 선. */
function drawCourt(ctx, w, h) {
    ctx.fillStyle = '#3d78a8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d98a45';
    ctx.fillRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.beginPath(); ctx.moveTo(w / 2, 18); ctx.lineTo(w / 2, h - 18); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#2f6b97';
    ctx.fillRect(18, h / 2 - 48, 78, 96);
    ctx.fillRect(w - 96, h / 2 - 48, 78, 96);
    ctx.strokeRect(18, h / 2 - 48, 78, 96);
    ctx.strokeRect(w - 96, h / 2 - 48, 78, 96);
    ctx.beginPath(); ctx.arc(96, h / 2, 48, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(w - 96, h / 2, 48, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
}
