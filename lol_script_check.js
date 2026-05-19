
       /**
        * 3D Voxel Engine & Game Logic
        */
       const canvas = document.getElementById('gameCanvas');
       const ctx = canvas.getContext('2d');
       
       // Game State
       const state = {
           width: window.innerWidth,
           height: window.innerHeight,
           fov: 800,
           blocks: [],
           particles: [],
           camera: { x: 0, y: -150, z: -400, rotX: 0.3, rotY: 0 },
           player: { x: 0, y: -100, z: -400, vy: 0, onGround: false },
           selectedBlockType: 'grass',
           settings: {
               opacity: 0.9,
               lighting: true,
               sensitivity: 0.005
           },
           keys: { w: false, a: false, s: false, d: false, jump: false },
           joystick: { active: false, dx: 0, dy: 0 }
       };

       // Block Types Configuration
       const BLOCK_TYPES = {
           grass: { top: '#4ade80', side: '#a16207', bottom: '#78350f' },
           dirt: { top: '#a16207', side: '#a16207', bottom: '#78350f' },
           stone: { top: '#9ca3af', side: '#6b7280', bottom: '#4b5563' },
           wood: { top: '#78350f', side: '#92400e', bottom: '#78350f' },
           diamond: { top: '#22d3ee', side: '#0891b2', bottom: '#164e63', glow: true }
       };

       // Initialize Canvas Size
       function resize() {
           canvas.width = window.innerWidth;
           canvas.height = window.innerHeight;
           state.width = canvas.width;
           state.height = canvas.height;
       }
       window.addEventListener('resize', resize);
       resize();

       // --- 3D Math Helpers ---
       function project(x, y, z) {
           const scale = state.fov / (state.fov + z - state.camera.z);
           const x2d = (x - state.camera.x) * scale + state.width / 2;
           const y2d = (y - state.camera.y) * scale + state.height / 2;
           return { x: x2d, y: y2d, scale: scale };
       }

       function rotateY(x, z, angle) {
           const cos = Math.cos(angle);
           const sin = Math.sin(angle);
           return {
               x: x * cos - z * sin,
               z: x * sin + z * cos
           };
       }

       // --- World Generation ---
       function initWorld() {
           // Create a simple terrain
           for (let x = -5; x < 5; x++) {
               for (let z = -5; z < 5; z++) {
                   // Base layer
                   state.blocks.push({ x: x * 50, y: 0, z: z * 50, type: 'grass' });
                   // Random hills
                   if (Math.random() > 0.7) {
                       state.blocks.push({ x: x * 50, y: -50, z: z * 50, type: 'grass' });
                   }
                   // Bedrock
                   state.blocks.push({ x: x * 50, y: 50, z: z * 50, type: 'stone' });
               }
           }
           // Add some random floating blocks
           for(let i=0; i<5; i++) {
               state.blocks.push({
                   x: (Math.random() * 400 - 200),
                   y: -150 - Math.random() * 100,
                   z: (Math.random() * 400 - 200),
                   type: 'diamond'
               });
           }
       }

       // --- Rendering ---
       function drawFace(points, color, brightness) {
           ctx.beginPath();
           ctx.moveTo(points[0].x, points[0].y);
           for (let i = 1; i < points.length; i++) {
               ctx.lineTo(points[i].x, points[i].y);
           }
           ctx.closePath();

           // Lighting
           let finalColor = color;
           if (state.settings.lighting) {
               // Simple hex darken
               const r = parseInt(color.slice(1, 3), 16);
               const g = parseInt(color.slice(3, 5), 16);
               const b = parseInt(color.slice(5, 7), 16);
               
               const nr = Math.floor(r * brightness);
               const ng = Math.floor(g * brightness);
               const nb = Math.floor(b * brightness);
               
               finalColor = `rgb(${nr},${ng},${nb})`;
           }

           ctx.fillStyle = finalColor;
           ctx.fill();
           
           // Stroke for voxel look
           ctx.strokeStyle = 'rgba(0,0,0,0.2)';
           ctx.lineWidth = 1;
           ctx.stroke();
       }

       function render() {
           // Clear
           ctx.fillStyle = '#111'; // Dark background
           ctx.fillRect(0, 0, state.width, state.height);

           // Sky Gradient
           const grad = ctx.createLinearGradient(0, 0, 0, state.height);
           grad.addColorStop(0, '#000');
           grad.addColorStop(1, '#1e293b');
           ctx.fillStyle = grad;
           ctx.fillRect(0, 0, state.width, state.height);

           // Sort blocks by distance (Painter's Algorithm)
           // We calculate distance from camera to block center
           const sortedBlocks = state.blocks.map(b => {
               const dx = b.x - state.camera.x;
               const dy = b.y - state.camera.y;
               const dz = b.z - state.camera.z;
               return { ...b, dist: dx*dx + dy*dy + dz*dz };
           }).sort((a, b) => b.dist - a.dist);

           // Draw Blocks
           const blockSize = 25; // Half size for math

           sortedBlocks.forEach(block => {
               const type = BLOCK_TYPES[block.type];
               
               // 8 Corners of the cube
               const corners = [
                   { x: block.x - blockSize, y: block.y - blockSize, z: block.z - blockSize }, // 0: top-left-back
                   { x: block.x + blockSize, y: block.y - blockSize, z: block.z - blockSize }, // 1: top-right-back
                   { x: block.x + blockSize, y: block.y + blockSize, z: block.z - blockSize }, // 2: bottom-right-back
                   { x: block.x - blockSize, y: block.y + blockSize, z: block.z - blockSize }, // 3: bottom-left-back
                   { x: block.x - blockSize, y: block.y - blockSize, z: block.z + blockSize }, // 4: top-left-front
                   { x: block.x + blockSize, y: block.y - blockSize, z: block.z + blockSize }, // 5: top-right-front
                   { x: block.x + blockSize, y: block.y + blockSize, z: block.z + blockSize }, // 6: bottom-right-front
                   { x: block.x - blockSize, y: block.y + blockSize, z: block.z + blockSize } // 7: bottom-left-front
               ];

               // Rotate corners based on camera rotation
               const rotated = corners.map(c => {
                   // Rotate around Y axis (camera yaw)
                   const ry = rotateY(c.x - state.camera.x, c.z - state.camera.z, -state.camera.rotY);
                   // Rotate around X axis (camera pitch) - simplified
                   // We only rotate Y for this demo to keep it simple and performant on mobile
                   return {
                       x: ry.x + state.camera.x,
                       y: c.y,
                       z: ry.z + state.camera.z
                   };
               });

               // Project to 2D
               const proj = rotated.map(c => project(c.x, c.y, c.z));
               const visible = proj.every(p => p.scale > 0.05);
               if (!visible) return;

               drawFace([proj[0], proj[1], proj[5], proj[4]], type.top, 1.0);
               drawFace([proj[0], proj[4], proj[7], proj[3]], type.side, 0.8);
               drawFace([proj[1], proj[2], proj[6], proj[5]], type.side, 0.7);
           });

           // HUD Overlay
           ctx.fillStyle = 'rgba(255,255,255,0.12)';
           ctx.fillRect(state.width - 260, 20, 240, 100);
           ctx.fillStyle = '#fff';
           ctx.font = '13px Inter, monospace';
           ctx.fillText(`FPS: ${Math.round(state.fps)}`, state.width - 250, 45);
           ctx.fillText(`X:${state.player.x.toFixed(0)} Y:${state.player.y.toFixed(0)} Z:${state.player.z.toFixed(0)}`, state.width - 250, 70);
           ctx.fillText(`Selected: ${state.selectedBlockType}`, state.width - 250, 95);
       }

       function clamp(value, min, max) {
           return Math.min(Math.max(value, min), max);
       }

       function getBlockTarget() {
           const dir = {
               x: Math.sin(state.camera.rotY),
               z: Math.cos(state.camera.rotY)
           };

           const candidates = state.blocks
               .map(block => {
                   const dx = block.x - state.camera.x;
                   const dz = block.z - state.camera.z;
                   const dist = Math.sqrt(dx * dx + dz * dz);
                   const dot = dx * dir.x + dz * dir.z;
                   return { block, dist, dot };
               })
               .filter(item => item.dot > 0 && item.dist < 400)
               .sort((a, b) => a.dist - b.dist);

           return candidates.length ? candidates[0].block : null;
       }

       function destroyBlock() {
           const target = getBlockTarget();
           if (!target) return;
           const index = state.blocks.indexOf(target);
           if (index !== -1) state.blocks.splice(index, 1);
       }

       function placeBlock() {
           const target = getBlockTarget();
           const dir = {
               x: Math.sin(state.camera.rotY),
               z: Math.cos(state.camera.rotY)
           };
           let x = Math.round((state.player.x + dir.x * 80) / 50) * 50;
           let y = Math.round(state.player.y / 50) * 50;
           let z = Math.round((state.player.z + dir.z * 80) / 50) * 50;

           if (target) {
               x = target.x + Math.round(dir.x) * 50;
               y = target.y;
               z = target.z + Math.round(dir.z) * 50;
           }

           state.blocks.push({ x, y, z, type: state.selectedBlockType });
       }

       function update(time) {
           const now = time || performance.now();
           state.dt = Math.min(2, (now - state.lastTime) / 16.67);
           state.lastTime = now;

           const speed = 3.3 * state.dt;
           let moveX = 0;
           let moveZ = 0;

           if (state.keys.w) moveZ += 1;
           if (state.keys.s) moveZ -= 1;
           if (state.keys.a) moveX -= 1;
           if (state.keys.d) moveX += 1;

           if (state.joystick.active) {
               moveX += state.joystick.dx;
               moveZ -= state.joystick.dy;
           }

           const length = Math.hypot(moveX, moveZ);
           if (length > 0) {
               moveX /= length;
               moveZ /= length;
           }

           const sinY = Math.sin(state.camera.rotY);
           const cosY = Math.cos(state.camera.rotY);

           state.player.x += (moveZ * cosY + moveX * sinY) * speed;
           state.player.z += (moveZ * sinY - moveX * cosY) * speed;

           if (state.keys.jump && state.player.onGround) {
               state.player.vy = -12;
               state.player.onGround = false;
           }

           state.player.vy += 0.6 * state.dt;
           state.player.y += state.player.vy;

           const groundY = -120;
           if (state.player.y > groundY) {
               state.player.y = groundY;
               state.player.vy = 0;
               state.player.onGround = true;
           }

           state.camera.x = state.player.x;
           state.camera.y = state.player.y - 20 + Math.sin(now * 0.002) * 2;
           state.camera.z = state.player.z - 120;

           render();
           state.fps = 1000 / Math.max(1, now - state.fpsTime);
           state.fpsTime = now;

           requestAnimationFrame(update);
       }

       function bindUI() {
           const slots = document.querySelectorAll('.slot');
           slots.forEach(slot => {
               slot.addEventListener('click', () => {
                   slots.forEach(s => s.classList.remove('active'));
                   slot.classList.add('active');
                   state.selectedBlockType = slot.dataset.type;
                   document.getElementById('current-block-name').textContent = slot.dataset.name;
                   document.getElementById('current-block-icon').className = `w-3 h-3 rounded-sm shadow-[0_0_10px_rgba(34,197,94,0.8)] ${slot.dataset.color}`;
               });
           });

           document.getElementById('btn-destroy').addEventListener('click', destroyBlock);
           document.getElementById('btn-place').addEventListener('click', placeBlock);
           document.getElementById('btn-jump').addEventListener('click', () => {
               if (state.player.onGround) {
                   state.player.vy = -12;
                   state.player.onGround = false;
               }
           });

           document.getElementById('btn-settings').addEventListener('click', () => {
               const modal = document.getElementById('settings-modal');
               modal.classList.remove('opacity-0', 'pointer-events-none');
               modal.classList.add('opacity-100');
           });

           document.getElementById('btn-continue').addEventListener('click', () => {
               const modal = document.getElementById('settings-modal');
               modal.classList.add('opacity-0');
               modal.classList.add('pointer-events-none');
           });

           const opacitySlider = document.getElementById('ui-opacity');
           const opacityVal = document.getElementById('opacity-val');
           opacitySlider.addEventListener('input', () => {
               state.settings.opacity = opacitySlider.value / 100;
               opacityVal.textContent = `${opacitySlider.value}%`;
               document.getElementById('ui-layer').style.opacity = state.settings.opacity;
           });

           const lightingBtn = document.getElementById('toggle-lighting');
           lightingBtn.addEventListener('click', () => {
               state.settings.lighting = !state.settings.lighting;
               const knob = lightingBtn.querySelector('div');
               if (state.settings.lighting) {
                   lightingBtn.classList.add('bg-green-500');
                   lightingBtn.classList.remove('bg-gray-500');
                   knob.style.transform = 'translateX(16px)';
               } else {
                   lightingBtn.classList.remove('bg-green-500');
                   lightingBtn.classList.add('bg-gray-500');
                   knob.style.transform = 'translateX(0)';
               }
           });

           const sensitivitySlider = document.getElementById('sensitivity');
           sensitivitySlider.addEventListener('input', () => {
               state.settings.sensitivity = parseFloat(sensitivitySlider.value) * 0.0018;
           });

           window.addEventListener('keydown', e => {
               switch (e.key.toLowerCase()) {
                   case 'w': state.keys.w = true; break;
                   case 'a': state.keys.a = true; break;
                   case 's': state.keys.s = true; break;
                   case 'd': state.keys.d = true; break;
                   case ' ': state.keys.jump = true; break;
               }
           });

           window.addEventListener('keyup', e => {
               switch (e.key.toLowerCase()) {
                   case 'w': state.keys.w = false; break;
                   case 'a': state.keys.a = false; break;
                   case 's': state.keys.s = false; break;
                   case 'd': state.keys.d = false; break;
                   case ' ': state.keys.jump = false; break;
               }
           });

           canvas.addEventListener('click', () => {
               canvas.requestPointerLock?.();
           });

           window.addEventListener('mousemove', e => {
               if (document.pointerLockElement === canvas) {
                   state.camera.rotY += e.movementX * state.settings.sensitivity;
                   state.camera.rotX = clamp(state.camera.rotX - e.movementY * state.settings.sensitivity * 0.9, -1.3, 1.3);
               }
           });

           canvas.addEventListener('mousedown', e => {
               if (e.button === 0) destroyBlock();
               if (e.button === 2) placeBlock();
           });
           canvas.addEventListener('contextmenu', e => e.preventDefault());

           const joystickZone = document.getElementById('joystick-zone');
           const joystickKnob = document.getElementById('joystick-knob');
           let startX = 0;
           let startY = 0;

           joystickZone.addEventListener('pointerdown', event => {
               state.joystick.active = true;
               startX = event.clientX;
               startY = event.clientY;
               joystickZone.setPointerCapture(event.pointerId);
           });

           joystickZone.addEventListener('pointermove', event => {
               if (!state.joystick.active) return;
               const dx = event.clientX - startX;
               const dy = event.clientY - startY;
               const maxDist = 50;
               const clampedX = Math.max(-maxDist, Math.min(maxDist, dx));
               const clampedY = Math.max(-maxDist, Math.min(maxDist, dy));
               state.joystick.dx = clampedX / maxDist;
               state.joystick.dy = clampedY / maxDist;
               joystickKnob.style.transform = `translate(${clampedX}px, ${clampedY}px)`;
           });

           joystickZone.addEventListener('pointerup', event => {
               state.joystick.active = false;
               state.joystick.dx = 0;
               state.joystick.dy = 0;
               joystickKnob.style.transform = 'translate(-50%, -50%)';
               joystickZone.releasePointerCapture(event.pointerId);
           });
       }

       function init() {
           initWorld();
           bindUI();
           state.fps = 60;
           state.fpsTime = performance.now();
           state.lastTime = performance.now();
           update(state.lastTime);
       }

       init();
   
