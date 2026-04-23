/**
 * Neon Tetris - Core Game Logic
 */

const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;

const COLORS = {
    'I': '#00f2ff', // Cyan
    'J': '#0033ff', // Blue
    'L': '#ff9900', // Orange
    'O': '#ffff00', // Yellow
    'S': '#00ff00', // Green
    'T': '#bc13fe', // Purple
    'Z': '#ff0000'  // Red
};

const TETROMINOES = {
    'I': [
        [0, 0, 0, 0],
        [1, 1, 1, 1],
        [0, 0, 0, 0],
        [0, 0, 0, 0]
    ],
    'J': [
        [1, 0, 0],
        [1, 1, 1],
        [0, 0, 0]
    ],
    'L': [
        [0, 0, 1],
        [1, 1, 1],
        [0, 0, 0]
    ],
    'O': [
        [1, 1],
        [1, 1]
    ],
    'S': [
        [0, 1, 1],
        [1, 1, 0],
        [0, 0, 0]
    ],
    'T': [
        [0, 1, 0],
        [1, 1, 1],
        [0, 0, 0]
    ],
    'Z': [
        [1, 1, 0],
        [0, 1, 1],
        [0, 0, 0]
    ]
};

// Sound System using Web Audio API
class SoundManager {
    constructor() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }

    playNote(freq, type, duration, volume = 0.1) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        
        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    move() { this.playNote(150, 'square', 0.05, 0.05); }
    rotate() { this.playNote(300, 'triangle', 0.1, 0.08); }
    drop() { this.playNote(100, 'sine', 0.1, 0.1); }
    clear() { 
        this.playNote(440, 'square', 0.1, 0.1);
        setTimeout(() => this.playNote(880, 'square', 0.2, 0.1), 100);
    }
    gameOver() {
        this.playNote(300, 'sawtooth', 0.5, 0.1);
        setTimeout(() => this.playNote(150, 'sawtooth', 0.8, 0.1), 300);
    }
}

class Tetris {
    constructor() {
        this.canvas = document.getElementById('gameBoard');
        this.ctx = this.canvas.getContext('2d');
        this.nextCanvas = document.getElementById('nextPiece');
        this.nextCtx = this.nextCanvas.getContext('2d');
        
        this.grid = this.createGrid();
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.gameOver = false;
        
        this.piece = null;
        this.nextPiece = null;
        this.dropCounter = 0;
        this.dropInterval = 1000;
        this.lastTime = 0;
        
        this.sound = new SoundManager();
        this.init();
    }

    init() {
        this.reset();
        this.bindEvents();
        this.update();
    }

    reset() {
        this.grid = this.createGrid();
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.gameOver = false;
        this.dropInterval = 1000;
        this.updateStats();
        this.piece = this.getRandomPiece();
        this.nextPiece = this.getRandomPiece();
        this.drawNextPiece();
        document.getElementById('overlay').classList.add('hidden');
    }

    createGrid() {
        return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    }

    getRandomPiece() {
        const types = Object.keys(TETROMINOES);
        const type = types[Math.floor(Math.random() * types.length)];
        return {
            type,
            matrix: TETROMINOES[type],
            pos: { x: Math.floor(COLS / 2) - 1, y: 0 },
            color: COLORS[type]
        };
    }

    bindEvents() {
        document.addEventListener('keydown', (e) => {
            if (this.gameOver) return;

            switch(e.key) {
                case 'ArrowLeft':
                    this.move(-1);
                    break;
                case 'ArrowRight':
                    this.move(1);
                    break;
                case 'ArrowDown':
                    this.drop();
                    break;
                case 'ArrowUp':
                    this.rotate(1); // Clockwise
                    break;
                case 'x':
                case 'X':
                    this.rotate(1);
                    break;
                case 'z':
                case 'Z':
                    this.rotate(-1); // Counter-clockwise
                    break;
                case ' ':
                    this.hardDrop();
                    break;
            }
        });

        document.getElementById('restartBtn').addEventListener('click', () => {
            this.reset();
        });
    }

    move(dir) {
        this.piece.pos.x += dir;
        if (this.collide()) {
            this.piece.pos.x -= dir;
        } else {
            this.sound.move();
        }
    }

    drop() {
        this.piece.pos.y++;
        if (this.collide()) {
            this.piece.pos.y--;
            this.merge();
            this.resetPiece();
            this.clearLines();
            this.updateStats();
        }
        this.dropCounter = 0;
    }

    hardDrop() {
        while (!this.collide()) {
            this.piece.pos.y++;
        }
        this.piece.pos.y--;
        this.merge();
        this.resetPiece();
        this.clearLines();
        this.updateStats();
        this.sound.drop();
    }

    rotate(dir) {
        const matrix = this.piece.matrix;
        const rotated = matrix[0].map((_, i) => matrix.map(row => row[i]));
        if (dir > 0) {
            this.piece.matrix = rotated.map(row => row.reverse());
        } else {
            this.piece.matrix = rotated.reverse();
        }

        // Wall kick (simple)
        let offset = 1;
        const pos = this.piece.pos.x;
        while (this.collide()) {
            this.piece.pos.x += offset;
            offset = -(offset + (offset > 0 ? 1 : -1));
            if (offset > matrix[0].length) {
                this.piece.matrix = matrix; // Revert
                this.piece.pos.x = pos;
                return;
            }
        }
        this.sound.rotate();
    }

    collide() {
        const [m, o] = [this.piece.matrix, this.piece.pos];
        for (let y = 0; y < m.length; y++) {
            for (let x = 0; x < m[y].length; x++) {
                if (m[y][x] !== 0 &&
                    (this.grid[y + o.y] === undefined ||
                     this.grid[y + o.y][x + o.x] === undefined ||
                     this.grid[y + o.y][x + o.x] !== 0)) {
                    return true;
                }
            }
        }
        return false;
    }

    merge() {
        this.piece.matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) {
                    this.grid[y + this.piece.pos.y][x + this.piece.pos.x] = this.piece.color;
                }
            });
        });
    }

    resetPiece() {
        this.piece = this.nextPiece;
        this.nextPiece = this.getRandomPiece();
        this.drawNextPiece();
        
        if (this.collide()) {
            this.gameOver = true;
            this.sound.gameOver();
            document.getElementById('overlay').classList.remove('hidden');
            document.getElementById('overlayText').innerText = 'GAME OVER';
            document.getElementById('restartBtn').innerText = 'RETRY';
        }
    }

    clearLines() {
        let linesCleared = 0;
        outer: for (let y = ROWS - 1; y >= 0; y--) {
            for (let x = 0; x < COLS; x++) {
                if (this.grid[y][x] === 0) continue outer;
            }
            const row = this.grid.splice(y, 1)[0].fill(0);
            this.grid.unshift(row);
            y++;
            linesCleared++;
        }
        
        if (linesCleared > 0) {
            this.lines += linesCleared;
            this.score += [0, 100, 300, 500, 800][linesCleared] * this.level;
            this.level = Math.floor(this.lines / 10) + 1;
            this.dropInterval = Math.max(100, 1000 - (this.level - 1) * 100);
            this.sound.clear();
        }
    }

    updateStats() {
        document.getElementById('score').innerText = this.score.toString().padStart(6, '0');
        document.getElementById('lines').innerText = this.lines;
        document.getElementById('level').innerText = this.level;
    }

    draw() {
        // Clear background
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw grid
        this.drawGrid(this.grid, { x: 0, y: 0 });
        
        // Draw active piece
        this.drawPiece(this.piece);
        
        // Draw ghost piece (optional, but premium)
        this.drawGhost();
    }

    drawGrid(grid, offset) {
        grid.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) {
                    this.drawBlock(this.ctx, x + offset.x, y + offset.y, value);
                }
            });
        });
    }

    drawPiece(piece) {
        piece.matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) {
                    this.drawBlock(this.ctx, x + piece.pos.x, y + piece.pos.y, piece.color);
                }
            });
        });
    }

    drawGhost() {
        const ghost = {
            ...this.piece,
            pos: { ...this.piece.pos }
        };
        while (true) {
            ghost.pos.y++;
            if (this.collideGhost(ghost)) {
                ghost.pos.y--;
                break;
            }
        }
        
        ghost.matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) {
                    this.drawBlock(this.ctx, x + ghost.pos.x, y + ghost.pos.y, ghost.color, true);
                }
            });
        });
    }

    collideGhost(ghost) {
        const [m, o] = [ghost.matrix, ghost.pos];
        for (let y = 0; y < m.length; y++) {
            for (let x = 0; x < m[y].length; x++) {
                if (m[y][x] !== 0 &&
                    (this.grid[y + o.y] === undefined ||
                     this.grid[y + o.y][x + o.x] === undefined ||
                     this.grid[y + o.y][x + o.x] !== 0)) {
                    return true;
                }
            }
        }
        return false;
    }

    drawBlock(ctx, x, y, color, isGhost = false) {
        ctx.fillStyle = color;
        if (isGhost) {
            ctx.globalAlpha = 0.2;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.strokeRect(x * BLOCK_SIZE + 2, y * BLOCK_SIZE + 2, BLOCK_SIZE - 4, BLOCK_SIZE - 4);
            ctx.globalAlpha = 1.0;
        } else {
            // Neon effect
            ctx.shadowBlur = 10;
            ctx.shadowColor = color;
            
            // Main block
            ctx.fillRect(x * BLOCK_SIZE + 1, y * BLOCK_SIZE + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);
            
            // Inner highlights
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fillRect(x * BLOCK_SIZE + 3, y * BLOCK_SIZE + 3, BLOCK_SIZE / 3, 2);
            ctx.fillRect(x * BLOCK_SIZE + 3, y * BLOCK_SIZE + 3, 2, BLOCK_SIZE / 3);
            
            ctx.shadowBlur = 0;
        }
    }

    drawNextPiece() {
        this.nextCtx.clearRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);
        const m = this.nextPiece.matrix;
        const color = this.nextPiece.color;
        
        const offsetX = (this.nextCanvas.width - m[0].length * BLOCK_SIZE) / 2;
        const offsetY = (this.nextCanvas.height - m.length * BLOCK_SIZE) / 2;
        
        m.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) {
                    this.nextCtx.fillStyle = color;
                    this.nextCtx.shadowBlur = 8;
                    this.nextCtx.shadowColor = color;
                    this.nextCtx.fillRect(offsetX + x * BLOCK_SIZE + 1, offsetY + y * BLOCK_SIZE + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);
                    this.nextCtx.shadowBlur = 0;
                }
            });
        });
    }

    update(time = 0) {
        const deltaTime = time - this.lastTime;
        this.lastTime = time;
        
        this.dropCounter += deltaTime;
        if (this.dropCounter > this.dropInterval && !this.gameOver) {
            this.drop();
        }
        
        this.draw();
        requestAnimationFrame((t) => this.update(t));
    }
}

// Start the game
window.addEventListener('load', () => {
    new Tetris();
});
